"""cliq jordan manual: فاتورةٌ متسلسلةٌ وباقةٌ تُشترى بدفعة كليك (أمرُ المالك ١٨/١٢)

Revision ID: 0247
Revises: 0246
Create Date: 2026-12-18

**⚠ يمسّ جدولَ مال (`payment_requests`) — إضافةً وحدَها، ويُعرض على المالك قبل الرفع (المطلقةُ الثانية).**

* ثلاثةُ أعمدةٍ فارغةٍ تُضاف: `invoice_number` (رقمُ الفاتورة المتسلسل، فريد)، و`package_plan_id` و`package_id` (باقةٌ تُشترى بالدفعة).
* وتسلسلٌ جديد `payment_invoice_seq` يبدأ من ١.
* **لا صفَّ يُكتب ولا يُعدَّل ولا يُحذف**، ولا مبلغَ يُمسّ، ولا طريقةَ دفعٍ تُنشأ: طريقةُ كليك يُنشئها المالكُ من بطاقته بمعرّفه واسمه.
* **وعمودُ إعدادٍ في `payment_settings`**: `finance_stale_hours` (افتراضُه 6، بين 1 و168) — «تنبيهٌ إذا بقي طلبٌ بلا معالجةٍ مدّةً طويلة»
  (إضافةُ المالك ١٨/١٢)، يُضبط من اللوحة لكلِّ دولة.

**والرجوعُ** يُسقط الأعمدةَ والتسلسل — وما كُتب فيها من فواتير يذهب معها، **والمالُ نفسُه في الدفتر لا يُمسّ**.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0247"
down_revision = "0246"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS payment_invoice_seq START WITH 1 INCREMENT BY 1")
    op.add_column("payment_requests", sa.Column("invoice_number", sa.BigInteger(), nullable=True))
    op.create_unique_constraint("uq_payment_requests_invoice_number", "payment_requests", ["invoice_number"])
    op.add_column("payment_requests", sa.Column("package_plan_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("payment_requests", sa.Column("package_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column(
        "payment_settings",
        sa.Column("finance_stale_hours", sa.Integer(), nullable=False, server_default=sa.text("6")),
    )
    op.create_check_constraint(
        "payment_settings_finance_stale_hours", "payment_settings", "finance_stale_hours BETWEEN 1 AND 168"
    )


def downgrade() -> None:
    op.drop_constraint("payment_settings_finance_stale_hours", "payment_settings", type_="check")
    op.drop_column("payment_settings", "finance_stale_hours")
    op.drop_column("payment_requests", "package_id")
    op.drop_column("payment_requests", "package_plan_id")
    op.drop_constraint("uq_payment_requests_invoice_number", "payment_requests", type_="unique")
    op.drop_column("payment_requests", "invoice_number")
    op.execute("DROP SEQUENCE IF EXISTS payment_invoice_seq")
