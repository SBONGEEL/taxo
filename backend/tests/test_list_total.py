"""**القوائمُ بعددها الحقيقيّ** (أمرُ المالك ٣٠/١٢، رابعاً): الترويسةُ تعدّ كلَّ ما طابق لا الصفحةَ المعروضة، ولا تُحسب لمن لا يرقّم."""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.list_total import HEADER
from tests.helpers import DRIVER, RIDER, approved_driver, register


async def _riders(client: AsyncClient, count: int) -> None:
    for index in range(count):
        await register(client, RIDER | {"phone": f"07960001{index:02d}", "name": f"راكب {index}"})


async def test_the_total_is_of_everything_that_matched_not_of_the_page(client: AsyncClient, admin_headers: dict) -> None:
    await _riders(client, 5)
    params = {"role": "rider", "country_code": "JO", "limit": 2, "offset": 0}
    first = await client.get("/admin/users", params=params, headers=admin_headers)
    assert (len(first.json()), first.headers[HEADER]) == (2, "5")
    last = await client.get("/admin/users", params=params | {"offset": 4}, headers=admin_headers)
    assert (len(last.json()), last.headers[HEADER]) == (1, "5")
    # **والبحثُ في الكلّ** — وعددُه عددُ ما طابق
    one = await client.get("/admin/users", params=params | {"q": "راكب 3"}, headers=admin_headers)
    assert (len(one.json()), one.headers[HEADER]) == (1, "1")
    # من لا يرقّم لا يُزاد عليه عدّ
    assert HEADER not in (await client.get("/admin/users", params={"role": "rider"}, headers=admin_headers)).headers

    counts = (await client.get("/admin/users/counts", headers=admin_headers)).json()
    assert counts == {"total": 5, "by_country": {"JO": 5, "LY": 0, "DZ": 0}}


@pytest.mark.parametrize(
    "path",
    ["/admin/drivers", "/admin/rides", "/admin/payments", "/admin/subscriptions", "/admin/payment-requests", "/admin/transfers",
     "/admin/referrals", "/admin/campaigns", "/admin/withdrawals", "/admin/topups", "/admin/chat-rooms", "/admin/chat-reports",
     "/admin/settings/audit-logs", "/admin/cancellation-charges", "/admin/drivers/advances", "/admin/drivers/debts", "/admin/cliq"],
)
async def test_every_panel_list_says_its_total(client: AsyncClient, session_factory, owner_headers: dict, path: str) -> None:
    await approved_driver(client, session_factory, DRIVER)
    answer = await client.get(path, params={"limit": 1, "offset": 0}, headers=owner_headers)
    assert answer.status_code == 200, answer.text
    assert int(answer.headers[HEADER]) >= len(answer.json())


def test_the_counter_never_stands_in_front_of_a_live_socket() -> None:
    """**المقبسُ لا طلبَ فيه** — اعتمادٌ على الراوتر يطلب `Request` يرفض كلَّ اتّصالٍ حيٍّ بـ٥٠٠ (وُجد على S21 ٣٠/١٢ قبل النشر)."""
    from starlette.testclient import TestClient
    from starlette.websockets import WebSocketDisconnect

    from app.main import app

    # بلا رمزٍ يُرفض برمز المصادقة لا بخطأ خادم — ولا يُفتح عمرُ التطبيق (قاعدةٌ وredis) هنا
    for path in ("/api/v1/ws/driver", "/api/v1/ws/rider"):
        with pytest.raises(WebSocketDisconnect) as refused, TestClient(app).websocket_connect(path) as socket:
            socket.receive_json()
        assert refused.value.code != 1011
