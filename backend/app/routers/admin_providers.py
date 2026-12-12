from __future__ import annotations

import uuid

from fastapi import APIRouter, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto import get_cipher
from app.core.deps import ProvidersManager, DbSession, RedisDep
from app.core.exceptions import Conflict, NotFound, PermissionDenied
from app.models.enums import AuditAction, CountryCode, ProviderKey, UserRole
from app.models.provider_credential import ProviderCredential
from app.models.user import User
from app.schemas.provider import (
    ProviderCatalogOut,
    ProviderCredentialOut,
    ProviderCredentialUpsert,
    ProviderFieldOut,
    ProviderSpecOut,
    ProviderTestRequest,
    ProviderTestResult,
    OtpChannelsIn,
    OtpChannelsOut,
    WhatsAppEngineIn,
    WhatsAppEngineQrOut,
    WhatsAppEngineToggleIn,
    WhatsAppSessionOut,
)
from app.services import audit, otp_channels
from app.services import permissions as permissions_service
from app.services.providers import credentials as credentials_service, health
from app.services.whatsapp import WhatsAppError, session as whatsapp_session
from app.services.providers.registry import PROVIDERS, get_spec

# صفحة العقود لـ admin حصراً — support لا يراها إطلاقاً (SPEC القسم 13/8)
router = APIRouter(prefix="/admin/providers", tags=["admin"])


def _to_out(credential: ProviderCredential) -> ProviderCredentialOut:
    spec = get_spec(credential.provider_key)
    values = get_cipher().decrypt(credential.credentials)
    return ProviderCredentialOut(
        id=credential.id,
        provider_key=credential.provider_key,
        country_code=credential.country_code,
        is_active=credential.is_active,
        values=credentials_service.masked_values(spec, values),
        last_tested_at=credential.last_tested_at,
        updated_at=credential.updated_at,
    )


@router.get("", response_model=ProviderCatalogOut)
async def list_providers(_admin: ProvidersManager, session: DbSession) -> ProviderCatalogOut:
    """بطاقات المزودين وحقولها + العقود المحفوظة بقيم مقنّعة."""
    stored = await credentials_service.list_credentials(session)
    return ProviderCatalogOut(
        providers=[
            ProviderSpecOut(
                provider_key=spec.key,
                label=spec.label,
                per_country=spec.per_country,
                feature_key=spec.feature_key,
                fields=[
                    ProviderFieldOut(
                        key=field.key,
                        label=field.label,
                        kind=field.kind,
                        secret=field.secret,
                        required=field.required,
                    )
                    for field in spec.fields
                ],
            )
            for spec in PROVIDERS.values()
        ],
        credentials=[_to_out(credential) for credential in stored],
    )


#: **عقودٌ يملكها المالكُ وحدَه** (§٨٥/٢) — وسيطُ دفعٍ ثانٍ يحمل مالَ الناس: يُضبط ويُشعَل ويُطفأ بيده لا بيد مشرف
OWNER_ONLY_PROVIDERS = frozenset({ProviderKey.SOFIZPAY})


async def _owner_only(session: AsyncSession, provider_key: ProviderKey | str, admin: User) -> None:
    if ProviderKey(provider_key) in OWNER_ONLY_PROVIDERS and not await permissions_service.acts_as_owner(session, admin):
        raise PermissionDenied("عقدُ SofizPay للمالك وحدَه")


@router.put("/{provider_key}", response_model=ProviderCredentialOut)
async def upsert_provider_credential(
    provider_key: ProviderKey,
    payload: ProviderCredentialUpsert,
    admin: ProvidersManager,
    session: DbSession,
) -> ProviderCredentialOut:
    """حفظ عقد مزود — يشفَّر at rest وتُقنّع قيمه في الرد.

    تفعيل العقد يفعّل ميزته تلقائياً بلا نشر كود (SPEC القسم 15).
    """
    await _owner_only(session, provider_key, admin)
    try:
        credential = await credentials_service.upsert(
            session,
            provider_key=provider_key,
            country_code=payload.country_code,
            values=payload.values,
            is_active=payload.is_active,
            actor=admin,
        )
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise Conflict("يوجد عقد محفوظ لهذا المزود بنفس النطاق") from exc

    await session.refresh(credential)
    return _to_out(credential)


async def _set_active(
    credential_id: uuid.UUID,
    is_active: bool,
    admin: User,
    session: AsyncSession,
) -> ProviderCredentialOut:
    credential = await session.get(ProviderCredential, credential_id)
    if credential is None:
        raise NotFound("العقد غير موجود")
    await _owner_only(session, credential.provider_key, admin)

    await credentials_service.set_active(
        session, credential, is_active=is_active, actor=admin
    )
    await session.commit()
    await session.refresh(credential)
    return _to_out(credential)


