"""document auto rules: الاعتمادُ الآليُّ للوثائق لكلِّ دولةٍ ونوع (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٣٦)

Revision ID: 0203
Revises: 0202
Create Date: 2026-12-07

جدولٌ جديدٌ فارغ (**غيابُ الصفِّ = مطفأ**) وعمودٌ فارغٌ في `driver_documents` يَسِم ما اعتُمد آليّاً ليُلغى. **لا جدولَ مال.**
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0203"
down_revision = "0202"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "document_auto_rules",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", postgresql.ENUM(name="country_code", create_type=False), nullable=False),
        sa.Column("doc_type", sa.String(length=40), nullable=False),
        sa.Column("enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_document_auto_rules_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("country_code", "doc_type", name="uq_document_auto_rule"),
    )
    op.create_index("ix_document_auto_rules_country_code", "document_auto_rules", ["country_code"])
    op.add_column("driver_documents", sa.Column("auto_reviewed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("driver_documents", "auto_reviewed_at")
    op.drop_index("ix_document_auto_rules_country_code", table_name="document_auto_rules")
    op.drop_table("document_auto_rules")
