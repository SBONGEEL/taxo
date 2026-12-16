"""vehicle effects: قسمُ «التأثيرات» في متجر المركبات (أمرُ المالك ٢٠٢٦-١٢-١٦ الرابع، «ثانياً»)

Revision ID: 0235
Revises: 0234
Create Date: 2026-12-16

**إضافةٌ وحدَها — لا جدولَ مال، ولا سعر، ولا صفَّ قائمٌ يُعدَّل أو يُحذف.**

**التأثيرُ صنفٌ في كتالوج المركبات نفسِه** (`vehicle_skins.kind = 'effect'`) لا جدولٌ ثانٍ: فيرث بلا سطرٍ جديدٍ ما قِيس وحُرس هناك —
السعرُ لكلِّ دولةٍ (`vehicle_skin_prices`، **ولا صفَّ سعرٍ هنا** ⇐ «غيرُ معروضٍ للبيع» حتى يضعه المالك من اللوحة)، والمِلكيّةُ التي
لا تُحذف (`driver_vehicle_skins`)، والشراءُ من الرصيد بقيدٍ في الدفتر. **فلا بابَ مالٍ جديد.**

- `vehicle_skins.kind`: `car` للقائم كلِّه، و`effect` للتأثيرات.
- `vehicle_skins_effect`: يتّسع لثمانية تأثيراتٍ جديدة (والأربعةُ القائمةُ باقية).
- `drivers.active_effect_id`: التأثيرُ المركَّب — مستقلٌّ عن المركبة النشطة، و`NULL` = تأثيرُ المركبة نفسِها.
- **اثنا عشر تأثيراً**: الأربعةُ التي صُنعت مع الفئات صارت تُقتنى أيضاً، وثمانيةٌ جديدة (اثنان لكلِّ فئة واثنان للمؤسِّس) —
  **وتأثيراتُ المؤسِّس لا تُعرض ولا تُباع** (`founder_edition`): تُستلم مع سيارة المؤسِّس وحدَها.

**والرجوعُ** يُسقط ما أُضيف وحدَه (وصفوفُ التأثيرات لا تُحذف إن ملكها كابتن: القيدُ `RESTRICT` يمنع — وهو المقصود).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0235"
down_revision = "0234"
branch_labels = None
depends_on = None

OLD_EFFECTS = ("pulse", "glow", "trail", "founder")
NEW_EFFECTS = ("ripple", "orbit", "halo", "prism", "sparkle", "comet", "crest", "dawn")

#: (المفتاح، الاسم، الفئة، الندرة، الشارة، الوصف، للمؤسِّس وحدَه)
EFFECTS = (
    ("pulse", "نبض السماء", "rare", "rare", "radio_button_checked", "حلقتان سماويّتان تنبضان حول سيارتك", False),
    ("ripple", "موجة", "rare", "rare", "waves", "موجةٌ رفيعةٌ تتّسع من سيارتك وتذوب", False),
    ("orbit", "مدار", "rare", "rare", "motion_photos_on", "نجمةٌ سماويّةٌ صغيرةٌ تدور حول سيارتك", False),
    ("glow", "توهّج", "excellent", "rare", "flare", "توهّجٌ بنفسجيٌّ يتنفّس تحت سيارتك", False),
    ("halo", "هالة", "excellent", "rare", "blur_circular", "هالةٌ بنفسجيّةٌ تدور ببطء حول سيارتك", False),
    ("prism", "منشور", "excellent", "rare", "diamond", "قوسان بنفسجيٌّ وسماويٌّ يتبادلان اللمعان", False),
    ("trail", "أثرٌ ذهبيّ", "golden", "legendary", "bolt", "أثرٌ ذهبيٌّ يمتدّ خلف سيارتك", False),
    ("sparkle", "شرر", "golden", "legendary", "auto_awesome", "شراراتٌ ذهبيّةٌ تلمع حول سيارتك", False),
    ("comet", "مذنّب", "golden", "legendary", "rocket_launch", "ذيلُ مذنّبٍ ذهبيٌّ يلمع خلف سيارتك", False),
    ("founder", "توهّج المؤسِّس", "founder", "legendary", "workspace_premium", "توهّجٌ برتقاليٌّ ورقمُك فوق سيارتك", True),
    ("crest", "ختم المؤسِّس", "founder", "legendary", "verified", "ختمٌ شمبانيا يدور حول سيارتك ونواةٌ برتقاليّة", True),
    ("dawn", "فجر", "founder", "legendary", "wb_twilight", "فجرٌ برتقاليٌّ ذهبيٌّ يشرق من تحت سيارتك", True),
)


def _effect_check(values: tuple[str, ...]) -> str:
    return "map_effect IS NULL OR map_effect IN (" + ",".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.add_column(
        "vehicle_skins",
        sa.Column("kind", sa.String(16), server_default=sa.text("'car'"), nullable=False),
    )
    op.create_check_constraint(op.f("ck_vehicle_skins_vehicle_skins_kind"), "vehicle_skins", "kind IN ('car','effect')")
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", type_="check")
    op.create_check_constraint(
        op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", _effect_check(OLD_EFFECTS + NEW_EFFECTS)
    )
    op.add_column(
        "drivers",
        sa.Column(
            "active_effect_id",
            sa.dialects.postgresql.UUID(as_uuid=True),
            sa.ForeignKey("vehicle_skins.id", ondelete="SET NULL", name=op.f("fk_drivers_active_effect_id_vehicle_skins")),
            nullable=True,
        ),
    )
    insert = sa.text(
        """
        INSERT INTO vehicle_skins
            (name, rarity, kind, collection_tier, map_effect, perk, badge, founder_edition,
             visible_before_accept, map_rotates, map_scale_percent, is_active)
        SELECT CAST(:name AS VARCHAR), CAST(:rarity AS VARCHAR), 'effect', CAST(:tier AS VARCHAR), CAST(:effect AS VARCHAR),
               CAST(:perk AS VARCHAR), CAST(:badge AS VARCHAR), :founder, false, true, 100, true
        WHERE NOT EXISTS (
            SELECT 1 FROM vehicle_skins WHERE kind = 'effect' AND map_effect = CAST(:effect AS VARCHAR)
        )
        """
    )
    bind = op.get_bind()
    for effect, name, tier, rarity, badge, perk, founder in EFFECTS:
        bind.execute(
            insert,
            {"name": name, "rarity": rarity, "tier": tier, "effect": effect, "perk": perk, "badge": badge, "founder": founder},
        )


def downgrade() -> None:
    op.execute("DELETE FROM vehicle_skins WHERE kind = 'effect'")
    op.drop_column("drivers", "active_effect_id")
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", type_="check")
    op.create_check_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", _effect_check(OLD_EFFECTS))
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_kind"), "vehicle_skins", type_="check")
    op.drop_column("vehicle_skins", "kind")
