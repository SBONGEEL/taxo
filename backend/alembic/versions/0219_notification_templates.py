"""notification templates + campaign image: قوالبُ الإشعارات وصورةُ الإشعار (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥ و٦)

Revision ID: 0219
Revises: 0218
Create Date: 2026-12-10

ثلاثةُ جداولَ جديدةٍ فارغة وعمودٌ فارغٌ في `notification_campaigns` — **إضافةٌ وحدَها، لا يُمسّ صفٌّ قائم. لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0219"
down_revision = "0218"
branch_labels = None
depends_on = None


def upgrade() -> None:
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.add_column("notification_campaigns", sa.Column("image_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_table(
        "notification_template_topics",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False),
        sa.Column("name_ar", sa.String(60), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("hidden", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_notification_template_topics"),
        sa.UniqueConstraint("country_code", "name_ar", name="uq_notification_template_topics_country_code_name_ar"),
    )
    op.create_index("ix_notification_template_topics_country_code", "notification_template_topics", ["country_code"])
    op.create_table(
        "notification_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "topic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey(
                "notification_template_topics.id",
                ondelete="RESTRICT",
                name="fk_notification_templates_topic_id_notification_template_topics",
            ),
            nullable=False,
        ),
        sa.Column("role", sa.String(8), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("body", sa.String(500), nullable=False),
        sa.Column("link", sa.String(48), nullable=True),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("hidden", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_notification_templates_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_notification_templates"),
    )
    op.create_index("ix_notification_templates_topic_id", "notification_templates", ["topic_id"])
    op.create_table(
        "notification_template_seeds",
        sa.Column("country_code", country, nullable=False),
        sa.Column("seeded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("country_code", name="pk_notification_template_seeds"),
    )


def downgrade() -> None:
    op.drop_table("notification_template_seeds")
    op.drop_index("ix_notification_templates_topic_id", table_name="notification_templates")
    op.drop_table("notification_templates")
    op.drop_index("ix_notification_template_topics_country_code", table_name="notification_template_topics")
    op.drop_table("notification_template_topics")
    op.drop_column("notification_campaigns", "image_id")