@router.post("/{credential_id}/test", response_model=ProviderTestResult)
async def test_provider_credential(
    credential_id: uuid.UUID,
    payload: ProviderTestRequest,
    admin: ProvidersManager,
    session: DbSession,
) -> ProviderTestResult:
    """زرّ «اختبار الاتصال» في بطاقة العقد (SPEC القسم 13/7).

    يعود 200 حتى حين يفشل الاختبار: المشرف سأل فعرف، والنصُّ هو الفائدة.
    ويعمل على عقدٍ **غير مفعّل** عمداً — يُختبر قبل أن يُفتح لا بعد.
    """
    credential = await session.get(ProviderCredential, credential_id)
    if credential is None:
        raise NotFound("العقد غير موجود")
    await _owner_only(session, credential.provider_key, admin)

    result = await health.test_credential(
        session, credential, actor=admin, test_phone=payload.test_phone
    )
    await session.commit()
    await session.refresh(credential)
    return ProviderTestResult(
        ok=result.ok, detail=result.detail, credential=_to_out(credential)
    )


@router.post("/{credential_id}/activate", response_model=ProviderCredentialOut)
async def activate_provider_credential(
    credential_id: uuid.UUID, admin: ProvidersManager, session: DbSession
) -> ProviderCredentialOut:
    return await _set_active(credential_id, True, admin, session)


@router.post("/{credential_id}/deactivate", response_model=ProviderCredentialOut)
async def deactivate_provider_credential(
    credential_id: uuid.UUID, admin: ProvidersManager, session: DbSession
) -> ProviderCredentialOut:
    return await _set_active(credential_id, False, admin, session)


@router.delete("/{credential_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider_credential(
    credential_id: uuid.UUID, admin: ProvidersManager, session: DbSession
) -> None:
    credential = await session.get(ProviderCredential, credential_id)
    if credential is None:
        raise NotFound("العقد غير موجود")
    await _owner_only(session, credential.provider_key, admin)

    await credentials_service.delete(session, credential, actor=admin)
    await session.commit()


# ------------------------------------------------- جلسةُ واتساب الذاتية


@router.get("/whatsapp/session", response_model=WhatsAppSessionOut)
async def read_whatsapp_session(
    _admin: ProvidersManager, session: DbSession
) -> WhatsAppSessionOut:
    """حالُ جلسة البوابة — **ورمزُ الربط معها في نداءٍ واحد**.

    نداءان (حالةٌ ثم رمز) يجعلان الشاشةَ ترسم «تنتظر المسح» ثم تنتظر نداءً
    ثانياً لترسم المربّع، فيرى المشرفُ فراغاً في اللحظة التي يحتاج فيها الرمز.

    **ولا يرمي حين تسقط البوابة**: الحالُ `unreachable` **جوابٌ** لا خطأ — وهي
    بعينها ما وُجدت الشاشةُ لتقوله.
    """
    return await whatsapp_session.read(session)


@router.post("/whatsapp/session/logout", response_model=WhatsAppSessionOut)
async def logout_whatsapp_session(
    admin: ProvidersManager, session: DbSession
) -> WhatsAppSessionOut:
    """يفصل الجلسةَ ويمحوها — البابُ الوحيد لربط رقمٍ آخر.

    **وقيدُ تدقيقٍ عليه**: فصلُ الجلسة يوقف تسجيلَ المستخدمين حتى يمسح إنسانٌ
    رمزاً جديداً، فهو من أثقل ما يُضغط في هذه الصفحة — ومن فعله يُعرف باسمه.
    """
    result = await whatsapp_session.logout(session, admin=admin)
    await session.commit()
    return result


@router.post("/whatsapp/session/engine", response_model=WhatsAppSessionOut)
async def set_whatsapp_engine(
    payload: WhatsAppEngineIn, admin: ProvidersManager, session: DbSession
) -> WhatsAppSessionOut:
    """يبدّل مكتبةَ واتساب (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢) — زرٌّ واحد.

    **ولا يفصل الربط**: لكلِّ محرّكٍ جلستُه، فمن عاد إلى محرّكٍ وجده مرتبطاً.
    """
    try:
        result = await whatsapp_session.set_engine(
            session, admin=admin, engine=payload.engine
        )
    except WhatsAppError as exc:
        raise Conflict(exc.message) from exc
    await session.commit()
    return result


# ------------------------------------------------- قنواتُ رمز التحقّق لكلِّ دولة (البنود ٢-ب و٣ و٥-ب و٦، SPEC §١٣٧)


