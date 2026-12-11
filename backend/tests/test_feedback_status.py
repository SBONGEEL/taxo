"""**«شاركنا ملاحظاتك» و«ملاحظاتي»** (SPEC §١٦٢/٦) — النوعُ وطرازُ الجهاز، والحالاتُ الثلاث كما يراها المرسل (وصلت · قيد المتابعة ·
تمّ الرد)، **وكلُّ حسابٍ يرى ملاحظاتِه وحدَها**، والردُّ والمتابعةُ بقيد تدقيقٍ لا يحفظ نصَّ الردّ.
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.models.audit import AdminAuditLog
from tests.helpers import OTHER_RIDER, RIDER, auth, register

pytestmark = pytest.mark.asyncio


async def _send(client: AsyncClient, headers: dict, **over):
    body = {"app": "rider", "message": "الخريطة بطيئة شوي", "kind": "problem", "device_model": "SM-G991B", "app_version": "2.0+1787"}
    body.update(over)
    return await client.post("/feedback", data=body, headers=headers)


async def test_kind_and_device_reach_the_panel_and_bad_kind_is_refused(client: AsyncClient, admin_headers) -> None:
    rider = auth(await register(client, RIDER))
    assert (await _send(client, rider)).status_code == 201
    assert (await _send(client, rider, kind="complaint")).status_code == 422
    page = (await client.get("/admin/feedback", headers=admin_headers)).json()
    item = next(row for row in page["items"] if row["message"] == "الخريطة بطيئة شوي")
    assert item["kind"] == "problem" and item["device_model"] == "SM-G991B" and item["state"] == "new"


async def test_mine_shows_own_notes_with_state_and_reply(client: AsyncClient, admin_headers, session_factory) -> None:
    rider = auth(await register(client, RIDER))
    other = auth(await register(client, OTHER_RIDER))
    first = (await _send(client, rider, message="اقتراح أوّل", kind="suggestion")).json()
    second = (await _send(client, rider, message="مشكلة ثانية")).json()
    await _send(client, other, message="ملاحظةُ غيره")

    mine = (await client.get("/feedback/mine", params={"app": "rider"}, headers=rider)).json()
    assert [row["message"] for row in mine] == ["مشكلة ثانية", "اقتراح أوّل"]
    assert all(row["state"] == "new" for row in mine)
    assert (await client.get("/feedback/mine", params={"app": "driver"}, headers=rider)).json() == []

    progress = await client.post(f"/admin/feedback/{second['id']}/in-progress", headers=admin_headers)
    assert progress.status_code == 200 and progress.json()["state"] == "in_progress"
    assert (await client.post(f"/admin/feedback/{first['id']}/reply", json={"reply": ""}, headers=admin_headers)).status_code == 422
    replied = await client.post(f"/admin/feedback/{first['id']}/reply", json={"reply": "شكراً إلك، أضفناها للخطة."}, headers=admin_headers)
    assert replied.status_code == 200 and replied.json()["state"] == "replied" and replied.json()["handled_at"] is not None

    mine = {row["message"]: row for row in (await client.get("/feedback/mine", params={"app": "rider"}, headers=rider)).json()}
    assert mine["مشكلة ثانية"]["state"] == "in_progress"
    assert mine["اقتراح أوّل"]["state"] == "replied" and mine["اقتراح أوّل"]["reply"] == "شكراً إلك، أضفناها للخطة."
    # **ما رُدّ عليه لا يعود إلى المتابعة**
    again = await client.post(f"/admin/feedback/{first['id']}/in-progress", headers=admin_headers)
    assert again.json()["state"] == "replied"

    # **الفلاترُ الجديدة** في اللوحة
    states = (await client.get("/admin/feedback", params={"status": "replied"}, headers=admin_headers)).json()
    assert [row["id"] for row in states["items"]] == [first["id"]]

    # **والتدقيقُ يحفظ أنّ ردّاً كُتب لا نصَّه**
    async with session_factory() as session:
        logs = list(await session.scalars(select(AdminAuditLog).where(AdminAuditLog.entity_type == "app_feedback")))
        assert logs and not any("أضفناها" in str(log.details) for log in logs)

    # **والراكبُ لا يكتب ردّاً**
    assert (await client.post(f"/admin/feedback/{first['id']}/reply", json={"reply": "x"}, headers=rider)).status_code == 403
