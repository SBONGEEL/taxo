"""«كابتن مؤسِّس» لكلِّ دولة، وترتيبٌ يدويّ (أمرُ المالك ٢٠٢٦-١٢-٠٨ الخامس/ج — SPEC §١٤٤-ب). **لا يمسّ مالاً ولا اشتراكاً.**

* `founders.country_code` — دولةُ الكابتن (من حسابه)، **والرقمُ فريدٌ داخل الدولة** لا في الجدول: للأردن #1 ولليبيا #1 وللجزائر #1.
* **يُعاد ترقيمُ القائمين لكلِّ دولة بترتيبهم الحاليّ** (`row_number() over (partition by country order by number)`) — فلا فجوةَ ولا تكرار.
* `founder_settings` صفٌّ **لكلِّ دولة** (المفتاحُ `country_code`): الحدُّ وتاريخُ النهاية لكلِّ دولة، **ويبدأ كلُّها بقيم الصفِّ الواحد القائم**.
* `next_number` يُنزع: **الترقيمُ متّصلٌ دائماً** (١..ن) بأمر المالك — الإضافةُ والحذفُ والنقلُ يعيدون الترتيبَ بلا فجوات.

**والرجوع** (`downgrade`) يعيد الرقمَ فريداً في الجدول بترقيمٍ واحدٍ بترتيب (الدولة، الرقم)، وصفَّ إعدادٍ واحداً (قيمُ الأردن) والعدّادَ بعد الأكبر.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0214"
down_revision = "0213"
branch_labels = None
depends_on = None

COUNTRY = postgresql.ENUM(name="country_code", create_type=False)


def _drop_constraint(table: str, kind: str, column: str | None = None) -> None:
    """**يُسقط القيدَ باسمه كما هو على القاعدة** — 0211 أنشأه بلا اسمٍ صريح، فالاسمُ يُقرأ ولا يُخمَّن."""
    where = f"conrelid = '{table}'::regclass AND contype = '{kind}'"
    if column is not None:
        where += f" AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = '{table}'::regclass AND attname = '{column}')]::smallint[]"
    op.execute(
        "DO $$ DECLARE c text; BEGIN "
        f"SELECT conname INTO c FROM pg_constraint WHERE {where}; "
        f"IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE {table} DROP CONSTRAINT %I', c); END IF; END $$;"
    )


def upgrade() -> None:
    _drop_constraint("founders", "u", "number")
    op.add_column("founders", sa.Column("country_code", COUNTRY, nullable=True))
    op.execute(
        "UPDATE founders f SET country_code = u.country_code FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = f.driver_id"
    )
    op.alter_column("founders", "country_code", nullable=False)
    op.execute(
        "UPDATE founders f SET number = s.rn FROM ("
        " SELECT driver_id, row_number() OVER (PARTITION BY country_code ORDER BY number, driver_id) AS rn FROM founders"
        ") s WHERE s.driver_id = f.driver_id"
    )
    op.create_unique_constraint("uq_founders_country_code_number", "founders", ["country_code", "number"])
    op.create_index("ix_founders_country_code", "founders", ["country_code"])

    op.add_column("founder_settings", sa.Column("country_code", COUNTRY, nullable=True))
    op.execute("UPDATE founder_settings SET country_code = 'JO' WHERE id = 1")
    op.execute(
        "INSERT INTO founder_settings (id, country_code, max_founders, ends_on, next_number, initial_done_at, updated_at)"
        " SELECT 1 + v.n, v.c::country_code, s.max_founders, s.ends_on, 1, s.initial_done_at, now()"
        " FROM founder_settings s CROSS JOIN (VALUES (1, 'LY'), (2, 'DZ')) AS v(n, c) WHERE s.id = 1"
    )
    op.execute("DELETE FROM founder_settings WHERE country_code IS NULL")
    _drop_constraint("founder_settings", "p")
    op.drop_column("founder_settings", "id")
    op.drop_column("founder_settings", "next_number")
    op.alter_column("founder_settings", "country_code", nullable=False)
    op.create_primary_key("pk_founder_settings", "founder_settings", ["country_code"])


def downgrade() -> None:
    op.add_column("founder_settings", sa.Column("next_number", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("founder_settings", sa.Column("id", sa.Integer(), nullable=True))
    _drop_constraint("founder_settings", "p")
    op.execute("DELETE FROM founder_settings WHERE country_code <> 'JO'")
    op.execute("UPDATE founder_settings SET id = 1")
    op.alter_column("founder_settings", "id", nullable=False)
    op.create_primary_key("pk_founder_settings", "founder_settings", ["id"])
    op.drop_column("founder_settings", "country_code")

    op.drop_index("ix_founders_country_code", table_name="founders")
    op.drop_constraint("uq_founders_country_code_number", "founders", type_="unique")
    op.execute(
        "UPDATE founders f SET number = s.rn FROM ("
        " SELECT driver_id, row_number() OVER (ORDER BY country_code, number) AS rn FROM founders"
        ") s WHERE s.driver_id = f.driver_id"
    )
    op.execute("UPDATE founder_settings SET next_number = COALESCE((SELECT max(number) FROM founders), 0) + 1")
    op.drop_column("founders", "country_code")
    op.create_unique_constraint("uq_founders_number", "founders", ["number"])
