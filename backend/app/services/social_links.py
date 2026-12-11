"""**«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ UU7a المعتمدة؛ SPEC §١٦٣).

**القاعدةُ الواحدة**: لا يظهر في دولةٍ إلا ما ضُبط لها، **ولا قسمَ «تابعنا» في دولةٍ بلا حسابٍ ظاهر** — فالتطبيقُ والموقعُ يخفيانه
حين تعود القائمةُ فارغة. والدولةُ في التطبيقين **دولةُ حساب المستخدم**، وفي الموقع **سوقُ نسخته** (`site.SITE_COUNTRY`).

**والرابطُ يُفحص قبل أن يُكتب** (`validate_url`): `https` وحدَه، ونطاقُ منصّته وحدَه، **ولا واتساب أبداً** — روابطُ مجموعات واتساب
ممنوعةٌ بأمر المالك في كلِّ مكان، فتُرفض باسمها ولو جاءت تحت أيِّ منصّة.

**ولا حذفَ**: الإخفاءُ يكفي ويُرجَع عنه. **وكلُّ إضافةٍ وتعديلٍ وإخفاءٍ وترتيبٍ قيدُ تدقيقٍ** في `admin_audit_logs` باسم المشرف
(`ENTITY`)، في معاملة التغيير نفسِها. **ولا مالَ هنا.**
"""

from __future__ import annotations

import uuid
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import InvalidInput, NotFound
from app.models.audit import AdminAuditLog
from app.models.enums import AuditAction, CountryCode
from app.models.social_link import SocialLink
from app.models.user import User
from app.services import audit

ENTITY = "social_link"
#: أين يظهر الحساب — والعمودُ لكلٍّ منها `show_<app>`
APPS = ("rider", "captain", "site")
#: **المنصّاتُ ونطاقاتُها** — الترتيبُ ترتيبُ قائمة اللوحة. ولا واتساب. **وخمسٌ بأيقوناتها الرسميّة كاملةً** (simple-icons، CC0)
NETWORKS: dict[str, tuple[str, ...]] = {
    "facebook": ("facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"),
    "instagram": ("instagram.com", "www.instagram.com"),
    "tiktok": ("tiktok.com", "www.tiktok.com"),
    "x": ("x.com", "www.x.com", "twitter.com", "www.twitter.com"),
    "youtube": ("youtube.com", "www.youtube.com", "m.youtube.com"),
}
_WHATSAPP_MARKS = ("whatsapp", "wa.me")
_FIELDS = ("network", "label", "url", "show_rider", "show_captain", "show_site", "hidden")


def validate_url(network: str, url: str) -> str:
    """يعيد الرابطَ منظَّفاً أو يرفضه برسالةٍ عربيّةٍ تقول السبب."""
    if network not in NETWORKS:
        raise InvalidInput("منصّةٌ غيرُ معروفة", field="network")
    clean = (url or "").strip()
    lowered = clean.lower()
    if any(mark in lowered for mark in _WHATSAPP_MARKS):
        raise InvalidInput("روابطُ واتساب ومجموعاتُه ممنوعة هنا — حساباتُ TAXO الرسميّة وحدَها", field="url")
    if len(clean) > 300:
        raise InvalidInput("الرابطُ أطولُ من ٣٠٠ حرف", field="url")
    parts = urlsplit(clean)
    if parts.scheme != "https":
        raise InvalidInput("الرابطُ يبدأ بـ https://", field="url")
    host = (parts.hostname or "").lower()
    if parts.username or parts.password or parts.port or host not in NETWORKS[network]:
        raise InvalidInput("الرابطُ ليس من نطاق هذه المنصّة", field="url")
    if parts.path.strip("/") == "":
        raise InvalidInput("الرابطُ يشير إلى حسابٍ بعينه لا إلى الصفحة الرئيسيّة للمنصّة", field="url")
    return clean


def _label(label: str) -> str:
    clean = (label or "").strip()
    if not clean or len(clean) > 80:
        raise InvalidInput("اسمُ الحساب بين حرفٍ و٨٠ حرفاً", field="label")
    return clean


def _snapshot(row: SocialLink) -> dict[str, Any]:
    return {
        "country_code": str(row.country_code.value if hasattr(row.country_code, "value") else row.country_code),
        "position": int(row.position),
        **{field: getattr(row, field) for field in _FIELDS},
    }


def shape(row: SocialLink) -> dict[str, Any]:
    return {"id": row.id, **_snapshot(row), "updated_at": row.updated_at}


