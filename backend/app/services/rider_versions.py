"""**أيَّ نسخةٍ يحمل الراكب؟ — ولا طلبَ من نسخةٍ أقدمَ من الحدّ** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦).

## ما وقع

كان السؤالُ يُجاب من رمز الإشعارات وحدَه (`device_tokens.app_version`): من لم يأذن بالإشعارات لا رمزَ له، ومن على نسخة المتجر نفسِها يرسل
`rn` بلا رقم — **فعُدّ كلاهما «قديماً»** وهما على 2419، واختفى زرُّ الإرسال أمام المالك. فالنسخةُ تُقرأ من هنا وحدَه، وبهذا الترتيب:

١. **ما يقوله الطلبُ نفسُه** (`X-Client-Build` و`X-Client-Code`) — من 2441 فصاعداً.
٢. **بلاغُ التطبيق عند تشغيله** (`app_update_devices`، منذ 2401).
٣. **رمزُ الإشعارات إن حمل رقماً**، أو كان من الغلاف السابق (`2.0`).
٤. وإلا **«لا نعرف» — ومن لا نعرفه ليس قديماً**: لا يُمنع ولا يُقال عنه قديم.

## والمنعُ من الخادم

`require_current` على كلِّ بابٍ يُنشئ طلباً أو حجزاً — **وعلى الإنشاء وحدَه**: لا يُقطع طلبٌ ولا رحلةٌ جارية. والحدُّ حدُّ اللوحة نفسُه
(`releases.effective_minimum`)، فلا رقمان يفترقان. والمتصفّحُ والآيفون يُخدمان من عندنا فهما على الأحدث دائماً.
"""

from __future__ import annotations

import asyncio
import logging
import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import app_features
from app.core.client_device import current_device
from app.core.exceptions import UpdateToOrder
from app.models.app_release import AppRelease
from app.models.app_update import AppUpdateDevice
from app.models.device import DeviceToken
from app.models.enums import ClientApp, DevicePlatform, ReleasePlatform, ReleaseSource
from app.models.user import User

logger = logging.getLogger(__name__)

#: كم يُنتظر بلاغُ من حدّث للتوّ قبل أن يُردّ (كالكابتن)
WAITS = (1.0, 1.5)
_NUMBER = re.compile(r"(\d{4,})$")
_BLOCKED_KEY = "rider_old:blocked:{:%Y%m%d}"


@dataclass(frozen=True, slots=True)
class Version:
    """`build` الحزمةُ من المتجر، و`code` الشاشاتُ التي تعمل فيها (التحديثُ المباشر). **و`None` لا نعرف**."""

    build: int | None = None
    code: int | None = None
    #: يُخدم من خادمنا — متصفّحٌ أو آيفون: لا نسخةَ قديمةً له
    served: bool = False
    #: غلافٌ أقدمُ من كلِّ ما يبلّغ رقمَه
    ancient: bool = False


def _of_request() -> Version | None:
    device = current_device()
    agent = device.agent or ""
    shell = "; wv)" in agent
    # **المتصفّحُ والآيفون أوّلاً**: صفحةٌ بقيت مفتوحةً أيّاماً ليست نسخةً من المتجر، ولا Google Play على آيفون
    if "Mozilla/" in agent and not shell:
        return Version(served=True)
    if device.build is not None:
        return Version(build=device.build, code=max(device.code or 0, device.build))
    if shell:
        # **غلافُ أندرويد السابق** (شاشاتُه في WebView) — والتطبيقُ الحاليُّ لا يخاطبنا منه
        return Version(ancient=True)
    return None


