"""own cars collection: سياراتُ مجموعة ٢٠٢٦ **من صنعنا**، والقديمةُ تخرج من المتجر ويُعوَّض مالكوها (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «أولاً»)

Revision ID: 0236
Revises: 0235
Create Date: 2026-12-16

**بالإضافة وحدَها: لا جدولَ مال، ولا سعر، ولا صفَّ يُحذف.**

- **تسعُ سياراتٍ** (ثلاثٌ لكلِّ فئة) **وسيارةُ المؤسِّس بستّة ألوان** — رسومُها مصنوعةٌ في Blender بمولّدنا
  (`design/cars-3d/own-2026/carsmith.py`، المصدرُ والرخصةُ في `design/cars-3d/COLLECTION-2026-SOURCES.md`). **بلا سعر** ⇐ «قريباً للبيع».
- **القديمةُ تخرج من المتجر ولا تُحذف**: عمودٌ جديد `vehicle_skins.retired_from_store` يُضبط لمفاتيح الكتالوج القديم الستّة عشر —
  **وتبقى نشطةً** (`is_active`) فلا تختفي من كراج مالكها ولا من خريطة راكبه، ولا يسقط البديلُ المنشورُ قبل القبول.
- **التعويض**: لكلِّ مالكِ سيارةٍ قديمة صفُّ مِلكيّةٍ جديدٌ لسيارةٍ من فئتها (`source = 'grant'`)، **وعمودُ `replaces_skin_id` يقول بدلَ أيّها**
  — وصفُّ القديمة باقٍ كما هو. **ومن كانت القديمةُ سيارتَه النشطة تصير الجديدةُ نشطة**.
- **هديّةُ أوّل اشتراك** تنتقل إلى «أفق» (نادرةٌ من الجديدة) — فلا يُهدى كابتنٌ جديدٌ سيارةً خرجت من المتجر.

**والرجوعُ** يعيد علامةَ الهديّة ويُسقط العمودين وما أُضيف من صفوفٍ لم يملكه أحد.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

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
    ("c26-golden-najm", "نجم", "golden"),
)

#: سيارةُ المؤسِّس — (المفتاح، اللون)
FOUNDER = (
    ("c26-founder-orange", "برتقاليّ TAXO"),
    ("c26-founder-black", "أسود ليليّ"),
    ("c26-founder-white", "أبيض لؤلؤيّ"),
    ("c26-founder-silver", "فضّيّ"),
    ("c26-founder-blue", "أزرق عميق"),
    ("c26-founder-green", "أخضر زمرّديّ"),
)
FOUNDER_PERK = "رقمُك من #001 إلى #200 على بابها، وتوهّجُ المؤسِّس على خريطة راكبك — لا تُباع أبداً"

#: الكتالوجُ القديم (`manifest.json`) ⇐ بديلُه من الجديدة **بالفئة والهيكل**: العاديّةُ ⇐ نادرة، والمميّزةُ ⇐ ممتازة
REPLACEMENT = {
    "sedan-ash": "c26-rare-ofoq",
    "sedan-pearl": "c26-rare-ofoq",
    "sedan-graphite": "c26-rare-ofoq",
    "sedan-sand": "c26-rare-ofoq",
    "hatch-olive": "c26-rare-barq",
    "hatch-cobalt": "c26-rare-barq",
    "suv-clay": "c26-rare-sahab",
    "van-linen": "c26-rare-sahab",
    "coupe-gold": "c26-excellent-layl",
    "coupe-crimson": "c26-excellent-layl",
    "coupe-silver": "c26-excellent-layl",
    "sedan-midnight": "c26-excellent-sarab",
    "suv-crown": "c26-excellent-jabal",
    "suv-emerald": "c26-excellent-jabal",
    "suv-rose": "c26-excellent-jabal",
    "pickup-copper": "c26-excellent-jabal",
}

GIFT_FROM, GIFT_TO = "sedan-ash", "c26-rare-ofoq"


def upgrade() -> None:
    op.add_column(
        "vehicle_skins",
        sa.Column("retired_from_store", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.add_column(
        "driver_vehicle_skins",
        sa.Column("replaces_skin_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    bind = op.get_bind()
    insert = sa.text(
        """
        INSERT INTO vehicle_skins
            (name, rarity, kind, asset_key, collection_tier, map_effect, perk, founder_edition,
             visible_before_accept, map_rotates, map_scale_percent, is_active)
        SELECT CAST(:name AS VARCHAR), CAST(:rarity AS VARCHAR), 'car', CAST(:key AS VARCHAR), CAST(:tier AS VARCHAR),
               CAST(:effect AS VARCHAR), CAST(:perk AS VARCHAR), CAST(:founder AS BOOLEAN), false, true, 100, true
        WHERE NOT EXISTS (SELECT 1 FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR))
        """
    )
    for key, name, tier in CARS:
        rarity, effect, perk = TIERS[tier]
        bind.execute(insert, {"key": key, "name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk, "founder": False})
    for key, colour in FOUNDER:
        bind.execute(
            insert,
            {
                "key": key,
                "name": f"سيارة المؤسِّس — {colour}",
                "rarity": "legendary",
                "tier": "founder",
                "effect": "founder",
                "perk": FOUNDER_PERK,
                "founder": True,
            },
        )
    compensate(bind)


def compensate(bind) -> None:
    """**إخراجُ القديمة والتعويضُ وانتقالُ الهديّة** — دالّةٌ مستقلّةٌ يشغّلها اختبارُ «من يملك قديمةً حصل على الجديدة» على صفوفٍ حقيقيّة،
    وكلُّ خطوةٍ فيها محروسةٌ بـ`NOT EXISTS` فتشغيلُها مرّتين كتشغيلها مرّة."""
    # القديمةُ تخرج من المتجر — وتبقى نشطةً لمن يملكها
    bind.execute(
        sa.text("UPDATE vehicle_skins SET retired_from_store = true WHERE asset_key = ANY(CAST(:keys AS VARCHAR[]))"),
        {"keys": list(REPLACEMENT)},
    )
    # التعويض: صفُّ مِلكيّةٍ جديدٌ لكلِّ مالكِ قديمة، والقديمُ باقٍ
    for old, new in REPLACEMENT.items():
        bind.execute(
            sa.text(
                """
                INSERT INTO driver_vehicle_skins (driver_id, skin_id, source, replaces_skin_id)
                SELECT DISTINCT ON (d.driver_id) d.driver_id, n.id, 'grant', o.id
                FROM driver_vehicle_skins d
                JOIN vehicle_skins o ON o.id = d.skin_id AND o.asset_key = CAST(:old AS VARCHAR)
                JOIN vehicle_skins n ON n.asset_key = CAST(:new AS VARCHAR)
                WHERE NOT EXISTS (
                    SELECT 1 FROM driver_vehicle_skins x WHERE x.driver_id = d.driver_id AND x.skin_id = n.id
                )
                ORDER BY d.driver_id
                """
            ),
            {"old": old, "new": new},
        )
        bind.execute(
            sa.text(
                """
                UPDATE drivers SET active_skin_id = n.id
                FROM vehicle_skins o, vehicle_skins n
                WHERE drivers.active_skin_id = o.id AND o.asset_key = CAST(:old AS VARCHAR)
                  AND n.asset_key = CAST(:new AS VARCHAR)
                """
            ),
            {"old": old, "new": new},
        )
    # هديّةُ أوّل اشتراك ⇐ الجديدة (إن كانت الهديّةُ القديمةَ نفسَها)
    bind.execute(
        sa.text(
            "UPDATE vehicle_skins SET is_gift = (asset_key = CAST(:to AS VARCHAR)) "
            "WHERE asset_key IN (CAST(:frm AS VARCHAR), CAST(:to AS VARCHAR)) AND EXISTS "
            "(SELECT 1 FROM vehicle_skins g WHERE g.asset_key = CAST(:frm AS VARCHAR) AND g.is_gift)"
        ),
        {"frm": GIFT_FROM, "to": GIFT_TO},
    )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "UPDATE vehicle_skins SET is_gift = (asset_key = CAST(:frm AS VARCHAR)) "
            "WHERE asset_key IN (CAST(:frm AS VARCHAR), CAST(:to AS VARCHAR)) AND EXISTS "
            "(SELECT 1 FROM vehicle_skins g WHERE g.asset_key = CAST(:to AS VARCHAR) AND g.is_gift)"
        ),
        {"frm": GIFT_FROM, "to": GIFT_TO},
    )
    for key in [k for k, _n, _t in CARS] + [k for k, _c in FOUNDER]:
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
                "AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = vehicle_skins.id) "
                "AND NOT EXISTS (SELECT 1 FROM drivers r WHERE r.active_skin_id = vehicle_skins.id)"
            ),
            {"key": key},
        )
    op.drop_column("driver_vehicle_skins", "replaces_skin_id")
    op.drop_column("vehicle_skins", "retired_from_store")
