"""**كلُّ حقلٍ في ملفّ الكابتن يتغيّر في الاتجاهين ويُخزَّن** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢).

**والعطبُ الذي بدأ به**: الجنسُ من «أنثى» إلى «ذكر» يشترط الخادمُ له سبباً (قرارُ ٢٠٢٦-٠٨-١٣) واللوحةُ لا ترسله — فيُردّ ولا يعود.
والقيمةُ تُقرأ بعد كلِّ كتابةٍ من الخادم لا من جواب الكتابة، **والتدقيقُ يحمل القديمَ والجديد**.
"""

from __future__ import annotations

from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import DRIVER, approved_driver


async def _row(client: AsyncClient, headers: dict, driver_id: str) -> dict:
    rows = (await client.get("/admin/drivers", params={"driver_id": driver_id}, headers=headers)).json()
    assert len(rows) == 1
    return rows[0]


async def test_gender_goes_both_ways_and_is_audited_with_old_and_new(
    client: AsyncClient, admin_headers: dict, session_factory
) -> None:
    captain = await approved_driver(client, session_factory, DRIVER)
    driver_id = str(captain["driver_id"])

    for value in ("female",):
        put = await client.put(f"/admin/drivers/{driver_id}/gender", json={"gender": value}, headers=admin_headers)
        assert put.status_code == 200, put.text
        assert (await _row(client, admin_headers, driver_id))["gender"] == "female"

    # **بلا سببٍ يُردّ بنصٍّ واضح** — لا فشلَ صامت
    refused = await client.put(f"/admin/drivers/{driver_id}/gender", json={"gender": "male"}, headers=admin_headers)
    assert refused.status_code == 422, refused.text
    # **وبسببٍ يعود** — كما ترسله اللوحةُ الآن
    back = await client.put(
        f"/admin/drivers/{driver_id}/gender", json={"gender": "male", "reason": "الهويةُ تقول ذكر"}, headers=admin_headers
    )
    assert back.status_code == 200, back.text
    assert (await _row(client, admin_headers, driver_id))["gender"] == "male"
    again = await client.put(f"/admin/drivers/{driver_id}/gender", json={"gender": "female"}, headers=admin_headers)
    assert again.status_code == 200
    assert (await _row(client, admin_headers, driver_id))["gender"] == "female"

    async with session_factory() as session:
        logs = (
            await session.scalars(
                select(AdminAuditLog).where(AdminAuditLog.entity_type == "user").order_by(AdminAuditLog.created_at)
            )
        ).all()
        moves = [log.details["changes"]["gender"] for log in logs if "gender" in (log.details or {}).get("changes", {})]
        assert [(m["from"], m["to"]) for m in moves][-2:] == [("female", "male"), ("male", "female")]


async def test_inspection_and_block_go_both_ways(client: AsyncClient, admin_headers: dict, session_factory) -> None:
    captain = await approved_driver(client, session_factory, DRIVER)
    driver_id, user_id = str(captain["driver_id"]), captain["user_id"]

    assert (await client.post(f"/admin/drivers/{driver_id}/inspection/pass", headers=admin_headers)).status_code == 200
    assert (await _row(client, admin_headers, driver_id))["inspection_passed_at"] is not None
    cleared = await client.delete(f"/admin/drivers/{driver_id}/inspection", headers=admin_headers)
    assert cleared.status_code == 200, cleared.text
    assert (await _row(client, admin_headers, driver_id))["inspection_passed_at"] is None

    blocked = await client.post(f"/admin/users/{user_id}/block", json={"reason": "اختبار"}, headers=admin_headers)
    assert blocked.status_code == 200, blocked.text
    assert blocked.json()["is_blocked"] is True
    unblocked = await client.post(f"/admin/users/{user_id}/unblock", json={"reason": None}, headers=admin_headers)
    assert unblocked.status_code == 200, unblocked.text
    assert unblocked.json()["is_blocked"] is False
