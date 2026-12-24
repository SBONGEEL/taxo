"""بطاقتان محفوظتان **وهميّتان** لكابتنَي التطوير — على **قاعدة التجربة وحدَها** — لتُجرَّب شاشةُ «البطاقات المحفوظة»
(«اجعلها افتراضية» و«حذف»). لا بطاقةَ حقيقيّة هنا: رمزُ المزوّد سلسلةٌ عشوائيّةٌ لا تدفع شيئاً، والأرقامُ الأربعة مختلَقة.

    docker exec -e TAXO_DEV_CARDS=add    -i taxo-backend python - < rn/tools/dev_saved_cards.py
    docker exec -e TAXO_DEV_CARDS=remove -i taxo-backend python - < rn/tools/dev_saved_cards.py

**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.** وبلا المتغيّر يطبع العددَ ولا يكتب. و`remove` يحذف ما وُسم بوسم هذه الأداة وحدَه.
"""

import asyncio
import os
import uuid

from sqlalchemy import delete, func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.payment import SavedCard
from app.models.user import User

PHONES = ("+962790000011", "+962790000012")
MARK = "rn-dev-card-"
CARDS = (("Visa", "4242", 12, 2029, True), ("Mastercard", "5100", 3, 2028, False))


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_CARDS", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        users = (await session.scalars(select(User).where(User.phone.in_(PHONES)))).all()
        ids = [user.id for user in users]
        mine = SavedCard.user_id.in_(ids) & SavedCard.provider_token.like(f"{MARK}%")
        print("قبل:", await session.scalar(select(func.count()).select_from(SavedCard).where(mine)))
        if want == "remove":
            await session.execute(delete(SavedCard).where(mine))
        elif want == "add":
            for user in users:
                if await session.scalar(select(func.count()).select_from(SavedCard).where(SavedCard.user_id == user.id)):
                    continue
                for brand, last4, month, year, default in CARDS:
                    session.add(
                        SavedCard(
                            user_id=user.id,
                            provider_token=f"{MARK}{uuid.uuid4().hex}",
                            brand=brand,
                            last4=last4,
                            expiry_month=month,
                            expiry_year=year,
                            is_default=default,
                        )
                    )
        else:
            await session.rollback()
            return
        await session.commit()
        print("بعد:", await session.scalar(select(func.count()).select_from(SavedCard).where(mine)))


asyncio.run(main())
