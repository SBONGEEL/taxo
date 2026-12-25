"""**الطلبُ ومراحلُه** — `SPEC-DELIVERY.md` §D2 و§D3، الترحيلة `0302`.

* **كلُّ المال مجمَّدٌ لحظةَ الإرسال**: النسبةُ والعمولةُ والصافي والرسمان — تغييرُ إعدادٍ بعدها لا يمسّ طلباً قائماً. والقاعدةُ نفسُها ترفض
  صفّاً لا تتطابق أرقامُه (`delivery_order_money_adds_up`).
* **السطرُ لقطةٌ لا مرجع**: حذفُ صنفٍ من القائمة لا يغيّر فاتورةً.
* **`delivery_order_events` المصدرُ الوحيدُ لخطّ الزمن** في التطبيقات واللوحة.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from geoalchemy2 import Geography
from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Identity, Index, Numeric, SmallInteger, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import MONEY, Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import CountryCode, Currency
from app.models.merchant import sql_in

ORDER_STATUSES = (
    "placed", "accepted", "preparing", "ready", "picked_up", "pending_review", "delivered", "cancelled", "rejected", "expired",
)  # fmt: skip
#: لا تُغادَر — والتصحيحُ بعدها قيدٌ مقابلٌ لا تحرير
FINAL_STATUSES = frozenset({"delivered", "cancelled", "rejected", "expired"})
PAYMENT_METHODS = ("cash", "wallet")
ACTORS = ("customer", "merchant", "driver", "admin", "system")
#: `withdrawn`: انتهى الطلبُ والعرضُ مفتوح · `released`: قبله ثمّ تركه قبل الاستلام
OFFER_RESPONSES = ("accepted", "declined", "declined_no_cash", "timeout", "withdrawn", "released")
#: ما يختاره الزبونُ مع النجوم — لكلِّ طرفٍ وسومُه
RATING_TAGS = {"store": ("hot", "as_ordered", "well_packed"), "captain": ("fast", "polite", "careful")}


def _uuid_fk(target: str, *, ondelete: str, nullable: bool = False, index: bool = False) -> Mapped:
    return mapped_column(PgUUID(as_uuid=True), ForeignKey(target, ondelete=ondelete), nullable=nullable, index=index)


def _when() -> Mapped[datetime | None]:
    return mapped_column(DateTime(timezone=True), nullable=True)


class CustomerAddress(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "customer_addresses"
    __table_args__ = (
        # **عنوانٌ افتراضيٌّ واحد** — تحرسه القاعدةُ لا الخدمةُ وحدَها
        Index("uq_customer_addresses_default", "user_id", unique=True, postgresql_where=text("is_default")),
    )

    user_id: Mapped[uuid.UUID] = _uuid_fk("users.id", ondelete="CASCADE", index=True)
    label: Mapped[str] = mapped_column(String(40), nullable=False)
    address_text: Mapped[str] = mapped_column(String(300), nullable=False)
    location = mapped_column(Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))


class DeliveryOrder(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_orders"
    __table_args__ = (
        CheckConstraint(sql_in("status", ORDER_STATUSES), name="delivery_order_status_valid"),
        CheckConstraint(sql_in("payment_method", PAYMENT_METHODS), name="delivery_order_payment_method_valid"),
        CheckConstraint(f"cancelled_by IS NULL OR {sql_in('cancelled_by', ACTORS)}", name="delivery_order_cancelled_by_valid"),
        CheckConstraint(
            "subtotal >= 0 AND delivery_fee >= 0 AND service_fee >= 0 AND discount >= 0 AND commission_amount >= 0 AND merchant_net >= 0",
            name="delivery_order_money_not_negative",
        ),
        CheckConstraint(
            "total = subtotal + delivery_fee + service_fee - discount AND merchant_net = subtotal - commission_amount",
            name="delivery_order_money_adds_up",
        ),
        CheckConstraint("commission_percent_at_order BETWEEN 0 AND 100", name="delivery_order_commission_range"),
        # **لا استلامَ ولا تسليمَ بلا كابتنٍ معيَّن**
        CheckConstraint("status NOT IN ('picked_up', 'delivered') OR driver_id IS NOT NULL", name="delivery_order_moving_has_driver"),
        UniqueConstraint("customer_user_id", "idempotency_key", name="uq_delivery_orders_customer_key"),
        Index("ix_delivery_orders_merchant_status", "merchant_id", "status", "placed_at"),
        Index("ix_delivery_orders_customer_placed", "customer_user_id", "placed_at"),
        Index("ix_delivery_orders_waiting", "placed_at", postgresql_where=text("status = 'placed'")),
        Index(
            "ix_delivery_orders_unassigned",
            "accepted_at",
            postgresql_where=text("driver_id IS NULL AND status IN ('accepted', 'preparing', 'ready')"),
        ),
    )

    #: **رقمٌ يُقال في الهاتف** — متزايدٌ واحدٌ للدول كلِّها: لا يتكرّر، ولا يحتاج عدّاداً لكلِّ سوقٍ يُضاف
    order_no: Mapped[int] = mapped_column(BigInteger, Identity(start=1001), nullable=False, unique=True)
    customer_user_id: Mapped[uuid.UUID] = _uuid_fk("users.id", ondelete="RESTRICT")
    merchant_id: Mapped[uuid.UUID] = _uuid_fk("merchants.id", ondelete="RESTRICT")
    branch_id: Mapped[uuid.UUID] = _uuid_fk("branches.id", ondelete="RESTRICT", index=True)
    driver_id: Mapped[uuid.UUID | None] = _uuid_fk("drivers.id", ondelete="RESTRICT", nullable=True, index=True)
    country_code: Mapped[CountryCode] = mapped_column(pg_enum(CountryCode, "country_code"), nullable=False)
    currency: Mapped[Currency] = mapped_column(pg_enum(Currency, "currency"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="placed", server_default=text("'placed'"))
    payment_method: Mapped[str] = mapped_column(String(10), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)

    subtotal: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    delivery_fee: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    service_fee: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    discount: Mapped[Decimal] = mapped_column(MONEY, nullable=False, default=Decimal("0.000"), server_default=text("0"))
    total: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    commission_percent_at_order: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    commission_amount: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    merchant_net: Mapped[Decimal] = mapped_column(MONEY, nullable=False)

    distance_km: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    customer_location = mapped_column(Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False)
    customer_address_text: Mapped[str] = mapped_column(String(300), nullable=False)
    customer_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    #: أربعةُ أرقامٍ يقولها الزبونُ للكابتن — لا تفتح باباً غيرَ هذا الطلب، وتنتهي به
    delivery_code: Mapped[str] = mapped_column(String(4), nullable=False)
    delivery_code_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))

    placed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: **مهلةُ قبول المتجر مجمَّدةٌ على الطلب** — تغييرُ الإعداد لا يُسقط طلباً أُرسل على مهلةٍ أطول
    accept_by: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_at: Mapped[datetime | None] = _when()
    expected_ready_at: Mapped[datetime | None] = _when()
    #: **الموعدُ الذي قيل للزبون** — يكتبه `services/delivery_eta.promise` وحدَه (`0305`)
    eta_from: Mapped[datetime | None] = _when()
    eta_to: Mapped[datetime | None] = _when()
    eta_travel_min: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    preparing_at: Mapped[datetime | None] = _when()
    ready_at: Mapped[datetime | None] = _when()
    assigned_at: Mapped[datetime | None] = _when()
    picked_up_at: Mapped[datetime | None] = _when()
    delivered_at: Mapped[datetime | None] = _when()
    #: نهايةُ ما لم يُسلَّم — إلغاءً أو رفضاً أو انقضاءً
    closed_at: Mapped[datetime | None] = _when()
    cancelled_by: Mapped[str | None] = mapped_column(String(10), nullable=True)
    #: مفتاحٌ من قائمة (`services/delivery_orders.REASONS`)، وما كتبه بيده في `cancel_note`
    cancel_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cancel_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    #: **أقرّ جهازُ المتجر بطباعته** (`0310`) — لا «أُرسل إليه»؛ وفارغٌ حتى يُقرّ
    printed_at: Mapped[datetime | None] = _when()
    print_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default=text("0"))


class DeliveryOrderItem(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "delivery_order_items"
    __table_args__ = (
        CheckConstraint("qty >= 1", name="delivery_order_item_qty_positive"),
        CheckConstraint("unit_price >= 0 AND line_total = unit_price * qty", name="delivery_order_item_adds_up"),
    )

    order_id: Mapped[uuid.UUID] = _uuid_fk("delivery_orders.id", ondelete="RESTRICT", index=True)
    item_id: Mapped[uuid.UUID | None] = _uuid_fk("menu_items.id", ondelete="SET NULL", nullable=True, index=True)
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    item_name: Mapped[str] = mapped_column(String(80), nullable=False)
    qty: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    line_total: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: `[{"group": …, "option": …, "price_delta": "1.000"}]`
    options: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))


class DeliveryOrderEvent(UUIDMixin, Base):
    __tablename__ = "delivery_order_events"
    __table_args__ = (
        CheckConstraint(sql_in("actor_type", ACTORS), name="delivery_order_event_actor_valid"),
        Index("ix_delivery_order_events_order_at", "order_id", "at"),
        Index("ix_delivery_order_events_untold", "at", postgresql_where=text("notified_at IS NULL")),
    )

    order_id: Mapped[uuid.UUID] = _uuid_fk("delivery_orders.id", ondelete="RESTRICT")
    #: فارغٌ لأوّل حدث؛ والمتساويان حدثٌ بلا انتقال (تعيينُ كابتن)
    from_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    to_status: Mapped[str] = mapped_column(String(16), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(10), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = _uuid_fk("users.id", ondelete="SET NULL", nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp())
    #: متى أُبلغ به أطرافُه (`delivery_notices`، الترحيلة `0308`) — فارغٌ حتى يُبلَّغ
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    meta: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb"))


class DeliveryOrderRating(UUIDMixin, TimestampMixin, Base):
    """**نجومُ المتجر ونجومُ الكابتن عمودان** (الترحيلة `0305`) — ولكلٍّ وقتُه: قد يقيّم الزبونُ أحدَهما وحدَه."""

    __tablename__ = "delivery_order_ratings"
    __table_args__ = (
        UniqueConstraint("order_id", name="uq_delivery_order_ratings_order_id"),
        CheckConstraint(
            "(store_stars IS NULL OR store_stars BETWEEN 1 AND 5) AND (captain_stars IS NULL OR captain_stars BETWEEN 1 AND 5)",
            name="delivery_rating_stars_range",
        ),
        CheckConstraint("store_stars IS NOT NULL OR captain_stars IS NOT NULL", name="delivery_rating_rates_someone"),
    )

    order_id: Mapped[uuid.UUID] = _uuid_fk("delivery_orders.id", ondelete="RESTRICT")
    merchant_id: Mapped[uuid.UUID] = _uuid_fk("merchants.id", ondelete="RESTRICT", index=True)
    driver_id: Mapped[uuid.UUID | None] = _uuid_fk("drivers.id", ondelete="RESTRICT", nullable=True, index=True)
    store_stars: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    store_tags: Mapped[list[str]] = mapped_column(ARRAY(String(24)), nullable=False, default=list, server_default=text("'{}'::varchar[]"))
    captain_stars: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    captain_tags: Mapped[list[str]] = mapped_column(ARRAY(String(24)), nullable=False, default=list, server_default=text("'{}'::varchar[]"))


class DeliveryAssignment(UUIDMixin, Base):
    """**عرضُ طلبٍ على كابتن** (الترحيلة `0304`) — والمفتوحُ منه (بلا جواب) واحدٌ للطلب وواحدٌ للكابتن، تحرسهما القاعدة."""

    __tablename__ = "delivery_assignments"
    __table_args__ = (
        CheckConstraint(f"response IS NULL OR {sql_in('response', OFFER_RESPONSES)}", name="delivery_assignment_response_valid"),
        CheckConstraint("(response IS NULL) = (responded_at IS NULL)", name="delivery_assignment_answer_is_a_pair"),
        Index("uq_delivery_assignments_open_order", "order_id", unique=True, postgresql_where=text("response IS NULL")),
        Index("uq_delivery_assignments_open_driver", "driver_id", unique=True, postgresql_where=text("response IS NULL")),
        Index("ix_delivery_assignments_order_driver", "order_id", "driver_id"),
    )

    order_id: Mapped[uuid.UUID] = _uuid_fk("delivery_orders.id", ondelete="RESTRICT")
    driver_id: Mapped[uuid.UUID] = _uuid_fk("drivers.id", ondelete="CASCADE", index=True)
    offered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    responded_at: Mapped[datetime | None] = _when()
    response: Mapped[str | None] = mapped_column(String(20), nullable=True)
    #: ما كان بيده من نقدِ المتاجر لحظةَ العرض — يُقرأ حين يُسأل «لمَ عُرض عليه؟»
    exposure_at_offer: Mapped[Decimal] = mapped_column(MONEY, nullable=False)
    #: من الكابتن إلى المتجر، خطّاً مستقيماً
    distance_km: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
