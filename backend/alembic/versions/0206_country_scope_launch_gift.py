"""country scope and launch gift permissions: دولُ الموظّف، وزرُّ «منح هدية الحملة» (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني)

Revision ID: 0206
Revises: 0205
Create Date: 2026-12-07

أربعُ قيمٍ في تعداد `admin_permission` ولا شيءَ غيرها:
- `country.jo` · `country.ly` · `country.dz` — **نطاقُ الدولة**: موظّفٌ لا يملك أيّاً منها يرى الدولَ كلَّها كما اليوم، ومن مُنح بعضَها لا يرى غيرَها.
- `drivers.launch_gift` — منحُ هدية حملة الإطلاق من حساب الكبتن (حسّاسة: بالاسم، والمالكُ يملكها بدوره).

**لا جدولَ مال.** والنزولُ لا يحذف قيمةَ تعداد (Postgres لا يفعلها) — كأخواتها `0142` و`0146`.
"""

from __future__ import annotations

from alembic import op

revision = "0206"
down_revision = "0205"
branch_labels = None
depends_on = None

VALUES = ("country.jo", "country.ly", "country.dz", "drivers.launch_gift")


def upgrade() -> None:
    for value in VALUES:
        op.execute(f"ALTER TYPE admin_permission ADD VALUE IF NOT EXISTS '{value}'")


def downgrade() -> None:
    # **المنحُ تُنزع** فلا يبقى صفٌّ بقيمةٍ لا يعرفها النموذجُ النازل؛ والقيمُ في التعداد تبقى
    op.execute("DELETE FROM admin_permissions WHERE permission::text IN ('country.jo', 'country.ly', 'country.dz', 'drivers.launch_gift')")
