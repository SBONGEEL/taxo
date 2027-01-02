"""**لا ميزةَ توقف أحداً بسبب نسخةٍ قديمةٍ بلا بديل** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦) — يُقرأ من الشيفرة نفسِها فيُسقط النشرَ قبل أن يقع.

* رقمُ نسخةٍ في خدمةٍ خارج `core/app_features.py` ⇐ سقوط: من كتبه لم يقل ما يحدث لمن هو دونه.
* ميزةٌ بلا بديلٍ أو بلا اختبارٍ يثبته ⇐ سقوط.
* رسالةٌ تقول لأحدٍ إن تطبيقَه قديمٌ ولا مخرجَ مكتوبٌ لها ⇐ سقوط — في الخلفيّة واللوحة.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

from app.core import app_features, exceptions

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
TESTS = ROOT / "tests"
PANEL = ROOT.parent / "admin-panel" / "src"

#: حدودُ اللوحة والإصدارات لا ميزات — ولكلٍّ سببُه
POLICY = {
    "services/update_force.py": "الحدُّ الإجباريُّ نفسُه — ولا يُقبل فوق نسخةٍ في المتجر",
    "services/releases.py": "غلافُ المفتاح القديم وأرقامُ الإصدارات",
}
#: «قديم» عن شيءٍ غير التطبيق، أو رسالةٌ فيها زرُّها
OLD_APP = re.compile(r"(تطبيق|نسخ)\S*[^\"'`]{0,40}قديم|حدّث\s+(التطبيق|TAXO)")


def _numbers(path: Path) -> list[tuple[int, str]]:
    found = []
    tree = ast.parse(path.read_text(encoding="utf-8"))
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            names = [t.id for t in node.targets if isinstance(t, ast.Name)]
            value = node.value
            if any(re.search(r"(^|_)(BUILD|BUNDLE|VERSION_CODE)$", name) for name in names) and isinstance(value, ast.Constant) and isinstance(value.value, int):
                found.append((node.lineno, f"{names[0]} = {value.value}"))
        if isinstance(node, ast.Compare):
            sides = [node.left, *node.comparators]
            text = " ".join(ast.unparse(side) for side in sides)
            if re.search(r"\b(build|bundle|code)\b", text, re.I) and any(isinstance(s, ast.Constant) and isinstance(s.value, int) and s.value >= 1500 for s in sides):
                found.append((node.lineno, text))
    return found


def test_a_build_number_lives_in_one_house() -> None:
    stray = [
        f"{path.relative_to(APP)}:{line} {text}"
        for path in sorted(APP.rglob("*.py"))
        if str(path.relative_to(APP)).replace("\\", "/") not in POLICY and path.name != "app_features.py"
        for line, text in _numbers(path)
    ]
    assert not stray, "رقمُ نسخةٍ خارج app/core/app_features.py — اكتبه هناك ومعه بديلُ من هو دونه:\n" + "\n".join(stray)


def test_the_scanner_sees_a_planted_gate(tmp_path: Path) -> None:
    planted = tmp_path / "x.py"
    planted.write_text("NEW_BUILD = 2450\ndef f(build):\n    return build >= 2450\n", encoding="utf-8")
    assert len(_numbers(planted)) == 2


def test_every_feature_says_what_happens_to_an_older_app_and_proves_it() -> None:
    for name, feature in app_features.FEATURES.items():
        assert feature.app in ("rider", "captain") and feature.since > 0, name
        assert len(feature.fallback) > 15, f"{name}: بلا بديل"
        file, _, test = feature.proof.partition("::")
        text = (TESTS / file).read_text(encoding="utf-8")
        assert re.search(rf"^(async )?def {re.escape(test)}\(", text, re.M), f"{name}: اختبارُ البديل غير موجود — {feature.proof}"


def test_every_old_app_message_has_a_way_out() -> None:
    codes = {
        kind.code
        for kind in vars(exceptions).values()
        if isinstance(kind, type) and issubclass(kind, exceptions.AppError) and OLD_APP.search(kind.message or "")
    }
    assert codes <= set(app_features.STOPS), f"رسالةُ «حدّث» بلا مخرجٍ مكتوب: {codes - set(app_features.STOPS)}"
    for code, way in app_features.STOPS.items():
        assert len(way) > 15, code


def test_no_service_tells_anyone_their_app_is_old_without_a_way() -> None:
    """**العبارةُ التي رآها المالك** كانت ثابتاً في خدمةٍ لا خطأً مسجَّلاً — فتُقرأ الخدماتُ والأبوابُ كلُّها."""
    bad = []
    for folder in ("services", "routers"):
        for path in sorted((APP / folder).rglob("*.py")):
            if path.name in ("update_force.py", "releases.py"):
                continue  # نصوصُ صفحة التحديث نفسِها، وزرُّها فيها
            tree = ast.parse(path.read_text(encoding="utf-8"))
            docs = {id(n.body[0].value) for n in ast.walk(tree) if isinstance(n, ast.Module | ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef) and n.body and isinstance(n.body[0], ast.Expr)}
            for node in ast.walk(tree):
                if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docs and OLD_APP.search(node.value):
                    if "حدّث" not in node.value:
                        bad.append(f"{path.relative_to(APP)}:{node.lineno} {node.value[:70]}")
    assert not bad, "رسالةٌ تقول «قديم» ولا تقول ما يُفعل:\n" + "\n".join(bad)


def test_the_panel_never_says_cannot_alone() -> None:
    bad = []
    for path in sorted(PANEL.rglob("*.tsx")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if re.search(r"تطبيق[^\"'`]{0,30}قديم[^\"'`]{0,30}(لا يستطيع|لا يمكن)", line):
                bad.append(f"{path.name}:{number}")
    assert not bad, bad
