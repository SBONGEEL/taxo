"""official cars: مجموعةُ سيارات TAXO الرسميّة — والمجموعتان السابقتان تخرجان من التطبيق ويُعوَّض مالكوهما (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «أولاً»)

Revision ID: 0239
Revises: 0238
Create Date: 2026-12-17

**بالإضافة وحدَها: لا جدولَ مال، ولا سعر، ولا صفَّ يُحذف.** ونصُّ الأمر: «لا تحذف بياناتها من قاعدة البيانات».

- **السياراتُ الرسميّة** (`tx-*`) من صور المالك كما هي، مجهَّزةً تقنيّاً (`design/cars-reference/README.md`)، **بلا سعر** ⇐ «قريباً للبيع».
  ومفاتيحُها من `app/assets/skins/collection-official.json` — المصدرُ الذي يقرؤه المنتقي.
- **مجموعةُ Blender** (`c26-*`، الترحيلة 0236) **تخرج من المتجر ولا تُحذف**: `retired_from_store` كالكتالوج الأوّل قبلها —
  وتبقى نشطةً فلا تنكسر صورةٌ عند من لم يفتح التطبيقَ بعد. **وألوانُ مؤسِّسها تخرج من بطاقة الهديّة** (`_founder_colours` يُسقط الخارجة).
- **التعويض**: لكلِّ مالكِ سيارةٍ من Blender صفُّ مِلكيّةٍ جديدٌ لسيارةٍ رسميّةٍ **من فئتها** (`source = 'grant'`، و`replaces_skin_id`
  يقول بدلَ أيّها)، **ومن كانت نشطةً عنده تصير الرسميّةُ نشطة**. وصفُّ القديمة باقٍ كما هو — «ويبقى سجلُّ القديمة محفوظاً».
- **المؤسِّسون** (أمرُ المالك في رسالة ١٧/١٢، البند ٣): من استلم سيارةَ المؤسِّس من Blender يأخذ **سيارةَ المؤسِّس الرسميّة باللون نفسِه**،
  **ورقمُه لا يتغيّر** — الرقمُ صفٌّ في `founders` لا في السيارة، والبابُ يرسمه على الباب الأماميّ عند العرض.
- **هديّةُ أوّل اشتراك** تنتقل من «أفق» Blender إلى «أفق» الرسميّة.

**والرجوعُ** يعيد علامةَ الهديّة ويُخرج الرسميّةَ التي لم يملكها أحدٌ، ويُعيد مجموعةَ Blender إلى المتجر.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0239"
down_revision = "0238"
branch_labels = None
depends_on = None

#: الفئةُ ⇐ (الندرة، تأثيرُ الفئة على خريطة الراكب بعد القبول، الوصف) — كما في 0236 حرفاً
TIERS = {
    "rare": ("rare", "pulse", "نادرة — نبضٌ سماويٌّ حولها على خريطة راكبك بعد القبول"),
    "excellent": ("rare", "glow", "ممتازة — توهّجٌ بنفسجيٌّ يتنفّس تحتها على خريطة راكبك بعد القبول"),
    "golden": ("legendary", "trail", "ذهبية — أثرٌ ذهبيٌّ خلفها على خريطة راكبك بعد القبول"),
}

#: (المفتاح، الاسم، الفئة) — كما في `collection-official.json`
CARS = (
    ("tx-rare-barq", "برق", "rare"),
    ("tx-rare-ofoq", "أفق", "rare"),
    ("tx-rare-sahab", "سحاب", "rare"),
    ("tx-excellent-layl", "ليل", "excellent"),
    ("tx-golden-saqr", "صقر", "golden"),
)

COLOURS = (
    ("orange", "برتقاليّ TAXO"),
    ("black", "أسود"),
    ("white", "أبيض لؤلؤيّ"),
    ("silver", "فضّيّ"),
    ("blue", "أزرق داكن"),
    ("green", "أخضر داكن"),
)
FOUNDER_PERK = "رقمُك من #001 إلى #200 على بابها، وتوهّجُ المؤسِّس على خريطة راكبك — لا تُباع أبداً"

#: مجموعةُ Blender ⇐ بديلُها الرسميّ **بالفئة ثمّ بالاسم**: الاسمُ المشترك يبقى اسمَه، وما لا نظيرَ له بعدُ يأخذ رسميّةَ فئته
REPLACEMENT = {
    "c26-rare-ofoq": "tx-rare-ofoq",
    "c26-rare-sahab": "tx-rare-sahab",
    "c26-rare-barq": "tx-rare-barq",
    "c26-excellent-layl": "tx-excellent-layl",
    "c26-excellent-sarab": "tx-excellent-layl",
    "c26-excellent-jabal": "tx-excellent-layl",
    "c26-golden-saqr": "tx-golden-saqr",
    "c26-golden-waqar": "tx-golden-saqr",
    "c26-golden-najm": "tx-golden-saqr",
    **{f"c26-founder-{colour}": f"tx-founder-{colour}" for colour, _label in COLOURS},
}

GIFT_FROM, GIFT_TO = "c26-rare-ofoq", "tx-rare-ofoq"


def upgrade() -> None:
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
    for colour, label in COLOURS:
        bind.execute(
            insert,
            {
                "key": f"tx-founder-{colour}",
                "name": f"سيارة المؤسِّس — {label}",
                "rarity": "legendary",
                "tier": "founder",
                "effect": "founder",
                "perk": FOUNDER_PERK,
                "founder": True,
            },
        )
    compensate(bind)


def compensate(bind) -> None:
    """**إخراجُ مجموعة Blender والتعويضُ وانتقالُ الهديّة** — دالّةٌ مستقلّةٌ يشغّلها الاختبارُ على صفوفٍ حقيقيّة،
    وكلُّ خطوةٍ محروسةٌ بـ`NOT EXISTS` فتشغيلُها مرّتين كتشغيلها مرّة."""
    bind.execute(
        sa.text("UPDATE vehicle_skins SET retired_from_store = true WHERE asset_key = ANY(CAST(:keys AS VARCHAR[]))"),
        {"keys": list(REPLACEMENT)},
    )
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
    bind.execute(
        sa.text("UPDATE vehicle_skins SET retired_from_store = false WHERE asset_key = ANY(CAST(:keys AS VARCHAR[]))"),
        {"keys": list(REPLACEMENT)},
    )
    for key in [k for k, _n, _t in CARS] + [f"tx-founder-{c}" for c, _l in COLOURS]:
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skins WHERE asset_key = CAST(:key AS VARCHAR) "
                "AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = vehicle_skins.id) "
                "AND NOT EXISTS (SELECT 1 FROM drivers r WHERE r.active_skin_id = vehicle_skins.id)"
            ),
            {"key": key},
        )
