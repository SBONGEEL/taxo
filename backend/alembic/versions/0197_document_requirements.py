"""document requirements: وثيقةٌ مطلوبةٌ أو اختياريّةٌ لكلِّ دولةٍ وفئة (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨)

Revision ID: 0197
Revises: 0196
Create Date: 2026-12-07

جدولٌ جديدٌ فارغ — **غيابُ الصفِّ = الافتراضُ كما كان**، فلا يتغيّر مطلوبٌ يومَ الرفع. **لا جدولَ مال.** والنزولُ يحذفه وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0197"
down_revision = "0196"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "document_requirements",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("doc_type", postgresql.ENUM(name="document_type", create_type=False), nullable=False),
        sa.Column("mode", sa.String(length=10), nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_document_requirements_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("country_code", "category", "doc_type", name="uq_document_requirement"),
    )
    op.create_index("ix_document_requirements_country_code", "document_requirements", ["country_code"])


def downgrade() -> None:
    op.drop_index("ix_document_requirements_country_code", table_name="document_requirements")
    op.drop_table("document_requirements")
