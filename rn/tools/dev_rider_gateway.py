"""وسيطٌ وهميٌّ **للراكب** في الأردن — على **قاعدة التجربة وحدَها** — لتُجرَّب «شحن الرصيد» للراكب حتى «نتيجة الدفع».

**ولمَ ليس `dev_mock_gateway.py`**: وسيطُه (`nowpay`) **للكباتن وحدَهم** في الخادم (`DRIVERS_ONLY`) — يُرفض في تطبيق الراكب
«هذه الطريقةُ للكباتن وحدَهم». وطريقةُ الراكب بالبطاقة صفُّها `whop_rider_card` ومفتاحُها `whop_rider_topup_enabled`؛ فهذه الأداة
تضع **عقداً وهميّاً** لوسيطها في قاعدة التجربة وتُشعل مفتاحَها هناك، فيفتح «ادفع» صفحةَ الوسيط الوهميّ نفسَها
(`payment_gateways/mock.py` — **ممنوعٌ في الإنتاج**) بلا مالٍ ولا شبكةٍ ولا حساب.

    docker exec -e TAXO_DEV_RIDER_GATEWAY=add    -i taxo-backend python - < rn/tools/dev_rider_gateway.py
    docker exec -e TAXO_DEV_RIDER_GATEWAY=remove -i taxo-backend python - < rn/tools/dev_rider_gateway.py
    docker exec                                  -i taxo-backend python - < rn/tools/dev_rider_gateway.py     # يقرأ ولا يكتب

**يرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة**، ويرفض أن يكتب فوق عقدٍ ليس وهميّاً. `remove` **يُطفئ** المفتاحَ والعقدَ
ولا يحذف. وبلا المتغيّر يطبع الحالَ وآخرَ الدفعات الوهميّة — **وتُحسم من الحاسوب** كما في `dev_mock_gateway.py`.
"""

import asyncio
import os
import uuid

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, FeatureKey, ProviderKey
from app.models.payment_request import PaymentRequest, PayMethod
from app.models.user import User
from app.services import settings_service
from app.services.providers import credentials as credentials_service
from app.services.providers.registry import get_spec

METHOD_CODE = "whop_rider_card"
FLAG = FeatureKey.WHOP_RIDER_TOPUP_ENABLED


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        raise SystemExit("بيئةُ إنتاج — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_RIDER_GATEWAY", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        row = await session.scalar(select(PayMethod).where(PayMethod.code == METHOD_CODE, PayMethod.country_code == CountryCode.JO))
        if row is None:
            raise SystemExit("صفُّ طريقة الراكب غيرُ موجودٍ في قاعدة التجربة — لا يُكتب شيء")
        contract = await credentials_service.get_values(session, ProviderKey.WHOP, CountryCode.JO)
        flag = await settings_service.is_feature_enabled(session, CountryCode.JO, FLAG)
        print("قبل: الصفّ مفعّل:", row.enabled, "| المفتاح:", flag, "| العقد:", "لا يوجد" if contract is None else ("وهميّ" if credentials_service.is_mock(contract) else "حقيقيّ"))
        print("حدّا الصفّ:", row.min_amount, "—", row.max_amount)

        if want == "add":
            if contract is not None and not credentials_service.is_mock(contract):
                raise SystemExit("في قاعدة التجربة عقدٌ ليس وهميّاً لهذا الوسيط — لا يُكتب فوقه")
            spec = get_spec(ProviderKey.WHOP)
            # قيمٌ عشوائيّةٌ للحقول المطلوبة — لا تُستعمل: الوسيطُ الوهميُّ يُبنى قبل أن تُقرأ
            values = {field.key: uuid.uuid4().hex for field in spec.fields if field.required and field.kind != "toggle"}
            values["use_mock"] = True
            await credentials_service.upsert(session, provider_key=ProviderKey.WHOP, country_code=CountryCode.JO, values=values, is_active=True)
            await settings_service.set_flag(session, country_code=CountryCode.JO, feature_key=FLAG, enabled=True, reason="تجربةُ شحن الراكب على خادم التجربة")
        elif want == "remove":
            await settings_service.set_flag(session, country_code=CountryCode.JO, feature_key=FLAG, enabled=False, reason="انتهت تجربةُ شحن الراكب")
            if contract is not None and credentials_service.is_mock(contract):
                await credentials_service.upsert(session, provider_key=ProviderKey.WHOP, country_code=CountryCode.JO, values={}, is_active=False)
        else:
            pending = (
                await session.scalars(
                    select(PaymentRequest.external_id)
                    .where(PaymentRequest.external_id.like("mock_%"))
                    .order_by(PaymentRequest.created_at.desc())
                    .limit(3)
                )
            ).all()
            print("آخرُ الدفعات الوهميّة (الأحدثُ أوّلاً):", list(pending))
            await session.rollback()
            return
        await session.commit()
        contract = await credentials_service.get_values(session, ProviderKey.WHOP, CountryCode.JO)
        flag = await settings_service.is_feature_enabled(session, CountryCode.JO, FLAG)
        print("بعد: المفتاح:", flag, "| العقد:", "لا يوجد" if contract is None else ("وهميّ" if credentials_service.is_mock(contract) else "حقيقيّ"))


asyncio.run(main())
