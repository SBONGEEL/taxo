"""**التحديثُ المباشرُ للتطبيقين** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع، SPEC §١٧٨) — بروتوكول `expo-updates` الإصدار ١.

## الخادمُ يخدم ولا يوقّع

كلُّ جوابٍ محفوظٌ **بايتاً كما وُقّع** يومَ النشر (`scripts/app_update_publish.py`)، والمفتاحُ الخاصُّ ليس على الخادم: من أخذ الخادمَ كلَّه لا يستطيع أن
يرسل إلى هاتفٍ شيئاً لم نوقّعه. **ولذلك يُوقَّع الرجوعُ مع التحديث نفسِه**: لكلِّ نسخةٍ نصُّها، ونصُّ ما قبلها بتاريخٍ أحدث، وأمرُ العودة إلى ما في الحزمة.

## وما يراه الهاتف

* `live` ⇐ التحديث · `reverted` ⇐ ما قبله (أو ما في الحزمة) لمن وصله ولمن لم يصله · `stopped` ⇐ لا جديد، ومن وصله يبقى عليه.
* هاتفٌ سقط عنده التحديثُ ثلاثاً يقول معرّفَه في `expo-extra-params` فيُجاب بالرجوع وحدَه.

## الحمل

الجوابُ بلا قاعدة: يُحفظ في ذاكرة العمليّة `CACHE_SECONDS`. والملفّاتُ بأسماءِ بصماتها فلا تتغيّر أبداً — تحملها شبكةُ التوزيع سنةً، ولا يراها الخادمُ
إلا مرّةً لكلِّ مركز. والهاتفُ يسأل بعد دقيقةٍ من فتحه بتأخيرٍ عشوائيّ.
"""

from __future__ import annotations

import hashlib
import re
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import Conflict, NotFound
from app.models.app_update import AppUpdate, AppUpdateDevice
from app.models.enums import AuditAction
from app.models.user import User

APPS = ("rider", "captain")
CACHE_SECONDS = 20
_BAD = re.compile(r'bad="([0-9a-fA-F-]{36})"')
_NAME = re.compile(r"^[0-9a-f]{64}\.[a-z0-9]{1,8}$")

#: ما تعرفه شبكةُ التوزيع من امتداده فتحفظه — وغيرُها يُرفض عند النشر
TYPES = {
    "js": "application/javascript",
    "png": "image/png",
    "jpg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "svg": "image/svg+xml",
    "ttf": "font/ttf",
    "otf": "font/otf",
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "ogg": "audio/ogg",
    "json": "application/json",
    "bin": "application/octet-stream",
}


def folder() -> Path:
    return Path(settings.document_storage_root) / "app-updates"


def asset_path(name: str) -> tuple[Path, str]:
    """**الاسمُ بصمةٌ وامتداد لا غير** — فلا مسارَ يُكتب في طلبٍ يخرج من المجلّد."""
    if not _NAME.match(name):
        raise NotFound("لا ملفَّ بهذا الاسم")
    kind = TYPES.get(name.rsplit(".", 1)[1])
    path = folder() / name
    if kind is None or not path.is_file():
        raise NotFound("لا ملفَّ بهذا الاسم")
    return path, kind


@dataclass(frozen=True)
class Answer:
    """ما يُرسل: `manifest` أو `directive` بتوقيعه — و`None` لا جديد."""

    kind: str
    body: str
    signature: str


_cache: dict[tuple[str, str], tuple[float, AppUpdate | None]] = {}


def forget() -> None:
    _cache.clear()


async def _latest(session: AsyncSession, app: str, runtime: str) -> AppUpdate | None:
    kept = _cache.get((app, runtime))
    now = time.monotonic()
    if kept is not None and now - kept[0] < CACHE_SECONDS:
        return kept[1]
    row = await session.scalar(
        select(AppUpdate).where(AppUpdate.app == app, AppUpdate.runtime == runtime).order_by(AppUpdate.published_at.desc()).limit(1)
    )
    if row is not None:
        session.expunge(row)
    if len(_cache) > 200:  # رقمُ حزمةٍ يكتبه من يشاء — والذاكرةُ لا تكبر به
        _cache.clear()
    _cache[(app, runtime)] = (now, row)
    return row


def _back(row: AppUpdate) -> Answer:
    if row.undo_body and row.undo_signature:
        return Answer("manifest", row.undo_body, row.undo_signature)
    return Answer("directive", row.embedded_body, row.embedded_signature)


