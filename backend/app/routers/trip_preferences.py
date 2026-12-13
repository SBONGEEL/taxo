"""**تفضيلاتُ الرحلة** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦): الراكبُ يقرأ القائمةَ ومحفوظَه ويحفظ؛ والمشرفُ يدير قائمةَ كلِّ دولة.

**لا حذف**: ما يغيب عن قائمة المشرف يُطفأ ولا يُمسح، ورحلةٌ قديمةٌ تحمل لقطتَها. **وكلُّ كتابةِ مشرفٍ قيدُ تدقيق.**
"""

from __future__ import annotations

from fastapi import APIRouter, Query
from sqlalchemy import select

from app.core.deps import DbSession, RiderUser, SettingsWriter, StaffUser
from app.models.enums import AuditAction, CountryCode
from app.models.trip_preference import TripPreferenceOption
from app.schemas.trip_preference import (
    AdminTripPreferenceOut,
    AdminTripPreferencesIn,
    TripPreferenceOptionOut,
    TripPreferencesIn,
    TripPreferencesOut,
)
from app.services import audit, trip_preferences

router = APIRouter(tags=["trip-preferences"])


async def _mine(session, rider) -> TripPreferencesOut:
    options = await trip_preferences.options_for(session, rider.country_code)
    saved = trip_preferences.saved_of(rider)
    known = {option.key for option in options}
    return TripPreferencesOut(
        options=[TripPreferenceOptionOut(key=o.key, label=o.label, label_fr=o.label_fr) for o in options],
        keys=[key for key in saved["keys"] if key in known],
        note=saved["note"],
    )


@router.get("/trip-preferences/me", response_model=TripPreferencesOut)
async def my_preferences(rider: RiderUser, session: DbSession) -> TripPreferencesOut:
    return await _mine(session, rider)


@router.put("/trip-preferences/me", response_model=TripPreferencesOut)
async def save_my_preferences(payload: TripPreferencesIn, rider: RiderUser, session: DbSession) -> TripPreferencesOut:
    rider.trip_preferences = await trip_preferences.normalized(session, rider.country_code, payload.keys, payload.note)
    await session.commit()
    await session.refresh(rider)
    return await _mine(session, rider)


@router.get("/admin/settings/trip-preferences", response_model=list[AdminTripPreferenceOut])
async def admin_list(
    _staff: StaffUser, session: DbSession, country_code: CountryCode = Query(...)
) -> list[AdminTripPreferenceOut]:
    return _admin_view(await trip_preferences.options_for(session, country_code, enabled_only=False))


def _admin_view(options) -> list[AdminTripPreferenceOut]:
    """**بانٍ واحدٌ لبابَي القراءة والحفظ** (`test_two_doors`): القائمةُ كما يعيدها `options_for`، بلا حقلٍ يُحسب في بابٍ دون الآخر."""
    return [AdminTripPreferenceOut(**option.__dict__) for option in options]


@router.put("/admin/settings/trip-preferences", response_model=list[AdminTripPreferenceOut])
async def admin_save(
    payload: AdminTripPreferencesIn, admin: SettingsWriter, session: DbSession
) -> list[AdminTripPreferenceOut]:
    """**القائمةُ كاملةً بترتيبها** — الجديدُ يُضاف، والقائمُ يُسمّى ويُرتّب ويُشعل أو يُطفأ، **والغائبُ يُطفأ لا يُحذف**."""
    country = payload.country_code
    before = await trip_preferences.options_for(session, country, enabled_only=False)
    rows = {
        row.key: row
        for row in (
            await session.scalars(
                select(TripPreferenceOption).where(TripPreferenceOption.country_code == country).with_for_update()
            )
        ).all()
    }
    if not rows:
        # **الافتراضيّةُ تصير صفوفاً أوّلَ حفظ** — فما يغيب منها عن القائمة يُطفأ كغيره
        for option in before:
            row = TripPreferenceOption(
                country_code=country, key=option.key, label=option.label, label_fr=option.label_fr,
                sort_order=option.sort_order, enabled=option.enabled,
            )
            session.add(row)
            rows[option.key] = row
    seen: set[str] = set()
    for order, item in enumerate(payload.options):
        if item.key in seen:
            continue
        seen.add(item.key)
        row = rows.get(item.key)
        if row is None:
            row = TripPreferenceOption(country_code=country, key=item.key)
            session.add(row)
            rows[item.key] = row
        row.label = item.label.strip()
        row.label_fr = (item.label_fr or "").strip() or None
        row.sort_order = order
        row.enabled = item.enabled
    for key, row in rows.items():
        if key not in seen:
            row.enabled = False
    await session.flush()
    after = await trip_preferences.options_for(session, country, enabled_only=False)
    await audit.record(
        session, actor=admin, action=AuditAction.UPDATE, entity_type="trip_preferences",
        details={"country_code": country.value},
        changes={"options": {"before": [o.__dict__ for o in before], "after": [o.__dict__ for o in after]}},
    )
    await session.commit()
    return _admin_view(after)
