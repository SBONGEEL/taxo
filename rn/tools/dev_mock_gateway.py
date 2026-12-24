"""طريقتا دفعٍ **للتجربة** في الأردن — على **قاعدة التجربة وحدَها** — لتُجرَّب شاشةُ «شحن الرصيد» (`/wallet/pay`) كاملةً:

- **وسيطٌ وهميّ** (`payment_gateways/mock.py` — صفحةٌ في خادم التجربة بزرَّي «نجح الدفع» و«فشل الدفع»، **ممنوعٌ في الإنتاج**): يشغّل مسارَ
  الوسيط الآليّ إلى «نتيجة الدفع» بلا مالٍ ولا شبكةٍ ولا حساب.
- **تحويلٌ يدويّ** باسمٍ ورقمٍ وهميَّين: يشغّل «إلى أين تدفع» والنسخَ ورقمَ التحويل و**رفعَ الإيصال** و«أرسل للمراجعة».

    docker exec -e TAXO_DEV_MOCK_GATEWAY=add    -i taxo-backend python - < rn/tools/dev_mock_gateway.py
    docker exec -e TAXO_DEV_MOCK_GATEWAY=remove -i taxo-backend python - < rn/tools/dev_mock_gateway.py
    docker exec                                 -i taxo-backend python - < rn/tools/dev_mock_gateway.py     # يقرأ ولا يكتب

**ويرفض العملَ إن لم تكن القاعدةُ قاعدةَ التجربة المحلّيّة**، ويرفض أن يكتب فوق عقدٍ ليس وهميّاً. `remove` **يُطفئ** الصفَّين والعقدَ ولا يحذف
(طلباتُ الدفع تشير إليهما). وبلا المتغيّر يطبع الحالَ وآخرَ دفعةٍ وهميّةٍ معلّقة — **وتُحسم من الحاسوب**:

    curl -s -o /dev/null -w "%{http_code}\n" -X POST http://127.0.0.1:8001/api/v1/payment-requests/mock/<المرجع>/paid      # أو failed
"""

import asyncio
import os
import uuid
from decimal import Decimal

from sqlalchemy import func, select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models.enums import CountryCode, PaymentProviderKind, ProviderKey
from app.models.payment_request import PaymentRequest, PayMethod
from app.models.user import User
from app.services.providers import credentials as credentials_service
from app.services.providers.registry import get_spec

INTEGRATION = "nowpay"
GATEWAY_CODE = "rn_dev_mock"
TRANSFER_CODE = "rn_dev_transfer"


async def main() -> None:
    url = str(settings.database_url)
    if "@db:" not in url and "@db/" not in url:
        raise SystemExit("ليست قاعدةَ التجربة المحلّيّة — لا يُكتب شيء")
    if settings.is_production:
        raise SystemExit("بيئةُ إنتاج — لا يُكتب شيء")
    want = os.environ.get("TAXO_DEV_MOCK_GATEWAY", "")
    async with SessionLocal() as session:
        if (await session.scalar(select(func.count()).select_from(User))) > 100:
            raise SystemExit("عددُ المستخدمين لا يشبه قاعدةَ التجربة — لا يُكتب شيء")
        rows = (await session.scalars(select(PayMethod).where(PayMethod.code.in_((GATEWAY_CODE, TRANSFER_CODE))))).all()
        by_code = {row.code: row for row in rows}
        contract = await credentials_service.get_values(session, ProviderKey.NOWPAY, CountryCode.JO)
        print("قبل:", {code: row.enabled for code, row in by_code.items()}, "العقد:", "لا يوجد" if contract is None else ("وهميّ" if credentials_service.is_mock(contract) else "حقيقيّ"))

        if want == "add":
            if contract is not None and not credentials_service.is_mock(contract):
                raise SystemExit("في قاعدة التجربة عقدٌ ليس وهميّاً لهذا الوسيط — لا يُكتب فوقه")
            spec = get_spec(ProviderKey.NOWPAY)
            # قيمٌ عشوائيّةٌ للحقول المطلوبة — لا تُستعمل: الوسيطُ الوهميُّ يُبنى قبل أن تُقرأ
            values = {field.key: uuid.uuid4().hex for field in spec.fields if field.required and field.kind != "toggle"}
            values["use_mock"] = True
            await credentials_service.upsert(session, provider_key=ProviderKey.NOWPAY, country_code=CountryCode.JO, values=values, is_active=True)
            if GATEWAY_CODE in by_code:
                by_code[GATEWAY_CODE].enabled = True
            else:
                session.add(
                    PayMethod(
                        country_code=CountryCode.JO, kind=PaymentProviderKind.BANK_TRANSFER, code=GATEWAY_CODE,
                        name="وسيطُ تجربة (وهميّ)", integration=INTEGRATION, enabled=True, for_topup=True, for_subscription=True,
                        fee_bearer="taxo", sort_order=90,
                    )
                )
            if TRANSFER_CODE in by_code:
                by_code[TRANSFER_CODE].enabled = True
            else:
                session.add(
                    PayMethod(
                        country_code=CountryCode.JO, kind=PaymentProviderKind.BANK_TRANSFER, code=TRANSFER_CODE,
                        name="تحويلٌ بنكيّ (تجربة)", integration=None, enabled=True, for_topup=True, for_subscription=True,
                        account_holder="حسابُ تجربةٍ وهميّ", account_number="JO00TEST0000000000000000000000", bank_name="بنكُ التجربة",
                        instructions="طريقةُ تجربةٍ على خادم التجربة — لا تحوّل مالاً حقيقيّاً.",
                        min_amount=Decimal("1.000"), max_amount=Decimal("50.000"), fee_bearer="taxo", sort_order=91,
                    )
                )
        elif want == "remove":
            for row in rows:
                row.enabled = False
            if contract is not None and credentials_service.is_mock(contract):
                await credentials_service.upsert(session, provider_key=ProviderKey.NOWPAY, country_code=CountryCode.JO, values={}, is_active=False)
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
        rows = (await session.scalars(select(PayMethod).where(PayMethod.code.in_((GATEWAY_CODE, TRANSFER_CODE))))).all()
        print("بعد:", {row.code: row.enabled for row in rows})


asyncio.run(main())
