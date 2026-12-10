"""**«الجمهور» — مرشِّحاتُ المستخدمين والإشعارُ الجماعيّ** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١، SPEC §١٢٧).

مرشِّحٌ واحدٌ يُبنى استعلاماً واحداً، ويُقرأ في بابين: **المعاينة** (العددُ وعيّنةٌ بلا أرقام هواتف) و**الإرسال** (إلى المحدَّدين أو إلى كلِّ من
يطابق). **والإرسالُ يمرّ بمسار الرسالة الفرديّة القائم** (`notifications.publish_admin_message`: الصندوقُ ثمّ Push) — لا مسارَ ثالث.

**وما لا يدخل أبداً**: الطاقم (الرسالةُ لصاحب التطبيق)، **وحساباتُ التجربة ما لم تُطلب صراحةً** (أمرُ المالك: «حساباتُ التجربة للاختبار وحدَه»)،
**ومن في مهلة الحذف**.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import exists, func, not_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.device import DeviceToken
from app.models.driver import Driver, DriverDocument
from app.models.enums import CountryCode, DocumentReviewStatus, DriverStatus, SubscriptionStatus, UserRole
from app.models.subscription import DriverSubscription
from app.models.user import User
from app.models.user_role_grant import has_role_clause
from app.models.vehicle import Vehicle

_STAFF = (UserRole.ADMIN, UserRole.SUPPORT, UserRole.PAYMENT_REVIEWER, UserRole.CARD_SELLER)
MAX_RECIPIENTS = 20000


class AudienceFilter(BaseModel):
    role: Literal["rider", "driver"]
    country_code: CountryCode | None = None
    #: المدينة — **مدينةُ الكابتن في صفّه (§١٢٤) ومدينةُ الراكب في حسابه (§١٣١)** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-د)
    city_ids: list[uuid.UUID] = Field(default_factory=list, max_length=200)
    #: حالُ الاعتماد
    driver_status: list[DriverStatus] = Field(default_factory=list)
    #: `incomplete` وثائقُ ناقصة · `pending_review` بانتظار المراجعة · `complete` لا ينقصه شيء
    documents: Literal["incomplete", "pending_review", "complete"] | None = None
    #: نشِط = غيرُ محظور
    blocked: bool | None = None
    #: `active` اشتراكٌ ساري · `none` لا اشتراكَ ساريَ
    subscription: Literal["active", "none"] | None = None
    vehicle_category: str | None = Field(default=None, max_length=32)
    signed_up_from: date | None = None
    signed_up_to: date | None = None
    #: آخرُ نشاطٍ (آخرُ ظهورٍ لجهازه) خلال N يوماً
    active_within_days: int | None = Field(default=None, ge=1, le=3650)
    #: لا نشاطَ منذ N يوماً (أو لم يُسجَّل له جهاز)
    inactive_for_days: int | None = Field(default=None, ge=1, le=3650)
    #: إصدارُ التطبيق على أحد أجهزته — بدايةُ النصّ («2.4» يطابق «2.4.1»)
    app_version: str | None = Field(default=None, max_length=40)
    q: str | None = Field(default=None, max_length=120)
    include_test: bool = False


def _day_start(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=UTC)


def _now() -> datetime:
    return datetime.now(UTC)


def _required_ok_count():
    from app.models.driver import REQUIRED_DOCUMENT_TYPES

    return (
        select(func.count(func.distinct(DriverDocument.doc_type)))
        .where(
            DriverDocument.driver_id == Driver.id,
            DriverDocument.doc_type.in_(REQUIRED_DOCUMENT_TYPES),
            DriverDocument.review_status != DocumentReviewStatus.REJECTED,
        )
        .scalar_subquery()
    ), len(REQUIRED_DOCUMENT_TYPES)


def statement(f: AudienceFilter):
    """**استعلامُ المعرّفات** — يُعدّ ويُقرأ منه، ولا شيءَ يُحسب في الواجهة."""
    role = UserRole(f.role)
    stmt = select(User.id).where(has_role_clause(role), User.role.not_in(_STAFF), User.deletion_due_at.is_(None))
    if not f.include_test:
        stmt = stmt.where(User.is_test.is_(False))
    if f.country_code is not None:
        stmt = stmt.where(User.country_code == f.country_code)
    if f.blocked is not None:
        stmt = stmt.where(User.is_blocked.is_(f.blocked))
    if f.signed_up_from:
        stmt = stmt.where(User.created_at >= _day_start(f.signed_up_from))
    if f.signed_up_to:
        stmt = stmt.where(User.created_at < _day_start(f.signed_up_to) + timedelta(days=1))
    if f.q:
        like = f"%{f.q.strip()}%"
        stmt = stmt.where(or_(User.name.ilike(like), User.phone.ilike(like)))
    last_seen = (
        select(func.max(DeviceToken.last_seen_at)).where(DeviceToken.user_id == User.id).scalar_subquery()
    )
    if f.active_within_days:
        stmt = stmt.where(last_seen >= _now() - timedelta(days=f.active_within_days))
    if f.inactive_for_days:
        stmt = stmt.where(or_(last_seen.is_(None), last_seen < _now() - timedelta(days=f.inactive_for_days)))
    if f.app_version:
        stmt = stmt.where(
            exists().where(DeviceToken.user_id == User.id, DeviceToken.app_version.startswith(f.app_version.strip()))
        )

    # **الراكبُ بمدينة حسابه** — لا ينضمّ إلى صفِّ كابتنٍ ليس له
    if role is UserRole.RIDER and f.city_ids:
        stmt = stmt.where(User.city_id.in_(f.city_ids))
    driver_filters = (
        (f.city_ids if role is UserRole.DRIVER else None) or f.driver_status or f.documents or f.subscription or f.vehicle_category
    )
    if role is UserRole.DRIVER or driver_filters:
        stmt = stmt.join(Driver, Driver.user_id == User.id)
        if f.city_ids and role is UserRole.DRIVER:
            stmt = stmt.where(Driver.city_id.in_(f.city_ids))
        if f.driver_status:
            stmt = stmt.where(Driver.status.in_(f.driver_status))
        if f.vehicle_category:
            stmt = stmt.where(exists().where(Vehicle.driver_id == Driver.id, Vehicle.category == f.vehicle_category))
        if f.documents == "pending_review":
            stmt = stmt.where(
                exists().where(
                    DriverDocument.driver_id == Driver.id,
                    DriverDocument.review_status == DocumentReviewStatus.PENDING,
                )
            )
        elif f.documents in ("incomplete", "complete"):
            have, need = _required_ok_count()
            stmt = stmt.where(have < need if f.documents == "incomplete" else have >= need)
        if f.subscription:
            now = _now()
            live = exists().where(
                DriverSubscription.driver_id == Driver.id,
                DriverSubscription.status != SubscriptionStatus.CANCELLED,
                DriverSubscription.starts_at <= now,
                DriverSubscription.expires_at > now,
            )
            stmt = stmt.where(live if f.subscription == "active" else not_(live))
    return stmt


@dataclass(frozen=True)
class Row:
    user_id: uuid.UUID
    name: str
    country_code: CountryCode
    created_at: datetime
    last_seen_at: datetime | None
    driver_status: DriverStatus | None
    city_id: uuid.UUID | None
    app_version: str | None


async def count(session: AsyncSession, f: AudienceFilter) -> int:
    return int(await session.scalar(select(func.count()).select_from(statement(f).subquery())) or 0)


async def sample(session: AsyncSession, f: AudienceFilter, *, limit: int, offset: int) -> list[Row]:
    ids = statement(f).subquery()
    last_seen = select(func.max(DeviceToken.last_seen_at)).where(DeviceToken.user_id == User.id).scalar_subquery()
    version = (
        select(DeviceToken.app_version)
        .where(DeviceToken.user_id == User.id, DeviceToken.app_version.is_not(None))
        .order_by(DeviceToken.last_seen_at.desc())
        .limit(1)
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            select(User.id, User.name, User.country_code, User.created_at, last_seen, Driver.status, Driver.city_id, version)
            .join(ids, ids.c.id == User.id)
            .outerjoin(Driver, Driver.user_id == User.id)
            .order_by(User.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()
    return [Row(*row) for row in rows]


async def recipients(session: AsyncSession, f: AudienceFilter, only: list[uuid.UUID] | None) -> list[uuid.UUID]:
    """**المحدَّدون يُقاطَعون مع المرشِّح** — فلا يصل إلى طاقمٍ أو حسابِ تجربةٍ معرّفٌ أُرسل يدوياً."""
    stmt = statement(f)
    if only:
        stmt = stmt.where(User.id.in_(only))
    return list((await session.scalars(stmt.limit(MAX_RECIPIENTS + 1))).all())


async def send(user_ids: list[uuid.UUID], title: str, body: str) -> int:
    """**يُرسل بعد الجواب** بجلسةٍ خاصّة، دفعاتٍ بالتزام — والعطبُ في مستخدمٍ لا يوقف من بعده (`_safe_notify` يبتلعه)."""
    import logging

    from app.core.db import SessionLocal
    from app.core.redis_client import get_redis_client
    from app.services import notifications

    sent = 0
    redis = get_redis_client()
    async with SessionLocal() as session:
        for index, user_id in enumerate(user_ids, start=1):
            try:
                await notifications.publish_admin_message(session, redis, user_id=user_id, title=title, body=body)
                sent += 1
            except Exception:  # noqa: BLE001 — رسالةٌ لم تصل لا توقف البقيّة
                logging.getLogger(__name__).exception("تعذّر إرسالُ رسالة الجمهور إلى %s", user_id)
            if index % 100 == 0:
                await session.commit()
        await session.commit()
    return sent



