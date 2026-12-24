"""بطاقتا TAXO **تجريبيّتان** للأردن على **قاعدة التجربة وحدَها** — لتُجرَّب شاشةُ «بطاقة TAXO» (`/wallet/card`) برمزٍ يعمل.

تُنشأ بمسار اللوحة المبنيّ (`taxo_cards.create_batch`) بأصغر فئةٍ مفعَّلةٍ في السوق، صالحةً ثلاثين يوماً. **لا فئةَ تُخترع**: إن لم
تكن في قاعدة التجربة فئةٌ للأردن قال ذلك ووقف.

    docker exec -i taxo-backend python - < rn/tools/dev_taxo_card.py                        # يطبع الفئاتِ وحدَها
    docker exec -e TAXO_DEV_TAXO_CARD=mint -i taxo-backend python - < rn/tools/dev_taxo_card.py

**الرمزان يُطبعان على الشاشة مرّةً واحدة ولا يُكتبان في ملفّ** — رمزُ تجربةٍ يشحن محفظةَ حساب تجربةٍ على خادمٍ محلّيّ.
**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.**
"""

import asyncio
import os
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, UserRole
from app.models.user import User
from app.services import taxo_cards

ADMIN = "+962790000000"


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_TAXO_CARD", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        rows = [row for row in await taxo_cards.denominations(session, CountryCode.JO) if row.is_active]
        print("فئاتُ الأردن المفعَّلة:", sorted(str(row.amount) for row in rows))
        if want != "mint":
            await session.rollback()
            return
        if not rows:
            raise SystemExit("لا فئةَ مفعَّلةً للأردن في قاعدة التجربة — لا تُخترع فئة")
        actor = await session.scalar(select(User).where(User.phone == ADMIN, User.role == UserRole.ADMIN))
        if actor is None:
            raise SystemExit("مشرفُ التطوير غيرُ موجود")
        smallest = min(rows, key=lambda row: row.amount)
        now = datetime.now(UTC)
        batch, codes = await taxo_cards.create_batch(
            session,
            actor=actor,
            country=CountryCode.JO,
            denomination_id=smallest.id,
            quantity=2,
            shop_id=None,
            valid_from=now - timedelta(minutes=1),
            expires_at=now + timedelta(days=30),
        )
        await session.commit()
        print("دفعةُ تجربة رقم", batch.number, "— الفئة", smallest.amount)
        for serial, code in codes:
            print(" ", serial, code)


asyncio.run(main())
