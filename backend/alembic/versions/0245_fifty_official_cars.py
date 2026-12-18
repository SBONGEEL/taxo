"""fifty official cars: السياراتُ الخمسون بعلامة T وبأسعارها المقترحة (قرارُ المالك ١٨/١٢ بعد الرفع ٦٧، البند ٤ وتعديلُه)

Revision ID: 0245
Revises: 0244
Create Date: 2026-12-18

**لا جدولَ مالٍ يُكتب فيه هنا، ولا صفَّ يُحذف، ولا سعرَ اشتراكٍ يُمسّ.** تُضاف خمسون سيارةً إلى `vehicle_skins` بأسعارها في
`vehicle_skin_prices` — **وافق المالكُ عليها كلِّها في صفحات الموافقة الخمس بأسعارها المقترحة**: الأردن ٣–١٥ د.أ (نادرة ٣–٥، ممتازة ٦–٩،
ذهبيّة ١١–١٥)، وليبيا والجزائر **بالسلّم المعتاد** (ترحيلة 0244: ليبيا = الأردنّ × ١٠/٣ مقرَّباً للدينار، الجزائر = الأردنّ × ١٠٠).
ورسومُها (المتجر ١٠٢٤×٦٤٠ والخريطة ٢٥٦×٢٥٦، بعلامة T على الباب والسقف) في `app/assets/skins/`، وصفوفُها في `collection-official.json`.

**وكلُّ كتابةٍ تُعاد بلا أثر**: الصفُّ يُكتب إن غاب مفتاحُه، والسعرُ `ON CONFLICT DO NOTHING` فما وضعه المالكُ من اللوحة لا يُكتب فوقه.

**والرجوعُ** يمحو أسعارَ الخمسين التي ما زالت بقيمة المقترح، ويُخرج منها ما لم يملكه أحدٌ ولم يختره كبتن.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0245"
down_revision = "0244"
branch_labels = None
depends_on = None

TIERS = {
    "rare": ("rare", "pulse", "نادرة — نبضٌ سماويٌّ حولها على خريطة راكبك بعد القبول"),
    "excellent": ("rare", "glow", "ممتازة — توهّجٌ بنفسجيٌّ يتنفّس تحتها على خريطة راكبك بعد القبول"),
    "golden": ("legendary", "trail", "ذهبية — أثرٌ ذهبيٌّ خلفها على خريطة راكبك بعد القبول"),
}

#: (المفتاح، الاسم، الفئة، سعرُ الأردن) — بترتيب صفحات الموافقة الخمس، عشرٌ في كلٍّ
FIFTY_CARS = (
    ("tx-rare-ghayth", "غيث", "rare", "3.000"),
    ("tx-rare-tayf", "طيف", "rare", "4.000"),
    ("tx-rare-mada", "مدى", "rare", "4.000"),
    ("tx-rare-siraj", "سراج", "rare", "5.000"),
    ("tx-excellent-iasar", "إعصار", "excellent", "8.000"),
    ("tx-excellent-mawj", "موج", "excellent", "7.000"),
    ("tx-excellent-sadim", "سديم", "excellent", "7.000"),
    ("tx-excellent-suhail", "سهيل", "excellent", "6.000"),
    ("tx-golden-yaqut", "ياقوت", "golden", "13.000"),
    ("tx-golden-kahraman", "كهرمان", "golden", "12.000"),
    ("tx-rare-nada", "ندى", "rare", "3.000"),
    ("tx-rare-sahm", "سهم", "rare", "4.000"),
    ("tx-rare-dana", "دانة", "rare", "5.000"),
    ("tx-rare-hilal", "هلال", "rare", "5.000"),
    ("tx-excellent-majarra", "مجرّة", "excellent", "8.000"),
    ("tx-excellent-kawkab", "كوكب", "excellent", "6.000"),
    ("tx-excellent-nayzak", "نيزك", "excellent", "9.000"),
    ("tx-excellent-thurayya", "ثريّا", "excellent", "7.000"),
    ("tx-golden-fayruz", "فيروز", "golden", "14.000"),
    ("tx-golden-murjan", "مرجان", "golden", "15.000"),
    ("tx-rare-diyaa", "ضياء", "rare", "3.000"),
    ("tx-rare-abeer", "عبير", "rare", "4.000"),
    ("tx-rare-noor", "نور", "rare", "4.000"),
    ("tx-rare-ghadeer", "غدير", "rare", "5.000"),
    ("tx-excellent-jawzaa", "جوزاء", "excellent", "8.000"),
    ("tx-excellent-shuaa", "شعاع", "excellent", "7.000"),
    ("tx-excellent-sada", "صدى", "excellent", "6.000"),
    ("tx-excellent-awj", "أوج", "excellent", "9.000"),
    ("tx-golden-luluah", "لؤلؤة", "golden", "12.000"),
    ("tx-golden-aqiq", "عقيق", "golden", "13.000"),
    ("tx-rare-saba", "صبا", "rare", "4.000"),
    ("tx-rare-zahr", "زهر", "rare", "3.000"),
    ("tx-rare-raheeq", "رحيق", "rare", "4.000"),
    ("tx-rare-wameedh", "وميض", "rare", "5.000"),
    ("tx-excellent-tawd", "طود", "excellent", "8.000"),
    ("tx-excellent-muhra", "مهرة", "excellent", "7.000"),
    ("tx-excellent-faris", "فارس", "excellent", "9.000"),
    ("tx-golden-taj", "تاج", "golden", "15.000"),
    ("tx-golden-sawlajan", "صولجان", "golden", "15.000"),
    ("tx-golden-sultan", "سلطان", "golden", "12.000"),
    ("tx-rare-marah", "مرح", "rare", "5.000"),
    ("tx-rare-sihr", "سحر", "rare", "4.000"),
    ("tx-rare-bareeq", "بريق", "rare", "3.000"),
    ("tx-rare-shurooq", "شروق", "rare", "5.000"),
    ("tx-excellent-rih", "ريح", "excellent", "8.000"),
    ("tx-excellent-rumh", "رمح", "excellent", "7.000"),
    ("tx-excellent-sayf", "سيف", "excellent", "9.000"),
    ("tx-golden-arsh", "عرش", "golden", "14.000"),
    ("tx-golden-fakhr", "فخر", "golden", "13.000"),
    ("tx-golden-jawhara", "جوهرة", "golden", "11.000"),
)

#: **السلّم** كترحيلة 0244 بحرفه: ليبيا = الأردنّ × ١٠/٣ مقرَّباً للدينار، الجزائر = الأردنّ × ١٠٠
LADDER = {"LY": "ROUND(CAST(:jo AS NUMERIC(12,3)) * 10 / 3, 0)", "DZ": "CAST(:jo AS NUMERIC(12,3)) * 100"}

#: **الدولةُ حرفٌ ثابتٌ من هذا الملفّ لا معاملٌ**: `country_code` عمودُ تعدادٍ، وVARCHAR لا يُسنَد إليه في `INSERT … SELECT`
_PRICE = (
    "INSERT INTO vehicle_skin_prices (skin_id, country_code, price) "
    "SELECT id, '{country}', {formula} FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
    "ON CONFLICT (skin_id, country_code) DO NOTHING"
)


def upgrade() -> None:
    insert_fifty(op.get_bind())


def insert_fifty(bind) -> None:
    """**الخمسون بأسعار البلدان الثلاثة** — وتُعاد بلا أثر (الاختبارُ يشغّلها مرّتين)."""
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
    for key, name, tier, price in FIFTY_CARS:
        rarity, effect, perk = TIERS[tier]
        bind.execute(insert, {"key": key, "name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk})
        bind.execute(sa.text(_PRICE.format(country="JO", formula="CAST(:jo AS NUMERIC(12,3))")), {"key": key, "jo": price})
        for country, formula in LADDER.items():
            bind.execute(sa.text(_PRICE.format(country=country, formula=formula)), {"key": key, "jo": price})


def downgrade() -> None:
    bind = op.get_bind()
    for key, _name, _tier, price in FIFTY_CARS:
        for country, formula in {"JO": "CAST(:jo AS NUMERIC(12,3))", **LADDER}.items():
            bind.execute(
                sa.text(
                    f"""
                    DELETE FROM vehicle_skin_prices p USING vehicle_skins s
                    WHERE p.skin_id = s.id AND s.asset_key = CAST(:key AS VARCHAR) AND p.country_code = '{country}'
                      AND p.price = {formula}
                    """
                ),
                {"key": key, "jo": price},
            )
    bind.execute(
        sa.text(
            """
            DELETE FROM vehicle_skins s
            WHERE s.asset_key = ANY(:keys)
              AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = s.id)
              AND NOT EXISTS (SELECT 1 FROM drivers d WHERE d.active_skin_id = s.id)
              AND NOT EXISTS (SELECT 1 FROM vehicle_skin_prices p WHERE p.skin_id = s.id)
            """
        ),
        {"keys": [key for key, *_ in FIFTY_CARS]},
    )
