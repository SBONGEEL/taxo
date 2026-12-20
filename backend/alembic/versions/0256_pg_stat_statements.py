"""pg_stat_statements: قياسُ الاستعلامات البطيئة (أمرُ المالك ٢٠/١٢ «الكاش وقاعدةُ البيانات» أ١)

Revision ID: 0256
Revises: 0255
Create Date: 2026-12-20

**إضافيّةٌ وحدَها: امتدادُ قياسٍ لا جدولَ بيانات** — لا صفَّ يُكتب ولا يُمسّ، ولا مالَ ولا سعر.

يجمع الامتدادُ لكلِّ استعلامٍ **بنصّه المُعمَّم** (القيمُ `$1` لا أرقامُ الهواتف ولا الأسماء): كم مرّةً نُفّذ، ومتوسّطُ زمنه وأقصاه.
**ومكتبتُه تُحمَّل عند الإقلاع** (`shared_preload_libraries` في `docker-compose.prod-tunnel.yml` مع تسجيل ما زاد على
200 ملّي ثانية **بلا قيم المعاملات** — `log_parameter_max_length=0`). وبلا التحميل يبقى الامتدادُ مُنشأً ولا يُقرأ منه
شيء — فلا يسقط مكدّسُ التطوير ولا CI.

**والرجوع** يُسقط الامتدادَ وحدَه — وما فيه إحصاءاتٌ في الذاكرة لا بيانات.
"""

from __future__ import annotations

from alembic import op

revision = "0256"
down_revision = "0255"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_stat_statements")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS pg_stat_statements")
