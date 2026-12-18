"""نظامُ الدفع الجديد للراكب والكبتن — الطرقُ والطلباتُ والـwebhook الموحّد (SPEC §٧٣-هـ المرحلة ١).

**مطفأً في سوق السائل لا يُفتح طلبٌ ولا تُعرض طريقة** (`payment_requests_enabled`) — والأردنُ وليبيا مطفآن، فلا يتغيّر عليهما شيء.
"""

from __future__ import annotations

import hashlib
import logging
import uuid
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Annotated

import html

import anyio
from fastapi import APIRouter, BackgroundTasks, File, Form, Query, Request, UploadFile, status
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse, Response

from app.core import storage
from app.core.config import settings
from app.core.currency import currency_for_country
from app.core.deps import ClientIP, CurrentUser, DbSession, RedisDep
from app.core.exceptions import NotFound
from app.core.i18n import translate
from app.models.enums import (
    FeatureKey,
    PaymentProviderKind,
    PaymentRequestPurpose,
    PaymentRequestStatus,
    UserRole,
    WalletOwnerType,
)
from app.models.payment_request import PayMethod, PaymentRequest
from app.schemas.payment_request import (
    MyPaymentRequestOut,
    PaymentCancelIn,
    PaymentCheckoutIn,
    PaymentCheckoutOut,
    PaymentMethodOut,
    PaymentMethodsOut,
)
from app.services import (
    cancellation,
    cliq_pay,
    gateway_health,
    payment_breaker,
    payment_gateways,
    payment_requests,
    settings_service,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payment-requests", tags=["payment-requests"])


def method_out(
    provider: PayMethod,
    *,
    test_mode: bool = False,
    shares_payer: bool = False,
    down: bool = False,
    gateway: object | None = None,
) -> PaymentMethodOut:
    # **ما يُقال للكبتن قبل أن يدفع بالبطاقة** (NOWPayments) — عملةُ الخصم وسعرُها واسمُ الشريك ورسمُه؛ ولغيره لا شيء
    # **العملاتُ الرقميّة ليست بطاقة** (MoonPay Commerce) — فلا تُعرض بحقول البطاقة: تطبيقٌ قديمٌ يقرأ «charge_currency» زرَّ بطاقةٍ
    # مصرفيّة، فيُكتب لها `crypto` وسعرُها في حقلها
    crypto = bool(getattr(gateway, "crypto", False))
    rate = None if crypto else getattr(gateway, "usd_per_jod", None)
    # **عملةُ خصم البطاقة** — Whop يصرّح بها (الدينارُ حيث يقبله، بلا سعر صرف)؛ وNOWPayments بالدولار بسعره كما كان
    card = None if crypto else (getattr(gateway, "card_currency", None) or ("USD" if rate is not None else None))
    return PaymentMethodOut(
        charge_currency=card,
        charge_rate=rate,
        fixed_amounts=list(getattr(gateway, "fixed_amounts", ())) if card else [],
        partner=getattr(gateway, "partner_name", None) if card or crypto else None,
        partner_fee=getattr(gateway, "partner_fee", None) if card or crypto else None,
        crypto=crypto,
        crypto_rate=getattr(gateway, "usd_per_jod", None) if crypto else None,
        packages=list(getattr(gateway, "packages", ())) if crypto and provider.code == "moonpay_rider" else [],
        partner_kyc=getattr(gateway, "partner_kyc", None) if card else None,
        settles_digital=getattr(gateway, "settles_digital", None) if card else None,
        code=provider.code,
        account_holder_latin=provider.account_holder_latin,
        min_amount=provider.min_amount,
        max_amount=provider.max_amount,
        down=down,
        test_mode=test_mode,
        shares_payer=shares_payer,
        fee_payer=provider.fee_bearer if provider.integration is not None else None,
        gateway_name=payment_gateways.DISPLAY_NAMES.get(provider.integration) if provider.integration else None,
        id=provider.id,
        kind=provider.kind,
        # **الاسمُ بلغة الطلب** (§٧٦-ع/٢) — من قاموس الخلفية؛ واسمٌ كتبه المشرفُ ولا فرنسيّةَ له يبقى كما كُتب
        name=translate(provider.name),
        account_holder=provider.account_holder,
        account_number=provider.account_number,
        bank_name=provider.bank_name,
        instructions=provider.instructions,
        has_qr=provider.qr_image_path is not None,
        requires_receipt=payment_requests.requires_receipt(provider),
        gateway=provider.integration is not None,
    )


def _said(text: str | None) -> str | None:
    """**سببٌ بلغة الطلب** — ما كتبه النظامُ مفتاحٌ في القاموس فيُترجم؛ **وما كتبه موظّفٌ يبقى بحرفه**."""
    return translate(text) if text else text


def mine_out(request: PaymentRequest) -> MyPaymentRequestOut:
    integration = request.provider.integration
    return MyPaymentRequestOut(
        id=request.id,
        gateway=integration is not None,
        gateway_name=payment_gateways.DISPLAY_NAMES.get(integration) if integration else None,
        provider_id=request.provider_id,
        plan_id=request.plan_id,
        provider_name=translate(request.provider.name),
        kind=request.kind,
        purpose=request.purpose,
        amount=request.amount,
        credited_amount=request.credited_amount,
        currency=request.currency,
        status=request.status,
        reference=request.reference,
        rejection_reason=_said(request.rejection_reason),
        cancel_reason=_said(request.cancel_reason),
        refund_reason=_said(request.refund_reason),
        outcome_note=_said(request.outcome_note),
        created_at=request.created_at,
        phase=payment_requests.phase_of(request),
        public_ref=payment_requests.public_ref(request.id),
        transfer_date=request.transfer_date,
    )


def checkout_out(request: PaymentRequest, url: str) -> PaymentCheckoutOut:
    """**بانٍ واحدٌ لصفحة الوسيط** — فتحُها (`/checkout`) واستئنافُها (`/resume`) يعيدان الشكلَ نفسَه بحقوله كلِّها (الشكلُ الثامن)."""
    fee = request.fee_amount if request.fee_payer == "user" and request.fee_amount else None
    return PaymentCheckoutOut(
        request=mine_out(request),
        checkout_url=url,
        currency=request.currency,
        fee_amount=fee,
        total_amount=(request.amount + fee) if fee is not None else None,
    )


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 16), b""):
            digest.update(chunk)
    return digest.hexdigest()


