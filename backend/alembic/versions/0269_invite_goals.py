"""invite goals: «ادعُ 100 صديق» — أرقامُه ومن بلغه، ونوعُ مكافأته في دفتر الرحلات المجانيّة (أمرُ المالك ٣١/١٢/٢٠٢٦ الثالث)

Revision ID: 0269
Revises: 0268
Create Date: 2026-12-31

جدولان جديدان بعرضين (`big` مئةُ صديق · `small` عشرون)، وقيدُ فحصٍ يتّسع لقيمتين. **ولا صفَّ يُكتب ولا يتغيّر**: العرضُ مطفأٌ حيث لا صفَّ إعداد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0269"
down_revision = "0268"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "invite_goal_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("offer", sa.String(8), server_default=sa.text("'big'"), nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("friends", sa.Integer(), server_default=sa.text("100"), nullable=False),
        sa.Column("percent", sa.Numeric(5, 2), server_default=sa.text("100"), nullable=False),
        sa.Column("max_amount", sa.Numeric(12, 3), server_default=sa.text("3"), nullable=False),
        sa.Column("rides", sa.SmallInteger(), server_default=sa.text("5"), nullable=False),
        sa.Column("valid_days", sa.SmallInteger(), server_default=sa.text("30"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "friends BETWEEN 1 AND 1000 AND percent > 0 AND percent <= 100 AND max_amount > 0 AND rides BETWEEN 1 AND 50 AND valid_days BETWEEN 1 AND 365",
            name=op.f("ck_invite_goal_settings_invite_goal_values"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_invite_goal_settings")),
        sa.CheckConstraint("offer IN ('big', 'small')", name=op.f("ck_invite_goal_settings_invite_goal_setting_offer")),
        sa.UniqueConstraint("country_code", "offer", name=op.f("uq_invite_goal_settings_country_code")),
    )
    op.create_table(
        "invite_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("country_code", COUNTRY, nullable=False),
        sa.Column("offer", sa.String(8), server_default=sa.text("'big'"), nullable=False),
        sa.Column("state", sa.String(10), server_default=sa.text("'waiting'"), nullable=False),
        sa.Column("counted", sa.Integer(), nullable=False),
        sa.Column("friends", sa.Integer(), nullable=False),
        sa.Column("percent", sa.Numeric(5, 2), nullable=False),
        sa.Column("max_amount", sa.Numeric(12, 3), nullable=False),
        sa.Column("rides", sa.SmallInteger(), nullable=False),
        sa.Column("valid_days", sa.SmallInteger(), nullable=False),
        sa.Column("shot", postgresql.JSONB(), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("reason", sa.String(160), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        *_stamps(),
        sa.CheckConstraint("state IN ('waiting', 'approved', 'rejected')", name=op.f("ck_invite_goals_invite_goal_state")),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_invite_goals_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["decided_by"], ["users.id"], name=op.f("fk_invite_goals_decided_by_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_invite_goals")),
        sa.CheckConstraint("offer IN ('big', 'small')", name=op.f("ck_invite_goals_invite_goal_offer")),
        sa.UniqueConstraint("user_id", "offer", name=op.f("uq_invite_goals_user_id")),
    )
    op.create_index("ix_invite_goals_waiting", "invite_goals", ["country_code", "created_at"], postgresql_where=sa.text("state = 'waiting'"))
    op.drop_constraint(op.f("ck_first_ride_uses_first_ride_use_kind"), "first_ride_uses", type_="check")
    op.create_check_constraint(op.f("ck_first_ride_uses_first_ride_use_kind"), "first_ride_uses", "kind IN ('free', 'kept', 'invite', 'invite20')")


def downgrade() -> None:
    # **يرفض الرجوعَ وقد حُملت رحلةٌ بالمكافأة** — القيدُ الأضيقُ لا يسع صفَّها، ولا يُحذف صفُّ رحلة
    op.drop_constraint(op.f("ck_first_ride_uses_first_ride_use_kind"), "first_ride_uses", type_="check")
    op.create_check_constraint(op.f("ck_first_ride_uses_first_ride_use_kind"), "first_ride_uses", "kind IN ('free', 'kept')")
    op.drop_index("ix_invite_goals_waiting", table_name="invite_goals")
    op.drop_table("invite_goals")
    op.drop_table("invite_goal_settings")
