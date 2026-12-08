"""**قيمةُ تعدادٍ تُضاف ثمّ تُستعمل في المعاملة نفسِها** — تمرّ في CI وتسقط على الإنتاج.

**والعلّةُ مقيسة** (رفعُ ٢٠٢٦-١٢-٠٨، الترحيلة 0213): `ALTER TYPE … ADD VALUE 'x'` ثمّ قيدٌ يذكر `'x'` بلا `COMMIT` بينهما.
Postgres يقبله **حين يُنشأ النوعُ في المعاملة نفسِها** — وهذا ما يفعله CI إذ يبني القاعدةَ من الصفر — **ويرفضه على نوعٍ قائم**
(`unsafe use of new value`)، وهو حالُ الإنتاج دائماً. **فلا اختبارَ يرحّل يمسكه**، ويُمسك هنا بالنصّ.

**ما يفحصه**: في `upgrade()` كلِّ ترحيلة، كلُّ قيمةٍ تُضاف بـ`ADD VALUE` ثمّ تُذكر بعد ذلك **يسبق ذكرَها `COMMIT` أو `autocommit_block`**.
**وما لا يفحصه**: قيمةٌ تُستعمل عبر متغيّرٍ لا يحمل نصَّها — ويقول ذلك.
"""

from __future__ import annotations

import pathlib
import re

VERSIONS = pathlib.Path(__file__).resolve().parents[1] / "alembic" / "versions"
ADD = re.compile(r"ADD VALUE(?: IF NOT EXISTS)? '([a-z0-9_]+)'")
BARRIER = re.compile(r"op\.execute\(\s*[\"']COMMIT[\"']\s*\)|autocommit_block")


def _upgrade_body(text: str) -> str:
    start = text.find("def upgrade(")
    if start < 0:
        return ""
    end = text.find("\ndef ", start + 1)
    return text[start : end if end > 0 else len(text)]


def _offenders(body: str) -> list[str]:
    found = []
    for match in ADD.finditer(body):
        value = match.group(1)
        rest = body[match.end() :]
        # **ومقارنةٌ نصّيّة (`::text = 'x'`) لا تمسّ التعداد** — نمطُ 0009 الذي مرّ على الإنتاج سنين؛ وحارسٌ يصيح على السليم يُطفأ
        later = [m.start() for m in re.finditer(rf"[\"']{value}[\"']", rest) if "::text" not in rest[max(0, m.start() - 12) : m.start()]]
        if not later:
            continue
        barrier = BARRIER.search(rest)
        if barrier is None or barrier.start() > later[0]:
            found.append(value)
    return found


def test_the_probe_sees_the_defect_it_was_built_for() -> None:
    """**إثباتُ البصر**: الشكلُ الذي أسقط الرفعَ يُمسك، ونمطُ 0190 يمرّ."""
    broken = "def upgrade():\n    op.execute(\"ALTER TYPE t ADD VALUE IF NOT EXISTS 'x'\")\n    _rebuild(('a', 'x'))\n"
    fixed = broken.replace("    _rebuild", "    op.execute(\"COMMIT\")\n    _rebuild")
    as_text = "def upgrade():\n    op.execute(\"ALTER TYPE t ADD VALUE IF NOT EXISTS 'x'\")\n    check(\"(k::text = 'x')\")\n"
    assert _offenders(broken) == ["x"]
    assert _offenders(fixed) == []
    assert _offenders(as_text) == []


def test_no_new_enum_value_is_used_before_it_is_committed() -> None:
    files = sorted(VERSIONS.glob("[0-9][0-9][0-9][0-9]_*.py"))
    assert len(files) > 200, "المسحُ أعمى"
    bad = {path.name: names for path in files if (names := _offenders(_upgrade_body(path.read_text(encoding="utf-8"))))}
    assert bad == {}, f"قيمةُ تعدادٍ تُستعمل قبل أن تُلتزم — تمرّ في CI وتسقط على الإنتاج: {bad}"
