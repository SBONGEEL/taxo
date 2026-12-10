"""**قوالبُ الإشعارات في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥) — قراءةٌ وإضافةٌ وتعديلٌ وترتيبٌ وإخفاءٌ وحذف، **للتسويق أو المالك**
(صلاحيّةُ «إرسال إشعار» نفسُها)، **وكلُّ تغييرٍ مُدقَّق**.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import AliasChoices, BaseModel, Field

from app.core.deps import DbSession, MarketingManager
from app.models.enums import CountryCode
from app.services import notification_templates as service

router = APIRouter(prefix="/admin/notification-templates", tags=["admin-campaigns"])


class TemplateOut(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    topic_id: uuid.UUID
    # الصفُّ يحمله باسم  (العمودُ )، والواجهةُ تبقى 
    role: str = Field(validation_alias=AliasChoices("audience", "role"))
    title: str
    body: str
    link: str | None
    sort_order: int
    hidden: bool


class TopicOut(BaseModel):
    id: uuid.UUID
    country_code: CountryCode
    name_ar: str
    sort_order: int
    hidden: bool
    templates: list[TemplateOut]


class TopicIn(BaseModel):
    country_code: CountryCode
    name_ar: str = Field(min_length=2, max_length=60)


class TopicEdit(BaseModel):
    name_ar: str | None = Field(default=None, min_length=2, max_length=60)
    hidden: bool | None = None


class TopicOrder(BaseModel):
    country_code: CountryCode
    ids: list[uuid.UUID] = Field(max_length=200)


class TemplateIn(BaseModel):
    topic_id: uuid.UUID
    role: Literal["captain", "rider"]
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(min_length=2, max_length=500)
    link: str | None = Field(default=None, max_length=48)


class TemplateEdit(BaseModel):
    topic_id: uuid.UUID | None = None
    role: Literal["captain", "rider"] | None = None
    title: str | None = Field(default=None, min_length=2, max_length=120)
    body: str | None = Field(default=None, min_length=2, max_length=500)
    link: str | None = Field(default=None, max_length=48)
    hidden: bool | None = None


class TemplateOrder(BaseModel):
    topic_id: uuid.UUID
    ids: list[uuid.UUID] = Field(max_length=500)


def _topic_out(topic, rows) -> TopicOut:
    return TopicOut(
        id=topic.id, country_code=topic.country_code, name_ar=topic.name_ar, sort_order=topic.sort_order, hidden=topic.hidden,
        templates=[TemplateOut.model_validate(row) for row in rows],
    )


@router.get("", response_model=list[TopicOut])
async def list_templates(country: CountryCode, _admin: MarketingManager, session: DbSession) -> list[TopicOut]:
    """**المواضيعُ بقوالبها مرتّبةً** — والمخفيُّ معها (اللوحةُ تعرضه باهتاً، ونموذجُ الإرسال يتركه)."""
    rows = await service.listing(session, country)
    await session.commit()
    return [_topic_out(topic, templates) for topic, templates in rows]


@router.post("/topics", response_model=TopicOut, status_code=201)
async def add_topic(payload: TopicIn, admin: MarketingManager, session: DbSession) -> TopicOut:
    topic = await service.add_topic(session, actor=admin, country=payload.country_code, name_ar=payload.name_ar)
    await session.commit()
    return _topic_out(topic, [])


@router.put("/topics/order", status_code=204)
async def order_topics(payload: TopicOrder, admin: MarketingManager, session: DbSession) -> Response:
    await service.order_topics(session, actor=admin, country=payload.country_code, ids=payload.ids)
    await session.commit()
    return Response(status_code=204)


@router.patch("/topics/{topic_id}", response_model=TopicOut)
async def edit_topic(topic_id: uuid.UUID, payload: TopicEdit, admin: MarketingManager, session: DbSession) -> TopicOut:
    topic = await service.edit_topic(session, actor=admin, topic_id=topic_id, name_ar=payload.name_ar, hidden=payload.hidden)
    await session.commit()
    rows = dict((t.id, r) for t, r in await service.listing(session, topic.country_code))
    await session.commit()
    return _topic_out(topic, rows.get(topic.id, []))


@router.delete("/topics/{topic_id}", status_code=204)
async def remove_topic(topic_id: uuid.UUID, admin: MarketingManager, session: DbSession) -> Response:
    await service.remove_topic(session, actor=admin, topic_id=topic_id)
    await session.commit()
    return Response(status_code=204)


@router.post("", response_model=TemplateOut, status_code=201)
async def add_template(payload: TemplateIn, admin: MarketingManager, session: DbSession) -> TemplateOut:
    row = await service.add_template(
        session, actor=admin, topic_id=payload.topic_id, role=payload.role, title=payload.title, body=payload.body, link=payload.link
    )
    await session.commit()
    return TemplateOut.model_validate(row)


@router.put("/order", status_code=204)
async def order_templates(payload: TemplateOrder, admin: MarketingManager, session: DbSession) -> Response:
    await service.order_templates(session, actor=admin, topic_id=payload.topic_id, ids=payload.ids)
    await session.commit()
    return Response(status_code=204)


@router.patch("/{template_id}", response_model=TemplateOut)
async def edit_template(template_id: uuid.UUID, payload: TemplateEdit, admin: MarketingManager, session: DbSession) -> TemplateOut:
    row = await service.edit_template(session, actor=admin, template_id=template_id, fields=payload.model_dump(exclude_unset=True))
    await session.commit()
    return TemplateOut.model_validate(row)


@router.delete("/{template_id}", status_code=204)
async def remove_template(template_id: uuid.UUID, admin: MarketingManager, session: DbSession) -> Response:
    await service.remove_template(session, actor=admin, template_id=template_id)
    await session.commit()
    return Response(status_code=204)
