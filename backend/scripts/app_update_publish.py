"""**ينشر تحديثاً مباشراً موقَّعاً** — داخل حاوية الخلفيّة: `python scripts/app_update_publish.py <مجلّدُ الحزمة> [--check]`.

المجلّدُ كما تخرجه `rn/tools/live-pack.mjs`: `update.json` (النصوصُ وتواقيعُها) و`assets/` بأسماء البصمات.

**ولا يُدخَل شيءٌ لم يُتحقَّق منه هنا**: كلُّ توقيعٍ بالشهادة التي في التطبيق نفسِها، وكلُّ ملفٍّ ببصمته، وكلُّ رابطٍ بملفٍّ موجود. والملفّاتُ تُنسخ قبل
الصفّ — فلا يصل هاتفاً تحديثٌ ينقصه ملفّ.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import re
import shutil
import sys
import uuid
from datetime import datetime
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.app_update import AppUpdate
from app.services import app_updates

SIG = re.compile(r'^sig="([^"]+)", keyid="main"$')


def verify(certificate: x509.Certificate, body: str, signature: str) -> None:
    found = SIG.match(signature)
    if not found:
        raise SystemExit("✗ توقيعٌ بغير شكله")
    certificate.public_key().verify(base64.b64decode(found.group(1)), body.encode(), padding.PKCS1v15(), hashes.SHA256())


def files_of(body: str) -> list[tuple[str, str]]:
    manifest = json.loads(body)
    return [(asset["url"].rsplit("/", 1)[1], asset["hash"]) for asset in [manifest["launchAsset"], *manifest["assets"]]]


def load(folder: Path) -> tuple[dict, int]:
    data = json.loads((folder / "update.json").read_text(encoding="utf-8"))
    certificate = x509.load_pem_x509_certificate(data["certificate"].encode())
    pairs = [("body", "signature"), ("embedded_body", "embedded_signature")] + ([("undo_body", "undo_signature")] if data.get("undo_body") else [])
    for body, signature in pairs:
        verify(certificate, data[body], data[signature])
    size = 0
    for body in ("body", "undo_body"):
        for name, wanted in files_of(data[body]) if data.get(body) else []:
            local, kept = folder / "assets" / name, app_updates.folder() / name
            path = local if local.is_file() else kept
            if not path.is_file():
                raise SystemExit(f"✗ ملفٌّ ناقص: {name}")
            raw = path.read_bytes()
            if base64.urlsafe_b64encode(hashlib.sha256(raw).digest()).decode().rstrip("=") != wanted or name.rsplit(".", 1)[1] not in app_updates.TYPES:
                raise SystemExit(f"✗ بصمةٌ لا تطابق أو نوعٌ لا يُخدم: {name}")
            size += len(raw) if body == "body" else 0
    return data, size


async def publish(folder: Path, check: bool) -> None:
    data, size = load(folder)
    manifest = json.loads(data["body"])
    # **ما أُرجع لا يصير «سابقاً»**: من ضغط «ارجع للسابق» بعد هذا التحديث يعود إلى سليمٍ لا إلى المعطوب نفسِه
    if data.get("undo_body"):
        back = json.loads(data["undo_body"])["launchAsset"]["hash"]
        async with SessionLocal() as session:
            for row in await session.scalars(select(AppUpdate).where(AppUpdate.app == data["app"], AppUpdate.state == "reverted")):
                if json.loads(row.body)["launchAsset"]["hash"] == back:
                    raise SystemExit(f"✗ السابقُ في هذه الحزمة أُرجع ({row.bundle}) — وقّعها على ما قبله: TAXO_LIVE_PREVIOUS")
    print(f"✓ التواقيعُ والبصمات: {data['app']} {data['bundle']} · {len(manifest['assets']) + 1} ملفّاً · {size} بايت")
    if check:
        return
    target = app_updates.folder()
    target.mkdir(parents=True, exist_ok=True)
    for path in (folder / "assets").iterdir():
        if not (target / path.name).exists():
            part = target / f".{path.name}.part"
            shutil.copyfile(path, part)
            part.rename(target / path.name)
    async with SessionLocal() as session:
        session.add(
            AppUpdate(
                id=uuid.UUID(manifest["id"]), app=data["app"], runtime=manifest["runtimeVersion"], bundle=data["bundle"], commit=data["commit"],
                notes=data.get("notes", "")[:400], size_bytes=size, published_at=datetime.fromisoformat(manifest["createdAt"].replace("Z", "+00:00")),
                **{name: data.get(name) for name in ("body", "signature", "undo_body", "undo_signature", "embedded_body", "embedded_signature")},
            )
        )
        await session.commit()
    print(f"✓ نُشر: {manifest['id']}")


if __name__ == "__main__":
    asyncio.run(publish(Path(sys.argv[1]), "--check" in sys.argv))
