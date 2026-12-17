"""effects second set: مجموعةُ التأثيرات الثانية — اثنا عشر تأثيراً جديداً، منها حصريّةٌ لا تُباع (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثانياً»)

Revision ID: 0240
Revises: 0239
Create Date: 2026-12-17

**إضافةٌ وحدَها — لا جدولَ مال، ولا سعر، ولا صفَّ قائمٌ يُعدَّل أو يُحذف.** والاثنا عشر الأولى باقيةٌ كما هي.

- **ثلاثةٌ لكلِّ فئة** (نادرة · ممتازة · ذهبية) تُعرض في قسم «التأثيرات» **بلا سعر** ⇐ «قريباً للبيع» حتى يضعه المالك من اللوحة.
- **وثلاثةٌ حصريّةٌ لا تُباع أبداً**: «نجمة المؤسِّس» للمؤسِّسين (`founder_edition` — تُستلم مع سيارة المؤسِّس كتأثيراته الثلاثة)،
  و«إكليل» و«ألعاب نارية» **للهدايا الخاصّة وحدَها** — عمودٌ جديد `vehicle_skins.gift_only`: لا تُعرض في المتجر ولا تُشترى،
  وتصل بـ«إعطاء هديّة» من اللوحة (الترحيلة 0241) وتبقى في كراج من أُهديت إليه.
- **والقيدُ يتّسع** لمفاتيح الحركة الجديدة؛ ورسمُها كلُّه في التطبيق (`fx.css`) بالتكبير والشفافيّة والدوران وحدَها.

**والرجوعُ** يُسقط ما أُضيف وحدَه — وصفُّ تأثيرٍ ملكه كابتنٌ لا يُحذف (القيدُ `RESTRICT`).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0240"
down_revision = "0239"
branch_labels = None
depends_on = None

FIRST_SET = ("pulse", "glow", "trail", "founder", "ripple", "orbit", "halo", "prism", "sparkle", "comet", "crest", "dawn")
SECOND_SET = (
    "radar", "beacon", "brackets",
    "aurora", "neon", "vortex",
    "crown", "meteor", "spotlight",
    "starburst", "laurel", "fireworks",
)

#: (المفتاح، الاسم، الفئة، الندرة، الشارة، الوصف، للمؤسِّس، للهدايا وحدَها)
EFFECTS = (
    ("radar", "رادار", "rare", "rare", "radar", "مسحٌ سماويٌّ يدور حول سيارتك كشاشة رادار", False, False),
    ("beacon", "منارة", "rare", "rare", "emergency", "أربعُ نقاطٍ سماويّةٍ تومض حول سيارتك بالتتابع", False, False),
    ("brackets", "إطار", "rare", "rare", "center_focus_strong", "أربعُ زوايا تُطبق على سيارتك وتنفرج كعدسةٍ تثبّت هدفها", False, False),
    ("aurora", "شفق", "excellent", "rare", "gradient", "قوسا شفقٍ بنفسجيٌّ وسماويٌّ يلتفّان حول سيارتك ببطء", False, False),
    ("neon", "نيون", "excellent", "rare", "highlight", "خطُّ نيونٍ بنفسجيٌّ يرسم حدودَ سيارتك ويتنفّس", False, False),
    ("vortex", "دوّامة", "excellent", "rare", "cyclone", "ثلاثُ نقاطٍ بنفسجيّةٍ تدور نحو سيارتك وتذوب", False, False),
    ("crown", "تاج", "golden", "legendary", "crown", "خمسُ ماساتٍ ذهبيّةٍ فوق مقدّمة سيارتك تلمع بالتتابع", False, False),
    ("meteor", "نيازك", "golden", "legendary", "auto_awesome_motion", "نيزكان ذهبيّان رفيعان يعبران حول سيارتك", False, False),
    ("spotlight", "أضواء", "golden", "legendary", "highlight_mouse_cursor", "شعاعان ذهبيّان أمام سيارتك ينبضان كأضواء المسرح", False, False),
    ("starburst", "نجمة المؤسِّس", "founder", "legendary", "stars", "نجمةٌ ثمانيّةٌ شمبانيا وبرتقاليّة تدور ببطءٍ حول سيارتك", True, False),
    ("laurel", "إكليل", "golden", "legendary", "military_tech", "إكليلُ غارٍ شمبانيا يحيط بسيارتك — هديّةٌ خاصّةٌ لا تُباع", False, True),
    ("fireworks", "ألعاب نارية", "golden", "legendary", "celebration", "ألعابٌ ناريّةٌ ذهبيّةٌ وبرتقاليّة تتفتّح حول سيارتك — هديّةٌ خاصّةٌ لا تُباع", False, True),
)


def _effect_check(values: tuple[str, ...]) -> str:
    return "map_effect IS NULL OR map_effect IN (" + ",".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.add_column(
        "vehicle_skins",
        sa.Column("gift_only", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", type_="check")
    op.create_check_constraint(
        op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", _effect_check(FIRST_SET + SECOND_SET)
    )
    insert = sa.text(
        """
        INSERT INTO vehicle_skins
            (name, rarity, kind, collection_tier, map_effect, perk, badge, founder_edition, gift_only,
             visible_before_accept, map_rotates, map_scale_percent, is_active)
        SELECT CAST(:name AS VARCHAR), CAST(:rarity AS VARCHAR), 'effect', CAST(:tier AS VARCHAR), CAST(:effect AS VARCHAR),
               CAST(:perk AS VARCHAR), CAST(:badge AS VARCHAR), CAST(:founder AS BOOLEAN), CAST(:gift_only AS BOOLEAN),
               false, true, 100, true
        WHERE NOT EXISTS (SELECT 1 FROM vehicle_skins WHERE kind = 'effect' AND map_effect = CAST(:effect AS VARCHAR))
        """
    )
    bind = op.get_bind()
    for key, name, tier, rarity, badge, perk, founder, gift_only in EFFECTS:
        bind.execute(
            insert,
            {"name": name, "rarity": rarity, "tier": tier, "effect": key, "perk": perk, "badge": badge,
             "founder": founder, "gift_only": gift_only},
        )


def downgrade() -> None:
    bind = op.get_bind()
    for key, *_rest in EFFECTS:
        bind.execute(
            sa.text(
                "DELETE FROM vehicle_skins WHERE kind = 'effect' AND map_effect = CAST(:effect AS VARCHAR) "
                "AND NOT EXISTS (SELECT 1 FROM driver_vehicle_skins d WHERE d.skin_id = vehicle_skins.id) "
                "AND NOT EXISTS (SELECT 1 FROM drivers r WHERE r.active_effect_id = vehicle_skins.id)"
            ),
            {"effect": key},
        )
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", type_="check")
    op.create_check_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", _effect_check(FIRST_SET))
    op.drop_column("vehicle_skins", "gift_only")
