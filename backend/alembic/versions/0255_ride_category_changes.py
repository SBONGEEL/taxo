"""Ride category change log with undo: سجلُّ تغييرات الفئات والتسعيرة وتراجعُها (أمرُ المالك ١٩/١٢ «فئات الأردن» §٢–٣)

Revision ID: 0255
Revises: 0254
Create Date: 2026-12-19

**إضافيّةٌ وحدَها، ولا جدولَ مالٍ يُمسّ، ولا سعرَ يُكتب، ولا فئةَ تتغيّر.**

1. **جدولُ `ride_category_changes`** — صفٌّ لكلِّ تغييرٍ على فئة: من غيّر وماذا ومتى، والقيمُ قبل وبعد، والمركباتُ المنقولة.
2. **صفٌّ واحدٌ يكتب ما فعلته `0254`** — إطفاءُ «اقتصادي» الأردنيّة ونقلُ مركباتها إلى «مريح» (من `vehicles.previous_category` ووقتِ
   النقل) — **فيظهر في سجلّ الفئة ويُتراجع عنه من الصفحة** (والتراجعُ يشترط أن توضع أسعارُ «اقتصادي» أوّلاً). لا يُمسّ صفُّ مركبةٍ ولا فئة.

**والرجوع** يحذف الجدولَ وحدَه — ولا شيءَ غيرُه كُتب.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0255"
down_revision = "0254"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ride_category_changes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "country_code",
            postgresql.ENUM(name="country_code", create_type=False),
            nullable=False,
        ),
        sa.Column("category_key", sa.String(32), nullable=False),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("summary", sa.String(200), nullable=False),
        sa.Column("before", postgresql.JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("after", postgresql.JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("moved", postgresql.JSONB, nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("undo_of", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("undone_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "kind IN ('prices', 'prices_created', 'edited', 'retired', 'restored', 'vehicles', 'created', 'undo')",
            name="ride_category_change_kind_valid",
        ),
    )
    op.create_index(
        "ix_ride_category_changes_country_key", "ride_category_changes", ["country_code", "category_key", "created_at"]
    )
    # **إطفاءُ «اقتصادي» الأردنيّة كما كتبته 0254** — صفٌّ واحدٌ إن وُجد ما نقلته
    op.execute(
        """
        INSERT INTO ride_category_changes (id, country_code, category_key, kind, actor_id, summary, before, after, moved, created_at)
        SELECT gen_random_uuid(), 'JO', 'economy', 'retired', NULL,
               'إطفاءُ «اقتصادي» في الأردن ونقلُ مركباتها إلى «مريح» (الرفع ٧٨)',
               '{"is_active": true}'::jsonb,
               '{"is_active": false, "move_to": "comfort"}'::jsonb,
               COALESCE(jsonb_agg(jsonb_build_object(
                   'vehicle_id', v.id::text, 'from', 'economy', 'to', 'comfort',
                   'confirmed', v.category_confirmed_at IS NOT NULL) ORDER BY v.id), '[]'::jsonb),
               COALESCE(min(v.category_moved_at), now())
        FROM vehicles v
        JOIN drivers d ON d.id = v.driver_id
        JOIN users u ON u.id = d.user_id
        WHERE u.country_code = 'JO' AND v.previous_category = 'economy' AND v.category = 'comfort'
          AND v.category_moved_at IS NOT NULL
        HAVING count(v.id) > 0
        """
    )


def downgrade() -> None:
    op.drop_index("ix_ride_category_changes_country_key", table_name="ride_category_changes")
    op.drop_table("ride_category_changes")