async def public_links(session: AsyncSession, country: CountryCode, app: str) -> list[dict[str, str]]:
    """ما يظهر في «تابعنا» لدولةٍ وتطبيق — **فارغةٌ ⇐ لا قسم**."""
    if app not in APPS:
        raise InvalidInput("التطبيقُ راكبٌ أو كابتن أو الموقع", field="app")
    column = getattr(SocialLink, f"show_{app}")
    rows = await session.scalars(
        select(SocialLink)
        .where(SocialLink.country_code == country, SocialLink.hidden.is_(False), column.is_(True))
        .order_by(SocialLink.position, SocialLink.created_at)
    )
    return [{"network": r.network, "label": r.label, "url": r.url} for r in rows]


async def list_all(session: AsyncSession, country: CountryCode | None = None) -> list[SocialLink]:
    stmt = select(SocialLink).order_by(SocialLink.country_code, SocialLink.position, SocialLink.created_at)
    if country is not None:
        stmt = stmt.where(SocialLink.country_code == country)
    return list(await session.scalars(stmt))


async def create(session: AsyncSession, admin: User, *, country: CountryCode, data: dict[str, Any]) -> SocialLink:
    network = data["network"]
    url = validate_url(network, data["url"])
    last = await session.scalar(
        select(func.max(SocialLink.position)).where(SocialLink.country_code == country)
    )
    row = SocialLink(
        country_code=country,
        network=network,
        label=_label(data["label"]),
        url=url,
        show_rider=bool(data.get("show_rider", True)),
        show_captain=bool(data.get("show_captain", True)),
        show_site=bool(data.get("show_site", True)),
        hidden=bool(data.get("hidden", False)),
        position=0 if last is None else int(last) + 1,
        updated_by=admin.id,
    )
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=admin, action=AuditAction.CREATE, entity_type=ENTITY, entity_id=row.id,
        details={"after": _snapshot(row)},
    )
    return row


async def update(session: AsyncSession, admin: User, link_id: uuid.UUID, data: dict[str, Any]) -> SocialLink:
    row = await session.get(SocialLink, link_id, with_for_update=True)
    if row is None:
        raise NotFound("الرابطُ غيرُ موجود")
    before = _snapshot(row)
    network = data.get("network", row.network)
    if "url" in data or "network" in data:
        row.url = validate_url(network, data.get("url", row.url))
        row.network = network
    if "label" in data:
        row.label = _label(data["label"])
    for field in ("show_rider", "show_captain", "show_site", "hidden"):
        if field in data and data[field] is not None:
            setattr(row, field, bool(data[field]))
    after = _snapshot(row)
    changes = {k: {"from": before[k], "to": after[k]} for k in after if before[k] != after[k]}
    if changes:
        row.updated_by = admin.id
        action = AuditAction.UPDATE
        if set(changes) == {"hidden"}:
            action = AuditAction.DEACTIVATE if after["hidden"] else AuditAction.ACTIVATE
        await audit.record(
            session, actor=admin, action=action, entity_type=ENTITY, entity_id=row.id,
            details={"country_code": after["country_code"], "label": after["label"], "network": after["network"]},
            changes=changes,
        )
    await session.flush()
    return row


async def reorder(session: AsyncSession, admin: User, *, country: CountryCode, ids: list[uuid.UUID]) -> list[SocialLink]:
    rows = list(
        await session.scalars(
            select(SocialLink).where(SocialLink.country_code == country).with_for_update()
        )
    )
    by_id = {r.id: r for r in rows}
    if len(ids) != len(set(ids)) or set(ids) != set(by_id):
        raise InvalidInput("الترتيبُ يذكر روابطَ هذه الدولة كلَّها مرّةً واحدة", field="ids")
    before = [f"{by_id[i].network}:{by_id[i].label}" for i in sorted(by_id, key=lambda i: (by_id[i].position, i))]
    for pos, link_id in enumerate(ids):
        by_id[link_id].position = pos
        by_id[link_id].updated_by = admin.id
    after = [f"{by_id[i].network}:{by_id[i].label}" for i in ids]
    if before != after:
        await audit.record(
            session, actor=admin, action=AuditAction.UPDATE, entity_type=ENTITY,
            details={"country_code": country.value, "order": {"from": before, "to": after}},
        )
    await session.flush()
    return [by_id[i] for i in ids]


async def log(session: AsyncSession, *, limit: int = 50) -> list[dict[str, Any]]:
    """سجلُّ التغييرات للوحة: متى · من · ماذا — من قيود التدقيق نفسِها لا من نسخةٍ ثانية."""
    rows = await session.execute(
        select(AdminAuditLog, User.name)
        .outerjoin(User, User.id == AdminAuditLog.actor_id)
        .where(AdminAuditLog.entity_type == ENTITY)
        .order_by(AdminAuditLog.created_at.desc())
        .limit(limit)
    )
    return [
        {
            "at": entry.created_at,
            "actor": name,
            "action": str(entry.action.value if hasattr(entry.action, "value") else entry.action),
            "details": entry.details or {},
        }
        for entry, name in rows
    ]
