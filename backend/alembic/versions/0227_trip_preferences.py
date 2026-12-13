"""trip preferences: تفضيلاتُ الرحلة لكلِّ دولة (أمرُ المالك ٢٠٢٦-١٢-١٣، SPEC §١٦٦)

Revision ID: 0227
Revises: 0226
Create Date: 2026-12-13

**إضافةٌ وحدَها، ولا جدولَ مال**: جدولٌ جديد `trip_preference_options` بخمسة خياراتٍ افتراضيّةٍ لكلِّ دولة، وعمودان فارغان
(`users.trip_preferences` و`rides.preferences`). لا يُمسّ صفٌّ قائمٌ ولا سعر.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0227"
down_revision = "0226"
branch_labels = None
depends_on = None

DEFAULTS = (
    ("quiet", "بلا كلام", "Sans conversation"),
    ("no_music", "بلا موسيقى", "Sans musique"),
    ("ac", "مكيّف", "Climatisation"),
    ("luggage", "معي أغراض", "Avec bagages"),
    ("child", "معي طفل", "Avec enfant"),
)


def upgrade() -> None:
    op.create_table(
        "trip_preference_options",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("key", sa.String(32), nullable=False),
        sa.Column("label", sa.String(30), nullable=False),
        sa.Column("label_fr", sa.String(40), nullable=True),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False, server_default=sa.text("0")),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("country_code", "key"),
        sa.CheckConstraint("key ~ '^[a-z][a-z0-9_]{1,31}$'", name="trip_preference_key_shape"),
    )
    op.create_index("ix_trip_preference_options_country_code", "trip_preference_options", ["country_code"])
    op.add_column("users", sa.Column("trip_preferences", postgresql.JSONB(), nullable=True))
    op.add_column("rides", sa.Column("preferences", postgresql.JSONB(), nullable=True))
    rows = []
    for country in ("JO", "DZ", "LY"):
        for order, (key, label, label_fr) in enumerate(DEFAULTS):
            rows.append(f"(gen_random_uuid(), '{country}', '{key}', '{label}', '{label_fr}', {order})")
    op.execute(
        "INSERT INTO trip_preference_options (id, country_code, key, label, label_fr, sort_order) VALUES " + ", ".join(rows)
    )


def downgrade() -> None:
    op.drop_column("rides", "preferences")
    op.drop_column("users", "trip_preferences")
    op.drop_index("ix_trip_preference_options_country_code", table_name="trip_preference_options")
    op.drop_table("trip_preference_options")
