"""tracking links and signup source: روابطُ التتبّع ومصدرُ التسجيل وحدُّ حسابات التجربة في التذكير (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني)

Revision ID: 0209
Revises: 0208
Create Date: 2026-12-08

- `tracking_links` — رمزٌ لكلِّ حملةٍ أو كوبونٍ أو قناة.
- `users.signup_source` — رمزُ الرابط الذي سجّل منه المستخدم.
- `document_reminder_settings.test_accounts_until` — حتى متى تبقى حساباتُ التجربة في التذكير الآليّ.

**لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0209"
down_revision = "0208"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tracking_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=16), nullable=False),
        sa.Column("label", sa.String(length=120), nullable=False),
        sa.Column("app", sa.String(length=8), nullable=False),
        sa.Column(
            "country_code",
            postgresql.ENUM(name="country_code", create_type=False),
            nullable=True,
        ),
        sa.Column("campaign_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("promo_code_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["campaign_id"], ["notification_campaigns.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["promo_code_id"], ["promo_codes.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_tracking_links_campaign_id", "tracking_links", ["campaign_id"])
    op.create_index("ix_tracking_links_promo_code_id", "tracking_links", ["promo_code_id"])
    op.add_column("users", sa.Column("signup_source", sa.String(length=16), nullable=True))
    op.create_index("ix_users_signup_source", "users", ["signup_source"])
    op.add_column("document_reminder_settings", sa.Column("test_accounts_until", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("document_reminder_settings", "test_accounts_until")
    op.drop_index("ix_users_signup_source", table_name="users")
    op.drop_column("users", "signup_source")
    op.drop_index("ix_tracking_links_promo_code_id", table_name="tracking_links")
    op.drop_index("ix_tracking_links_campaign_id", table_name="tracking_links")
    op.drop_table("tracking_links")
