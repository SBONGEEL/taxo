"""social links: «تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ UU7a المعتمدة)

Revision ID: 0222
Revises: 0221
Create Date: 2026-12-11

**إضافةٌ وحدَها — جدولٌ جديدٌ وثلاثةُ صفوفٍ فيه. لا يُحذف صفٌّ ولا يُعدَّل صفٌّ قائم. لا جدولَ مال.**

- `social_links`: صفٌّ لكلِّ حسابٍ في دولة (المنصّة · الاسم · الرابط · الراكب/الكابتن/الموقع · مخفيّ · الترتيب).
- **بذرةُ الأردن بأمر المالك**: فيسبوك «Taxo» (`facebook.com/taxoapp` — للأردن وحدَه حتى يقول المالك لأيِّ دولةٍ هي)،
  وإنستغرام وتيك توك «TAXO Jordan» (`@taxo.jordan`). **ليبيا والجزائر بلا صفوف ⇐ «تابعنا» مخفيٌّ فيهما.**
- **أعمدةُ `site_settings.social_*` القديمة تبقى كما هي** (إضافةٌ فقط) — والموقعُ لا يقرؤها بعد اليوم؛ ومنها رابطُ مجموعة واتساب
  الذي أزاله المالكُ من التذييل.
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0222"
down_revision = "0221"
branch_labels = None
depends_on = None

NETWORKS_SQL = "'facebook', 'instagram', 'tiktok', 'x', 'youtube'"
SEED = (
    ("facebook", "Taxo", "https://www.facebook.com/taxoapp", 0),
    ("instagram", "TAXO Jordan", "https://www.instagram.com/taxo.jordan", 1),
    ("tiktok", "TAXO Jordan", "https://www.tiktok.com/@taxo.jordan", 2),
)


def upgrade() -> None:
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.create_table(
        "social_links",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("country_code", country, nullable=False),
        sa.Column("network", sa.String(16), nullable=False),
        sa.Column("label", sa.String(80), nullable=False),
        sa.Column("url", sa.String(300), nullable=False),
        sa.Column("show_rider", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("show_captain", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("show_site", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("hidden", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("position", sa.Integer(), server_default="0", nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_social_links_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(f"network IN ({NETWORKS_SQL})", name="network_valid"),
        sa.CheckConstraint("url LIKE 'https://%'", name="url_https"),
        sa.CheckConstraint("position >= 0", name="position_nonneg"),
    )
    op.create_index("ix_social_links_country_position", "social_links", ["country_code", "position"])
    table = sa.table(
        "social_links",
        sa.column("id", postgresql.UUID(as_uuid=True)),
        sa.column("country_code", country),
        sa.column("network", sa.String),
        sa.column("label", sa.String),
        sa.column("url", sa.String),
        sa.column("position", sa.Integer),
    )
    op.bulk_insert(
        table,
        [
            {"id": uuid.uuid4(), "country_code": "JO", "network": n, "label": label, "url": url, "position": pos}
            for n, label, url, pos in SEED
        ],
    )


def downgrade() -> None:
    op.drop_index("ix_social_links_country_position", table_name="social_links")
    op.drop_table("social_links")
