"""vehicle collection 2026: أعمدةُ فئات «متجر المركبات» ومفتاحُ هديّة سيارة المؤسِّس (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً»)

Revision ID: 0234
Revises: 0233
Create Date: 2026-12-16

**إضافةٌ وحدَها — لا جدولَ مال، ولا صفَّ يُكتب ولا يُعدَّل ولا يُحذف.**

- `vehicle_skins`: خمسةُ أعمدةٍ شكليّة (الفئةُ، تأثيرُ الخريطة، الميزةُ نصّاً، الشارة، وعلامةُ سيارة المؤسِّس) — `NULL`/`false` للقائم.
- `founder_settings.car_gift_mode`: `off` افتراضاً لكلِّ دولة — لا هديّةَ لكابتنٍ حقيقيٍّ قبل أن يختار المالكُ `all`.

**ولا سيارات هنا** (قرارُ المالك ٢٠٢٦-١٢-١٦ الثالث): المجموعةُ الأولى رُفضت قبل أن تُرفع، **والسياراتُ الجديدةُ تأتي بترحيلةٍ لاحقةٍ**
بعد موافقته على العيّنة الواقعيّة ثمّ على المجموعة. فالبنيةُ (الفئاتُ والتأثيراتُ و«غيرُ معروضةٍ للبيع» وبطاقةُ الهديّة ومفتاحُها) تُرفع
مطفأةً وبلا محتوى، **ولا يرى كابتنٌ شيئاً جديداً حتى تأتي السيارات**.

**والرجوعُ** يُسقط ما أُضيف وحدَه.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0234"
down_revision = "0233"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("vehicle_skins", sa.Column("collection_tier", sa.String(16), nullable=True))
    op.add_column("vehicle_skins", sa.Column("map_effect", sa.String(16), nullable=True))
    op.add_column("vehicle_skins", sa.Column("perk", sa.String(160), nullable=True))
    op.add_column("vehicle_skins", sa.Column("badge", sa.String(40), nullable=True))
    op.add_column(
        "vehicle_skins",
        sa.Column("founder_edition", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_check_constraint(
        op.f("ck_vehicle_skins_vehicle_skins_tier"),
        "vehicle_skins",
        "collection_tier IS NULL OR collection_tier IN ('rare','excellent','golden','founder')",
    )
    op.create_check_constraint(
        op.f("ck_vehicle_skins_vehicle_skins_effect"),
        "vehicle_skins",
        "map_effect IS NULL OR map_effect IN ('pulse','glow','trail','founder')",
    )
    op.add_column(
        "founder_settings",
        sa.Column("car_gift_mode", sa.String(8), server_default="off", nullable=False),
    )
    op.create_check_constraint(
        op.f("ck_founder_settings_founder_settings_car_gift_mode"),
        "founder_settings",
        "car_gift_mode IN ('off','test','all')",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_founder_settings_founder_settings_car_gift_mode"), "founder_settings", type_="check")
    op.drop_column("founder_settings", "car_gift_mode")
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_effect"), "vehicle_skins", type_="check")
    op.drop_constraint(op.f("ck_vehicle_skins_vehicle_skins_tier"), "vehicle_skins", type_="check")
    for column in ("founder_edition", "badge", "perk", "map_effect", "collection_tier"):
        op.drop_column("vehicle_skins", column)
