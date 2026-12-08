"""**بطاقاتُ «كابتن مؤسِّس»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع، SPEC §١٤٩).

* **رمزُ الشهادة يصدر مرّةً ويثبت**، وصفحةُ التحقّق العامّة تعرض **أربعةً لا غير** — وتقول «ملغاة» إن لم يعد مؤسِّساً بالرقم.
* **التصديرُ من اللوحة بصلاحيّة `founders.export`** (حسّاسة: المشرفُ بافتراضه لا يملكها)، **وكلُّ تنزيلٍ قيدُ تدقيق**.
* **توقيعُ المالك**: للمالك وحدَه، وPNG شفّافٌ وحدَه.
"""

from __future__ import annotations

import struct
import zlib
from datetime import UTC, datetime

from httpx import AsyncClient
from sqlalchemy import delete, func, select

from app.models.audit import AdminAuditLog
from app.models.enums import CountryCode
from app.models.founder import Founder
from tests.helpers import approved_driver


def _png(color_type: int) -> bytes:
    """صورةُ PNG من بكسلٍ واحد — `color_type` ٦ شفّافة، و٢ بلا شفافيّة."""
    channels = 4 if color_type == 6 else 3
    raw = b"\x00" + b"\x00" * channels
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, color_type, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


async def _founder(client: AsyncClient, session_factory) -> dict:
    made = await approved_driver(client, session_factory)
    async with session_factory() as session:
        session.add(Founder(driver_id=made["driver_id"], country_code=CountryCode.JO, number=7, founded_at=datetime.now(UTC)))
        await session.commit()
    return made


async def test_certificate_code_is_stable_and_verify_shows_four_fields_then_revoked(
    client: AsyncClient, session_factory
) -> None:
    made = await _founder(client, session_factory)
    first = (await client.get("/drivers/me/founder", headers=made["headers"])).json()
    again = (await client.get("/drivers/me/founder", headers=made["headers"])).json()
    code = first["certificate_code"]
    assert code and len(code) == 10 and again["certificate_code"] == code
    assert first["country_code"] == "JO" and first["has_signature"] is False

    public = await client.get(f"/public/founders/verify/{code}")
    assert public.status_code == 200, public.text
    body = public.json()
    assert set(body) == {"first_name", "number", "country_code", "status"}
    assert body["number"] == 7 and body["status"] == "valid" and " " not in body["first_name"]
    assert (await client.get("/public/founders/verify/NOTACODE00")).status_code == 404

    async with session_factory() as session:
        await session.execute(delete(Founder).where(Founder.driver_id == made["driver_id"]))
        await session.commit()
    assert (await client.get(f"/public/founders/verify/{code}")).json()["status"] == "revoked"


async def test_export_needs_its_permission_and_every_download_is_audited(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    made = await _founder(client, session_factory)
    driver_id = made["driver_id"]
    assert (await client.get(f"/admin/drivers/{driver_id}/founder-card", headers=admin_headers)).status_code == 403
    card = await client.get(f"/admin/drivers/{driver_id}/founder-card", headers=owner_headers)
    assert card.status_code == 200, card.text
    mine = (await client.get("/drivers/me/founder", headers=made["headers"])).json()
    assert card.json()["certificate_code"] == mine["certificate_code"] and card.json()["number"] == 7

    for template in ("card_story", "certificate_pdf"):
        logged = await client.post(
            f"/admin/drivers/{driver_id}/founder-card/exports", json={"template": template}, headers=owner_headers
        )
        assert logged.status_code == 204, logged.text
    assert (
        await client.post(f"/admin/drivers/{driver_id}/founder-card/exports", json={"template": "x"}, headers=owner_headers)
    ).status_code in (400, 422)
    async with session_factory() as session:
        rows = (
            await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "founder_card_export"))
        ).all()
    assert sorted(row.details["template"] for row in rows) == ["card_story", "certificate_pdf"]
    assert all(row.details["driver_id"] == str(driver_id) for row in rows)


async def test_owner_signature_is_owner_only_and_transparent_png_only(
    client: AsyncClient, admin_headers: dict, owner_headers: dict, session_factory
) -> None:
    clear = {"file": ("sig.png", _png(6), "image/png")}
    assert (await client.put("/admin/brand/owner-signature", files=clear, headers=admin_headers)).status_code == 403
    flat = await client.put("/admin/brand/owner-signature", files={"file": ("sig.png", _png(2), "image/png")}, headers=owner_headers)
    assert flat.status_code in (400, 422), flat.text
    saved = await client.put("/admin/brand/owner-signature", files=clear, headers=owner_headers)
    assert saved.status_code == 200 and saved.json()["has_signature"] is True
    meta = (await client.get("/admin/brand/owner-signature/meta", headers=admin_headers)).json()
    assert meta["has_signature"] is True
    assert (await client.get("/admin/brand/owner-signature", headers=admin_headers)).content.startswith(b"\x89PNG")
    async with session_factory() as session:
        audits = await session.scalar(
            select(func.count()).select_from(AdminAuditLog).where(AdminAuditLog.entity_type == "brand_asset")
        )
    assert audits == 1
