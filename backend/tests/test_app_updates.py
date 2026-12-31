"""**التحديثُ المباشر** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع) — ما يصل الهاتف، ومتى لا يصل، والإيقافُ والرجوعُ من اللوحة، والنشرُ الذي يرفض ما ليس منّا."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import NameOID
from httpx import AsyncClient

from app.core.config import settings
from app.services import app_updates
from scripts import app_update_publish
from tests.helpers import RIDER, auth, register


@pytest.fixture(autouse=True)
def _fresh(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    monkeypatch.setattr(settings, "document_storage_root", tmp_path / "documents")
    monkeypatch.setattr(app_updates, "CACHE_SECONDS", 0)
    app_updates.forget()


@pytest.fixture(scope="module")
def ours() -> tuple[rsa.RSAPrivateKey, str]:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "TAXO")])
    now = datetime.now(UTC)
    certificate = (
        x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
        .not_valid_before(now - timedelta(days=1)).not_valid_after(now + timedelta(days=9)).sign(key, hashes.SHA256())
    )
    return key, certificate.public_bytes(serialization.Encoding.PEM).decode()


def _pack(folder: Path, ours, *, code: bytes, bundle: int, previous: dict | None = None, at: datetime | None = None) -> dict:
    """حزمةٌ كما يخرجها `rn/tools/live-pack.mjs`."""
    key, certificate = ours

    def sign(body: str) -> str:
        return f'sig="{base64.b64encode(key.sign(body.encode(), padding.PKCS1v15(), hashes.SHA256())).decode()}", keyid="main"'

    (folder / "assets").mkdir(parents=True)
    name = f"{hashlib.sha256(code).hexdigest()}.js"
    (folder / "assets" / name).write_bytes(code)
    made = at or datetime.now(UTC)
    after = (made + timedelta(seconds=1)).isoformat().replace("+00:00", "Z")
    launch = {
        "hash": base64.urlsafe_b64encode(hashlib.sha256(code).digest()).decode().rstrip("="), "key": hashlib.md5(code).hexdigest(),
        "contentType": "application/javascript", "url": f"https://api.example/api/v1/app-updates/assets/{name}",
    }
    body = json.dumps({"id": str(uuid.uuid4()), "createdAt": made.isoformat().replace("+00:00", "Z"), "runtimeVersion": "1", "launchAsset": launch, "assets": [], "metadata": {}, "extra": {}})
    embedded = json.dumps({"type": "rollBackToEmbedded", "parameters": {"commitTime": after}})
    out = {
        "app": "rider", "bundle": bundle, "commit": "abc1234", "notes": "تجربة", "certificate": certificate, "body": body, "signature": sign(body),
        "embedded_body": embedded, "embedded_signature": sign(embedded),
    }
    if previous is not None:
        undo = json.dumps(json.loads(previous["body"]) | {"id": str(uuid.uuid4()), "createdAt": after})
        out |= {"undo_body": undo, "undo_signature": sign(undo)}
    (folder / "update.json").write_text(json.dumps(out), encoding="utf-8")
    return out


async def _ask(client: AsyncClient, current: str | None = None, bad: str | None = None, runtime: str = "1", app: str = "rider"):
    headers = {"expo-protocol-version": "1", "expo-platform": "android", "expo-runtime-version": runtime, "expo-expect-signature": 'sig, keyid="main", alg="rsa-v1_5-sha256"'}
    if current:
        headers["expo-current-update-id"] = current
    if bad:
        headers["expo-extra-params"] = f'bad="{bad}"'
    return await client.get(f"/app-updates/{app}/manifest", headers=headers)


async def test_nothing_published_is_nothing_new(client: AsyncClient) -> None:
    answer = await _ask(client)
    assert answer.status_code == 204 and answer.headers["expo-protocol-version"] == "1"


async def test_the_phone_gets_exactly_what_was_signed(client: AsyncClient, tmp_path: Path, ours) -> None:
    pack = _pack(tmp_path / "one", ours, code=b"first", bundle=10)
    await app_update_publish.publish(tmp_path / "one", check=False)
    answer = await _ask(client)
    assert answer.status_code == 200 and answer.text == pack["body"] and answer.headers["expo-signature"] == pack["signature"]
    assert answer.headers["content-type"].startswith("application/expo+json")
    # الملفُّ يُحمل سنةً في شبكة التوزيع — ولا اسمَ يخرج من المجلّد
    url = json.loads(answer.text)["launchAsset"]["url"].split("/api/v1", 1)[1]
    got = await client.get(url)
    assert got.content == b"first" and "immutable" in got.headers["cache-control"]
    for wrong in ("..%2f..%2fetc%2fpasswd", "update.json", "0" * 64 + ".exe", "0" * 64 + ".js"):
        assert (await client.get(f"/app-updates/assets/{wrong}")).status_code == 404
    # عليه الآن ⇐ لا جديد · وحزمةٌ أخرى لا يصلها ما لا تحمله
    assert (await _ask(client, current=json.loads(pack["body"])["id"])).status_code == 204
    assert (await _ask(client, runtime="2")).status_code == 204
    assert (await _ask(client, app="captain")).status_code == 204
    assert (await _ask(client, app="other")).status_code == 404


async def test_a_phone_it_broke_on_is_sent_back_alone(client: AsyncClient, tmp_path: Path, ours) -> None:
    """الأوّلُ يعود إلى ما في الحزمة، والثاني إلى الأوّل — **وغيرُه يبقى يصله**."""
    first = _pack(tmp_path / "one", ours, code=b"first", bundle=10, at=datetime.now(UTC) - timedelta(minutes=5))
    await app_update_publish.publish(tmp_path / "one", check=False)
    one = json.loads(first["body"])["id"]
    back = await _ask(client, current=one, bad=one)
    assert back.headers["content-type"].startswith("multipart/mixed") and first["embedded_body"] in back.text and first["embedded_signature"] in back.text
    assert 'name="directive"' in back.text
    second = _pack(tmp_path / "two", ours, code=b"second", bundle=11, previous=first)
    await app_update_publish.publish(tmp_path / "two", check=False)
    two = json.loads(second["body"])["id"]
    assert (await _ask(client, current=two, bad=two)).text == second["undo_body"]
    assert (await _ask(client, current=one)).text == second["body"]
    # ومن علّم سابقاً فاشلاً يصله الجديد
    assert (await _ask(client, current=None, bad=one)).text == second["body"]


async def test_the_owner_sees_who_has_it_and_stops_or_reverts(
    client: AsyncClient, tmp_path: Path, ours, owner_headers, admin_headers
) -> None:
    first = _pack(tmp_path / "one", ours, code=b"first", bundle=10, at=datetime.now(UTC) - timedelta(minutes=5))
    await app_update_publish.publish(tmp_path / "one", check=False)
    second = _pack(tmp_path / "two", ours, code=b"second", bundle=11, previous=first)
    await app_update_publish.publish(tmp_path / "two", check=False)
    one, two = json.loads(first["body"])["id"], json.loads(second["body"])["id"]
    rider = auth(await register(client, RIDER))
    for update in (one, two, two):
        said = await client.post("/app-updates/rider/running", json={"update_id": update, "bundle": 11, "build": 9, "device_id": "phone-number-1"}, headers=rider)
        assert said.status_code == 204, said.text
    said = await client.post("/app-updates/rider/running", json={"update_id": None, "bundle": 9, "build": 9, "device_id": "phone-number-2"}, headers=rider)
    assert said.status_code == 204

    rows = (await client.get("/admin/app-updates", headers=admin_headers)).json()
    assert [(r["id"], r["newest"], r["on_it"], r["of"], r["by_country"]) for r in rows] == [(two, True, 1, 2, {"JO": 1}), (one, False, 0, 2, {})]
    people = (await client.get(f"/admin/app-updates/{two}/people", headers=admin_headers)).json()
    assert [p["name"] for p in people] == [RIDER["name"]]

    async def put(update: str, state: str, headers: dict):
        return await client.post(f"/admin/app-updates/{update}/state", json={"state": state}, headers=headers)

    assert (await put(two, "stopped", admin_headers)).status_code == 403
    assert (await put(one, "stopped", owner_headers)).status_code == 409
    # أوقفه: من لم يصله لا يصله، ومن عليه يبقى
    assert (await put(two, "stopped", owner_headers)).json()["state"] == "stopped"
    assert (await _ask(client, current=one)).status_code == 204 and (await _ask(client, current=two)).status_code == 204
    assert (await put(two, "live", owner_headers)).status_code == 200
    assert (await _ask(client, current=one)).text == second["body"]
    # ارجع: الكلُّ إلى ما قبله — ولا يُعاد ما أُرجع
    assert (await put(two, "reverted", owner_headers)).status_code == 200
    assert (await _ask(client, current=two)).text == second["undo_body"]
    assert (await put(two, "live", owner_headers)).status_code == 409


async def test_stop_and_revert_together_never_bring_it_back(client: AsyncClient, tmp_path: Path, ours, owner_headers) -> None:
    """**رجوعٌ وإيقافٌ وتشغيلٌ معاً** — القفلُ في `app_updates.switch`: متى أُرجع لا يعود، مهما كان ترتيبُها."""
    pack = _pack(tmp_path / "one", ours, code=b"first", bundle=10)
    await app_update_publish.publish(tmp_path / "one", check=False)
    update = json.loads(pack["body"])["id"]
    answers = await asyncio.gather(
        *[client.post(f"/admin/app-updates/{update}/state", json={"state": state}, headers=owner_headers) for state in ("stopped", "reverted", "live", "live")]
    )
    assert {a.status_code for a in answers} <= {200, 409}
    assert (await client.get("/admin/app-updates", headers=owner_headers)).json()[0]["state"] == "reverted"


async def test_what_is_not_ours_is_never_published(tmp_path: Path, ours) -> None:
    pack = _pack(tmp_path / "one", ours, code=b"first", bundle=10)
    path = tmp_path / "one" / "update.json"
    path.write_text(json.dumps(pack | {"body": pack["body"].replace('"metadata": {}', '"metadata": {"x": 1}')}), encoding="utf-8")
    with pytest.raises(Exception):
        await app_update_publish.publish(tmp_path / "one", check=False)
    path.write_text(json.dumps(pack), encoding="utf-8")
    next((tmp_path / "one" / "assets").iterdir()).write_bytes(b"tampered")
    with pytest.raises(SystemExit):
        await app_update_publish.publish(tmp_path / "one", check=False)
