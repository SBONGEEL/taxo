"""**سدادُ دَين الكابتن، ودورةُ مستحقّات المتجر** — `SPEC-DELIVERY.md` §D18، الترحيلة `0306`.

* `driver_debt_payments`: **صفٌّ لكلِّ دَينٍ نقص بضغطةٍ واحدة**، بقناته ومن سجّله. والمحصَّلُ نفسُه يبقى في `driver_debts.collected`.
* `merchant_settlements`: **حدودُ فترةٍ ومبلغٌ وحال** — والطلباتُ تُقرأ من قيود الفترة في الدفتر ولا تُنسخ هنا (Q20).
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

#: `store`: سلّم الكابتنُ النقصَ للمتجر بيده (الترحيلة `0311`) — فلا قيدَ في محفظة أحد
DEBT_CHANNELS = ("wallet", "transfer", "office", "store")
PAYOUT_CHANNELS = ("transfer", "office", "cash")
SETTLEMENT_STATUSES = ("pending", "paid", "settled", "disputed")


def _staff() -> Mapped[uuid.UUID | None]:
    return mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class DriverDebtPayment(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "driver_debt_payments"
    __table_args__ = (
        # **ضغطةٌ تُعاد لا تسدّد ثانياً**
        UniqueConstraint("driver_id", "request_key", "debt_id", name="uq_driver_debt_payments_request"),
        CheckConstraint("amount > 0", name="driver_debt_payment_positive"),
        CheckConstraint(sql_in("channel", DEBT_CHANNELS), name="driver_debt_payment_channel_valid"),
    )

    driver_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False)
    debt_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("driver_debts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    #: فارغٌ = الكابتنُ نفسُه من محفظته
    recorded_by: Mapped[uuid.UUID | None] = _staff()
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    request_key: Mapped[str] = mapped_column(String(40), nullable=False)


class MerchantSettlement(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "merchant_settlements"
    __table_args__ = (
        UniqueConstraint("merchant_id", "period_to", name="uq_merchant_settlements_period"),
        CheckConstraint("amount > 0", name="merchant_settlement_positive"),
        CheckConstraint("period_to > period_from", name="merchant_settlement_period_ordered"),
        CheckConstraint(sql_in("status", SETTLEMENT_STATUSES), name="merchant_settlement_status_valid"),
        CheckConstraint(f"channel IS NULL OR {sql_in('channel', PAYOUT_CHANNELS)}", name="merchant_settlement_channel_valid"),
        CheckConstraint("status = 'pending' OR (channel IS NOT NULL AND paid_at IS NOT NULL)", name="merchant_settlement_paid_says_how"),
        # **لا تُغلق دورةٌ بلا إقرار المتجر** (§D18.2)
        CheckConstraint("(status = 'settled') = (acknowledged_at IS NOT NULL)", name="merchant_settlement_closed_by_the_store"),
        Index("ix_merchant_settlements_country_status", "country_code", "status"),
    )

    merchant_id: Mapped[uuid.UUID] = mapped_column(PgUUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    #: `[from, to)` بمنتصف ليل الدولة
    period_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    period_to: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", server_default=text("'pending'"))
    #: كم مرّةً سُجّل دفعُها — مفتاحُ قيدها، فتصحيحٌ ثمّ دفعٌ ثانٍ قيدان
    payouts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))
    channel: Mapped[str | None] = mapped_column(String(16), nullable=True)
    payment_reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    recorded_by: Mapped[uuid.UUID | None] = _staff()
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    dispute_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
