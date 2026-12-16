"""**التفعيلُ للجميع في الدول الثلاث** (أمرُ المالك ٢٠٢٦-١٢-١٦ السادس، «ثالثاً»).

«انشر كلَّ ما هو جاهزٌ مفعّلاً للجميع: متجرُ المركبات الجديد، والتأثيرات، والسياراتُ على الخريطة، وهديّةُ المؤسِّس، ونظامُ نقاط الهدايا.
**والمفاتيحُ تبقى في اللوحة**» — فهذه الترحيلةُ **تُشعل المفاتيحَ نفسَها** التي في «الإعدادات»، ولا تحذف شيئاً ولا تمسّ مالاً.
**والعدُّ يبدأ لحظتَها**: `updated_at` لصفِّ `gift_points_enabled` هو ما يقرؤه `gift_points.counting_since`.

Revision ID: 0238
Revises: 0237
"""

from __future__ import annotations

from alembic import op

revision = "0238"
down_revision = "0237"
branch_labels = None
depends_on = None

KEYS = ("vehicle_skins_enabled", "vehicle_collection_enabled", "vehicle_effects_enabled", "gift_points_enabled")


def upgrade() -> None:
    for key in KEYS:
        op.execute(
            f"""
            INSERT INTO feature_flags (id, country_code, feature_key, enabled, created_at, updated_at)
            SELECT gen_random_uuid(), c::country_code, '{key}', true, now(), now()
            FROM unnest(ARRAY['JO', 'LY', 'DZ']) AS c
            ON CONFLICT (country_code, feature_key) DO UPDATE SET enabled = true, updated_at = now()
            WHERE feature_flags.enabled IS DISTINCT FROM true
            """
        )
    # **هديّةُ سيارة المؤسِّس للمؤسِّسين** — الوضعُ `all` (للمؤسِّسين وحدَهم كما بُني)، في الدول التي لها إعدادُ مؤسِّسين
    op.execute("UPDATE founder_settings SET car_gift_mode = 'all' WHERE car_gift_mode <> 'all'")


def downgrade() -> None:
    op.execute("UPDATE founder_settings SET car_gift_mode = 'off' WHERE car_gift_mode = 'all'")
    keys = ", ".join(f"'{key}'" for key in KEYS if key != "vehicle_skins_enabled")
    op.execute(f"UPDATE feature_flags SET enabled = false, updated_at = now() WHERE feature_key IN ({keys})")