@router.get("/otp-channels/{country_code}", response_model=OtpChannelsOut)
async def read_otp_channels(
    country_code: CountryCode, _admin: ProvidersManager, session: DbSession, redis: RedisDep
) -> OtpChannelsOut:
    """ترتيبُ القنوات وحالُ كلِّ مكتبةٍ وهاتفِ الرسائل والإحصاء — **في نداءٍ واحد**."""
    return OtpChannelsOut(**await otp_channels.overview(session, redis, country_code))


@router.put("/otp-channels/{country_code}", response_model=OtpChannelsOut)
async def save_otp_channels(
    country_code: CountryCode,
    payload: OtpChannelsIn,
    admin: ProvidersManager,
    session: DbSession,
    redis: RedisDep,
) -> OtpChannelsOut:
    """يحفظ الترتيبَ والتشغيلَ والحدود — **بقيد تدقيق** (القديمُ والجديد)."""
    before, after = await otp_channels.save_plan(
        session, country_code, [c.model_dump() for c in payload.channels], admin_id=admin.id
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="otp_channel_settings",
        details={"country": country_code.value, "before": before, "after": after},
    )
    await session.commit()
    return OtpChannelsOut(**await otp_channels.overview(session, redis, country_code))


async def _gateway(session: AsyncSession):
    provider = await whatsapp_session._provider(session)  # noqa: SLF001
    if provider is None:
        raise Conflict("عقدُ واتساب ليس على البوّابة الذاتية")
    return provider


@router.post("/whatsapp/engines/{engine}", response_model=WhatsAppSessionOut)
async def toggle_whatsapp_engine(
    engine: str, payload: WhatsAppEngineToggleIn, admin: ProvidersManager, session: DbSession
) -> WhatsAppSessionOut:
    """تشغيلُ مكتبةٍ أو إطفاؤها في البوّابة — **والإطفاءُ لا يفصل ربطَها**."""
    if engine not in otp_channels.KNOWN_ENGINES:
        raise NotFound("مكتبةٌ غيرُ معروفة")
    provider = await _gateway(session)
    try:
        await provider.session_set_engine(engine, enabled=payload.enabled)
    except WhatsAppError as exc:
        raise Conflict(exc.message) from exc
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="whatsapp_session",
        details={"action": "engine_enabled" if payload.enabled else "engine_disabled", "engine": engine},
    )
    await session.commit()
    return await whatsapp_session.read(session)


@router.get("/whatsapp/engines/{engine}/qr", response_model=WhatsAppEngineQrOut)
async def whatsapp_engine_qr(engine: str, _admin: ProvidersManager, session: DbSession) -> WhatsAppEngineQrOut:
    """رمزُ ربط مكتبةٍ بعينها — **نصٌّ خامٌّ ترسمه اللوحةُ في المتصفح**."""
    if engine not in otp_channels.KNOWN_ENGINES:
        raise NotFound("مكتبةٌ غيرُ معروفة")
    provider = (await _gateway(session)).for_engine(engine)
    try:
        qr = await provider.session_qr()
    except WhatsAppError:
        qr = None
    return WhatsAppEngineQrOut(engine=engine, qr=qr)


@router.post("/whatsapp/engines/{engine}/restart", response_model=WhatsAppSessionOut)
async def restart_whatsapp_engine(engine: str, admin: ProvidersManager, session: DbSession) -> WhatsAppSessionOut:
    """**رمزُ ربطٍ جديدٌ بلا فصل** (البند ١) — دورةُ الرمز تتوقّف إن لم يُمسح، ومن يقف أمام هاتفه يحتاج رمزاً حيّاً الآن."""
    if engine not in otp_channels.KNOWN_ENGINES:
        raise NotFound("مكتبةٌ غيرُ معروفة")
    provider = (await _gateway(session)).for_engine(engine)
    try:
        await provider.session_restart()
    except WhatsAppError as exc:
        raise Conflict(exc.message) from exc
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="whatsapp_session",
        details={"action": "restart", "engine": engine},
    )
    await session.commit()
    return await whatsapp_session.read(session)


@router.post("/whatsapp/engines/{engine}/logout", response_model=WhatsAppSessionOut)
async def logout_whatsapp_engine(engine: str, admin: ProvidersManager, session: DbSession) -> WhatsAppSessionOut:
    """يفصل مكتبةً واحدةً ويمحو ربطَها — **وغيرُها يبقى يرسل**."""
    if engine not in otp_channels.KNOWN_ENGINES:
        raise NotFound("مكتبةٌ غيرُ معروفة")
    provider = (await _gateway(session)).for_engine(engine)
    try:
        await provider.session_logout()
    except WhatsAppError as exc:
        raise Conflict(exc.message) from exc
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="whatsapp_session",
        details={"action": "logout", "engine": engine},
    )
    await session.commit()
    return await whatsapp_session.read(session)
