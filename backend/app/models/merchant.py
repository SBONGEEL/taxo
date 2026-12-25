"""**المتجرُ وفروعُه ووثائقُه** — TAXO Market Delivery (`SPEC-DELIVERY.md` §D1.5 و§D2، الترحيلة `0300`).

* **المتجرُ يسجّل بنفسه وتعتمده الإدارة** (أمرُ المالك ٢٥/١٢): يولد `pending_review` ولا يظهر لزبونٍ حتى `active`.
* **موعدُ الصرف يُختار لكلِّ متجرٍ بلا افتراض** (§D19.3): فارغٌ حتى الاعتماد، **والقاعدةُ ترفض متجراً عاملاً بلا موعد**.
* **لا قيدَ فريداً على المالك** (Q34): الشخصُ قد يملك أكثرَ من نشاط.
* **والحالاتُ نصوصٌ بقيدٍ لا تعدادُ postgres**: قيمةٌ جديدةٌ لا تحتاج ترحيلةَ نوعٍ ولا مرآةً في التطبيقات القائمة.
* **أنواعُ الوثائق صفوفٌ لكلِّ دولة** (`merchant_document_types`) تُضبط من اللوحة بلا نشر.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from geoalchemy2 import Geography
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode

MERCHANT_STATUSES = ("pending_review", "active", "suspended", "rejected")
#: `produce` (خضار وفواكه) أُضيفت على قائمة §D2 مع لوحة ٢٥/١٢
MERCHANT_CATEGORIES = ("restaurant", "cafe", "bakery", "sweets", "grocery", "produce", "pharmacy", "other")
#: ما يظهر للزبون في قسم **TaxoEat** (§D1.8)
TAXOEAT_CATEGORIES = frozenset({"restaurant", "cafe", "bakery", "sweets"})
SETTLEMENT_CYCLES = ("daily", "weekly", "biweekly", "monthly")
BRANCH_STATUSES = ("active", "paused", "closed")
DOCUMENT_REVIEW_STATUSES = ("pending", "approved", "rejected")


def sql_in(column: str, values: tuple[str, ...]) -> str:
    """نصُّ القيد — **والترحيلةُ تكتبه حرفاً بحرف** (`test_migrations_match_models` لا يقارن القيود، فالمطابقةُ باليد)."""
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class Merchant(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "merchants"
    __table_args__ = (
        CheckConstraint(sql_in("status", MERCHANT_STATUSES), name="merchant_status_valid"),
        CheckConstraint(sql_in("category", MERCHANT_CATEGORIES), name="merchant_category_valid"),
        CheckConstraint(
            f"settlement_cycle IS NULL OR {sql_in('settlement_cycle', SETTLEMENT_CYCLES)}", name="merchant_settlement_cycle_valid"
        ),
        # **متجرٌ عاملٌ بلا موعد صرفٍ لا يُعرف متى يُدفع له** — يُرفض هنا لا في الخدمة وحدَها
        CheckConstraint("status <> 'active' OR settlement_cycle IS NOT NULL", name="merchant_active_has_settlement_cycle"),
        CheckConstraint("cash_accepted OR wallet_accepted", name="merchant_accepts_a_payment_method"),
        CheckConstraint("min_order_amount >= 0", name="merchant_min_order_not_negative"),
        CheckConstraint(
            "commission_percent_override IS NULL OR commission_percent_override BETWEEN 0 AND 100",
            name="merchant_commission_override_range",
        ),
        CheckConstraint("char_length(btrim(name)) >= 2", name="merchant_name_present"),
        Index("ix_merchants_country_code_status", "country_code", "status"),
    )

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    #: الاسمُ كما يراه الزبون
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    legal_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    #: اسمُ صاحب المتجر كما في هويّته — تراه الإدارةُ وحدَها
    owner_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending_review", server_default=text("'pending_review'"))
    category: Mapped[str] = mapped_column(String(16), nullable=False)
    #: **متجرُ TAXO الغذائيّ** يُدار من اللوحة (§D15.6) — لا تسويةَ له
    owned_by_taxo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    logo_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    cover_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    public_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    #: العمولةُ الفعليّة = هذا ?? إعدادُ الدولة، وصفرٌ قبل `free_until` (§D1.9)
    commission_percent_override: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    free_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cash_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    wallet_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    min_order_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    settlement_cycle: Mapped[str | None] = mapped_column(String(16), nullable=True)
    #: مجموعُ نجوم الزبائن وعددُها (`0305`) — يكتبهما `services/delivery_ratings` وحدَه
    rating_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    rating_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    #: سببُ الرفض أو طلبِ التصحيح — يراه صاحبُ المتجر
    review_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    suspended_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)

    def __repr__(self) -> str:  # pragma: no cover - تشخيصي
        return f"<Merchant {self.name} {self.status}>"


class MerchantDocumentType(UUIDMixin, TimestampMixin, Base):
    """نوعُ وثيقةٍ لدولة — **صفٌّ لا تعداد**، فيُضبط من اللوحة بلا نشر (§D1.5)."""

    __tablename__ = "merchant_document_types"
    __table_args__ = (UniqueConstraint("country_code", "key", name="uq_merchant_document_types_country_key"),)

    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    key: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))


class MerchantDocument(UUIDMixin, TimestampMixin, Base):
    """وثيقةُ متجر — على شكل `driver_documents` بلا مشاركته (ذاك خاصٌّ بالكابتن)."""

    __tablename__ = "merchant_documents"
    __table_args__ = (
        UniqueConstraint("merchant_id", "doc_type", name="uq_merchant_documents_merchant_doc_type"),
        CheckConstraint(sql_in("review_status", DOCUMENT_REVIEW_STATUSES), name="merchant_document_review_status_valid"),
        CheckConstraint("size_bytes > 0", name="merchant_document_size_positive"),
    )

    merchant_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    #: مفتاحُ النوع (`merchant_document_types.key`) — نصٌّ لا مفتاحٌ أجنبيّ: حذفُ نوعٍ من اللوحة لا يمحو وثيقةً رُفعت
    doc_type: Mapped[str] = mapped_column(String(32), nullable=False)
    file_path: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    review_status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", server_default=text("'pending'"))
    review_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Branch(UUIDMixin, TimestampMixin, Base):
    """فرعٌ بموقعه وساعاته. **`is_open_now` تُشتقّ ولا تُخزَّن** (§D2)."""

    __tablename__ = "branches"
    __table_args__ = (
        CheckConstraint(sql_in("status", BRANCH_STATUSES), name="branch_status_valid"),
        CheckConstraint("delivery_radius_km IS NULL OR delivery_radius_km > 0", name="branch_delivery_radius_positive"),
        CheckConstraint("prep_time_default_min BETWEEN 1 AND 240", name="branch_prep_time_range"),
        Index("ix_branches_location", "location", postgresql_using="gist"),
    )

    merchant_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    address_text: Mapped[str] = mapped_column(String(300), nullable=False)
    location = mapped_column(Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    #: أسبوعيٌّ بساعة الدولة: `{"sat": [["10:00", "01:00"]], …}` — يومٌ غائبٌ مغلق
    opening_hours: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active", server_default=text("'active'"))
    #: **إيقافٌ مؤقّتٌ بمدّة** («ضغطٌ في المطبخ»): بعده يعود الفرعُ يستقبل وحدَه؛ وفارغٌ مع `paused` = حتى يعيده صاحبُه
    paused_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    #: فارغٌ ⇐ إعدادُ الدولة (`delivery_settings.delivery_max_distance_km`)
    delivery_radius_km: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    prep_time_default_min: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=15, server_default=text("15"))
