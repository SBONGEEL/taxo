"""app rating: «تقييمك يهمّنا» داخل التطبيق وملاحظاتٌ بحالتها (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ W4M9 المعتمدة)

Revision ID: 0221
Revises: 0220
Create Date: 2026-12-11

**إضافةٌ وحدَها — لا يُحذف صفٌّ ولا يُعدَّل صفٌّ قائم. لا جدولَ مال.**

- ثلاثةُ جداولَ جديدةٍ فارغة: `app_rating_settings` (صفٌّ واحد، **غيابُه = التكرارُ ٧ أيام وبعد التسجيل مشغَّل**)،
  و`app_rating_states` (حالُ البطاقة لكلِّ حسابٍ وتطبيق)، و`app_rating_events` (عدٌّ للإحصاءات **بلا معرّفِ حساب**).
- خمسةُ أعمدةٍ فارغةٍ في `app_feedback`: النوعُ وطرازُ الجهاز و«قيد المتابعة» والردُّ ووقتُه.
- **وقالبا «تقييم التطبيق»** يُضافان موضوعاً جديداً **للدول التي بُذرت قوالبُها فقط** (الأردن على الإنتاج) — ولا يُمسّ قالبٌ قائم؛
  والدولةُ التي لم تُبذر بعد يأتيها الموضوعُ مع بذرتها (`notification_template_seed`).
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0221"
down_revision = "0220"
branch_labels = None
depends_on = None

TOPIC = "تقييم التطبيق"
TEMPLATES = (
    ("rider", "رأيك بهمّنا", "صار إلك فترة معنا. اضغط هون وقيّم TAXO بثواني، من جوّا التطبيق."),
    ("captain", "رأيك بهمّنا", "صار إلك فترة معنا. اضغط هون وقيّم TAXO بثواني، من جوّا التطبيق."),
    ("rider", "دقيقة من وقتك؟", "شاركنا تقييمك لـTAXO على Google Play بدون ما تطلع من التطبيق، وبنضل نشتغل عشان نخدمك أحسن."),
    ("captain", "دقيقة من وقتك؟", "شاركنا تقييمك لـTAXO على Google Play بدون ما تطلع من التطبيق، وبنضل نشتغل عشان نخدمك أحسن."),
)


def upgrade() -> None:
    country = postgresql.ENUM(name="country_code", create_type=False)
    op.create_table(
        "app_rating_settings",
        sa.Column("key", sa.String(16), primary_key=True),
        sa.Column("interval_days", sa.Integer(), server_default="7", nullable=False),
        sa.Column("after_signup", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL", name="fk_app_rating_settings_updated_by_users"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("interval_days BETWEEN 1 AND 90", name="interval_days_range"),
    )
    op.create_table(
        "app_rating_states",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE", name="fk_app_rating_states_user_id_users"),
            nullable=False,
        ),
        sa.Column("app", sa.String(8), nullable=False),
        sa.Column("shown_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("later_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_shown_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("never_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("user_id", "app", name="pk_app_rating_states"),
        sa.CheckConstraint("app IN ('rider', 'driver')", name="app_valid"),
    )
    op.create_table(
        "app_rating_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("app", sa.String(8), nullable=False),
        sa.Column("country_code", country, nullable=False),
        sa.Column("event", sa.String(12), nullable=False),
        sa.Column("source", sa.String(12), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("app IN ('rider', 'driver')", name="app_valid"),
        sa.CheckConstraint("event IN ('shown', 'rate_now', 'later', 'never')", name="event_valid"),
        sa.CheckConstraint("source IN ('card', 'account', 'push')", name="source_valid"),
    )
    op.create_index("ix_app_rating_events_created_at", "app_rating_events", ["created_at"])

    op.add_column("app_feedback", sa.Column("kind", sa.String(12), nullable=True))
    op.add_column("app_feedback", sa.Column("device_model", sa.String(60), nullable=True))
    op.add_column("app_feedback", sa.Column("in_progress_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("app_feedback", sa.Column("reply", sa.Text(), nullable=True))
    op.add_column("app_feedback", sa.Column("replied_at", sa.DateTime(timezone=True), nullable=True))
    op.create_check_constraint(
        "app_feedback_kind", "app_feedback", "kind IS NULL OR kind IN ('suggestion', 'problem', 'thanks')"
    )

    # **قالبا الدعوة للتقييم** — موضوعٌ جديدٌ للدول المبذورة وحدَها، ولا يُضاف إن وُجد موضوعٌ بالاسم نفسِه
    bind = op.get_bind()
    seeded = [row[0] for row in bind.execute(sa.text("SELECT country_code FROM notification_template_seeds"))]
    for code in seeded:
        exists = bind.execute(
            sa.text("SELECT 1 FROM notification_template_topics WHERE country_code = :c AND name_ar = :n"),
            {"c": code, "n": TOPIC},
        ).first()
        if exists:
            continue
        last = bind.execute(
            sa.text("SELECT COALESCE(MAX(sort_order), 0) FROM notification_template_topics WHERE country_code = :c"),
            {"c": code},
        ).scalar()
        topic_id = uuid.uuid4()
        bind.execute(
            sa.text(
                "INSERT INTO notification_template_topics (id, country_code, name_ar, sort_order) "
                "VALUES (:id, :c, :n, :s)"
            ),
            {"id": topic_id, "c": code, "n": TOPIC, "s": int(last or 0) + 10},
        )
        for index, (role, title, body) in enumerate(TEMPLATES):
            bind.execute(
                sa.text(
                    "INSERT INTO notification_templates (id, topic_id, role, title, body, link, sort_order) "
                    "VALUES (:id, :t, :r, :ti, :b, '/rate', :s)"
                ),
                {"id": uuid.uuid4(), "t": topic_id, "r": role, "ti": title, "b": body, "s": (index + 1) * 10},
            )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "DELETE FROM notification_templates WHERE topic_id IN "
            "(SELECT id FROM notification_template_topics WHERE name_ar = :n)"
        ),
        {"n": TOPIC},
    )
    bind.execute(sa.text("DELETE FROM notification_template_topics WHERE name_ar = :n"), {"n": TOPIC})
    op.drop_constraint(op.f("ck_app_feedback_app_feedback_kind"), "app_feedback", type_="check")
    for column in ("replied_at", "reply", "in_progress_at", "device_model", "kind"):
        op.drop_column("app_feedback", column)
    op.drop_index("ix_app_rating_events_created_at", table_name="app_rating_events")
    op.drop_table("app_rating_events")
    op.drop_table("app_rating_states")
    op.drop_table("app_rating_settings")
