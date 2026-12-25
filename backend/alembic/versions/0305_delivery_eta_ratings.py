"""delivery: موعدُ الوصول رقماً واحداً، وتقييمُ المتجر منفصلاً عن تقييم الكابتن (أمرُ المالك ٢٥/١٢ الخامس، البند ١)

Revision ID: 0305
Revises: 0304
Create Date: 2026-12-25

**إضافةٌ وحدَها، ولا جدولَ مالٍ ولا جدولَ رحلةٍ يُمسّ**:

* **ثلاثةُ أعمدةٍ على `delivery_orders`**: المدى الموعود (من، إلى) ودقائقُ الطريق التي حُسب منها. **فارغةٌ لما سبقها** فلا يُخترع لها موعد.
* **عمودان على `delivery_settings`**: سرعةُ الطريق وعرضُ المدى — يضبطهما المالكُ من اللوحة.
* **`delivery_order_ratings`**: صفٌّ لكلِّ طلب، نجومُ المتجر ونجومُ الكابتن **عمودان لا رقمٌ واحد**. ولا يلمس تقييمَ الرحلات (`ratings`، `drivers.rating_avg`).
* **عمودان على `merchants`**: مجموعُ النجوم وعددُها — فلا تُجمع عند كلِّ فتحٍ للقائمة.

**والرجوعُ يحذفها** — والتقييماتُ معها، ولا مالَ فيها.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0305"
down_revision = "0304"
branch_labels = None
depends_on = None

TAGS = postgresql.ARRAY(sa.String(24))


def _fk(name: str, target: str, *, ondelete: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete=ondelete), nullable=nullable)


def upgrade() -> None:
    op.add_column("delivery_settings", sa.Column("eta_speed_kmh", sa.SmallInteger(), server_default=sa.text("25"), nullable=False))
    op.add_column("delivery_settings", sa.Column("eta_window_min", sa.SmallInteger(), server_default=sa.text("10"), nullable=False))
    op.create_check_constraint(
        "delivery_eta_sane", "delivery_settings", "eta_speed_kmh BETWEEN 5 AND 120 AND eta_window_min BETWEEN 5 AND 60"
    )

    op.add_column("delivery_orders", sa.Column("eta_from", sa.DateTime(timezone=True), nullable=True))
    op.add_column("delivery_orders", sa.Column("eta_to", sa.DateTime(timezone=True), nullable=True))
    op.add_column("delivery_orders", sa.Column("eta_travel_min", sa.SmallInteger(), nullable=True))

    op.add_column("merchants", sa.Column("rating_total", sa.Integer(), server_default=sa.text("0"), nullable=False))
    op.add_column("merchants", sa.Column("rating_count", sa.Integer(), server_default=sa.text("0"), nullable=False))

    op.create_table(
        "delivery_order_ratings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        _fk("order_id", "delivery_orders.id", ondelete="RESTRICT"),
        _fk("merchant_id", "merchants.id", ondelete="RESTRICT"),
        _fk("driver_id", "drivers.id", ondelete="RESTRICT", nullable=True),
        sa.Column("store_stars", sa.SmallInteger(), nullable=True),
        sa.Column("store_tags", TAGS, server_default=sa.text("'{}'::varchar[]"), nullable=False),
        sa.Column("captain_stars", sa.SmallInteger(), nullable=True),
        sa.Column("captain_tags", TAGS, server_default=sa.text("'{}'::varchar[]"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("order_id", name="uq_delivery_order_ratings_order_id"),
        sa.CheckConstraint(
            "(store_stars IS NULL OR store_stars BETWEEN 1 AND 5) AND (captain_stars IS NULL OR captain_stars BETWEEN 1 AND 5)",
            name="delivery_rating_stars_range",
        ),
        sa.CheckConstraint("store_stars IS NOT NULL OR captain_stars IS NOT NULL", name="delivery_rating_rates_someone"),
    )
    op.create_index("ix_delivery_order_ratings_merchant_id", "delivery_order_ratings", ["merchant_id"])
    op.create_index("ix_delivery_order_ratings_driver_id", "delivery_order_ratings", ["driver_id"])


def downgrade() -> None:
    op.drop_table("delivery_order_ratings")
    op.drop_column("merchants", "rating_count")
    op.drop_column("merchants", "rating_total")
    for column in ("eta_travel_min", "eta_to", "eta_from"):
        op.drop_column("delivery_orders", column)
    op.drop_constraint(op.f("ck_delivery_settings_delivery_eta_sane"), "delivery_settings", type_="check")
    op.drop_column("delivery_settings", "eta_window_min")
    op.drop_column("delivery_settings", "eta_speed_kmh")
