"""store switch and prices: الكتالوجُ الأوّل يخرج من المتجر فعلاً، وسياراتُ لوحة التجربة الستّ تدخل، وسلّمُ الأسعار في الأردن (أمرُ المالك الموحَّد ٢٠٢٦-١٢-١٧)

Revision ID: 0242
Revises: 0241
Create Date: 2026-12-17

**لا جدولَ مال، ولا صفَّ يُحذف، ولا ملكيّةَ تُنزع.**

- **التعارضُ الذي يحلّه** (البند ١): ٠٢٣٦ أخرجت الكتالوجَ الأوّل **بمفاتيح رسوماته** (`asset_key`) — وصفوفُه على الإنتاج (٣٦٩ مركبةً رُفعت
  رسومُها من اللوحة) **مفتاحُها فارغ**، فلم يطابق الشرطُ شيئاً وبقيت «الفضّيّة الجريئة» وأخواتُها في المتجر بـ١٫٥٠ د.أ. **فالشرطُ هنا ما يميّزها
  حقّاً: لا مجموعةَ لها** (`collection_tier IS NULL`) — وتبقى نشطةً عند من يملكها.
- **التعويض**: لكلِّ مالكِ مركبةٍ منها صفُّ مِلكيّةٍ رسميّةٍ **من ندرتها** (`source = 'grant'`، و`replaces_skin_id` يقول بدلَ أيّها)، **ومن كانت
  نشطةً عنده تصير الرسميّةُ نشطة** — وصفُّ القديمة باقٍ. والمؤسِّسون لا يمسّهم شيء (رقمُهم في `founders`، ولونُهم في ٠٢٣٩).
- **سياراتُ لوحة التجربة الستّ** (البند ٧): نسيم، ريم، بحر، رعد، بدر، نسر — رسومُها في `app/assets/skins/` ومفاتيحُها في
  `collection-official.json` (المصدرُ في `design/cars-3d/COLLECTION-2026-SOURCES.md`).
- **سلّمُ الأردن** (البند ٩، ٣–١٥ د.أ): السياراتُ بأسعارها المسمّاة، والتأثيراتُ بندرتها (نادرة ٣، ممتازة ٦، ذهبيّة ١٠)، **وما للهدايا وحدَها
  وما للمؤسِّس بلا سعر**. **`ON CONFLICT DO NOTHING`**: سعرٌ وضعه المالكُ من اللوحة لا يُكتب فوقه. **ليبيا والجزائر لا تُمسّان.**

**والرجوعُ** يعيد الكتالوجَ الأوّل إلى المتجر، ويمحو أسعارَ الأردن التي ما زالت بقيمة هذه الترحيلة، ويُخرج من الستّ ما لم يملكه أحد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0242"
down_revision = "0241"
branch_labels = None
depends_on = None

TIERS = {
    "rare": ("rare", "pulse", "نادرة — نبضٌ سماويٌّ حولها على خريطة راكبك بعد القبول"),
    "excellent": ("rare", "glow", "ممتازة — توهّجٌ بنفسجيٌّ يتنفّس تحتها على خريطة راكبك بعد القبول"),
    "golden": ("legendary", "trail", "ذهبية — أثرٌ ذهبيٌّ خلفها على خريطة راكبك بعد القبول"),
}

NEW_CARS = (
    ("tx-rare-nasim", "نسيم", "rare"),
    ("tx-rare-reem", "ريم", "rare"),
    ("tx-excellent-bahr", "بحر", "excellent"),
    ("tx-excellent-raad", "رعد", "excellent"),
    ("tx-golden-badr", "بدر", "golden"),
    ("tx-golden-nasr", "نسر", "golden"),
)

#: **سعرُ كلِّ سيارةٍ في الأردن** — الستُّ بأرقام المالك، والخمسُ المعتمدةُ في سلّمه (نادرة ٣–٥، ممتازة ٦–٩، ذهبيّة ١٠–١٥)
JO_CAR_PRICES = {
    "tx-rare-barq": "3.000",
    "tx-rare-ofoq": "4.000",
    "tx-rare-sahab": "5.000",
    "tx-excellent-layl": "8.000",
    "tx-golden-saqr": "15.000",
    "tx-rare-nasim": "3.000",
    "tx-rare-reem": "4.000",
    "tx-excellent-bahr": "7.000",
    "tx-excellent-raad": "8.000",
    "tx-golden-badr": "12.000",
    "tx-golden-nasr": "13.000",
}
JO_EFFECT_PRICES = {"rare": "3.000", "excellent": "6.000", "golden": "10.000"}

#: بدلُ مركبةِ الكتالوج الأوّل بندرتها
EQUIVALENT = {"common": "tx-rare-barq", "premium": "tx-rare-ofoq", "rare": "tx-excellent-layl", "legendary": "tx-golden-saqr"}

FIRST_CATALOGUE = "kind = 'car' AND collection_tier IS NULL AND NOT is_public_default"


def upgrade() -> None:
    bind = op.get_bind()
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
    for key, name, tier in NEW_CARS:
        rarity, effect, perk = TIERS[tier]
        bind.execute(insert, {"key": key, "name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk})
    retire_first_catalogue(bind)
    price_jordan(bind)


def retire_first_catalogue(bind) -> None:
    """**الإخراجُ والتعويض** — مستقلّةٌ يشغّلها الاختبارُ على صفوفٍ حقيقيّة، وكلُّ خطوةٍ محروسةٌ فتشغيلُها مرّتين كتشغيلها مرّة."""
    for rarity, new in EQUIVALENT.items():
        bind.execute(
            sa.text(
                """
                INSERT INTO driver_vehicle_skins (driver_id, skin_id, source, replaces_skin_id)
                SELECT DISTINCT ON (d.driver_id) d.driver_id, n.id, 'grant', o.id
                FROM driver_vehicle_skins d
                JOIN vehicle_skins o ON o.id = d.skin_id AND o.rarity = CAST(:rarity AS VARCHAR)
                     AND o.kind = 'car' AND o.collection_tier IS NULL AND NOT o.is_public_default
                JOIN vehicle_skins n ON n.asset_key = CAST(:new AS VARCHAR)
                WHERE NOT EXISTS (
                    SELECT 1 FROM driver_vehicle_skins x WHERE x.driver_id = d.driver_id AND x.skin_id = n.id
                )
                ORDER BY d.driver_id
                """
            ),
            {"rarity": rarity, "new": new},
        )
        bind.execute(
            sa.text(
                """
                UPDATE drivers SET active_skin_id = n.id
                FROM vehicle_skins o, vehicle_skins n
                WHERE drivers.active_skin_id = o.id AND o.kind = 'car' AND o.collection_tier IS NULL
                  AND NOT o.is_public_default AND o.rarity = CAST(:rarity AS VARCHAR)
                  AND n.asset_key = CAST(:new AS VARCHAR)
                """
            ),
            {"rarity": rarity, "new": new},
        )
    bind.execute(sa.text(f"UPDATE vehicle_skins SET retired_from_store = true WHERE {FIRST_CATALOGUE} AND NOT retired_from_store"))


def price_jordan(bind) -> None:
    for key, price in JO_CAR_PRICES.items():
        bind.execute(
            sa.text(
                "INSERT INTO vehicle_skin_prices (skin_id, country_code, price) "
                "SELECT id, 'JO', CAST(:price AS NUMERIC(12,3)) FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
                "ON CONFLICT (skin_id, country_code) DO NOTHING"
            ),
            {"key": key, "price": price},
        )
    for tier, price in JO_EFFECT_PRICES.items():
        bind.execute(
            sa.text(
                "INSERT INTO vehicle_skin_prices (skin_id, country_code, price) "
                "SELECT id, 'JO', CAST(:price AS NUMERIC(12,3)) FROM vehicle_skins "
                "WHERE kind = 'effect' AND collection_tier = CAST(:tier AS VARCHAR) AND NOT gift_only AND NOT founder_edition "
                "ON CONFLICT (skin_id, country_code) DO NOTHING"
            ),
            {"tier": tier, "price": price},
        )


def downgrade() -> None:
    bind = op.get_bind()
    for key, price in JO_CAR_PRICES.items():
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skin_prices WHERE country_code = 'JO' AND price = CAST(:price AS NUMERIC(12,3)) "
                "AND skin_id IN (SELECT id FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR))"
            ),
            {"key": key, "price": price},
        )
    for tier, price in JO_EFFECT_PRICES.items():
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skin_prices WHERE country_code = 'JO' AND price = CAST(:price AS NUMERIC(12,3)) "
                "AND skin_id IN (SELECT id FROM vehicle_skins WHERE kind = 'effect' AND collection_tier = CAST(:tier AS VARCHAR))"
            ),
            {"tier": tier, "price": price},
        )
    bind.execute(sa.text(f"UPDATE vehicle_skins SET retired_from_store = false WHERE {FIRST_CATALOGUE} AND asset_key IS NULL"))
    for key, _name, _tier in NEW_CARS:
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
                "AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = vehicle_skins.id) "
                "AND NOT EXISTS (SELECT 1 FROM drivers r WHERE r.active_skin_id = vehicle_skins.id)"
            ),
            {"key": key},
        )
