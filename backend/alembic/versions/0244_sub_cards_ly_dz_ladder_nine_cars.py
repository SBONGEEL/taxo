"""sub cards, LY/DZ ladder, nine cars: بطاقاتُ اشتراك الكبتن في متجر الهدايا، وسلّمُ ليبيا والجزائر، والسياراتُ التسع (قراراتُ المالك ١٧/١٢ بعد الرفع ٦٥)

Revision ID: 0244
Revises: 0243
Create Date: 2026-12-17

**لا جدولَ مالٍ يُكتب فيه هنا، ولا صفَّ يُحذف، ولا سعرَ اشتراكٍ يُمسّ.** (`subscription_plans` يُقرأ ولا يُكتب.)

- **بطاقاتُ اشتراك الكبتن** (القرار ١): نوعُ هديةٍ ثالث `sub_card` بخطّةٍ من خطط الدولة (`plan_id`) — **نقاطُها = سعرُ الخطّة × نسبةُ الدولة**
  (الأردنّ: يوميّ ٢٬٢٥٠، أسبوعيّ ١٢٬٧٥٠، شهريّ ٤٥٬٠٠٠)، للكبتن وحدَه، **عشرٌ شهريّاً لكلِّ فئةٍ في كلِّ دولة**. واستبدالُها **يضيف** اشتراكاً
  بمبلغ صفرٍ بعد التغطية القائمة (الخدمة، `gift_points._grant_subscription`). وفي دولةٍ بلا نسبةٍ تظهر «قريباً» حتى تُضبط النسبة.
- **سلّمُ ليبيا والجزائر** (القرار ٢): ليبيا = الأردنّ × ١٠/٣ مقرَّباً للدينار، الجزائر = الأردنّ × ١٠٠ — على سيارات المجموعة وتأثيراتها التي لها سعرٌ
  في الأردنّ؛ **`ON CONFLICT DO NOTHING`**: ما وضعه المالكُ من اللوحة لا يُكتب فوقه.
- **السياراتُ التسع** (القرار ٣): شهاب، سنا، واحة، أثير، فجر، قمر، عنبر، زمرّد، ماس — بأسعارها المقترحة، ورسومُها بعلامة T في `app/assets/skins/`.

**والرجوعُ** يُخرج ما لم يُطلب من بطاقات الاشتراك، ويمحو أسعارَ البلدين التي ما زالت بقيمة السلّم، ويُخرج من التسع ما لم يملكه أحد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0244"
down_revision = "0243"
branch_labels = None
depends_on = None

TIERS = {
    "rare": ("rare", "pulse", "نادرة — نبضٌ سماويٌّ حولها على خريطة راكبك بعد القبول"),
    "excellent": ("rare", "glow", "ممتازة — توهّجٌ بنفسجيٌّ يتنفّس تحتها على خريطة راكبك بعد القبول"),
    "golden": ("legendary", "trail", "ذهبية — أثرٌ ذهبيٌّ خلفها على خريطة راكبك بعد القبول"),
}

#: (المفتاح، الاسم، الفئة، سعرُ الأردن)
NINE_CARS = (
    ("tx-rare-shihab", "شهاب", "rare", "3.000"),
    ("tx-rare-sana", "سنا", "rare", "4.000"),
    ("tx-rare-waha", "واحة", "rare", "5.000"),
    ("tx-excellent-athir", "أثير", "excellent", "6.000"),
    ("tx-excellent-fajr", "فجر", "excellent", "7.000"),
    ("tx-excellent-qamar", "قمر", "excellent", "9.000"),
    ("tx-golden-anbar", "عنبر", "golden", "11.000"),
    ("tx-golden-zumurrud", "زمرّد", "golden", "14.000"),
    ("tx-golden-mas", "ماس", "golden", "15.000"),
)

#: اسمُ بطاقة الاشتراك لكلِّ مدّة
SUB_CARD_NAMES = {"daily": "بطاقة اشتراك يوميّ", "weekly": "بطاقة اشتراك أسبوعيّ", "monthly": "بطاقة اشتراك شهريّ"}
MONTHLY_QUANTITY = 10


def upgrade() -> None:
    op.add_column(
        "gift_products",
        sa.Column("plan_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("subscription_plans.id", ondelete="RESTRICT"), nullable=True),
    )
    op.drop_constraint("gift_product_kind", "gift_products", type_="check")
    op.create_check_constraint("gift_product_kind", "gift_products", "kind IN ('item', 'taxo_card', 'sub_card')")
    op.create_check_constraint("gift_product_sub_card_plan", "gift_products", "(kind = 'sub_card') = (plan_id IS NOT NULL)")
    bind = op.get_bind()
    seed_sub_cards(bind)
    insert_nine(bind)
    ladder_ly_dz(bind)


def seed_sub_cards(bind) -> None:
    """**ثلاثُ بطاقاتٍ لكلِّ دولة** — خطّةٌ واحدةٌ لكلِّ مدّة (الأقدم النشطة)، وتُعاد بلا أثر."""
    for duration, name in SUB_CARD_NAMES.items():
        bind.execute(
            sa.text(
                """
                INSERT INTO gift_products (id, country_code, category_id, kind, name, points, cost_value, monthly_quantity,
                                           audience, sort, plan_id)
                SELECT gen_random_uuid(), p.country_code, g.id, 'sub_card', :name,
                       GREATEST(ROUND(p.price * COALESCE(s.points_per_unit, 0))::int, 1), p.price, :quantity, 'captain', :sort, p.id
                FROM (
                    SELECT DISTINCT ON (country_code) id, country_code, price
                    FROM subscription_plans
                    WHERE is_active AND duration_type::text = :duration
                    ORDER BY country_code, created_at
                ) p
                JOIN gift_categories g ON g.country_code = p.country_code AND g.slug = 'taxo_cards'
                LEFT JOIN gift_points_settings s ON s.country_code = p.country_code
                WHERE NOT EXISTS (SELECT 1 FROM gift_products x WHERE x.kind = 'sub_card' AND x.plan_id = p.id)
                """
            ),
            {"name": name, "quantity": MONTHLY_QUANTITY, "sort": 10 + list(SUB_CARD_NAMES).index(duration), "duration": duration},
        )


def insert_nine(bind) -> None:
    insert = sa.text(
        """
        INSERT INTO vehicle_skins
            (name, rarity, kind, asset_key, collection_tier, map_effect, perk, founder_edition,
             visible_before_accept, map_rotates, map_scale_percent, is_active)
        SELECT CAST(:name AS VARCHAR), CAST(:rarity AS VARCHAR), 'car', CAST(:key AS VARCHAR), CAST(:tier AS VARCHAR),
               CAST(:effect AS VARCHAR), CAST(:perk AS VARCHAR), false, false, true, 100, true
        WHERE NOT EXISTS (SELECT 1 FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR))
        """
    )
    for key, name, tier, price in NINE_CARS:
        rarity, effect, perk = TIERS[tier]
        bind.execute(insert, {"key": key, "name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk})
        bind.execute(
            sa.text(
                "INSERT INTO vehicle_skin_prices (skin_id, country_code, price) "
                "SELECT id, 'JO', CAST(:price AS NUMERIC(12,3)) FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
                "ON CONFLICT (skin_id, country_code) DO NOTHING"
            ),
            {"key": key, "price": price},
        )


#: **السلّم**: ليبيا = الأردنّ × ١٠/٣ مقرَّباً للدينار، الجزائر = الأردنّ × ١٠٠
LADDER = {"LY": "ROUND(jo.price * 10 / 3, 0)", "DZ": "jo.price * 100"}


def ladder_ly_dz(bind) -> None:
    for country, formula in LADDER.items():
        bind.execute(
            sa.text(
                f"""
                INSERT INTO vehicle_skin_prices (skin_id, country_code, price)
                SELECT s.id, '{country}', {formula}
                FROM vehicle_skins s
                JOIN vehicle_skin_prices jo ON jo.skin_id = s.id AND jo.country_code = 'JO'
                WHERE s.collection_tier IN ('rare', 'excellent', 'golden') AND NOT s.retired_from_store
                  AND NOT s.gift_only AND NOT s.founder_edition
                ON CONFLICT (skin_id, country_code) DO NOTHING
                """
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    for country, formula in LADDER.items():
        bind.execute(
            sa.text(
                f"""
                DELETE FROM vehicle_skin_prices p
                USING vehicle_skins s, vehicle_skin_prices jo
                WHERE p.skin_id = s.id AND p.country_code = '{country}' AND jo.skin_id = s.id AND jo.country_code = 'JO'
                  AND s.collection_tier IN ('rare', 'excellent', 'golden') AND p.price = {formula}
                """
            )
        )
    keys = [key for key, *_ in NINE_CARS]
    bind.execute(
        sa.text(
            """
            DELETE FROM vehicle_skins s
            WHERE s.asset_key = ANY(:keys)
              AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = s.id)
              AND NOT EXISTS (SELECT 1 FROM drivers d WHERE d.active_skin_id = s.id)
            """
        ),
        {"keys": keys},
    )
    bind.execute(
        sa.text(
            "DELETE FROM gift_products p WHERE p.kind = 'sub_card' "
            "AND NOT EXISTS (SELECT 1 FROM gift_orders o WHERE o.product_id = p.id)"
        )
    )
    op.drop_constraint("gift_product_sub_card_plan", "gift_products", type_="check")
    op.drop_constraint("gift_product_kind", "gift_products", type_="check")
    op.create_check_constraint("gift_product_kind", "gift_products", "kind IN ('item', 'taxo_card')")
    op.drop_column("gift_products", "plan_id")
