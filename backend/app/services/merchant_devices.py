"""**أجهزةُ المتاجر والطباعة** (`SPEC-DELIVERY.md` §D15.3 و§D15.5).

* **الربطُ برمزٍ لمرّةٍ واحدة**: المشرفُ يُسند الجهازَ إلى فرعٍ فيُعطى رمزاً يُدخله في الجهاز، فيصير للجهاز مفتاحُه. لا كلمةَ مرورٍ تُكتب على ورقة.
* **والمفتاحُ يفتح طلباتِ فرعه وحدَها** — لا محفظةَ ولا قائمةَ ولا مستحقّات (قرارُ المالك ٢٥/١٢: الجهازُ للطلبات الواردة فقط).
* **الإبطالُ فوريّ**: يُمحى المفتاحُ مع الحال، فالطلبُ التالي منه يُردّ. ونقلُه إلى فرعٍ آخر كذلك.
* **الطباعةُ نتيجةٌ لا افتراض**: `printed_at` يكتبه إقرارُ الجهاز. وما لم يُطبع يبقى `needs_print` فيعيده الجهازُ في سؤاله التالي، ويظهر في اللوحة.
* **ترتيبُ الأقفال**: صفُّ الطلب وحدَه، أو صفُّ الجهاز وحدَه — ولا يُجمعان.
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import exists, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, Conflict, InvalidInput, NotFound
from app.models.delivery_order import FINAL_STATUSES, DeliveryOrder
from app.models.enums import CountryCode
from app.models.merchant import Branch, Merchant
from app.models.merchant_device import MerchantDevice
from app.models.user import User
from app.services import delivery_orders

#: **أرقامٌ وحدَها** — شاشةُ الربط لوحةُ أرقام (لوحةُ المالك المعتمدة)، وثمانيةٌ منها لساعةٍ بعشر محاولاتٍ للعنوان لا تُخمَّن
ALPHABET = "0123456789"
CODE_LENGTH = 8
CODE_LIFE = timedelta(hours=1)
#: الجهازُ يسأل كلَّ ثوانٍ — ولا يُكتب صفُّه في كلِّ سؤال
SEEN_EVERY = timedelta(seconds=30)
#: «لم يُرَ منذ يوم» — اختفاؤه الصامتُ مطعمٌ لا يستقبل طلبات
SILENT_AFTER = timedelta(hours=24)
#: بعدها يُنبَّه المشرفُ أن الطلبَ لم يُطبع
UNPRINTED_AFTER = timedelta(seconds=90)

#: **ما يُنتقل إليه من كلِّ حال** — والإسنادُ من بابه لا من هنا
TRANSITIONS: dict[str, frozenset[str]] = {
    "in_stock": frozenset({"lost", "revoked"}),
    "assigned": frozenset({"returned", "lost", "revoked"}),
    "returned": frozenset({"in_stock", "lost", "revoked"}),
    "lost": frozenset({"in_stock", "revoked"}),
    "revoked": frozenset({"in_stock"}),
}


class DeviceNotLinked(AppError):
    """مفتاحٌ لا يفتح شيئاً: أُبطل الجهاز أو نُقل أو لم يُربط."""

    status_code = 401
    code = "device_not_linked"
    message = "هذا الجهازُ غيرُ مربوطٍ بمتجر — اطلب رمزاً جديداً من TAXO"


class PairCodeWrong(AppError):
    status_code = 422
    code = "device_code_wrong"
    message = "الرمزُ غيرُ صحيحٍ أو انتهت مدّتُه"


class InvalidDeviceTransition(Conflict):
    code = "invalid_device_transition"
    message = "حالُ الجهاز لا تسمح بهذا الإجراء"


class DeviceSerialTaken(Conflict):
    code = "device_serial_taken"
    message = "هذا الرقمُ التسلسليّ مسجَّلٌ من قبل"


class NoPrinterHere(Conflict):
    code = "no_printer_here"
    message = "لا جهازَ طباعةٍ مربوطاً بهذا الفرع"


@dataclass(frozen=True)
class Linked:
    """جهازٌ يعمل: صفُّه ومتجرُه وفرعُه، وصاحبُ المتجر الذي تُكتب الأفعالُ باسمه."""

    device: MerchantDevice
    store: Merchant
    branch: Branch
    owner: User


def _now() -> datetime:
    return datetime.now(UTC)


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


# ------------------------------------------------------------------ المخزونُ والإسناد


async def find(session: AsyncSession, device_id: uuid.UUID, *, for_update: bool = False) -> MerchantDevice:
    stmt = select(MerchantDevice).where(MerchantDevice.id == device_id)
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    row = await session.scalar(stmt)
    if row is None:
        raise NotFound("الجهازُ غير موجود")
    return row


async def add(session: AsyncSession, *, country: CountryCode, values: dict[str, Any]) -> MerchantDevice:
    row = MerchantDevice(country_code=country, **values)
    session.add(row)
    try:
        await session.flush()
    except IntegrityError as error:
        raise DeviceSerialTaken() from error
    return row


def _lock_out(row: MerchantDevice) -> None:
    """**لا يفتح شيئاً بعد الآن** — لا بمفتاحه ولا برمزٍ لم يُصرف."""
    row.secret_hash = row.pair_code_hash = row.pair_expires_at = row.paired_at = None


async def assign(session: AsyncSession, *, device_id: uuid.UUID, branch_id: uuid.UUID) -> tuple[MerchantDevice, str]:
    """يُسند الجهازَ إلى فرعٍ — **أو يعيد إصدارَ رمزه للفرع نفسِه**. يعيد `(الجهاز، الرمز)`؛ والرمزُ لا يُقرأ بعدها."""
    row = await find(session, device_id, for_update=True)
    if row.status not in ("in_stock", "assigned"):
        raise InvalidDeviceTransition("أعد الجهازَ إلى المخزون أوّلاً")
    place = (
        await session.execute(select(Branch, Merchant).join(Merchant, Merchant.id == Branch.merchant_id).where(Branch.id == branch_id))
    ).one_or_none()
    if place is None or place.Merchant.country_code != row.country_code:
        raise InvalidInput("الفرعُ غيرُ موجودٍ في دولة الجهاز", field="branch_id")
    if place.Merchant.status != "active":
        raise InvalidInput("المتجرُ غيرُ معتمدٍ بعد", field="branch_id")
    if row.branch_id != branch_id or row.status != "assigned":
        row.assigned_at = _now()
    _lock_out(row)
    row.status, row.branch_id, row.merchant_id = "assigned", branch_id, place.Merchant.id
    code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    row.pair_code_hash, row.pair_expires_at = _digest(code), _now() + CODE_LIFE
    await session.flush()
    return row, code


async def set_status(session: AsyncSession, *, device_id: uuid.UUID, target: str) -> tuple[MerchantDevice, str]:
    """يعيد `(الجهاز، الحالَ السابقة)`. **وكلُّ خروجٍ من `assigned` يُسقط المفتاح**؛ والعائدُ إلى المخزون بلا متجر."""
    row = await find(session, device_id, for_update=True)
    before = row.status
    if before == target:
        return row, before
    if target not in TRANSITIONS[before]:
        raise InvalidDeviceTransition()
    _lock_out(row)
    row.status = target
    if target == "in_stock":
        row.branch_id = row.merchant_id = row.assigned_at = None
    await session.flush()
    return row, before


async def listed(
    session: AsyncSession, *, country: CountryCode, status: str | None, merchant_id: uuid.UUID | None, silent: bool, limit: int, offset: int
) -> Sequence[tuple[MerchantDevice, str | None, str | None]]:
    """`(الجهاز، اسمُ المتجر، اسمُ الفرع)` — والصامتُ أقدمُه ظهوراً أوّلاً."""
    where = [MerchantDevice.country_code == country]
    if status is not None:
        where.append(MerchantDevice.status == status)
    if merchant_id is not None:
        where.append(MerchantDevice.merchant_id == merchant_id)
    if silent:
        where.extend(silent_now())
    rows = await session.execute(
        select(MerchantDevice, Merchant.name, Branch.name)
        .outerjoin(Merchant, Merchant.id == MerchantDevice.merchant_id)
        .outerjoin(Branch, Branch.id == MerchantDevice.branch_id)
        .where(*where)
        .order_by(MerchantDevice.last_seen_at.asc().nulls_first() if silent else MerchantDevice.created_at.desc(), MerchantDevice.id)
        .limit(limit)
        .offset(offset)
    )
    return [(row, store, branch) for row, store, branch in rows.all()]


def silent_now() -> list[Any]:
    """مُسندٌ منذ أكثر من يومٍ ولم يُرَ منذ يوم — **ومن أُسند اليومَ ولم يُربط بعد ليس صامتاً**."""
    since = _now() - SILENT_AFTER
    row = MerchantDevice
    return [row.status == "assigned", row.assigned_at <= since, or_(row.last_seen_at.is_(None), row.last_seen_at <= since)]


def is_silent(row: MerchantDevice) -> bool:
    since = _now() - SILENT_AFTER
    waited = row.assigned_at is not None and row.assigned_at <= since
    return row.status == "assigned" and waited and (row.last_seen_at is None or row.last_seen_at <= since)


# ------------------------------------------------------------------ الجهازُ نفسُه


async def pair(session: AsyncSession, *, code: str, facts: dict[str, Any]) -> tuple[Linked, str]:
    """يصرف الرمزَ ويعطي الجهازَ مفتاحَه — **مرّةً واحدة**: جهازان بالرمز نفسِه معاً يُربط أحدُهما."""
    stmt = select(MerchantDevice).where(MerchantDevice.pair_code_hash == _digest(code)).with_for_update()
    row = await session.scalar(stmt.execution_options(populate_existing=True))
    if row is None or row.pair_expires_at is None or row.pair_expires_at <= _now():
        raise PairCodeWrong()
    key = secrets.token_urlsafe(32)
    row.pair_code_hash = row.pair_expires_at = None
    row.secret_hash, row.paired_at = _digest(key), _now()
    _note(row, facts)
    await session.flush()
    return await _linked(session, row), key


async def _linked(session: AsyncSession, row: MerchantDevice) -> Linked:
    branch = await session.get_one(Branch, row.branch_id)
    store = await session.get_one(Merchant, branch.merchant_id)
    return Linked(row, store, branch, await session.get_one(User, store.owner_user_id))


async def by_key(session: AsyncSession, key: str) -> Linked:
    row = await session.scalar(select(MerchantDevice).where(MerchantDevice.secret_hash == _digest(key), MerchantDevice.status == "assigned"))
    if row is None:
        raise DeviceNotLinked()
    linked = await _linked(session, row)
    if linked.owner.is_blocked or linked.owner.deactivated_at is not None:
        raise DeviceNotLinked("حسابُ المتجر موقوف — راسل الدعم")
    return linked


def _note(row: MerchantDevice, facts: dict[str, Any]) -> None:
    for name, value in facts.items():
        if value is not None:
            setattr(row, name, value)
    row.last_seen_at = _now()


def seen(row: MerchantDevice, facts: dict[str, Any] | None = None) -> bool:
    """يعيد: أكُتب شيء؟ — **والصامتُ من الأسئلة لا يكتب صفّاً كلَّ خمس ثوان**."""
    facts = {name: value for name, value in (facts or {}).items() if value is not None and getattr(row, name) != value}
    if not facts and row.last_seen_at is not None and row.last_seen_at > _now() - SEEN_EVERY:
        return False
    _note(row, facts)
    return True


# ------------------------------------------------------------------ الطباعة


async def printed(session: AsyncSession, *, order: DeliveryOrder, ok: bool, device: MerchantDevice | None = None) -> None:
    """إقرارُ الطباعة على طلبٍ **مقفول**. الأولى تُثبَّت، وما بعدها نسخةٌ ثانية لا تغيّر وقتَها. والمحاولةُ تُعدّ في الحالين."""
    order.print_attempts = min(order.print_attempts + 1, 30_000)
    if ok and order.printed_at is None:
        order.printed_at = _now()
    if device is not None:
        device.printer_ok = ok
        device.last_seen_at = _now()
        if ok:
            device.last_printed_at = _now()
    await session.flush()


async def print_again(session: AsyncSession, *, merchant: Merchant, order_id: uuid.UUID) -> DeliveryOrder:
    """**«أعد الطباعة» من تطبيق صاحب المتجر** — يعود الطلبُ إلى ما ينتظر الطباعة، فيطبعه الجهازُ في سؤاله التالي."""
    order = await delivery_orders.for_merchant(session, merchant, order_id, for_update=True)
    if order.status in FINAL_STATUSES:
        raise delivery_orders.InvalidOrderTransition("انتهى هذا الطلب — اطبعه من سجلِّ الجهاز نفسِه")
    paired = select(MerchantDevice.id).where(
        MerchantDevice.branch_id == order.branch_id, MerchantDevice.status == "assigned", MerchantDevice.paired_at.is_not(None)
    )
    if await session.scalar(paired.limit(1)) is None:
        raise NoPrinterHere()
    order.printed_at = None
    await session.flush()
    return order


def needs_print(order: DeliveryOrder) -> bool:
    """**جديدٌ لم يُطبع بعد** — وما انتهى لا يُطبع من تلقاء نفسه."""
    return order.printed_at is None and order.status not in FINAL_STATUSES


async def order_of(session: AsyncSession, linked: Linked, order_id: uuid.UUID, *, for_update: bool = False) -> DeliveryOrder:
    """طلبُ **فرع الجهاز** — وغيرُه «غيرُ موجود»."""
    return await delivery_orders.find(
        session, DeliveryOrder.id == order_id, DeliveryOrder.branch_id == linked.branch.id, for_update=for_update
    )


async def of_store(session: AsyncSession, merchant: Merchant) -> Sequence[MerchantDevice]:
    """أجهزةُ المتجر المُسندة — لصفحة «الجهاز والطابعة» في تطبيق صاحبه."""
    stmt = select(MerchantDevice).where(MerchantDevice.merchant_id == merchant.id, MerchantDevice.status == "assigned")
    return (await session.scalars(stmt.order_by(MerchantDevice.assigned_at, MerchantDevice.id))).all()


def _has_printer() -> Any:
    device = MerchantDevice
    return exists().where(device.branch_id == DeliveryOrder.branch_id, device.status == "assigned", device.paired_at.is_not(None))


async def attention(session: AsyncSession, country: CountryCode) -> dict[str, int]:
    """طلباتٌ لم تُطبع في فرعٍ له جهاز، وأجهزةٌ صمتت."""
    order = DeliveryOrder
    late = select(func.count()).select_from(order).where(
        order.country_code == country,
        order.status.not_in(FINAL_STATUSES),
        order.printed_at.is_(None),
        order.placed_at <= _now() - UNPRINTED_AFTER,
        _has_printer(),
    )
    silent = select(func.count()).select_from(MerchantDevice).where(MerchantDevice.country_code == country, *silent_now())
    return {"orders_not_printed": await session.scalar(late) or 0, "devices_silent": await session.scalar(silent) or 0}
