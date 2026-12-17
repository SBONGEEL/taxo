"""cosmetic gifts: إعطاءُ التأثيرات والسيارات هديّةً من اللوحة وتطبيق المشرف (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً»)

Revision ID: 0241
Revises: 0240
Create Date: 2026-12-17

**إضافةٌ وحدَها — هدايا شكليّةٌ بلا مال، ولا تمسّ أيَّ رصيد.** لا عمودَ مالٍ ولا قيدَ دفتر.

- `cosmetic_gifts` — سجلُّ التدقيق: من أعطى، وما أعطى، ولمن (كابتنٌ · المؤسِّسون · دولة · مدينة · أفضلُ الكباتن)، ومتى، والرسالة، والمدّة.
- `cosmetic_gift_recipients` — صفٌّ لكلِّ كابتنٍ وصلته: منه تُرسم «بطاقةُ الهديّة»، و«استلم» يختمه.
- `driver_vehicle_skins.expires_at` — نهايةُ الهديّة المؤقّتة على صفِّ المِلكيّة نفسِه (`NULL` = دائمة، وهي حالُ كلِّ صفٍّ قائم).
- الصلاحيّةُ المستقلّة `cosmetic_gifts.grant`.

**والرجوعُ** يُسقط الجدولين والعمود — ولا هديّةَ تُحذف قبل ذلك إلا بقرار.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0241"
down_revision = "0240"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def upgrade() -> None:
    op.execute("ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS 'cosmetic_gifts.grant'")
    op.add_column("driver_vehicle_skins", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "cosmetic_gifts",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("skin_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("granted_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("audience", sa.String(16), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=True),
        sa.Column("city_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("target_driver_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("top_n", sa.Integer(), nullable=True),
        sa.Column("message", sa.String(160), nullable=True),
        sa.Column("duration_days", sa.Integer(), nullable=True),
        sa.Column("recipients_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("audience IN ('driver','founders','country','city','top')", name=op.f("ck_cosmetic_gifts_cosmetic_gifts_audience")),
        sa.CheckConstraint(
            "duration_days IS NULL OR (duration_days > 0 AND duration_days <= 366)", name=op.f("ck_cosmetic_gifts_cosmetic_gifts_duration")
        ),
        sa.CheckConstraint("top_n IS NULL OR (top_n > 0 AND top_n <= 500)", name=op.f("ck_cosmetic_gifts_cosmetic_gifts_top_n")),
        sa.ForeignKeyConstraint(["skin_id"], ["vehicle_skins.id"], name=op.f("fk_cosmetic_gifts_skin_id_vehicle_skins"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["granted_by"], ["users.id"], name=op.f("fk_cosmetic_gifts_granted_by_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["city_id"], ["cities.id"], name=op.f("fk_cosmetic_gifts_city_id_cities"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(
            ["target_driver_id"], ["drivers.id"], name=op.f("fk_cosmetic_gifts_target_driver_id_drivers"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cosmetic_gifts")),
    )
    op.create_index(op.f("ix_cosmetic_gifts_skin_id"), "cosmetic_gifts", ["skin_id"])
    op.create_index("ix_cosmetic_gifts_created_at", "cosmetic_gifts", ["created_at"])

    op.create_table(
        "cosmetic_gift_recipients",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("gift_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("driver_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(16), server_default=sa.text("'pending'"), nullable=False),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("previous_skin_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("previous_effect_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending','claimed','already_owned')", name=op.f("ck_cosmetic_gift_recipients_cosmetic_gift_recipients_status")
        ),
        sa.ForeignKeyConstraint(
            ["gift_id"], ["cosmetic_gifts.id"], name=op.f("fk_cosmetic_gift_recipients_gift_id_cosmetic_gifts"), ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(["driver_id"], ["drivers.id"], name=op.f("fk_cosmetic_gift_recipients_driver_id_drivers"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cosmetic_gift_recipients")),
        sa.UniqueConstraint("gift_id", "driver_id", name="uq_cosmetic_gift_recipient"),
    )
    op.create_index(op.f("ix_cosmetic_gift_recipients_gift_id"), "cosmetic_gift_recipients", ["gift_id"])
    op.create_index("ix_cosmetic_gift_recipients_driver_status", "cosmetic_gift_recipients", ["driver_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_cosmetic_gift_recipients_driver_status", table_name="cosmetic_gift_recipients")
    op.drop_index(op.f("ix_cosmetic_gift_recipients_gift_id"), table_name="cosmetic_gift_recipients")
    op.drop_table("cosmetic_gift_recipients")
    op.drop_index("ix_cosmetic_gifts_created_at", table_name="cosmetic_gifts")
    op.drop_index(op.f("ix_cosmetic_gifts_skin_id"), table_name="cosmetic_gifts")
    op.drop_table("cosmetic_gifts")
    op.drop_column("driver_vehicle_skins", "expires_at")
    op.execute("DELETE FROM admin_permissions WHERE permission::text = 'cosmetic_gifts.grant'")
