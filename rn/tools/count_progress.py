"""عدّادُ الشاشات من جدول الـ105 في `docs/rn/PROGRESS.md` — لكلِّ تطبيق: مبنيّة / مجرَّبة على الهاتف / لم تُبنَ / من كم.

أمرُ المالك ٢٥/١٢ الثاني (البند ٨): «في كلِّ تقرير اكتب عدّاداً لكلِّ تطبيق». **يُحسب من الجدول نفسِه ولا يُكتب بيد** — رقمٌ يُكتب في نثرٍ يبلى.

    python3 rn/tools/count_progress.py docs/rn/PROGRESS.md

«مجرَّبة» = الحالُ تبدأ بها (ومعها رقمُ البناء)؛ «مجرَّبة جزئيّاً» تُعدّ وحدَها؛ وما لا يُصنَّف يُطبع بسطره ليُصحَّح الجدول.
"""
import re
import sys
from pathlib import Path

text = Path(sys.argv[1] if len(sys.argv) > 1 else "docs/rn/PROGRESS.md").read_text(encoding="utf-8")
table = text[text.index("## الشاشاتُ الـ105"):text.index("## سجلُّ الدفعات")]
section = ""
counts: dict[str, dict[str, int]] = {}
odd: list[tuple[str, str]] = []
for line in table.splitlines():
    if line.startswith("### "):
        section = line[4:].strip()
        continue
    if not line.startswith("| ") or line.startswith("|---"):
        continue
    cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
    if len(cells) < 2 or cells[0] in ("الشاشة", "التطبيق"):
        continue
    if "الراكب" in section and "الكابتن" not in section:
        app = "الراكب"
    elif "الكابتن" in section and "الراكب" not in section:
        app = "الكابتن"
    else:
        # القسم «أ» فيه التطبيقان: العمودُ الأوّل يسمّي التطبيق
        app = cells[0]
    state = cells[-1]
    head = state[:60]
    if "مجرَّبة جزئيّاً" in head:
        kind = "جزئيّاً"
    elif "مجرَّبة" in head:
        kind = "مجرَّبة"
    elif head.lstrip("*").startswith("لم تُبنَ"):
        kind = "لم تُبنَ"
    elif any(word in head for word in ("مبنيّة", "تُراجَع", "يعمل", "داخل")):
        kind = "مبنيّة"
    else:
        kind = "؟"
        odd.append((cells[0], head))
    counts.setdefault(app, {}).setdefault(kind, 0)
    counts[app][kind] += 1

for app, c in counts.items():
    total = sum(c.values())
    tested = c.get("مجرَّبة", 0) + c.get("جزئيّاً", 0)
    print(f"{app}: مبنيّة {total - c.get('لم تُبنَ', 0)} · مجرَّبة على الهاتف {tested} (منها جزئيّاً {c.get('جزئيّاً', 0)}) · لم تُبنَ {c.get('لم تُبنَ', 0)} · من {total}")
for name, head in odd:
    print("؟ لم يُصنَّف:", name, "—", head)
