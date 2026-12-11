"""صورُ صفحة المتجر في الشتاء ثمّ الرجوع — أمرُ المالك ٢٠٢٦-١٢-١١ (أيقوناتُ الشتاء v19 معتمدة، «حدِّث أيقونةَ المتجر ورسومَ البطاقة»).

python3 design/winter-icons-2026/play_winter.py read               — قراءةٌ وحدَها: بصمةُ الأيقونة والرسمِ المميّز في كلِّ لغة (تعديلٌ يُفتح ثمّ يُحذف)
python3 design/winter-icons-2026/play_winter.py apply [--commit]   — الشتاء: أيقونةُ 512 الشتويّة + الرسمُ المميّزُ الشتويّ
python3 design/winter-icons-2026/play_winter.py revert [--commit]  — الرجوع بعد الشتاء: الصورُ التي كانت قبلها حرفاً (play-before/)

بلا `--commit` يُبنى التعديلُ ويُقرأ ثمّ يُحذف (تجربةٌ جافّة). يُشغَّل من جذر المستودع (يستورد scripts/play_api.py)، ولا يُطبع الرمز.
**الأيقونةُ حيث كانت وحدَها** (البطاقةُ العربيّة — اللغةُ التلقائيّة)، **والمميّزةُ للّغات الثلاث**: en-US بالعربيّة كما كانت (التطبيقان
بالعربيّة والفرنسيّة وحدَهما)، وfr-FR بالفرنسيّة. ولا يُمسّ نصٌّ ولا صورةُ هاتفٍ ولا مسار.
"""
import hashlib
import json
import pathlib
import sys
import urllib.error
import urllib.request

sys.path.insert(0, "scripts")
import play_api as pa  # noqa: E402

HERE = pathlib.Path(__file__).resolve().parent
UP = "https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications"
APPS = {"ly.tajora.rider": ("rider", "rider"), "ly.tajora.driver": ("driver", "captain")}
LANGS = {"ar": "ar", "en-US": "ar", "fr-FR": "fr"}
KINDS = ("icon", "featureGraphic")


def files(mode: str, pkg: str) -> dict:
    """{(اللغة، النوع): الملفّ} — ما يُرفع لكلِّ لغةٍ في هذا الوضع"""
    app, icon = APPS[pkg]
    out = {}
    for lang, short in LANGS.items():
        if mode == "apply":
            out[(lang, "featureGraphic")] = HERE / "play" / f"{app}-{short}-feature-1024x500.png"
            if lang == "ar":
                out[(lang, "icon")] = HERE / "play" / f"{icon}-icon-512.png"
        else:
            src = "ar" if lang == "en-US" else lang
            out[(lang, "featureGraphic")] = HERE / "play-before" / pkg / src / "featureGraphic-0.jpg"
            if lang == "ar":
                out[(lang, "icon")] = HERE / "play-before" / pkg / "ar" / "icon-0.png"
    return out


def state(token: str, pkg: str, eid: str) -> dict:
    out = {}
    for lst in pa.call(token, "GET", f"{pkg}/edits/{eid}/listings").get("listings", []):
        lang = lst["language"]
        out[lang] = {k: [i.get("sha256", "")[:12] for i in pa.call(token, "GET", f"{pkg}/edits/{eid}/listings/{lang}/{k}").get("images", [])]
                     for k in KINDS}
    return out


def upload(token: str, pkg: str, eid: str, lang: str, kind: str, path: pathlib.Path) -> str:
    data = path.read_bytes()
    # ما نزّلناه من Play قد يكون JPEG باسم ‎.png — النوعُ من البايتات لا من الاسم
    ctype = "image/jpeg" if data[:3] == b"\xff\xd8\xff" else "image/png"
    req = urllib.request.Request(f"{UP}/{pkg}/edits/{eid}/listings/{lang}/{kind}?uploadType=media", method="POST",
                                 data=data, headers={"Authorization": f"Bearer {token}", "Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r).get("image", {}).get("sha256", "?")[:12]
    except urllib.error.HTTPError as e:
        raise SystemExit(f"✗ رفع {pkg} {lang} {kind} {path.name} — {e.code} {(e.read() or b'')[:300].decode(errors='replace')}")


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode not in ("read", "apply", "revert"):
        raise SystemExit(__doc__)
    commit = "--commit" in sys.argv
    token = pa.access_token()
    for pkg in APPS:
        want = files(mode, pkg) if mode != "read" else {}
        missing = [str(p) for p in want.values() if not p.is_file()]
        if missing:
            raise SystemExit(f"✗ ملفّاتٌ ناقصة: {missing}")
        edit = pa.call(token, "POST", f"{pkg}/edits")
        if "_error" in edit:
            raise SystemExit(f"✗ فتحُ التعديل {pkg} — {edit['_error']}")
        eid, committed = edit["id"], False
        try:
            print(pkg, "قبل:", json.dumps(state(token, pkg, eid), ensure_ascii=False))
            if mode == "read":
                continue
            for (lang, kind), path in want.items():
                r = pa.call(token, "DELETE", f"{pkg}/edits/{eid}/listings/{lang}/{kind}")
                if "_error" in r:
                    raise SystemExit(f"✗ حذفُ القديمة {pkg} {lang} {kind} — {r['_error']}")
                got = upload(token, pkg, eid, lang, kind, path)
                local = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
                print(f"  ✓ {lang} {kind}: {path.relative_to(HERE)} (sha {local}) ⇐ Play {got}")
            print(pkg, "بعد:", json.dumps(state(token, pkg, eid), ensure_ascii=False))
            if commit:
                done = pa.call(token, "POST", f"{pkg}/edits/{eid}:commit")
                if "_error" in done:
                    raise SystemExit(f"✗ commit {pkg} — {done['_error']}")
                committed = True
                print(f"✓ commit — {pkg}")
        finally:
            if not committed:
                pa.call(token, "DELETE", f"{pkg}/edits/{eid}")
                print("  التعديلُ حُذف بلا commit")


main()
