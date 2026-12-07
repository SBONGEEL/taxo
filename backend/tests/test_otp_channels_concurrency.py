"""قفلُ ترتيب قنوات الرمز (`otp_channels.save_plan`، SPEC §١٣٧) — **يفشل بحذف القفل**.

ما يملكه القفلُ وحدَه: **سلسلةُ التدقيق**. حفظان متزامنان لدولةٍ واحدة يقرأ كلٌّ «القيمةَ قبلاً» ثمّ يكتب؛ بلا قفلٍ يقرأ كلاهما الأصلَ
فيقول القيدان «من الأصل إلى كذا» ويضيع أنّ أحدهما كتب فوق الآخر. **وبالقفل** «قبلاً» الثاني هو «بعداً» الأوّل.
والحفظُ الأوّلُ على دولةٍ بلا صفٍّ لا يسقط بخطأ تفرّد — يُدرج فارغاً بلا تعارضٍ ثمّ يُقفل.
"""

from __future__ import annotations

import asyncio
from itertools import permutations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import enable_whatsapp_provider

A = [{"id": "email", "enabled": True}, {"id": "wa:baileys-legacy", "enabled": True}]
B = [{"id": "wa:baileys-legacy", "enabled": True}, {"id": "email", "enabled": True}]
C = [{"id": "wa:baileys", "enabled": True}, {"id": "email", "enabled": True}]


def _ids(plan: list[dict]) -> list[str]:
    return [str(row["id"]) for row in plan]


async def _put(client: AsyncClient, headers: dict, plan: list[dict]):
    return await client.put("/admin/providers/otp-channels/DZ", json={"channels": plan}, headers=headers)


async def test_two_saves_at_once_chain_in_the_audit(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    await enable_whatsapp_provider(session_factory)

    # **الحفظُ الأوّلُ معاً على دولةٍ بلا صفّ** — لا خطأ تفرّد
    first = await asyncio.wait_for(asyncio.gather(_put(client, admin_headers, A), _put(client, admin_headers, B)), 30)
    assert [r.status_code for r in first] == [200, 200], [r.text for r in first]

    second = await asyncio.wait_for(asyncio.gather(_put(client, admin_headers, C), _put(client, admin_headers, A)), 30)
    assert [r.status_code for r in second] == [200, 200], [r.text for r in second]

    async with session_factory() as session:
        rows = (
            await session.scalars(
                select(AdminAuditLog)
                .where(AdminAuditLog.entity_type == "otp_channel_settings")
                .order_by(AdminAuditLog.created_at)
            )
        ).all()
    entries = [r.details for r in rows if r.details.get("country") == "DZ"]
    assert len(entries) == 4
    # **ترتيبٌ واحدٌ على الأقلّ يجعلها سلسلة**: يبدأ من «لا شيء»، وكلُّ «قبلاً» هو «بعداً» الذي سبقه. **ولا يُرتَّب بالوقت** —
    # `created_at` وقتُ بدء المعاملة لا وقتُ إيداعها، والمنتظرُ على القفل قد يكون بدأ أوّلاً. وبلا قفلٍ يقرأ اثنان الأصلَ نفسَه فلا سلسلة
    def chains(order: tuple[dict, ...]) -> bool:
        previous: list[str] = []
        for entry in order:
            if _ids(entry["before"]) != previous:
                return False
            previous = _ids(entry["after"])
        return True

    assert any(chains(order) for order in permutations(entries)), entries
