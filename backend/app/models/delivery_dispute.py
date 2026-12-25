"""**تعذّرُ التسليم وقرارُه، ومنعُ النقد عن زبون** — `SPEC-DELIVERY.md` §D19، الترحيلة `0306`.

* **نزاعٌ مفتوحٌ واحدٌ للطلب** — والطلبُ الواحدُ قد يحمل أكثرَ من نزاعٍ إن أُعيدت المحاولةُ فتعذّرت ثانية.
* **القرارُ يحمل أرقامَه**، والقاعدةُ ترفض ما لا يتوازن: ما دفعه الزبونُ وما أُخذ من المتجر = ما رُدَّ وما وصل المتجرَ والكابتنَ وما بقي لـTAXO.
  و`taxo_amount` السالبُ ما تحمّلته TAXO.
* **منعُ النقد صفوفٌ لا مفتاح**: من منع ولماذا، ومن رفع ولماذا.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency
from app.models.merchant import sql_in

DISPUTE_KINDS = ("undeliverable", "merchant_cancel")


def _user(*, ondelete: str = "SET NULL", nullable: bool = True) -> Mapped:
    return mapped_column(PgUUID(as_uuid=True), ForeignKey("users.id", ondelete=ondelete), nullable=nullable)


def _amount() -> Mapped[Decimal]:
    return mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))


class DeliveryOrderDispute(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_order_disputes"
    __table_args__ = (
        CheckConstraint(sql_in("kind", DISPUTE_KINDS), name="delivery_dispute_kind_valid"),
        CheckConstraint("(decided_at IS NULL) = (decided_option IS NULL)", name="delivery_dispute_decision_is_a_pair"),
        CheckConstraint("decided_at IS NULL OR decision_note IS NOT NULL", name="delivery_dispute_decision_has_a_note"),
        # **الصورةُ إلزاميّةٌ على الكابتن** — وما فتحه مشرفٌ لطلبٍ في الطريق يحمل اسمَه بدلها (`0307`)
        CheckConstraint(
            "kind <> 'undeliverable' OR photo_path IS NOT NULL OR opened_by IS NOT NULL", name="delivery_dispute_undeliverable_has_a_photo"
        ),
        CheckConstraint(
            "paid_amount >= 0 AND store_charge_amount >= 0 AND refund_amount >= 0 AND store_amount >= 0 AND captain_amount >= 0",
            name="delivery_dispute_money_not_negative",
        ),
        CheckConstraint(
            "paid_amount + store_charge_amount = refund_amount + store_amount + captain_amount + taxo_amount",
            name="delivery_dispute_adds_up",
        ),
        Index("uq_delivery_order_disputes_open", "order_id", unique=True, postgresql_where=text("decided_at IS NULL")),
        Index("ix_delivery_order_disputes_waiting", "country_code", "decide_by", postgresql_where=text("decided_at IS NULL")),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("delivery_orders.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("drivers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), nullable=False)
    #: مفتاحٌ من قائمة: أسبابُ التعذّر (`dispute_options.REASONS`)، أو سببُ إلغاء المتجر
    reason: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    #: صورةُ الكابتن عند الباب — **في كنس اليتامى** (`stored_files`)
    photo_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: المشرفُ الذي فتحها بنفسه — وفارغٌ لما فتحه بلاغُ الكابتن أو إلغاءُ المتجر
    opened_by: Mapped[uuid.UUID | None] = _user(ondelete="RESTRICT")
    #: **مهلةُ القرار مجمَّدةٌ على الصفّ** — وما فاتها يظهر متأخّراً في اللوحة
    decide_by: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    decided_by: Mapped[uuid.UUID | None] = _user()
    decided_option: Mapped[str | None] = mapped_column(String(24), nullable=True)
    decision_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    #: ما كان بيد TAXO من ثمن الطلب حين قُرّر — صفرٌ للنقد ولما رُدَّ قبل النزاع
    paid_amount: Mapped[Decimal] = _amount()
    store_charge_amount: Mapped[Decimal] = _amount()
    refund_amount: Mapped[Decimal] = _amount()
    store_amount: Mapped[Decimal] = _amount()
    captain_amount: Mapped[Decimal] = _amount()
    #: ما بقي لـTAXO — **وسالبٌ حين تتحمّل هي**
    taxo_amount: Mapped[Decimal] = _amount()


class DeliveryCashBlock(UUIDMixin, TimestampMixin, Base):
    """**زبونٌ لا يدفع نقداً** — بقرار مشرف، أو آليّاً بعد تكرار التعذّر. والمحفظةُ تبقى مفتوحةً له."""

    __tablename__ = "delivery_cash_blocks"
    __table_args__ = (
        CheckConstraint("(lifted_at IS NULL) = (lift_reason IS NULL)", name="delivery_cash_block_lift_is_a_pair"),
        Index("uq_delivery_cash_blocks_active", "customer_user_id", unique=True, postgresql_where=text("lifted_at IS NULL")),
    )

    customer_user_id: Mapped[uuid.UUID] = mapped_column(
        PgUUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reason: Mapped[str] = mapped_column(String(300), nullable=False)
    #: فارغٌ = النظام
    blocked_by: Mapped[uuid.UUID | None] = _user()
    lifted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    lifted_by: Mapped[uuid.UUID | None] = _user()
    lift_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
