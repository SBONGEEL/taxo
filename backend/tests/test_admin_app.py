"""**تنزيلُ تطبيق المشرف** (تطبيقُ المشرف ٠٧/١٢، البند ٤): للطاقم وحدَه، وكلُّ تنزيلٍ في سجلّ التدقيق، وغيابُ الحزمة يُقال لا يُخفى."""

from __future__ import annotations

import hashlib
import json

from sqlalchemy import func, select

from app.models.audit import AdminAuditLog
from tests.helpers import RIDER, register


async def test_not_published_yet(client, admin_headers, document_storage):
    info = await client.get("/admin/admin-app", headers=admin_headers)
    assert info.status_code == 200 and info.json()["available"] is False
    assert (await client.get("/admin/admin-app/apk", headers=admin_headers)).status_code == 404


async def test_staff_downloads_and_it_is_audited(client, support_headers, document_storage, session_factory):
    folder = document_storage / "_admin_app"
    folder.mkdir(parents=True)
    body = b"PK\x03\x04 fake apk"
    (folder / "taxo-admin.apk").write_bytes(body)
    (folder / "taxo-admin.json").write_text(json.dumps({"version_name": "1.2.0", "version_code": 120}), encoding="utf-8")

    info = (await client.get("/admin/admin-app", headers=support_headers)).json()
    assert info["available"] is True and info["version_code"] == 120 and info["size"] == len(body)
    assert info["sha256"] == hashlib.sha256(body).hexdigest()

    response = await client.get("/admin/admin-app/apk", headers=support_headers)
    assert response.status_code == 200 and response.content == body
    assert response.headers["content-type"] == "application/vnd.android.package-archive"
    async with session_factory() as session:
        logged = await session.scalar(select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "admin_app"))
    assert logged == 1


async def test_rider_cannot_download(client, document_storage):
    rider = await register(client, RIDER)
    headers = {"Authorization": f"Bearer {rider['tokens']['access_token']}"}
    assert (await client.get("/admin/admin-app/apk", headers=headers)).status_code == 403
    assert (await client.get("/admin/admin-app/apk")).status_code == 401
