"""rider ride cards: بطاقاتُ رحلات TAXO للراكب في متجر الهدايا — ٢ و٥ و١٠ دنانير، عشرٌ شهريّاً لكلِّ فئة (أمرُ المالك الموحَّد ٢٠٢٦-١٢-١٧، «ثالثاً» ١١)

Revision ID: 0243
Revises: 0242
Create Date: 2026-12-17

**لا جدولَ مال، ولا صفَّ يُحذف.** فئاتٌ في `card_denominations` (الأردنّ وحدَه) وهدايا من نوع `taxo_card` في `gift_products`.

- **الفئاتُ اقتراحُ الوكيل بأمر المالك** («أنا أقترح الفئات»، والقاعدةُ «لا فئةَ مبذورة» استثناؤها هذا الأمر بحرفه): ٢ و٥ و١٠ د.أ —
  **النقاطُ = القيمة × نسبةُ الدولة** (٧٥٠ للدينار، لا تُغيَّر): ١٬٥٠٠ و٣٬٧٥٠ و٧٬٥٠٠، والهاتفُ ١٥٬٠٠٠ مقياساً.
- **للراكب وحدَه، وللرحلات وحدَها**: البطاقةُ دفعةُ `points` تُشحن إلى محفظة الراكب بالباب القائم (`taxo_cards.redeem`)، ولا تُسحب.
- **عشرٌ شهريّاً لكلِّ فئة** من صندوق الهدايا (`monthly_quantity = 10`)، وتُعدَّل من اللوحة.
- **ما وضعه المالكُ لا يُكتب فوقه**: فئةٌ موجودةٌ تُستعمل كما هي (`ON CONFLICT DO NOTHING`)، وهديةٌ بالفئة نفسِها في الأردن تُغني عن الجديدة.
- **ليبيا والجزائر لا تُمسّان** (الأمرُ نفسُه): المعادلُ في التقرير للموافقة.

**والرجوعُ** يمحو هدايا هذه الترحيلة ما لم يُطلب منها شيء، والفئتين الجديدتين ما لم تُصدر منهما بطاقة.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0243"
down_revision = "0242"
branch_labels = None
depends_on = None

#: (القيمة بالدينار، اسمُ الهدية، النقاط = القيمة × ٧٥٠)
RIDER_CARDS = (
    ("2.000", "بطاقة رحلات TAXO بدينارين", 1500),
    ("5.000", "بطاقة رحلات TAXO بخمسة دنانير", 3750),
    ("10.000", "بطاقة رحلات TAXO بعشرة دنانير", 7500),
)
MONTHLY_QUANTITY = 10


def upgrade() -> None:
    seed_rider_cards(op.get_bind())


def seed_rider_cards(bind) -> None:
    """**تُعاد بلا أثر**: فئةٌ قائمةٌ تبقى، وهديةٌ بالفئة نفسِها في الأردن تُغني عن الجديدة."""
    for index, (amount, name, points) in enumerate(RIDER_CARDS, start=1):
        bind.execute(
            sa.text(
                """
                INSERT INTO card_denominations (id, country_code, amount, is_active, created_at, updated_at)
                VALUES (gen_random_uuid(), 'JO', CAST(:amount AS NUMERIC(12, 3)), true, now(), now())
                ON CONFLICT (country_code, amount) DO NOTHING
                """
            ),
            {"amount": amount},
        )
        bind.execute(
            sa.text(
                """
                INSERT INTO gift_products (id, country_code, category_id, kind, name, points, cost_value, monthly_quantity,
                                           audience, sort, denomination_id)
                SELECT gen_random_uuid(), 'JO', g.id, 'taxo_card', :name, :points, d.amount, :quantity, 'rider', :sort, d.id
                FROM gift_categories g
                JOIN card_denominations d ON d.country_code = 'JO' AND d.amount = CAST(:amount AS NUMERIC(12, 3))
                WHERE g.country_code = 'JO' AND g.slug = 'taxo_cards'
                  AND NOT EXISTS (
                    SELECT 1 FROM gift_products p
                    WHERE p.country_code = 'JO' AND p.kind = 'taxo_card' AND p.denomination_id = d.id
                  )
                """
            ),
            {"name": name, "points": points, "quantity": MONTHLY_QUANTITY, "sort": index, "amount": amount},
        )


def downgrade() -> None:
    bind = op.get_bind()
    names = [name for _, name, _ in RIDER_CARDS]
    bind.execute(
        sa.text(
            """
            DELETE FROM gift_products p
            WHERE p.country_code = 'JO' AND p.kind = 'taxo_card' AND p.name = ANY(:names)
              AND NOT EXISTS (SELECT 1 FROM gift_orders o WHERE o.product_id = p.id)
            """
        ),
        {"names": names},
    )
    bind.execute(
        sa.text(
            """
            DELETE FROM card_denominations d
            WHERE d.country_code = 'JO' AND d.amount IN (2.000, 10.000)
              AND NOT EXISTS (SELECT 1 FROM card_batches b WHERE b.country_code = d.country_code AND b.amount = d.amount)
              AND NOT EXISTS (SELECT 1 FROM gift_products p WHERE p.denomination_id = d.id)
            """
        )
    )
