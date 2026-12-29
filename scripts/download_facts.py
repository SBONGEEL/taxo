#!/usr/bin/env python3
"""**حقائقُ صفحة التحميل مخبوزةً في الخادم** (أمرُ المالك ٢٠٢٦-١٢-٢٢، البند ٢) — `python3 scripts/download_facts.py [landing/downloads]`.

**العلّةُ مقيسة**: `/download` تملأ الإصدارَ والبصمةَ بـJavaScript من `manifest.json`، **فمَن يقرأ نصَّ الصفحة بلا تشغيل** — معاينةُ
الروابط في واتساب وفيسبوك، وأدواتُ الجلب — يرى «—» في كلِّ خانة، **ونصَّ «لم يُنشر ملفُّ هذا التطبيق بعد» المخفيَّ** كأنه الحال.

**فالخادمُ يكتب القيمَ نفسَها نصّاً**: ملفٌّ صغيرٌ لكلِّ خانةٍ في `downloads/facts/<التطبيق>.<الخانة>.txt` و`summary.txt` لوصف المعاينة،
**يُدرجها نجينكس في الصفحة وقتَ الخدمة** (`ssi on` في `location = /download`، `landing/nginx.conf`). **والمصدرُ واحد**: البيانُ الذي
يكتبه `tools/apk-manifest.mjs` — **ولا رقمَ يُكتب بيد**. وما لم يُقرأ يُكتب «—» كما في الصفحة، **ورقمٌ مخترعٌ أسوأُ من شَرطة**.

**ويُكتب كلُّ ملفٍّ في كلِّ تشغيل** (لا يُحذف شيء): بيانٌ بلا تطبيقٍ يكتب «—» فوق قيمته القديمة، فلا تبقى قيمةٌ بائتة.
**ويُشغَّل** بعد كلِّ سحبِ حزم (`scripts/pull-release.sh`) وفي كلِّ رفع (`scripts/deploy.sh`، البوّابة ٤).
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

APPS = ("rider", "driver")
#: **ما يُنزَّل ملفُّه من الصفحة** — والراكبُ من Google Play وحدَه (أمرُ المالك ٢٠٢٦-١٢-٢٨)، فلا رقمَ حزمةٍ له في المعاينة: رقمُ المتجر غيرُه
FILES = ("driver",)
FIELDS = ("version_name", "version_code", "built_at", "size", "sha256")
DASH = "—"
NAMES = {"rider": "الراكب", "driver": "الكبتن"}
MONTHS = ("يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر")

SHA = re.compile(r"^[0-9a-f]{64}$")
CODE = re.compile(r"^[1-9][0-9]{0,9}$")
VERSION = re.compile(r"^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$")


def day(iso: object) -> str | None:
    """**كما تكتبه الصفحة** (`ar-u-nu-latn`، شهرٌ باسمه): «21 ديسمبر 2026»."""
    try:
        moment = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return None
    return f"{moment.day} {MONTHS[moment.month - 1]} {moment.year}"


def facts(app: dict | None) -> dict[str, str]:
    """**قيمُ خانات بطاقةٍ — ما يشبه ما يكتبه `apk-manifest.mjs` وحدَه**؛ وغيرُه «—»."""
    app = app if isinstance(app, dict) else {}
    name = str(app.get("version_name") or "")
    # **الرمزُ نصٌّ أو رقم**: بيانُ Play (`play_api.py`) يكتبه `"2010"` نصّاً و`apk-manifest.mjs` رقماً — وقبولُ الرقم وحدَه أبقى الخانةَ «—» في الرفع ٩٣
    code = str(app.get("version_code") or "")
    size = app.get("size_bytes")
    sha = str(app.get("sha256") or "")
    values = {
        "version_name": name if VERSION.match(name) else None,
        "version_code": code if CODE.match(code) else None,
        "built_at": day(app.get("built_at")) if app.get("built_at") else None,
        "size": f"{size / 1048576:.1f} م.ب" if isinstance(size, int) and not isinstance(size, bool) and size > 0 else None,
        "sha256": sha if SHA.match(sha) else None,
    }
    return {field: values[field] or DASH for field in FIELDS}


def summary(apps: dict[str, dict]) -> str:
    """**سطرُ معاينة الرابط** — الإصدارُ ورمزُه لكلِّ تطبيقٍ منشور، وتاريخُ البناء."""
    parts = []
    built = None
    for key in FILES:
        values = facts(apps.get(key))
        if values["version_name"] == DASH:
            continue
        code = f" ({values['version_code']})" if values["version_code"] != DASH else ""
        parts.append(f"{NAMES[key]} {values['version_name']}{code}")
        built = built or (values["built_at"] if values["built_at"] != DASH else None)
    if not parts:
        return ""
    line = " — الإصدار: " + " · ".join(parts)
    return line + (f"، بتاريخ {built}" if built else "")


def write(path: Path, text: str) -> None:
    """**كتابةٌ ذرّيّة**: ملفٌّ جزئيٌّ ثمّ استبدال — فلا تقرأ الصفحةُ نصفَ قيمة."""
    part = path.with_name(path.name + ".part")
    part.write_text(html.escape(text, quote=True), encoding="utf-8")
    os.replace(part, path)


def main(dest: str) -> int:
    root = Path(dest)
    out = root / "facts"
    out.mkdir(parents=True, exist_ok=True)
    manifest_file = root / "manifest.json"
    try:
        manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else {}
    except (OSError, ValueError):
        manifest = {}
    rows = manifest.get("apps") if isinstance(manifest, dict) else None
    apps = {row.get("key"): row for row in rows if isinstance(row, dict)} if isinstance(rows, list) else {}
    for key in APPS:
        for field, value in facts(apps.get(key)).items():
            write(out / f"{key}.{field}.txt", value)
    line = summary(apps)
    write(out / "summary.txt", line)
    print(f"facts: {len(APPS) * len(FIELDS) + 1} ملفّاً في {out}{line or ' — لا تطبيقَ منشور'}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "landing/downloads"))
