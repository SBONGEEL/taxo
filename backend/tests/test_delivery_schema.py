"""**جداولُ التوصيل الأولى** (الترحيلة `0300`، أمرُ المالك ٢٥/١٢): ما ترفضه القاعدةُ نفسُها، وما تقرؤه دولةٌ بلا صفّ.

ما يُقاس: **التوصيلُ مطفأٌ وكلُّ مالٍ صفرٌ بالسكوت** · **افتراضاتُ الترحيلة = افتراضاتُ الخدمة** (بابان لقيمةٍ واحدة) ·
**متجرٌ عاملٌ بلا موعد صرفٍ مرفوض** · **فرقُ السعر لا يكون سالباً** · **حدودُ الاختيار مرتّبة** · **والقائمةُ تُحفظ بثلاث خانات**.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from geoalchemy2 import WKTElement
from httpx import AsyncClient
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.models.delivery_setting import BILLING_MODES, DeliverySetting
from app.models.enums import CountryCode
from app.models.menu import BranchItemAvailability, ItemOption, ItemOptionGroup, MenuCategory, MenuItem
from app.models.merchant import MERCHANT_CATEGORIES, TAXOEAT_CATEGORIES, Branch, Merchant
from app.models.user import User
from app.services import delivery_settings
from tests.helpers import RIDER, register

pytestmark = pytest.mark.asyncio


async def _owner_id(client: AsyncClient, session_factory) -> uuid.UUID:
    await register(client, RIDER)
    async with session_factory() as session:
        return (await session.scalars(select(User.id))).first()


def _merchant(owner_id: uuid.UUID, **over) -> Merchant:
    values = {"owner_user_id": owner_id, "name": "مطعم التجربة", "country_code": CountryCode.JO, "category": "restaurant"}
    return Merchant(**(values | over))


async def test_a_country_with_no_row_reads_delivery_off_and_every_amount_zero(session_factory) -> None:
    async with session_factory() as session:
        rules = await delivery_settings.rules_for(session, CountryCode.JO)
    assert rules is delivery_settings.DEFAULTS
    assert rules.delivery_enabled is False
    assert rules.billing_mode == "commission_only" and rules.billing_mode in BILLING_MODES
    money = [
        rules.merchant_commission_percent, rules.service_fee_fixed, rules.service_fee_percent, rules.service_fee_max,
        rules.delivery_base_fee, rules.delivery_per_km, rules.delivery_min_fee, rules.delivery_max_fee,
        rules.driver_cash_exposure_cap_default,
    ]
    assert all(value == 0 for value in money), money


async def test_the_row_the_database_writes_alone_equals_the_service_defaults(session_factory) -> None:
    """**بابان لقيمةٍ واحدة**: افتراضُ العمود في الترحيلة وافتراضُ `DEFAULTS` — صفٌّ بلا قيمٍ يجب أن يُقرأ كدولةٍ بلا صفّ."""
    async with session_factory() as session:
        await session.execute(text("INSERT INTO delivery_settings (id, country_code) VALUES (gen_random_uuid(), 'JO')"))
        await session.commit()
        rules = await delivery_settings.rules_for(session, CountryCode.JO)
        row = await session.scalar(select(DeliverySetting))
    assert rules == delivery_settings.DEFAULTS
    assert rules is not delivery_settings.DEFAULTS
    assert [row.next_billing_mode, row.next_commission_percent, row.next_service_fee_fixed] == [None, None, None]


async def test_a_deferred_change_is_a_value_with_its_date_or_nothing(session_factory) -> None:
    async with session_factory() as session:
        session.add(DeliverySetting(country_code=CountryCode.JO, next_commission_percent=Decimal("8.00")))
        with pytest.raises(IntegrityError, match="delivery_next_commission_is_a_pair"):
            await session.commit()


async def test_a_merchant_is_born_pending_and_cannot_be_active_without_a_settlement_cycle(client: AsyncClient, session_factory) -> None:
    owner_id = await _owner_id(client, session_factory)
    async with session_factory() as session:
        merchant = _merchant(owner_id)
        session.add(merchant)
        await session.commit()
        await session.refresh(merchant)
        assert merchant.status == "pending_review"
        assert merchant.settlement_cycle is None
        assert merchant.min_order_amount == Decimal("0.000")
        assert merchant.owned_by_taxo is False and merchant.cash_accepted is True and merchant.wallet_accepted is True
        merchant_id = merchant.id

        merchant.status = "active"
        with pytest.raises(IntegrityError, match="merchant_active_has_settlement_cycle"):
            await session.commit()
        await session.rollback()

        merchant = await session.get(Merchant, merchant_id, populate_existing=True)
        merchant.status, merchant.settlement_cycle = "active", "weekly"
        await session.commit()

    async with session_factory() as session:
        session.add(_merchant(owner_id, name="نشاطٌ ثانٍ", category="grocery"))
        # **لا قيدَ فريداً على المالك** (Q34): الشخصُ قد يملك أكثرَ من نشاط
        await session.commit()
        session.add(_merchant(owner_id, category="taxi"))
        with pytest.raises(IntegrityError, match="merchant_category_valid"):
            await session.commit()


async def test_taxoeat_is_a_subset_of_the_categories() -> None:
    assert TAXOEAT_CATEGORIES < set(MERCHANT_CATEGORIES)
    assert "grocery" not in TAXOEAT_CATEGORIES and "pharmacy" not in TAXOEAT_CATEGORIES


async def test_the_menu_keeps_three_decimals_and_refuses_a_negative_delta_or_a_reversed_range(
    client: AsyncClient, session_factory
) -> None:
    owner_id = await _owner_id(client, session_factory)
    async with session_factory() as session:
        merchant = _merchant(owner_id)
        session.add(merchant)
        await session.flush()
        branch = Branch(
            merchant_id=merchant.id, name="الفرع الرئيسي", address_text="عمّان — شارع التجربة",
            location=WKTElement("POINT(35.9106 31.9539)", srid=4326),
        )
        category = MenuCategory(merchant_id=merchant.id, name="الشاورما")
        session.add_all([branch, category])
        await session.flush()
        item = MenuItem(merchant_id=merchant.id, category_id=category.id, name="شاورما دجاج", base_price=Decimal("1.750"))
        session.add(item)
        await session.flush()
        size = ItemOptionGroup(item_id=item.id, name="الحجم", min_select=1, max_select=1)
        session.add(size)
        await session.flush()
        session.add_all([
            ItemOption(group_id=size.id, name="عادي"),
            ItemOption(group_id=size.id, name="كبير", price_delta=Decimal("0.500")),
            BranchItemAvailability(branch_id=branch.id, item_id=item.id, is_available=False),
        ])
        await session.commit()
        item_id, size_id, branch_id = item.id, size.id, branch.id
        merchant_id, category_id = merchant.id, category.id

    async with session_factory() as session:
        item = await session.get(MenuItem, item_id)
        deltas = sorted((await session.scalars(select(ItemOption.price_delta).where(ItemOption.group_id == size_id))).all())
        branch = await session.get(Branch, branch_id)
        assert str(item.base_price) == "1.750"
        assert [str(d) for d in deltas] == ["0.000", "0.500"]
        assert branch.status == "active" and branch.prep_time_default_min == 15 and branch.opening_hours == {}

        session.add(ItemOption(group_id=size_id, name="خصمٌ خفيّ", price_delta=Decimal("-0.250")))
        with pytest.raises(IntegrityError, match="item_option_delta_not_negative"):
            await session.commit()
        await session.rollback()

        session.add(ItemOptionGroup(item_id=item_id, name="إضافات", min_select=3, max_select=2))
        with pytest.raises(IntegrityError, match="item_option_group_select_range"):
            await session.commit()
        await session.rollback()

        session.add(MenuItem(merchant_id=merchant_id, category_id=category_id, name="بسعرٍ سالب", base_price=Decimal("-1")))
        with pytest.raises(IntegrityError, match="menu_item_price_not_negative"):
            await session.commit()
        await session.rollback()

        # **قسمٌ فيه أصنافٌ لا يُحذف**
        await session.delete(await session.get(MenuCategory, category_id))
        with pytest.raises(IntegrityError):
            await session.commit()