@router.get("/methods", response_model=PaymentMethodsOut)
async def list_methods(
    user: CurrentUser,
    session: DbSession,
    purpose: PaymentRequestPurpose = Query(default=PaymentRequestPurpose.WALLET_TOPUP),
) -> PaymentMethodsOut:
    """**طرقُ الدفع المفعَّلة في سوقي لهذا الغرض** — بما يلزم لأدفع: إلى أين، وما يُطلب مني.

    **ونظامُ الدفع العامُّ مطفأً في السوق** (الأردن): تُعرض طرقُ الوسيط ذي المفتاح الخاصّ وحدَها إن اشتعل مفتاحُها — **ولا شيءَ غيرُها**،
    فكليك والطرقُ القائمةُ لا تتغيّر. وإن لم يشتعل شيءٌ رُدّ كما كان."""
    general = await payment_requests.is_enabled(session, user.country_code)
    providers = await payment_requests.providers_for(session, user.country_code, purpose)
    # **المفتاحُ بالطريقة** (Whop: صفٌّ للكبتن وصفٌّ للراكب، لكلٍّ مفتاحُه) — ووسيطُ المفتاح الواحد كما كان
    own = {
        provider.id
        for provider in providers
        if provider.integration in payment_gateways.OWN_SWITCH
        and await payment_requests.own_switch_on(session, user.country_code, provider.integration, provider.code, purpose)
    }
    # **كليك الأردن بمفتاحه هو** (أمرُ المالك ١٨/١٢) — يُعرض ما دام صفُّه مشتعلاً مكتملاً، أيّاً كان مفتاحُ النظام العامّ
    cliq_ids = {
        provider.id for provider in providers if cliq_pay.is_cliq(provider) and cliq_pay.is_configured(provider)
    }
    if not general and not own and not cliq_ids:
        await payment_requests.require_enabled(session, user.country_code)
    shown: list[PaymentMethodOut] = []
    is_driver = user.has_role(UserRole.DRIVER)
    # **بطاقاتُ TAXO بمفتاحها** (`taxo_cards_enabled`) — مطفأً لا تُعرض طريقتُها في ورقة الشحن
    cards_on = await settings_service.is_feature_enabled(session, user.country_code, FeatureKey.TAXO_CARDS)
    for provider in providers:
        if provider.kind is PaymentProviderKind.PURCHASE_CODE and not cards_on:
            continue
        if provider.integration in payment_gateways.OWN_SWITCH:
            if provider.id not in own:
                continue
        elif cliq_pay.is_cliq(provider):
            if provider.id not in cliq_ids:
                continue
        elif not general:
            continue
        audience = payment_gateways.audience_of(provider.integration, provider.code, purpose)
        if (audience == "driver" and not is_driver) or (audience == "rider" and is_driver):
            continue
        if provider.integration is None:
            shown.append(method_out(provider))
            continue
        # **الوسيطُ بوضع عقده** (§٧٤-ط/٥): وضعُ التجربة لحساب التجربة وحدَه، والحيُّ لغيره — **وما لا يُفتح لا يُعرض**؛
        # وعقدٌ غائبٌ يُسقط الطريقةَ من القائمة كما يُسقطها الدفعُ نفسُه
        try:
            gateway = await payment_gateways.gateway_for(session, provider.integration, user.country_code)
        except payment_gateways.GatewayUnavailable:
            continue
        if not payment_gateways.allowed_for(gateway, user.phone):
            continue
        test_mode = bool(getattr(gateway, "test_mode", False))
        if test_mode != bool(user.is_test):
            continue
        # **ما يُرسله `gateway_customers.customer_for` بعينه**: مفتاحُ العقد ووسيطٌ يُنشئ عملاء — فلا يَعِد السطرُ بما لا يقع
        shares_payer = bool(getattr(gateway, "send_customer", False)) and hasattr(gateway, "create_customer")
        # **SofizPay بديلاً** (§٨٥/٢): بوضع «حين يتوقّف Chargily» لا يُعرض وChargily قائم — فلا يتردّد الدافعُ بين بابين لشيءٍ واحد
        if getattr(gateway, "fallback_only", False) and not await gateway_health.is_down("chargily", user.country_code):
            continue
        down = await gateway_health.is_down(provider.integration, user.country_code)
        shown.append(
            method_out(provider, test_mode=test_mode, shares_payer=shares_payer, down=down, gateway=gateway)
        )
    if not general and not shown and not cliq_ids:
        # **مفتاحُ البطاقة مشتعلٌ ولا عقدَ بعد** — كما كان: النظامُ مطفأٌ في السوق، ولا طريقةَ تُعرض
        await payment_requests.require_enabled(session, user.country_code)
    return PaymentMethodsOut(
        currency=currency_for_country(user.country_code),
        # **كلُّ مفعَّلٍ يُعرض** — اليدويُّ يُراجَع، والوسيطُ الآليُّ يُدفع في صفحته (المرحلة ٣)، وبطاقاتُ TAXO تُدخل برمزها
        methods=shown,
        topup_choices=await payment_requests.topup_choices(session, user.country_code),
        paused=await payment_breaker.paused_names(session, user.country_code, purpose),
    )