async def of(session: AsyncSession, user_id: uuid.UUID, *, newest_install: datetime | None = None) -> Version:
    """نسخةُ آخر هاتفٍ شغّل تطبيقَ الراكب. `newest_install`: من سجّل هاتفَه بعد هذا الوقت ثبّت النسخةَ المطلوبة نفسَها (المتجرُ لا يعطي غيرَها)."""
    row = (
        await session.execute(
            select(AppUpdateDevice.build, AppUpdateDevice.bundle)
            .where(AppUpdateDevice.app == "rider", AppUpdateDevice.user_id == user_id)
            .order_by(AppUpdateDevice.seen_at.desc())
            .limit(1)
        )
    ).first()
    if row is not None:
        return Version(build=row.build, code=max(row.bundle, row.build))
    token = (
        await session.execute(
            select(DeviceToken.platform, DeviceToken.app_version, DeviceToken.created_at)
            .where(DeviceToken.user_id == user_id, DeviceToken.is_active.is_(True))
            .order_by(DeviceToken.last_seen_at.desc())
            .limit(1)
        )
    ).first()
    if token is None:
        return Version()
    if token.platform is not DevicePlatform.ANDROID:
        return Version(served=True)
    version = (token.app_version or "").strip()
    found = _NUMBER.search(version)
    if found is not None:
        return Version(build=int(found.group(1)), code=int(found.group(1)))
    if version and not version.startswith("rn"):
        return Version(ancient=True)
    if newest_install is not None and token.created_at < newest_install:
        # هاتفٌ مسجَّلٌ قبل النسخة المطلوبة ولم يبلّغ قطّ — ومن شغّل 2401 أو أحدثَ يبلّغ
        return Version(ancient=True)
    return Version()


def supports(version: Version, feature: str) -> bool:
    """أتفهم نسختُه هذه الميزة — **ولا تُقال «لا» إلا ببيّنة**."""
    if version.served:
        return True
    if version.ancient:
        return False
    need = app_features.FEATURES[feature]
    have = version.build if need.native else version.code
    return have is None or have >= need.since


async def _minimum(session: AsyncSession, rider: User) -> tuple[int, datetime] | None:
    """الحدُّ في دولته، ومتى سُجّلت أوّلُ نسخةٍ تبلغه."""
    from app.services import releases

    row = await releases.current(session, ClientApp.RIDER, ReleasePlatform.ANDROID, ReleaseSource.DEFAULT, fallback=False)
    if row is None:
        return None
    minimum = releases.effective_minimum(row, rider.country_code.value)
    out_at = await session.scalar(
        select(AppRelease.created_at)
        .where(AppRelease.app == ClientApp.RIDER, AppRelease.platform == ReleasePlatform.ANDROID, AppRelease.build >= minimum)
        .order_by(AppRelease.created_at)
        .limit(1)
    )
    return minimum, out_at or row.created_at


async def require_current(session: AsyncSession, rider: User) -> None:
    """**من نسختُه أقدمُ من الحدّ لا يُنشأ له طلب** — يُنادى في أبواب الإنشاء وحدَها."""
    limit = await _minimum(session, rider)
    if limit is None:
        return
    minimum, out_at = limit
    said = _of_request()
    for wait in (0.0, *WAITS):
        if wait:
            await asyncio.sleep(wait)
        version = said or await of(session, rider.id, newest_install=out_at)
        if version.served or (not version.ancient and (version.build is None or version.build >= minimum)):
            return
        if said is not None:
            break
    await _note(rider.id)
    logger.info("order refused: rider app below the minimum build=%s minimum=%s", version.build, minimum)
    raise UpdateToOrder()


async def _note(user_id: uuid.UUID) -> None:
    """كم راكباً رُدّ اليوم — عددٌ يُقرأ في المتابعة."""
    from app.core.redis_client import get_redis_client

    try:
        key = _BLOCKED_KEY.format(datetime.now(UTC))
        redis = get_redis_client()
        await redis.sadd(key, str(user_id))
        await redis.expire(key, 30 * 86400)
    except Exception:  # noqa: BLE001 - عدّادٌ لا شرط
        logger.warning("blocked rider not counted", exc_info=True)
