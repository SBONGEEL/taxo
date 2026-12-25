"""**بلاغُ الزبون عن طلبٍ وصله، و«نبّهني حين يفتح»** — `SPEC-DELIVERY.md` §D13.1-6، الترحيلة `0309`.

* **بلاغٌ واحدٌ للطلب** — تحرسه القاعدة، فضغطتان بلاغٌ واحد.
* **لا قرارَ بلا كلامٍ يقرؤه الزبون، ولا مبلغَ يُردّ بلا من يدفعه** (`paid_by`): المتجرُ أو TAXO، يختاره المشرف.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency
from app.models.merchant import sql_in

REPORT_REASONS = ("missing", "damaged", "wrong_item", "other")
REPORT_DECISIONS = ("full", "partial", "rejected")
REPORT_PAYERS = ("store", "taxo")


class DeliveryOrderReport(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_order_reports"
    __table_args__ = (
        UniqueConstraint("order_id", name="uq_delivery_order_reports_order_id"),
        CheckConstraint(sql_in("reason", REPORT_REASONS), name="delivery_report_reason_valid"),
        CheckConstraint(f"decision IS NULL OR {sql_in('decision', REPORT_DECISIONS)}", name="delivery_report_decision_valid"),
        CheckConstraint("(decided_at IS NULL) = (decision IS NULL)", name="delivery_report_decision_is_a_pair"),
        CheckConstraint("decided_at IS NULL OR decision_note IS NOT NULL", name="delivery_report_decision_has_a_note"),
        CheckConstraint("refund_amount >= 0", name="delivery_report_money_not_negative"),
        CheckConstraint(f"paid_by IS NULL OR {sql_in('paid_by', REPORT_PAYERS)}", name="delivery_report_payer_valid"),
        CheckConstraint("(refund_amount > 0) = (paid_by IS NOT NULL)", name="delivery_report_refund_has_a_payer"),
        CheckConstraint(
            "(refund_amount > 0) = (decision IS NOT NULL AND decision <> 'rejected')", name="delivery_report_refund_matches_decision"
        ),
        Index("ix_delivery_order_reports_waiting", "country_code", "decide_by", postgresql_where=text("decided_at IS NULL")),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    #: مفتاحٌ من `delivery_reports.REASONS`
    reason: Mapped[str] = mapped_column(String(16), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **مهلةُ الجواب مجمَّدةٌ على الصفّ** — وما فاتها يظهر متأخّراً في اللوحة
    decide_by: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    decision: Mapped[str | None] = mapped_column(String(12), nullable=True)
    #: **يقرؤه الزبونُ والمتجر**
    decision_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    refund_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    #: **من يدفع المردود** — فارغٌ ما دام لا مردود
    paid_by: Mapped[str | None] = mapped_column(String(8), nullable=True)


class DeliveryOrderReportPhoto(UUIDMixin, Base):
    __tablename__ = "delivery_order_report_photos"
    __table_args__ = (UniqueConstraint("report_id", "position", name="uq_delivery_order_report_photos_report_id"),)

    report_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("delivery_order_reports.id", ondelete="CASCADE"), nullable=False
    )
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    #: **في كنس اليتامى** (`stored_files`)
    photo_path: Mapped[str] = mapped_column(String(255), nullable=False)


class StoreOpenAlert(UUIDMixin, TimestampMixin, Base):
    """**«نبّهني حين يفتح»** — مرّةً واحدةً ثمّ تنتهي. والمنتظرُ منها واحدٌ للزبون والفرع."""

    __tablename__ = "store_open_alerts"
    __table_args__ = (
        Index("ix_store_open_alerts_customer_user_id", "customer_user_id"),
        Index("uq_store_open_alerts_waiting", "customer_user_id", "branch_id", unique=True, postgresql_where=text("told_at IS NULL")),
        Index("ix_store_open_alerts_branch_waiting", "branch_id", postgresql_where=text("told_at IS NULL")),
    )

    customer_user_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    merchant_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("branches.id", ondelete="CASCADE"), nullable=False)
    told_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
