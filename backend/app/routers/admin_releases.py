"""لوحةُ الإصدارات والتحديثُ الإلزاميّ — **البند ٨ (§39٫٨، §43)**.

**و`settings.write` لا `fleet.manage`**: هذا إعدادُ منصّةٍ يقرّر **من يفتح
التطبيق**، لا إدارةُ أسطول. **ورقمٌ خاطئٌ هنا يوقف كلَّ المستخدمين دفعةً
واحدة** — وهو أوسعُ أثراً من أيِّ صفٍّ في هذه اللوحة، بما فيها المال: خطأُ
مالٍ يمسّ حساباً، **وخطأُ حدٍّ يمسّ كلَّ من حمّل التطبيق**.

**وثلاثةُ حرّاسٍ قبل أن يُكتب حدٌّ يقفل أحداً**، وكلُّها في الخلفية:

1. **الرابطُ يُطرق** قبل الحفظ — §39٫٨ بحرفها: «ولا يُقفَل أحدٌ خارج التطبيق
   بلا رابط تحميلٍ صالحٍ يُفحص قبل الحفظ».
2. **والحدُّ لا يتجاوز الإصدارَ نفسَه** — قيدٌ في القاعدة كذلك، فلا يُقفل
   صاحبُ أحدث حزمةٍ بلا شيءٍ يحمّله.
3. **ويُستأذن مرّتين حين يرتفع الحدُّ** — والثانيةُ **في العقد**: رقمٌ يُعاد
   كتابتُه. **وورقةٌ في الشاشة وحدَها راحةٌ لا حماية.**
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import DbSession, SettingsWriter, StaffUser
from app.models.app_release import AppRelease
from app.models.enums import AuditAction, ClientApp, CountryCode
from app.schemas.app_release import AppReleaseIn, AppReleaseOut, CaptainVersionOut, CaptainVersionsOut, UpdateForceIn, UpdateForceOut
from app.services import audit, captain_versions, releases as releases_service, update_force

router = APIRouter(prefix="/admin/releases", tags=["admin"])


def _out(release: AppRelease, *, is_current: bool) -> AppReleaseOut:
    """**البانِي الواحدُ لـ`AppReleaseOut`** — في القائمة والإنشاء والتعديل (`test_two_doors`): حقلٌ يُضاف هنا يصل الأبوابَ كلَّها."""
    return AppReleaseOut(
        id=release.id,
        app=release.app,
        platform=release.platform,
        source=release.source,
        build=release.build,
        min_supported_build=release.min_supported_build,
        download_url=release.download_url,
        release_notes=release.release_notes,
        reminder_hours=release.reminder_hours,
        open_map_min_build=release.open_map_min_build,
        country_min_builds=dict(release.country_min_builds or {}),
        min_online_build=release.min_online_build,
        is_current=is_current,
        created_at=release.created_at,
        updated_at=release.updated_at,
    )


async def _row(session: AsyncSession, release: AppRelease) -> AppReleaseOut:
    live = await releases_service.current(
        session, release.app, release.platform, release.source, fallback=False
    )
    return _out(release, is_current=live is not None and live.id == release.id)


@router.get("", response_model=list[AppReleaseOut])
async def list_releases(
    _staff: StaffUser, session: DbSession, app: ClientApp | None = None
) -> list[AppReleaseOut]:
    """سجلُّ الإصدارات — **والحاكمُ منها مُعلَّمٌ في الخلفية**.

    **ولا تحسبه اللوحةُ بفرزها**: صفحةٌ مقصوصةٌ تجعل «الأخير» أعلى ما وصلها لا
    أعلى ما في الجدول — وهي قاعدةُ «التجميعُ في الخلفية» بعينها.
    """
    stmt = select(AppRelease).order_by(
        AppRelease.app, AppRelease.platform, AppRelease.source, AppRelease.build.desc()
    )
    if app is not None:
        stmt = stmt.where(AppRelease.app == app)
    rows = (await session.scalars(stmt)).all()

    # **صفٌّ حاكمٌ لكلِّ (تطبيق، نظام، متجر)** — فحاكمُ أندرويد لا يُطفئ حاكمَ iOS، وحاكمُ Galaxy Store لا يُطفئ حاكمَ Play.
    # **والصفوفُ مرتّبةٌ بالرقم نزولاً داخل كلِّ ثلاثيّة** فأوّلُها هو حاكمُها — والقائمةُ هنا كلُّ صفوف الثلاثيّة لا صفحةٌ مقصوصة.
    current_ids = set()
    seen: set[tuple[object, object, object]] = set()
    for row in rows:
        key = (row.app, row.platform, row.source)
        if key not in seen:
            seen.add(key)
            current_ids.add(row.id)

    return [_out(row, is_current=row.id in current_ids) for row in rows]


@router.get("/force", response_model=list[UpdateForceOut])
async def update_force_state(_staff: StaffUser, session: DbSession, country: CountryCode) -> list[UpdateForceOut]:
    """**الإجبارُ في هذه الدولة**: للراكب وللكابتن — مشتعلٌ أم لا، وكم حدّث وكم بقي (أمرُ المالك ١/١/٢٠٢٧ مساءً)."""
    return [UpdateForceOut.model_validate(await update_force.progress(session, app, country)) for app in update_force.SIDE]


@router.post("/force", response_model=UpdateForceOut)
async def switch_update_force(payload: UpdateForceIn, admin: SettingsWriter, session: DbSession) -> UpdateForceOut:
    """يشغّل الإجبارَ أو يوقفه — **ويسري في الفتح التالي**، ولا يقطع رحلةً ولا طلباً (التطبيقُ ينتظر فراغَه)."""
    changes = await update_force.switch(session, payload.app, payload.country, payload.on)
    if changes:
        await audit.record(
            session, actor=admin, action=AuditAction.UPDATE, entity_type="app_release_force", entity_id=None,
            details={"app": payload.app.value, "country_code": payload.country.value, "on": payload.on}, changes=changes,
        )
    await session.commit()
    return UpdateForceOut.model_validate(await update_force.progress(session, payload.app, payload.country))


@router.get("/captains", response_model=CaptainVersionsOut)
async def captain_versions_report(_staff: StaffUser, session: DbSession, country: CountryCode) -> CaptainVersionsOut:
    """**كم كابتناً حدّث وكم بقي، ومن بقي باسمه** (أمرُ المالك ١/١/٢٠٢٧)."""
    found = await captain_versions.report(session, country)
    return CaptainVersionsOut(
        minimum=found.minimum, updated=found.updated, remaining=found.remaining, online_now=found.online_now, online_yesterday=found.online_yesterday,
        rows=[CaptainVersionOut.model_validate(row) for row in found.rows],
    )


@router.post("", response_model=AppReleaseOut, status_code=status.HTTP_201_CREATED)
async def create_release(
    payload: AppReleaseIn, admin: SettingsWriter, session: DbSession
) -> AppReleaseOut:
    """يسجّل إصداراً — **بعد طرق رابطه، وبإذنين إن رفع الحدّ**."""
    release = await releases_service.create(
        session,
        app=payload.app,
        platform=payload.platform,
        source=payload.source,
        build=payload.build,
        min_supported_build=payload.min_supported_build,
        download_url=str(payload.download_url),
        release_notes=payload.release_notes,
        reminder_hours=payload.reminder_hours,
        confirmation=payload.confirm_min_supported_build,
        open_map_min_build=payload.open_map_min_build,
        country_min_builds=payload.country_min_builds,
        country_confirmation=payload.confirm_country_min_builds,
        min_online_build=payload.min_online_build,
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.CREATE,
        entity_type="app_release",
        entity_id=release.id,
        details={
            "app": release.app.value,
            "platform": release.platform.value,
            "source": release.source.value,
            "build": release.build,
            "min_supported_build": release.min_supported_build,
        },
    )
    await session.commit()
    await session.refresh(release)
    return await _row(session, release)


@router.put("/{release_id}", response_model=AppReleaseOut)
async def update_release(
    release_id: uuid.UUID,
    payload: AppReleaseIn,
    admin: SettingsWriter,
    session: DbSession,
) -> AppReleaseOut:
    """يعدّل صفّاً — **ولا يمسّ رقمَ الإصدار ولا تطبيقَه**.

    **والقيمةُ قبل وبعد في التدقيق** (§40٫١): «غيّر الحدّ» لا تقول شيئاً بعد
    شهر، **و«من ٣٩٠ إلى ٤٠١» تقول كلَّ شيء**.
    """
    release = await releases_service.get(session, release_id)
    changes = await releases_service.update(
        session,
        release,
        min_supported_build=payload.min_supported_build,
        download_url=str(payload.download_url),
        release_notes=payload.release_notes,
        reminder_hours=payload.reminder_hours,
        confirmation=payload.confirm_min_supported_build,
        open_map_min_build=payload.open_map_min_build,
        country_min_builds=payload.country_min_builds,
        country_confirmation=payload.confirm_country_min_builds,
        min_online_build=payload.min_online_build,
    )
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.UPDATE,
        entity_type="app_release",
        entity_id=release.id,
        details={
            "app": release.app.value,
            "platform": release.platform.value,
            "source": release.source.value,
            "build": release.build,
        },
        changes=changes,
    )
    await session.commit()
    await session.refresh(release)
    return await _row(session, release)


@router.delete("/{release_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_release(
    release_id: uuid.UUID, admin: SettingsWriter, session: DbSession
) -> None:
    """يحذف صفّ إصدار — **ويُبقي أثرَه في التدقيق بقيمته قبل الحذف**."""
    release = await releases_service.get(session, release_id)
    await audit.record(
        session,
        actor=admin,
        action=AuditAction.DELETE,
        entity_type="app_release",
        entity_id=release.id,
        details={
            "app": release.app.value,
            "platform": release.platform.value,
            "source": release.source.value,
            "build": release.build,
            "min_supported_build": release.min_supported_build,
            "download_url": release.download_url,
        },
    )
    await releases_service.delete(session, release)
    await session.commit()
