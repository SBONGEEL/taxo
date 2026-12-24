"""حساباتُ التطوير تعمل من خارج حدود سوقها — على **قاعدة التجربة وحدَها**، بمسار اللوحة المبنيّ (`markets.grant`: قائمةُ السماح).

لمَ: حسابُ راكب التطوير أردنيّ، وهاتفُ التجربة قد يكون خارج الأردن — فيرفض الخادمُ التسعيرَ والطلب («خارج نطاق خدمتنا»)، كما يفعل
الإنتاجُ تماماً. قائمةُ السماح هي بابُ الإنتاج نفسُه لحسابات الفحص (SPEC §٧٤)، فتُستعمل هنا لا تعطيلُ الحدود.

    docker exec -i taxo-backend python - < rn/tools/dev_allow_outside.py

**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة.**
"""

import asyncio

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import UserRole
from app.models.user import User
from app.services import markets

PHONES = ("+962790000011", "+962790000012", "+962790000021", "+962790000022")
ADMIN = "+962790000000"


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        actor = await session.scalar(select(User).where(User.phone == ADMIN, User.role == UserRole.ADMIN))
        if actor is None:
            raise SystemExit("مشرفُ التطوير غيرُ موجود")
        print("الحدودُ مفروضة:", await markets.borders_enforced(session))
        for phone in PHONES:
            user = await session.scalar(select(User).where(User.phone == phone))
            if user is None:
                print(f"…{phone[-2:]}: لا حساب")
                continue
            if await markets.active_allowance(session, user.id) is not None:
                print(f"…{phone[-2:]}: في قائمة السماح أصلاً")
                continue
            await markets.grant(session, user=user, reason="حسابُ تطويرٍ على خادم التجربة", actor=actor)
            await session.commit()
            print(f"…{phone[-2:]}: أُضيف إلى قائمة السماح")


asyncio.run(main())
