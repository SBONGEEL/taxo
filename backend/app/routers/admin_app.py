"""**تنزيلُ تطبيق المشرف من صفحةٍ محميّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٤، SPEC §١٣٩).

التطبيقُ لا يذهب إلى Play، **ورابطٌ عامٌّ يُنزّله منه أيُّ أحد**: فالحزمةُ في مجلّد الوثائق (`_admin_app/taxo-admin.apk` — خارج الشجرة، وفي
النسخة الاحتياطيّة مع الوثائق) **ولا تُخدَم إلا لحسابٍ من الطاقم** (مشرف · دعم) بجلسته، **وكلُّ تنزيلٍ قيدٌ في سجلّ التدقيق**.
وبجانبها `taxo-admin.json` (رقمُ الإصدار واسمُه) يكتبه `scripts/publish-admin-apk.sh` حين ينشرها — **والبصمةُ تُحسب هنا من الملفّ** لا تُنقل.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.core import storage
from app.core.deps import DbSession, StaffUser
from app.core.exceptions import NotFound
from app.models.enums import AuditAction
from app.services import audit

router = APIRouter(prefix="/admin/admin-app", tags=["admin"])

FOLDER = "_admin_app"
APK = "taxo-admin.apk"
META = "taxo-admin.json"


class AdminAppOut(BaseModel):
    available: bool
    version_name: str | None = None
    version_code: int | None = None
    size: int | None = None
    sha256: str | None = None
    published_at: datetime | None = None


def _apk():
    return storage.root() / FOLDER / APK


@router.get("", response_model=AdminAppOut)
async def admin_app_info(_: StaffUser) -> AdminAppOut:
    path = _apk()
    if not path.is_file():
        return AdminAppOut(available=False)
    meta: dict = {}
    try:
        meta = json.loads((path.parent / META).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        meta = {}
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    stat = path.stat()
    return AdminAppOut(
        available=True,
        version_name=str(meta["version_name"]) if meta.get("version_name") else None,
        version_code=int(meta["version_code"]) if str(meta.get("version_code", "")).isdigit() else None,
        size=stat.st_size,
        sha256=digest.hexdigest(),
        published_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc),
    )


@router.get("/apk")
async def download_admin_app(session: DbSession, actor: StaffUser) -> FileResponse:
    path = _apk()
    if not path.is_file():
        raise NotFound("لم تُنشر حزمةُ تطبيق المشرف بعد")
    await audit.record(session, actor=actor, action=AuditAction.READ, entity_type="admin_app", entity_id=None, details={"file": APK})
    await session.commit()
    return FileResponse(
        path,
        media_type="application/vnd.android.package-archive",
        filename=APK,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
