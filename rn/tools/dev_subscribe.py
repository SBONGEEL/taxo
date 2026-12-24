"""اشتراكٌ لكباتن التطوير على **قاعدة التجربة وحدَها** — بمسار اللوحة المبنيّ نفسِه (`subscriptions.record_manual`، نقداً).

لمَ: الكابتنُ بلا اشتراكٍ سارٍ لا يُعرض على خريطة الراكب ولا يُسند إليه طلب (`dispatch`)، وقاعدةُ التجربة بعد مطابقة
إعدادات الإنتاج (٢٤/١٢) لا اشتراكَ فيها. **لا إدراجَ يدويّاً في الجدول** — الصفُّ يُكتب كما تكتبه اللوحة.

يُشغَّل داخل حاوية خلفيّة التجربة:

    docker exec -i taxo-backend python - < rn/tools/dev_subscribe.py

**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة** (اسمُ المضيف `db` وعددُ المستخدمين دون المئة).
"""

import asyncio

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.driver import Driver
from app.models.enums import PaymentMethod, UserRole
from app.models.user import User
from app.services import subscriptions
from app.services.subscriptions import SubscriptionPlan

PHONES = ("+962790000011", "+962790000012")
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
        for phone in PHONES:
            user = await session.scalar(select(User).where(User.phone == phone))
            driver = await session.scalar(select(Driver).where(Driver.user_id == user.id)) if user else None
            if driver is None:
                print(f"…{phone[-2:]}: لا ملفَّ كابتن")
                continue
            if await subscriptions.current_subscription(session, driver.id) is not None:
                print(f"…{phone[-2:]}: مشتركٌ أصلاً")
                continue
            plan = await session.scalar(
                select(SubscriptionPlan)
                .where(SubscriptionPlan.country_code == user.country_code, SubscriptionPlan.is_active.is_(True))
                .order_by(SubscriptionPlan.price.desc())
                .limit(1)
            )
            if plan is None:
                print(f"…{phone[-2:]}: لا خطّةَ فعّالةً لدولته")
                continue
            row = await subscriptions.record_manual(
                session,
                driver=driver,
                user=user,
                plan_id=plan.id,
                method=PaymentMethod.CASH,
                amount_paid=plan.price,
                reference="dev-stack",
                actor=actor,
            )
            await session.commit()
            print(f"…{phone[-2:]}: اشتراكٌ حتى {row.expires_at:%Y-%m-%d} ({plan.duration_type})")


asyncio.run(main())