async def answer(session: AsyncSession, *, app: str, runtime: str, current: str | None, extra: str | None) -> Answer | None:
    if app not in APPS or not runtime or len(runtime) > 40:
        raise NotFound("لا تطبيقَ بهذا الاسم")
    row = await _latest(session, app, runtime)
    if row is None:
        return None
    bad = _BAD.search(extra or "")
    if bad is not None and bad.group(1).lower() == str(row.id):
        return _back(row)
    if row.state == "stopped":
        return None
    if row.state == "reverted":
        found = _back(row)
        # من لم يصله أصلاً يبقى على ما قبله — ولا يُرسل إليه أمرُ رجوعٍ عمّا ليس عنده
        return found if found.kind == "manifest" or current == str(row.id) else None
    return None if current == str(row.id) else Answer("manifest", row.body, row.signature)


# ------------------------------------------------------------ من وصله


async def running(session: AsyncSession, *, app: str, user: User, device_id: str, update_id: uuid.UUID | None, bundle: int, build: int) -> None:
    """**نسخةٌ عملت فعلاً على هذا الهاتف** — مرّةً لكلِّ نسخة، لا مع كلِّ فتح."""
    if app not in APPS:
        raise NotFound("لا تطبيقَ بهذا الاسم")
    values = {"user_id": user.id, "update_id": update_id, "bundle": bundle, "build": build, "country_code": user.country_code, "seen_at": datetime.now(UTC)}
    await session.execute(
        pg_insert(AppUpdateDevice)
        .values(app=app, device=hashlib.sha256(device_id.encode()).hexdigest()[:40], **values)
        .on_conflict_do_update(index_elements=[AppUpdateDevice.app, AppUpdateDevice.device], set_=values)
    )


@dataclass(frozen=True)
class Reach:
    """**كم هاتفاً عليه الآن** من هواتف هذه الحزمة التي أبلغت."""

    on_it: int
    of: int
    by_country: dict[str, int]


async def reach(session: AsyncSession, row: AppUpdate) -> Reach:
    rows = (
        await session.execute(
            select(AppUpdateDevice.country_code, func.count(), func.count().filter(AppUpdateDevice.update_id == row.id))
            .where(AppUpdateDevice.app == row.app)
            .group_by(AppUpdateDevice.country_code)
        )
    ).all()
    return Reach(on_it=sum(r[2] for r in rows), of=sum(r[1] for r in rows), by_country={r[0].value: r[2] for r in rows if r[2]})


async def people(session: AsyncSession, update_id: uuid.UUID, *, limit: int, offset: int) -> list[tuple[AppUpdateDevice, User]]:
    query = (
        select(AppUpdateDevice, User).join(User, User.id == AppUpdateDevice.user_id).where(AppUpdateDevice.update_id == update_id, User.is_test.is_(False))
        .order_by(AppUpdateDevice.seen_at.desc()).limit(limit).offset(offset)
    )
    return [(row[0], row[1]) for row in (await session.execute(query)).all()]


async def switch(session: AsyncSession, update_id: uuid.UUID, state: str, *, staff: User) -> AppUpdate:
    """**إيقافٌ أو رجوعٌ أو تشغيل** — لأحدثِ تحديثٍ في حزمته وحدَه: الأقدمُ لا يصل أحداً أصلاً. والحفظُ على المستدعي."""
    from app.services import audit

    row = await session.scalar(select(AppUpdate).where(AppUpdate.id == update_id).with_for_update())
    if row is None:
        raise NotFound("لا تحديثَ بهذا المعرّف")
    newest = await session.scalar(
        select(AppUpdate.id).where(AppUpdate.app == row.app, AppUpdate.runtime == row.runtime).order_by(AppUpdate.published_at.desc()).limit(1)
    )
    if newest != row.id:
        raise Conflict("صدر بعده تحديثٌ أحدث — تحكّم به هو")
    if row.state == "reverted" and state != "reverted":
        # الرجوعُ خرج إلى الهواتف بتاريخٍ أحدث، فالقديمُ لا تقبله ثانية
        raise Conflict("أُرجع هذا التحديث، ولا يُعاد — الإصلاح يصل تحديثاً جديداً")
    if row.state != state:
        before, row.state = row.state, state
        row.state_at = datetime.now(UTC)
        await audit.record(
            session, actor=staff, action=AuditAction.UPDATE, entity_type="app_update", entity_id=row.id,
            details={"app": row.app, "bundle": row.bundle}, changes={"state": {"from": before, "to": state}},
        )
    forget()
    return row
