"""**قرارُ المشرف في «المبلغ ناقص»** — أمرُ المالك ٢٦/١٢ (أوّلاً/٣)، الترحيلة `0311`.

* **الصفُّ هو القرارُ لا البلاغ**: بلاغُ المتجر خطوةٌ في سجلِّ الطلب (`short_paid`)، ولا صفَّ هنا حتى يقرّر مشرف.
* **قرارٌ واحدٌ للطلب** — تحرسه القاعدة، فمشرفان معاً لا يكتبان دَينين.
* **ما بقي من المبلغ يُقرأ من `driver_debts`** (`store_shortage`) ولا يُنسخ هنا.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency
from app.models.merchant import sql_in

SHORTAGE_DECISIONS = ("owed", "rejected")


class DeliveryOrderShortage(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_order_shortages"
    __table_args__ = (
        UniqueConstraint("order_id", name="uq_delivery_order_shortages_order_id"),
        CheckConstraint(sql_in("decision", SHORTAGE_DECISIONS), name="delivery_shortage_decision_valid"),
        CheckConstraint("amount >= 0 AND (decision = 'owed') = (amount > 0)", name="delivery_shortage_amount_matches_decision"),
        CheckConstraint("length(btrim(note)) > 0", name="delivery_shortage_has_a_reason"),
        Index("ix_delivery_order_shortages_country_decided", "country_code", "decided_at"),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False
    )
    #: من كان الطلبُ معه حين بُلِّغ — **وعليه الدَّين**
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    claimed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    decision: Mapped[str] = mapped_column(String(12), nullable=False)
    amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    #: **يقرؤه الكابتنُ والمتجر**
    note: Mapped[str] = mapped_column(String(300), nullable=False)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