@router.get("/methods/{provider_id}/qr")
async def method_qr(provider_id: uuid.UUID, user: CurrentUser, session: DbSession) -> FileResponse:
    """**صورةُ رمز QR للطريقة** — لمن في سوقها وهي مفعَّلة؛ وما عداه ٤٠٤."""
    await payment_requests.require_enabled(session, user.country_code)
    provider = await payment_requests.available_provider(session, provider_id, user.country_code)
    if provider.qr_image_path is None:
        raise NotFound("لا رمزَ لهذه الطريقة")
    return FileResponse(
        storage.resolve(provider.qr_image_path),
        media_type=provider.qr_content_type or "image/png",
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.post("", response_model=MyPaymentRequestOut, status_code=status.HTTP_201_CREATED)
async def create_request(
    user: CurrentUser,
    session: DbSession,
    provider_id: Annotated[uuid.UUID, Form()],
    purpose: Annotated[PaymentRequestPurpose, Form()],
    amount: Annotated[Decimal, Form(gt=0, max_digits=12, decimal_places=3)],
    reference: Annotated[str | None, Form(max_length=120)] = None,
    plan_id: Annotated[uuid.UUID | None, Form()] = None,
    wallet: Annotated[WalletOwnerType | None, Form()] = None,
    receipt: Annotated[UploadFile | None, File(description="صورةُ الإيصال أو PDF")] = None,
    transfer_date: Annotated[date | None, Form()] = None,
    client_id: Annotated[uuid.UUID | None, Form(description="معرّفُ الطلب من التطبيق — منه مرجعُ TAXO قبل التحويل")] = None,
    package_plan_id: Annotated[uuid.UUID | None, Form(description="باقةُ كيلومتراتٍ تُشترى بهذا الشحن عند الاعتماد (كليك)")] = None,
) -> MyPaymentRequestOut:
    """**طلبٌ بعد الدفع** — معلَّقٌ حتى يعتمده موظّفٌ ماليّ؛ **والإيصالُ إجباريٌّ في التحويلات** (§٧٣-هـ/٢).

    **والملفُّ يُحفظ قبل الصفّ ويُحذف إن لم يُكتب** — كرفع الوثائق: ملفٌّ يتيمٌ نفايةٌ تُنظَّف، وصفٌّ يعد بملفٍّ غائبٍ عطلٌ يراه موظّف.
    """
    # **المعرّفُ من التطبيق** (SPEC §٨٢-ب/٣) — منه مرجعُ TAXO الذي يكتبه الدافعُ في ملاحظة BaridiMob قبل أن يحوّل؛ **وإرسالُه
    # مرّتين طلبٌ واحد**: الثاني يعيد الأوّلَ لصاحبه، ولغيره ٤٠٩ لا يقول شيئاً
    if client_id is not None:
        existing = await session.get(PaymentRequest, client_id)
        if existing is not None:
            if existing.user_id != user.id:
                raise payment_requests.PaymentAlreadySubmitted()
            return mine_out(existing)
    request_id = client_id or uuid.uuid4()
    stored = None
    digest = None
    if receipt is not None:
        stored = await storage.save(receipt, folder=str(request_id))
        digest = await anyio.to_thread.run_sync(_sha256, storage.resolve(stored.relative_path))
    try:
        request = await payment_requests.create(
            session,
            request_id=request_id,
            owner=user,
            provider_id=provider_id,
            purpose=purpose,
            amount=amount,
            reference=reference,
            plan_id=plan_id,
            receipt_path=stored.relative_path if stored else None,
            receipt_content_type=stored.content_type if stored else None,
            receipt_sha256=digest,
            declared=wallet,
            transfer_date=transfer_date,
            package_plan_id=package_plan_id,
        )
        await session.commit()
    except BaseException:
        await session.rollback()
        if stored is not None:
            await storage.delete(stored.relative_path)
        raise
    await session.refresh(request, attribute_names=["provider"])
    return mine_out(request)


@router.get("/me", response_model=list[MyPaymentRequestOut])
async def list_mine(
    user: CurrentUser,
    session: DbSession,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[MyPaymentRequestOut]:
    rows = await payment_requests.list_for_owner(session, user.id, limit=limit, offset=offset)
    return [mine_out(row) for row in rows]


@router.post("/{request_id}/cancel", response_model=MyPaymentRequestOut)
async def cancel_mine(
    request_id: uuid.UUID, payload: PaymentCancelIn, user: CurrentUser, session: DbSession
) -> MyPaymentRequestOut:
    """**يلغي صاحبُ الطلب طلبَه المعلَّق** — وطلبُ غيره ٤٠٤ لا ٤٠٣."""
    request = await payment_requests.get_request(session, request_id, for_update=True)
    if request.user_id != user.id:
        raise NotFound("طلبُ الدفع غيرُ موجود")
    request = await payment_requests.cancel(
        session, request=request, actor=user, reason=payload.reason, by_owner=True
    )
    await session.commit()
    return mine_out(request)


@router.post("/checkout", response_model=PaymentCheckoutOut, status_code=status.HTTP_201_CREATED)
async def open_checkout(
    payload: PaymentCheckoutIn, user: CurrentUser, session: DbSession, ip: ClientIP
) -> PaymentCheckoutOut:
    """**صفحةُ دفعٍ عند وسيطٍ آليّ** (المرحلة ٣) — يفتحها التطبيقُ ثمّ يعود إلى صفحة العودة ويسأل عن الحال (`/refresh`).

    **والتطبيقُ الذي فتحها يُعرف من المحفظة المعلَنة** — الاشتراكُ والمحفظةُ الكبتنُ يعودان إلى تطبيق الكبتن، وما عداهما إلى الراكب.
    """
    opened_from = (
        "driver"
        if payload.purpose is PaymentRequestPurpose.SUBSCRIPTION or payload.wallet is WalletOwnerType.DRIVER
        else "rider"
    )
    # **Digistore24 للأردنّ وحدَه** (أمرُ المالك ٢٠٢٦-١١-٢٤) — أوّلَ الباب، فيُقال لحسابِ ليبيا أو الجزائر سببُه لا «مفتاحٌ مطفأ»
    await payment_requests.require_market_of(session, payload.provider_id, user.country_code)
    # **نسخةُ Play لا تفتح ما مفتاحُه مطفأٌ لها** (Digistore24، أمرُ المالك ٢٠٢٦-١١-٢٣)
    await payment_requests.require_channel(session, user.country_code, payload.provider_id, payload.channel)
    # **نقرتان سريعتان صفحةٌ واحدة** (SPEC §٨٢-أ/٤)
    request, url = await payment_requests.open_checkout_once(
        session,
        owner=user,
        provider_id=payload.provider_id,
        purpose=payload.purpose,
        amount=payload.amount,
        plan_id=payload.plan_id,
        declared=payload.wallet,
        opened_from=opened_from,
        # **عنوانُ الدافع** — يشترطه NOWPayments لدفع البطاقة؛ وما عداه لا يقرؤه
        client_ip=ip if ip and ip != "unknown" else None,
    )
    await session.commit()
    await session.refresh(request, attribute_names=["provider"])
    return checkout_out(request, url)


@router.post("/{request_id}/resume", response_model=PaymentCheckoutOut)
async def resume_mine(request_id: uuid.UUID, user: CurrentUser, session: DbSession) -> PaymentCheckoutOut:
    """**«أكمل الدفع»** (§٧٦-ع/٢) — صفحةُ الوسيط نفسُها لطلبي المعلَّق؛ وطلبُ غيري ٤٠٤. **لا يكتب شيئاً.**"""
    request, url = await payment_requests.resume_checkout(session, owner=user, request_id=request_id)
    return checkout_out(request, url)


@router.post("/{request_id}/receipt-link")
async def receipt_link(request_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> dict:
    """**رابطُ إيصال PDF لدفعتي المعتمدة** (SPEC §٨٨/٢) — خمسُ دقائقَ ومرّةً واحدة، ويُفتح في المتصفّح؛ وطلبُ غيري ٤٠٤."""
    from app.services import receipts

    row = await payment_requests.get_request(session, request_id)
    if row.user_id != user.id:
        raise NotFound("طلبُ الدفع غيرُ موجود")
    token = await receipts.issue_token(redis, owner=user, request=row)
    return {
        "url": f"{settings.public_api_base_url}{settings.api_v1_prefix}/payment-requests/receipt/{token}",
        "expires_in": receipts.TOKEN_TTL_SECONDS,
    }


@router.get("/receipt/{token}")
async def receipt_pdf(token: str, session: DbSession, redis: RedisDep) -> Response:
    """**الإيصالُ نفسُه** — الرمزُ هو الصلاحية (يُحذف عند أوّل استعمال)، والطلبُ لصاحب الرمز وحدَه."""
    from app.models.subscription import SubscriptionPlan
    from app.models.user import User
    from app.services import receipts, stats

    taken = await receipts.take_token(redis, token)
    if taken is None:
        raise NotFound("انتهت صلاحية الرابط أو استُعمل")
    owner_id, request_id = taken
    row = await payment_requests.get_request(session, uuid.UUID(request_id))
    owner = await session.get(User, uuid.UUID(owner_id))
    if owner is None or row.user_id != owner.id:
        raise NotFound("طلبُ الدفع غيرُ موجود")
    receipts.require_receiptable(row)
    plan = await session.get(SubscriptionPlan, row.plan_id) if row.plan_id else None
    zone = await stats._zone(session, row.country_code)
    pdf = await anyio.to_thread.run_sync(
        lambda: receipts.render(
            row, owner=owner, plan_name=plan.name if plan else None, zone=zone, ref=payment_requests.public_ref(row.id)
        )
    )
    name = f"taxo-receipt-{payment_requests.public_ref(row.id)}.pdf"
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "private, no-store"},
    )


@router.post("/{request_id}/refresh", response_model=MyPaymentRequestOut)
async def refresh_mine(request_id: uuid.UUID, user: CurrentUser, session: DbSession, redis: RedisDep) -> MyPaymentRequestOut:
    """**يسأل الوسيطَ عن طلبي المعلَّق** — صفحةُ العودة تناديه؛ وطلبُ غيري ٤٠٤ لا ٤٠٣."""
    row = await payment_requests.get_request(session, request_id)
    if row.user_id != user.id:
        raise NotFound("طلبُ الدفع غيرُ موجود")
    before = row.status
    row = await payment_requests.refresh(session, request_id=request_id)
    await session.commit()
    if row.status is not before:
        await cancellation.announce_settled_for_debtor(session, redis, user=user)
    await session.refresh(row, attribute_names=["provider"])
    return mine_out(row)


@router.post("/webhook/{integration}", response_model=None)
async def gateway_webhook(
    integration: str, request: Request, session: DbSession, redis: RedisDep, background: BackgroundTasks
) -> dict[str, object] | Response:
    """**الـwebhook الموحّد للوسطاء الآليّين** (§٧٣-هـ/١٠) — **الحمولةُ إشارةُ استيقاظٍ لا مصدرُ حقيقة** (قاعدةُ `card_gateway`).

    التوقيعُ يُتحقَّق حيث يوثّقه الوسيط، **على كلِّ عقدٍ مفعَّلٍ له** (الإشعارُ لا يقول سوقَه)؛ ثمّ **يُسأل الوسيطُ مباشرةً** عن كلِّ معرّف
    (`refresh`) — قبل القفل — ويُطبَّق جوابُه. **ومعرّفٌ لا طلبَ له يُسجَّل ولا يُرفض بغير ٢٠٠**: الوسيطُ يعيد ما لم يرَ له ٢٠٠.

    **وإشعارُ الاستيقاظ (SofizPay) يُجاب بـ٢٠٠ فوراً ويُحسم بعد الجواب** (أمرُ المالك ٢٠٢٦-١١-٠٦): سؤالُ الوسيط نداءُ شبكةٍ قد يطول،
    **وقِيس أن SofizPay قطع الاتصالَ قبل جوابنا** (سجلُّ النفق ٢٠٢٦-١٠-٣٠: «context canceled» مرّتين) — فالتوقيعُ يُتحقَّق قبل الجواب
    (إشعارٌ مزوَّرٌ يُرفض بـ٤٠١ كما كان)، والحسمُ في مهمّةٍ خلفيّةٍ بجلستها. **ومراقبةُ الـ٢٠ ثانية (`watch_sofizpay`) باقيةٌ احتياطاً**
    تحسم ما فات المهمّةَ لأيِّ سبب. **وإشعارٌ يشهد (Chargily) يبقى متزامناً**: جوابُه يحمل `applied` وهو ما يقيِّد «دُفع».
    """
    gateways = await payment_gateways.webhook_gateways(session, integration)
    if not gateways:
        raise NotFound("لا وسيطَ مفعَّلٌ بهذا الاسم")
    body = await request.body()
    headers = {k.lower(): v for k, v in request.headers.items()}
    ids: list[str] | None = None
    signed = False
    verified = None
    for gateway in gateways:
        try:
            ids = gateway.webhook_ids(headers, body)
            verified = gateway
            # **«موقَّعٌ» لمن يُقيَّد بإشعاره** (Chargily) — وSofizPay يُتحقَّق من توقيعه (§٨٧/٥) **ويوقظ ولا يشهد**: الفحصُ المباشرُ يحسم
            signed = bool(getattr(gateway, "confirms_by_webhook", False))
            break
        except payment_gateways.WebhookSignatureInvalid:
            continue
    if ids is None:
        # **MoonPay Commerce: إشعارٌ بتوقيعٍ لا يطابق يُطفئ الطريقةَ آليّاً ويُشعر المالك** (أمرُ المالك ٢٠٢٦-١١-١٤: «a webhook fails
        # verification ⇐ turn the switch OFF») — وحاملُ ترويسة التوقيع وحدَه، فطرقُ بابٍ بلا توقيعٍ لا يُطفئ شيئاً
        if integration == "moonpay" and headers.get("x-signature"):
            from app.services import moonpay_guard

            await moonpay_guard.trip(session, cause=moonpay_guard.CAUSE_SIGNATURE)
            await session.commit()
        raise payment_gateways.WebhookSignatureInvalid()
    if not signed:
        background.add_task(_settle_webhook_in_background, integration, list(ids))
        return {"ok": True, "queued": len(ids)}
    if integration == "freemius":
        # **Freemius لا يحمل مرجعَنا** — تُربط كلُّ دفعةٍ بطلبها أوّلاً (بريدُ الدافع ومبلغُ خطّته، `freemius_link.bind`)، وما لا طلبَ له
        # يُسجَّل ويُجاب بنجاح (لا يُعاد إشعارٌ لن يجد طلباً)
        from app.services import freemius_link

        ids = [eid for eid in ids if await freemius_link.bind(session, verified, eid) is not None]
    applied = await _settle_webhook_ids(session, redis, integration, ids, signed=signed)
    if integration == "digistore24":
        # **Digistore24 يقرأ الجوابَ نصّاً**: `OK` وحدَه نجاح، وما عداه يُعاد (مثالُهم الرسميّ `ipn_receiver.php`)
        return Response(content="OK", media_type="text/plain")
    return {"ok": True, "applied": applied}


async def _settle_webhook_in_background(integration: str, ids: list[str]) -> None:
    """**الحسمُ بعد الجواب** — بجلسةٍ خاصّة، **وفشلُه يُسجَّل ولا يُفقد شيئاً**: المراقبةُ والتسويةُ الدوريّةُ تحسمان ما بقي معلَّقاً."""
    from app.core.db import SessionLocal
    from app.core.redis_client import get_redis_client

    try:
        async with SessionLocal() as session:
            await _settle_webhook_ids(session, get_redis_client(), integration, ids, signed=False)
    except Exception:  # noqa: BLE001 — احتياطُ الـ٢٠ ثانية يحسم
        logger.exception("تعذّر حسمُ إشعار %s بعد الجواب — تحسمه المراقبة", integration)


async def _settle_webhook_ids(session, redis, integration: str, ids: list[str], *, signed: bool) -> int:
    applied = 0
    owners = []
    paid: list[tuple[uuid.UUID, uuid.UUID, uuid.UUID]] = []
    for external_id in ids:
        row = await payment_requests.find_external(session, integration=integration, external_id=external_id)
        if row is None:
            logger.error("إشعارُ وسيط %s لمعرّفٍ لا طلبَ له: %s", integration, external_id)
            continue
        # **من إشعارٍ تحقّق توقيعُه** — وهو وحدَه ما يقيِّد «دُفع» عند Chargily (§٧٤-ط/٥)
        row, settled = await payment_requests.settle_from_gateway(session, request_id=row.id, signed=signed)
        if settled:
            applied += 1
            owners.append(row.user_id)
            if integration in ("digistore24", "freemius") and row.status is PaymentRequestStatus.APPROVED and row.subscription_id is not None:
                paid.append((row.user_id, row.id, row.subscription_id))
    await session.commit()
    for user_id, request_id, subscription_id in paid:
        # **«تم الدفع وتفعيل اشتراكك» بتاريخ انتهائه** (أمرُ المالك ٢٠٢٦-١١-٢٣) — بعد الالتزام، وعطبُه لا يُسقط الحسم
        from app.services import notifications

        await notifications.notify_subscription_paid(
            session, redis, user_id=user_id, request_id=request_id, subscription_id=subscription_id
        )
    for owner_id in owners:
        from app.models.user import User

        owner = await session.get(User, owner_id)
        if owner is not None:
            await cancellation.announce_settled_for_debtor(session, redis, user=owner)
    return applied


# ------------------------------------------------------------------ صفحةُ الوسيط الوهميّ (التطوير والاختبار وحدَهما)


def _require_mock_allowed() -> None:
    if settings.is_production:
        raise NotFound()


@router.get("/mock/{external_id}", response_class=HTMLResponse, include_in_schema=False)
async def mock_page(external_id: str) -> HTMLResponse:
    """**«صفحةُ الدفع» الوهميّة** — زرّان، **وممنوعةٌ في الإنتاج** (`404`)."""
    _require_mock_allowed()
    safe = html.escape(external_id)
    return HTMLResponse(
        "<!doctype html><html lang=ar dir=rtl><meta charset=utf-8><title>وسيطٌ وهميّ</title>"
        f"<body style='font-family:sans-serif;padding:24px'><h1>وسيطٌ وهميّ</h1><p dir=ltr>{safe}</p>"
        f"<form method=post action='{safe}/paid'><button style='padding:12px 24px'>نجح الدفع</button></form><br>"
        f"<form method=post action='{safe}/failed'><button style='padding:12px 24px'>فشل الدفع</button></form></body></html>"
    )


@router.post("/mock/{external_id}/{outcome}", include_in_schema=False)
async def mock_settle(external_id: str, outcome: str) -> RedirectResponse:
    _require_mock_allowed()
    if outcome not in ("paid", "failed"):
        raise NotFound()
    from app.services.payment_gateways import mock

    back = await mock.return_url_of(external_id)
    await mock.settle(external_id, outcome)
    return RedirectResponse(back or "/", status_code=303)
