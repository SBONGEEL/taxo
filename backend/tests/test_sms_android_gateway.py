"""بوابةُ الرسائل على هاتف أندرويد (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٣، SPEC §١٣٧) — السلكُ وحدَه، بلا شبكة.

1. العقدُ نفسُه يختارها بـ`provider_name = android_gateway`، والمفتاحُ «اسمٌ:كلمة».
2. الإرسالُ يطلب الرقمَ والنصَّ ومدّةً لا تتجاوز عمرَ الرمز، **ولا نصَّ مكتبةٍ يصل الشاشة**.
3. الحالُ لا ترمي: هاتفٌ لا يُبلَغ يُقرأ «غيرُ متّصل» بسببه.
"""

from __future__ import annotations

import httpx
import pytest

from app.services.sms import AndroidSmsGateway, SmsError, SmsUnavailable, build_provider


def _response(status: int, payload: object) -> httpx.Response:
    return httpx.Response(status, json=payload, request=httpx.Request("GET", "http://gw"))


def test_the_contract_picks_the_android_wire() -> None:
    provider = build_provider(
        {"provider_name": "android_gateway", "endpoint": "https://gw.example/3rdparty/v1", "api_key": "u:p", "sender_id": ""}
    )
    assert isinstance(provider, AndroidSmsGateway)
    with pytest.raises(SmsUnavailable):
        build_provider({"provider_name": "android_gateway", "endpoint": "https://gw.example", "api_key": "nocolon"})


async def test_send_posts_the_number_and_the_text(monkeypatch) -> None:
    provider = AndroidSmsGateway(endpoint="https://gw.example/3rdparty/v1", credentials="u:p", device_id="dev1")
    seen: list[tuple[str, str, dict | None]] = []

    async def _request(method: str, path: str, payload: dict | None = None) -> httpx.Response:
        seen.append((method, path, payload))
        return _response(202, {"id": "msg-1", "state": "Pending"})

    monkeypatch.setattr(provider, "_request", _request)
    assert await provider.send("+962790000001", "رمزك 123456") == "msg-1"
    method, path, payload = seen[0]
    assert (method, path) == ("POST", "/message")
    assert payload["phoneNumbers"] == ["+962790000001"]
    assert payload["textMessage"] == {"text": "رمزك 123456"}
    assert payload["deviceId"] == "dev1"
    assert payload["ttl"] <= 300


async def test_a_refusal_is_arabic_not_the_library_text(monkeypatch) -> None:
    provider = AndroidSmsGateway(endpoint="https://gw.example", credentials="u:p")

    async def _request(method: str, path: str, payload: dict | None = None) -> httpx.Response:
        return _response(401, {"message": "Unauthorized"})

    monkeypatch.setattr(provider, "_request", _request)
    with pytest.raises(SmsError) as caught:
        await provider.send("+962790000001", "x")
    assert "Unauthorized" not in caught.value.message


async def test_status_reads_last_seen_and_never_raises(monkeypatch) -> None:
    from datetime import UTC, datetime

    provider = AndroidSmsGateway(endpoint="https://gw.example", credentials="u:p")
    now = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    async def _devices(method: str, path: str, payload: dict | None = None) -> httpx.Response:
        return _response(200, [{"id": "d", "lastSeen": now}])

    monkeypatch.setattr(provider, "_request", _devices)
    state = await provider.status()
    assert state["online"] is True and state["last_seen"] == now

    async def _down(method: str, path: str, payload: dict | None = None) -> httpx.Response:
        raise SmsError("بوابةُ الرسائل على الهاتف لا تُبلَغ")

    monkeypatch.setattr(provider, "_request", _down)
    state = await provider.status()
    assert state["online"] is False and state["error"]
