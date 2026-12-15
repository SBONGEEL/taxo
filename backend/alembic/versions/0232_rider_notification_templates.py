"""rider notification templates: قوالبُ إشعارات الركّاب لكلِّ نوع (أمرُ المالك ٢٠٢٦-١٢-١٥، ٤ — لوحةُ YbmNRmX3y3fiz7nXjXu2VK)

Revision ID: 0232
Revises: 0231
Create Date: 2026-12-15

**إضافةٌ وحدَها — لا يُحذف صفٌّ ولا يُعدَّل صفٌّ قائم. لا جدولَ مال، ولا عمود.**

- خمسةُ مواضيعَ جديدةٍ لقوالب الراكب (الباقات · تذكيرٌ بعد غياب · الطقس · تقييم الرحلة · الدعوات) **للأردن إن كانت قوالبُه بُذرت**
  (الإنتاج)، ولا يُضاف موضوعٌ وُجد بالاسم نفسِه. **والنصوصُ هي `notification_template_seed.RIDER_JO` حرفاً** (يقيسه
  `test_rider_notification_templates`)، والدولةُ التي لم تُبذر بعد تأخذها مع بذرتها.
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from alembic import op

revision = "0232"
down_revision = "0231"
branch_labels = None
depends_on = None

RIDER_JO = [
    (
        "الباقات",
        [
            ("باقتك قرّبت تخلص", "كيلومترات باقتك قرّبت تخلص. جدّدها هسّا عشان مشاويرك ما توقف.", "/packages"),
            ("باقات TAXO 🧡", "ادفع مرّة واركب بالكيلومتر — شوف الباقات واختار اللي بتناسب مشاويرك اليوميّة.", "/packages"),
            ("باقة جديدة صارت متاحة", "{اسم الباقة} صارت متاحة بالتطبيق — شوف التفاصيل واختار اللي بتناسبك.", "/packages"),
        ],
    ),
    ("تذكيرٌ بعد غياب", [("صارلك فترة ما طلعت معنا", "الكابتن قريب منك — افتح TAXO واطلب مشوارك بكبسة زر.", "/")]),
    ("الطقس", [("الدنيا بتشتّي اليوم", "خلّيك دافي، وTAXO بيوصلك لباب البيت. اطلب مشوارك بكبسة زر.", "/")]),
    ("تقييم الرحلة", [("كيف كان مشوارك؟", "رأيك بفرق معنا — قيّم آخر رحلة من «رحلاتي» بثواني.", "/rides")]),
    (
        "الدعوات",
        [("TAXO أحلى مع صحابك", "ابعت كود الدعوة تبعك لصاحبك من «ادعُ صديقاً» وخلّيه يجرّب أوّل مشوار.", "/account/referrals")],
    ),
]


def upgrade() -> None:
    bind = op.get_bind()
    seeded = {row[0] for row in bind.execute(sa.text("SELECT country_code::text FROM notification_template_seeds"))}
    if "JO" not in seeded:
        return
    for topic_name, items in RIDER_JO:
        exists = bind.execute(
            sa.text("SELECT 1 FROM notification_template_topics WHERE country_code = 'JO' AND name_ar = :n"),
            {"n": topic_name},
        ).first()
        if exists:
            continue
        last = bind.execute(
            sa.text("SELECT COALESCE(MAX(sort_order), 0) FROM notification_template_topics WHERE country_code = 'JO'")
        ).scalar()
        topic_id = uuid.uuid4()
        bind.execute(
            sa.text(
                "INSERT INTO notification_template_topics (id, country_code, name_ar, sort_order) "
                "VALUES (:id, 'JO', :n, :s)"
            ),
            {"id": topic_id, "n": topic_name, "s": int(last or 0) + 10},
        )
        for index, (title, body, link) in enumerate(items):
            bind.execute(
                sa.text(
                    "INSERT INTO notification_templates (id, topic_id, role, title, body, link, sort_order) "
                    "VALUES (:id, :t, 'rider', :ti, :b, :l, :s)"
                ),
                {"id": uuid.uuid4(), "t": topic_id, "ti": title, "b": body, "l": link, "s": (index + 1) * 10},
            )


def downgrade() -> None:
    bind = op.get_bind()
    for topic_name, items in RIDER_JO:
        for title, body, _link in items:
            bind.execute(
                sa.text(
                    "DELETE FROM notification_templates WHERE role = 'rider' AND title = :ti AND body = :b AND topic_id IN "
                    "(SELECT id FROM notification_template_topics WHERE country_code = 'JO' AND name_ar = :n)"
                ),
                {"ti": title, "b": body, "n": topic_name},
            )
        bind.execute(
            sa.text(
                "DELETE FROM notification_template_topics t WHERE country_code = 'JO' AND name_ar = :n "
                "AND NOT EXISTS (SELECT 1 FROM notification_templates x WHERE x.topic_id = t.id)"
            ),
            {"n": topic_name},
        )
