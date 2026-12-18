"""gift store phones: أربعةُ هواتف في قسم «هواتف» بالأردن بنسبة 75 نقطة للدينار (قرارُ المالك ١٨/١٢)

Revision ID: 0248
Revises: 0247
Create Date: 2026-12-18

**بنصِّ المالك** (`design/OWNER-2026-12-18-GIFT-PHONES-POINTS-PLAN-ORDER.md`، «أولاً»): بالنقاط وحدَها، بنسبة الهاتف السابق
(200 د.أ = 15,000 نقطة):

| الهاتف | الكلفة (د.أ، في اللوحة وحدَها) | النقاط |
|---|---|---|
| iPhone 18 Pro Max | 1000 | 75,000 |
| Samsung S26 Ultra | 1000 | 75,000 |
| iPhone 17 Pro Max | 750 | 56,250 |
| iPhone 15 Pro Max | 450 | 33,750 |

**وعلى الإنتاج هاتفان أضافهما المالكُ من اللوحة قبل القرار** (قراءةٌ ١٨/١٢): «Samsung s26 ultra» و«17 pro Max»، كلٌّ بـ45,000 نقطة
و450 د.أ، وكميّتُهما 2 — **فلا يُضاف مثلُهما مكرَّراً**: يُحدَّث الصفُّ المطابق (نقاطُه وكلفتُه واسمُه بإملاء المالك) **وتبقى كميّتُه
وصورُه وقسمُه كما ضبطها المالك**، ويُضاف ما لا مطابقَ له **بكميّةٍ صفر** (لا يُطلب حتى يضبطها المالك) **وبلا صور**.
ولا طلبَ هديةٍ ولا قيدَ نقاطٍ في الأردن يومَ القراءة، فلا طلبَ قائمٌ يتغيّر ثمنُه.

* **المطابقةُ بالاسم مطبَّعاً** (حروفٌ صغيرة ومسافةٌ واحدة) على أسماءٍ بديلةٍ مكتوبةٍ هنا — لا تخمين.
* **ولا صفَّ يُحذف**، والترحيلةُ تُعاد بلا أثر.
* **والرجوعُ** يُعيد الصفّين المحدَّثين إلى ما كانا عليه (45,000 و450 وباسميهما) ويُخفي المضافَين (`status = 'hidden'`) ولا يحذفهما.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0248"
down_revision = "0247"
branch_labels = None
depends_on = None

#: (الاسمُ بإملاء المالك، النقاط، الكلفةُ بالدينار، الأسماءُ البديلةُ مطبَّعةً) — 75 نقطةً للدينار
PHONES = (
    ("iPhone 18 Pro Max", 75000, "1000", ("iphone 18 pro max", "18 pro max")),
    ("Samsung S26 Ultra", 75000, "1000", ("samsung s26 ultra", "s26 ultra", "samsung galaxy s26 ultra")),
    ("iPhone 17 Pro Max", 56250, "750", ("iphone 17 pro max", "17 pro max")),
    ("iPhone 15 Pro Max", 33750, "450", ("iphone 15 pro max", "15 pro max")),
)
#: **ما كان على الإنتاج قبل القرار** — يعود إليه الرجوعُ
BEFORE = {"Samsung S26 Ultra": ("Samsung s26 ultra", 45000, "450"), "iPhone 17 Pro Max": ("17 pro Max", 45000, "450")}

#: الاسمُ مطبَّعاً: حروفٌ صغيرةٌ ومسافةٌ واحدة
NORMAL = "lower(regexp_replace(btrim(p.name), '\\s+', ' ', 'g'))"


def upgrade() -> None:
    for index, (name, points, cost, aliases) in enumerate(PHONES, start=1):
        op.execute(
            sa.text(
                f"""
                UPDATE gift_products AS p SET name = :name, points = :points, cost_value = CAST(:cost AS NUMERIC(12, 3)),
                       updated_at = now()
                WHERE p.country_code = 'JO' AND p.kind = 'item' AND {NORMAL} = ANY(:aliases)
                """
            ).bindparams(name=name, points=points, cost=cost, aliases=list(aliases))
        )
        op.execute(
            sa.text(
                f"""
                INSERT INTO gift_products (id, country_code, category_id, name, points, cost_value, monthly_quantity, audience,
                                           min_captain_rating, sort)
                SELECT gen_random_uuid(), 'JO', g.id, :name, :points, CAST(:cost AS NUMERIC(12, 3)), 0, 'both',
                       CAST('4.80' AS NUMERIC(3, 2)), :sort
                FROM gift_categories g
                WHERE g.country_code = 'JO' AND g.slug = 'phones'
                  AND NOT EXISTS (SELECT 1 FROM gift_products p WHERE p.country_code = 'JO' AND p.kind = 'item'
                                  AND {NORMAL} = ANY(:aliases))
                """
            ).bindparams(name=name, points=points, cost=cost, aliases=list(aliases), sort=10 + index)
        )


def downgrade() -> None:
    for name, points, _cost, _aliases in PHONES:
        if name in BEFORE:
            old_name, old_points, old_cost = BEFORE[name]
            op.execute(
                sa.text(
                    """
                    UPDATE gift_products SET name = :old_name, points = :old_points, cost_value = CAST(:old_cost AS NUMERIC(12, 3)),
                           updated_at = now()
                    WHERE country_code = 'JO' AND name = :name AND points = :points
                    """
                ).bindparams(name=name, points=points, old_name=old_name, old_points=old_points, old_cost=old_cost)
            )
        else:
            op.execute(
                sa.text("UPDATE gift_products SET status = 'hidden' WHERE country_code = 'JO' AND name = :name").bindparams(name=name)
            )
