"""**ماسحُ الوثائق فوق بابِ الرفع** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٢) — الماسحُ في الهاتف يُخرج JPEG أو PDF متعدّدَ الصفحات،
والبابُ (`PUT /admin/drivers/{id}/documents/{type}`) هو الحارس: **صلاحيّةُ `users.manage`**، **وفحصُ الملفّ بتوقيعه لا باسمه**،
**وقيدُ تدقيقٍ باسم المشرف**، **والوثيقةُ تدخل المراجعةَ العاديّة** (`pending`) لا اعتمادٌ ضمنيّ."""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from app.models.driver import DriverDocument
from tests.helpers import real_jpeg


def _scanned_pdf(pages: int) -> bytes:
    """PDF كما يكتبه الماسح (`lib/scan-image.ts`): صفحةٌ لكلِّ صورة JPEG بـ`DCTDecode`."""
    image = real_jpeg()
    parts = [b"%PDF-1.4\n"]
    kids = " ".join(f"{3 + i * 2} 0 R" for i in range(pages))
    parts.append(f"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Count {pages} /Kids [{kids}] >> endobj\n".encode())
    for i in range(pages):
        page, img = 3 + i * 2, 4 + i * 2
        parts.append(f"{page} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 100 60] /Resources << /XObject << /Im0 {img} 0 R >> >> >> endobj\n".encode())
        parts.append(f"{img} 0 obj << /Type /XObject /Subtype /Image /Filter /DCTDecode /Length {len(image)} >>\nstream\n".encode() + image + b"\nendstream endobj\n")
    parts.append(b"trailer << /Root 1 0 R >>\n%%EOF\n")
    return b"".join(parts)


async def _captain(client: AsyncClient, admin_headers: dict) -> str:
    made = await client.post(
        "/admin/accounts",
        json={"role": "driver", "country_code": "JO", "phone": "0795656565", "name": "كابتن الماسح"},
        headers=admin_headers,
    )
    assert made.status_code == 201, made.text
    return made.json()["driver_id"]


async def test_the_scanner_door_needs_the_permission_checks_the_file_and_enters_review(
    client: AsyncClient, admin_headers: dict, support_headers: dict, session_factory
) -> None:
    driver_id = await _captain(client, admin_headers)
    url = f"/admin/drivers/{driver_id}/documents/national_id"

    # **بلا `users.manage` لا رفع** — موظّفُ الدعم يرى ولا يرفع عن أحد
    denied = await client.put(url, files={"file": ("scan.jpg", real_jpeg(), "image/jpeg")}, headers=support_headers)
    assert denied.status_code == 403, denied.text

    # **التوقيعُ لا الاسم**: نصٌّ باسم PDF يُرفض
    fake = await client.put(url, files={"file": ("scan.pdf", b"not a document at all", "application/pdf")}, headers=admin_headers)
    assert fake.status_code in (415, 422), fake.text

    # **وجهان في PDF واحد** — كما يُخرجه الماسح — يدخلان المراجعة
    scanned = await client.put(url, files={"file": ("scan.pdf", _scanned_pdf(2), "application/pdf")}, headers=admin_headers)
    assert scanned.status_code == 200, scanned.text
    assert scanned.json()["document"]["review_status"] == "pending"

    async with session_factory() as session:
        documents = (await session.scalars(select(DriverDocument))).all()
        assert len(documents) == 1 and documents[0].content_type == "application/pdf"
        audited = (
            await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "driver_document"))
        ).all()
        # **قيدٌ واحدٌ للرفع المقبول وحدَه** — المرفوضُ لم يكتب شيئاً
        assert len(audited) == 1 and audited[0].details["by_admin"] is True and audited[0].details["doc_type"] == "national_id"
