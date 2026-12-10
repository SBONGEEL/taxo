"""**قوالبُ الإشعارات** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥) — المواضيعُ وقوالبُها لكلِّ دولة، **وكلُّ تغييرٍ مُدقَّق** (مَن ومتى وماذا).

القالبُ نصٌّ يُملأ به نموذجُ «إرسال إشعار»؛ **والإرسالُ بابُ الحملات وحدَه** بقواعده. والرابطُ من `campaigns.LINKS` وفي تطبيق دور القالب.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import Conflict, InvalidInput, NotFound
from app.models.enums import AuditAction, CountryCode
from app.models.notification_template import NotificationTemplate, NotificationTemplateSeed, NotificationTemplateTopic
from app.models.user import User
from app.services import audit
from app.services.campaigns import LINKS
from app.services.notification_template_seed import SEEDS

ROLES = ("captain", "rider")
STEP = 10


async def ensure_seeded(session: AsyncSession, country: CountryCode) -> None:
    """**أوّلُ قراءةٍ تبذر الدولةَ مرّةً** — والعلامةُ تُكتب أوّلاً بلا تعارض، فقراءتان معاً لا تبذران مرّتين، وما حذفه المشرفُ لا يعود."""
    seed = SEEDS.get(country)
    if not seed:
        return
    marked = await session.scalar(
        insert(NotificationTemplateSeed)
        .values(country_code=country)
        .on_conflict_do_nothing()
        .returning(NotificationTemplateSeed.country_code)
    )
    if marked is None:
        return
    for topic_index, (name, items) in enumerate(seed):
        topic = NotificationTemplateTopic(id=uuid.uuid4(), country_code=country, name_ar=name, sort_order=(topic_index + 1) * STEP)
        session.add(topic)
        await session.flush()
        for index, (role, title, body, link) in enumerate(items):
            session.add(
                NotificationTemplate(
                    topic_id=topic.id, audience=role, title=title, body=body, link=link, sort_order=(index + 1) * STEP
                )
            )
    await session.flush()


async def listing(session: AsyncSession, country: CountryCode) -> list[tuple[NotificationTemplateTopic, list[NotificationTemplate]]]:
    await ensure_seeded(session, country)
    topics = list(
        await session.scalars(
            select(NotificationTemplateTopic)
            .where(NotificationTemplateTopic.country_code == country)
            .order_by(NotificationTemplateTopic.sort_order, NotificationTemplateTopic.created_at)
        )
    )
    rows = list(
        await session.scalars(
            select(NotificationTemplate)
            .where(NotificationTemplate.topic_id.in_([topic.id for topic in topics]))
            .order_by(NotificationTemplate.sort_order, NotificationTemplate.created_at)
        )
    ) if topics else []
    by_topic: dict[uuid.UUID, list[NotificationTemplate]] = {topic.id: [] for topic in topics}
    for row in rows:
        by_topic[row.topic_id].append(row)
    return [(topic, by_topic[topic.id]) for topic in topics]


# ───────────────────────────────────────────────────────── المواضيع


async def _topic(session: AsyncSession, topic_id: uuid.UUID, *, lock: bool = False) -> NotificationTemplateTopic:
    topic = await session.get(NotificationTemplateTopic, topic_id, with_for_update=lock)
    if topic is None:
        raise NotFound("الموضوعُ غيرُ موجود")
    return topic


def _name(raw: str) -> str:
    name = " ".join(raw.split())
    if not 2 <= len(name) <= 60:
        raise InvalidInput("اسمُ الموضوع بين حرفين وستّين حرفاً")
    return name


async def _name_taken(session: AsyncSession, country: CountryCode, name: str, *, other_than: uuid.UUID | None = None) -> bool:
    stmt = select(NotificationTemplateTopic.id).where(
        NotificationTemplateTopic.country_code == country, NotificationTemplateTopic.name_ar == name
    )
    if other_than is not None:
        stmt = stmt.where(NotificationTemplateTopic.id != other_than)
    return (await session.scalar(stmt)) is not None


async def add_topic(session: AsyncSession, *, actor: User, country: CountryCode, name_ar: str) -> NotificationTemplateTopic:
    await ensure_seeded(session, country)
    name = _name(name_ar)
    if await _name_taken(session, country, name):
        raise Conflict("في موضوعٌ بهذا الاسم")
    last = await session.scalar(
        select(func.max(NotificationTemplateTopic.sort_order)).where(NotificationTemplateTopic.country_code == country)
    )
    topic = NotificationTemplateTopic(country_code=country, name_ar=name, sort_order=(last or 0) + STEP)
    session.add(topic)
    await session.flush()
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE, entity_type="notification_template_topic", entity_id=topic.id,
        details={"country": country.value, "name_ar": name},
    )
    return topic


async def edit_topic(
    session: AsyncSession, *, actor: User, topic_id: uuid.UUID, name_ar: str | None, hidden: bool | None
) -> NotificationTemplateTopic:
    topic = await _topic(session, topic_id, lock=True)
    changes: dict[str, dict] = {}
    if name_ar is not None:
        name = _name(name_ar)
        if name != topic.name_ar:
            if await _name_taken(session, topic.country_code, name, other_than=topic.id):
                raise Conflict("في موضوعٌ بهذا الاسم")
            changes["name_ar"] = {"before": topic.name_ar, "after": name}
            topic.name_ar = name
    if hidden is not None and hidden != topic.hidden:
        changes["hidden"] = {"before": topic.hidden, "after": hidden}
        topic.hidden = hidden
    if changes:
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type="notification_template_topic", entity_id=topic.id,
            details={"country": topic.country_code.value}, changes=changes,
        )
    return topic


async def remove_topic(session: AsyncSession, *, actor: User, topic_id: uuid.UUID) -> None:
    topic = await _topic(session, topic_id, lock=True)
    used = await session.scalar(select(func.count()).select_from(NotificationTemplate).where(NotificationTemplate.topic_id == topic.id))
    if used:
        raise Conflict(f"فيه {used} قالباً — احذفها أو انقلها أو أخفِ الموضوعَ بدل حذفه")
    await audit.record(
        session, actor=actor, action=AuditAction.DELETE, entity_type="notification_template_topic", entity_id=topic.id,
        details={"country": topic.country_code.value, "name_ar": topic.name_ar},
    )
    await session.delete(topic)
    await session.flush()


async def order_topics(session: AsyncSession, *, actor: User, country: CountryCode, ids: list[uuid.UUID]) -> None:
    topics = {
        topic.id: topic
        for topic in await session.scalars(
            select(NotificationTemplateTopic).where(NotificationTemplateTopic.country_code == country).with_for_update()
        )
    }
    if set(ids) != set(topics) or len(ids) != len(topics):
        raise InvalidInput("الترتيبُ يذكر كلَّ مواضيع الدولة مرّةً واحدة")
    before = [str(topic.id) for topic in sorted(topics.values(), key=lambda row: row.sort_order)]
    for index, topic_id in enumerate(ids):
        topics[topic_id].sort_order = (index + 1) * STEP
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type="notification_template_topic", entity_id=None,
        details={"country": country.value, "field": "order"},
        changes={"order": {"before": before, "after": [str(value) for value in ids]}},
    )
    await session.flush()


# ───────────────────────────────────────────────────────── القوالب


def _check(role: str, title: str, body: str, link: str | None) -> tuple[str, str, str | None]:
    if role not in ROLES:
        raise InvalidInput("الدورُ كابتن أو راكب")
    title = title.strip()
    body = body.strip()
    if not 2 <= len(title) <= 120:
        raise InvalidInput("العنوانُ بين حرفين و١٢٠ حرفاً")
    if not 2 <= len(body) <= 500:
        raise InvalidInput("النصُّ بين حرفين و٥٠٠ حرف")
    if link:
        entry = LINKS.get(link)
        if entry is None:
            raise InvalidInput("شاشةٌ غيرُ معروفة")
        if role not in entry[1]:
            raise InvalidInput("هذه الشاشةُ ليست في تطبيق هذا الدور")
    return title, body, (link or None)


async def _template(session: AsyncSession, template_id: uuid.UUID) -> NotificationTemplate:
    row = await session.get(NotificationTemplate, template_id, with_for_update=True)
    if row is None:
        raise NotFound("القالبُ غيرُ موجود")
    return row


def _snapshot(row: NotificationTemplate) -> dict:
    return {"topic_id": str(row.topic_id), "role": row.audience, "title": row.title, "body": row.body, "link": row.link, "hidden": row.hidden}


async def add_template(
    session: AsyncSession, *, actor: User, topic_id: uuid.UUID, role: str, title: str, body: str, link: str | None
) -> NotificationTemplate:
    topic = await _topic(session, topic_id)
    title, body, link = _check(role, title, body, link)
    last = await session.scalar(select(func.max(NotificationTemplate.sort_order)).where(NotificationTemplate.topic_id == topic.id))
    row = NotificationTemplate(
        topic_id=topic.id, audience=role, title=title, body=body, link=link, sort_order=(last or 0) + STEP, updated_by=actor.id
    )
    session.add(row)
    await session.flush()
    await audit.record(
        session, actor=actor, action=AuditAction.CREATE, entity_type="notification_template", entity_id=row.id,
        details={"country": topic.country_code.value, **_snapshot(row)},
    )
    return row


async def edit_template(
    session: AsyncSession,
    *,
    actor: User,
    template_id: uuid.UUID,
    fields: dict,
) -> NotificationTemplate:
    row = await _template(session, template_id)
    before = _snapshot(row)
    topic = await _topic(session, row.topic_id)
    if "topic_id" in fields and fields["topic_id"] is not None and fields["topic_id"] != row.topic_id:
        target = await _topic(session, fields["topic_id"])
        if target.country_code != topic.country_code:
            raise InvalidInput("الموضوعُ من دولةٍ أخرى")
        row.topic_id = target.id
    role = fields.get("role") or row.audience
    title = fields["title"] if fields.get("title") is not None else row.title
    body = fields["body"] if fields.get("body") is not None else row.body
    link = (fields.get("link") or None) if "link" in fields else row.link
    row.title, row.body, row.link = _check(role, title, body, link)
    row.audience = role
    if fields.get("hidden") is not None:
        row.hidden = bool(fields["hidden"])
    after = _snapshot(row)
    changes = {key: {"before": before[key], "after": after[key]} for key in before if before[key] != after[key]}
    if changes:
        row.updated_by = actor.id
        await audit.record(
            session, actor=actor, action=AuditAction.UPDATE, entity_type="notification_template", entity_id=row.id,
            details={"country": topic.country_code.value}, changes=changes,
        )
    await session.flush()
    return row


async def remove_template(session: AsyncSession, *, actor: User, template_id: uuid.UUID) -> None:
    row = await _template(session, template_id)
    topic = await _topic(session, row.topic_id)
    await audit.record(
        session, actor=actor, action=AuditAction.DELETE, entity_type="notification_template", entity_id=row.id,
        details={"country": topic.country_code.value, **_snapshot(row)},
    )
    await session.delete(row)
    await session.flush()


async def order_templates(session: AsyncSession, *, actor: User, topic_id: uuid.UUID, ids: list[uuid.UUID]) -> None:
    topic = await _topic(session, topic_id)
    rows = {
        row.id: row
        for row in await session.scalars(
            select(NotificationTemplate).where(NotificationTemplate.topic_id == topic.id).with_for_update()
        )
    }
    if set(ids) != set(rows) or len(ids) != len(rows):
        raise InvalidInput("الترتيبُ يذكر كلَّ قوالب الموضوع مرّةً واحدة")
    before = [str(row.id) for row in sorted(rows.values(), key=lambda row: row.sort_order)]
    for index, template_id in enumerate(ids):
        rows[template_id].sort_order = (index + 1) * STEP
    await audit.record(
        session, actor=actor, action=AuditAction.UPDATE, entity_type="notification_template", entity_id=None,
        details={"country": topic.country_code.value, "topic_id": str(topic.id), "field": "order"},
        changes={"order": {"before": before, "after": [str(value) for value in ids]}},
    )
    await session.flush()
