"""collection 2026 cars: سياراتُ مجموعة «متجر المركبات» ٢٠٢٦ (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع، «أولاً»)

Revision ID: 0236
Revises: 0235
Create Date: 2026-12-16

**إضافةٌ وحدَها — لا جدولَ مال، ولا سعر، ولا صفَّ قائمٌ يُعدَّل أو يُحذف.**

صفٌّ لكلِّ سيارةٍ في `collection-2026.json` — **والقائمةُ منسوخةٌ هنا لا مقروءةٌ منه**: الترحيلةُ تاريخٌ لا يتغيّر، والملفُّ يكبر كلَّ يوم.
- رسماها مشحونان مع الخلفيّة (`asset_key` ⇐ `<key>-store.webp` و`<key>-map.webp`)، **ولا سعرَ** ⇐ «غيرُ معروضٍ للبيع» حتى يضعه المالك.
- **المقاسُ واحدٌ لكلِّ الفئات** (`map_scale_percent = 100`، نصُّ «إضافة: عرض السيارات على الخريطة»، البند ١).
- **لا تُرى قبل القبول** (`visible_before_accept = false`): قبل القبول سياراتٌ موحّدةٌ بسيطة (البند ٦)، وبعده سيارةُ الكابتن بتأثير فئتها.
- والقسمُ كلُّه مطفأٌ بمفتاحه (`vehicle_collection_enabled`) حتى يشعله المالك من اللوحة.

**والرجوعُ** يُسقط هذه الصفوفَ وحدَها بمفاتيحها (ومن ملك منها شيئاً يمنع القيدُ `RESTRICT` حذفَه — وهو المقصود).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0236"
down_revision = "0235"
branch_labels = None
depends_on = None

#: الفئةُ ⇐ (الندرة، تأثيرُ الفئة على خريطة الراكب بعد القبول، الوصف)
TIERS = {
    "rare": ("rare", "pulse", "نادرة — نبضٌ سماويٌّ حولها على خريطة راكبك بعد القبول"),
    "excellent": ("rare", "glow", "ممتازة — توهّجٌ بنفسجيٌّ يتنفّس تحتها على خريطة راكبك بعد القبول"),
    "golden": ("legendary", "trail", "ذهبية — أثرٌ ذهبيٌّ خلفها على خريطة راكبك بعد القبول"),
}

#: (المفتاح، الاسم، الفئة) — كما في `collection-2026.json`
CARS = (
    ("c26-rare-ofoq", "أفق", "rare"),
    ("c26-rare-sahab", "سحاب", "rare"),
    ("c26-rare-barq", "برق", "rare"),
    ("c26-excellent-layl", "ليل", "excellent"),
    ("c26-excellent-sarab", "سراب", "excellent"),
    ("c26-excellent-jabal", "جبل", "excellent"),
    ("c26-golden-saqr", "صقر", "golden"),
    ("c26-golden-waqar", "وقار", "golden"),
)


def upgrade() -> None:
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
    bind = op.get_bind()
    for key, name, tier in CARS:
        rarity, effect, perk = TIERS[tier]
        bind.execute(insert, {"key": key, "name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk})


def downgrade() -> None:
    bind = op.get_bind()
    for key, _name, _tier in CARS:
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) AND collection_tier IS NOT NULL "
                "AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = vehicle_skins.id)"
            ),
            {"key": key},
        )
