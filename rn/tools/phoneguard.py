"""حارسُ اللمس على S21 — **كلُّ لمسةٍ تمرّ من هنا، ولا `adb shell input` خاماً أبداً**.

وقع ٢٤/١٢: سلسلةُ نقراتٍ خام بلا فحصٍ بينها؛ ظهر إشعارٌ منبثقٌ لتطبيقٍ آخر أعلى الشاشة لحظةَ نقرةٍ قرب الأعلى فأصابته النقرة،
ففُتح ذلك التطبيقُ وتبدّلت حالُه. فالقاعدة: قبل **كلِّ** لمسةٍ يُفحص في اللحظة نفسِها (١) أن الواجهةَ تطبيقُ التجربة، (٢) ألّا نافذةَ إشعارٍ
منبثقٍ ولا ستارةَ إشعاراتٍ ظاهرة؛ وبعدها يُفحص أن الواجهةَ ما زالت تطبيقَ التجربة — وإلا يُوقَف كلُّ شيء.
"""
import os
import re
import subprocess
import sys
import time

# رقمُ الهاتف من البيئة — لا يُكتب في مستودعٍ عامّ:  TAXO_PHONE_SERIAL=<الرقم من adb devices>
SERIAL = os.environ.get("TAXO_PHONE_SERIAL", "")
if not SERIAL:
    sys.exit("TAXO_PHONE_SERIAL غيرُ موجودٍ في البيئة")
# **وغلافُ تجربة الكابتن القديم** (`.test`، يحمّل شاشاتِه من خادم التجربة وحدَه) أُضيف بأمر المالك السابع ٢٦/١٢: إثباتُ عطب
# «الخروج من الاستقبال» على الشيفرة المنشورة نفسِها بحساب تجربة. **والتطبيقان الحقيقيّان `ly.tajora.driver` و`ly.tajora.rider` ليسا هنا ولا يُضافان.**
ALLOWED = ("ly.tajora.rider.rn", "ly.tajora.driver.rn", "ly.tajora.driver.test")
# نوافذُ تطفو فوق التطبيق وتأخذ اللمس: إشعارُ سامسونج المنبثق، وستارةُ الإشعارات (ومعها الإشعارُ المنبثق العاديّ)
OVERLAYS = ("EdgeLighting", "NotificationShade", "HeadsUp", "Bubbles")


def adb(*args: str, timeout: int = 40) -> str:
    out = subprocess.run(["adb", "-s", SERIAL, *args], capture_output=True, timeout=timeout)
    return out.stdout.decode("utf-8", "replace")


def state() -> tuple[str, list[str]]:
    """(النافذةُ التي لها التركيز، النوافذُ الطافيةُ الظاهرة الآن) — من قراءةٍ واحدة."""
    dump = adb("shell", "dumpsys", "window", "windows")
    focus = ""
    for line in dump.splitlines():
        if "mCurrentFocus" in line:
            focus = line.strip()
    if not focus:
        for line in adb("shell", "dumpsys", "window").splitlines():
            if "mCurrentFocus" in line:
                focus = line.strip()
    showing = []
    for block in re.split(r"\n\s*Window #\d+ ", dump):
        head = block.split("\n", 1)[0]
        if any(name in head for name in OVERLAYS) and "mHasSurface=true" in block:
            showing.append(head.strip()[:60])
    return focus, showing


def ours(focus: str) -> bool:
    return any(pkg + "/" in focus for pkg in ALLOWED)


def clear_to_touch(wait: float = 12.0) -> None:
    """يعود إن جاز اللمسُ الآن؛ وإلا ينتظر زوالَ الإشعار المنبثق، ثمّ يخرج بخطأ — ولا يلمس."""
    deadline = time.time() + wait
    while True:
        focus, showing = state()
        if not ours(focus) and "InputMethod" not in focus:
            print("✗ الواجهةُ ليست تطبيقَ التجربة — لا لمس:", focus[:120])
            sys.exit(3)
        if not showing:
            return
        if time.time() > deadline:
            print("✗ نافذةٌ طافيةٌ فوق التطبيق لم تزُل — لا لمس:", showing)
            sys.exit(4)
        time.sleep(1.0)


def still_ours(what: str) -> None:
    time.sleep(0.6)
    focus, _ = state()
    if not ours(focus) and "InputMethod" not in focus:
        print(f"✗✗ بعد {what}: الواجهةُ لم تعد تطبيقَ التجربة — قِف ولا تلمس شيئاً:", focus[:120])
        sys.exit(5)


def tap(x: int, y: int) -> None:
    clear_to_touch()
    adb("shell", "input", "tap", str(x), str(y))
    still_ours(f"النقر عند {x},{y}")


def double_tap(x: int, y: int) -> None:
    """**ضغطتان سريعتان على الموضع نفسِه** — إيماءةٌ واحدة (لتجربة «ضغط الزرّ مرّتين»)، لا سلسلةُ نقراتٍ على مواضعَ مختلفة: الفحصان قبلها
    وبعدها كأيِّ لمسة، والضغطتان في أمرٍ واحدٍ على الهاتف فلا يفصل بينهما إلا أجزاءٌ من الثانية."""
    clear_to_touch()
    adb("shell", f"input tap {x} {y} & input tap {x} {y}; wait")
    still_ours(f"الضغطتين عند {x},{y}")


def swipe(x1: int, y1: int, x2: int, y2: int, ms: int = 300) -> None:
    clear_to_touch()
    adb("shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))
    still_ours("السحب")


#: أزرارٌ يجوز إرسالُها — لا «الرئيسيّة» ولا «التطبيقات الأخيرة» ولا زرَّ الطاقة: تلك تُخرج من تطبيق التجربة
KEYS = {"back": "4", "enter": "66", "del": "67", "tab": "61", "esc": "111"}


def text(value: str) -> None:
    """كتابةٌ في الحقل الذي له التركيز — **حروفٌ لاتينيّةٌ وأرقامٌ وشرطةٌ ونقطةٌ وحدَها** (لا مسافةَ ولا رمزَ صدفة)، وبالفحصَين كالنقرة.
    **ولا كلمةَ مرورٍ تُكتب بها أبداً** — رموزُ تجربةٍ وأرقامٌ وهميّةٌ فقط."""
    if not re.fullmatch(r"[A-Za-z0-9.\-]{1,64}", value):
        sys.exit("✗ نصٌّ لا يُكتب بهذه الأداة (لاتينيٌّ وأرقامٌ وشرطةٌ ونقطةٌ وحدَها)")
    clear_to_touch()
    adb("shell", "input", "text", value)
    still_ours("الكتابة")


def dev_password() -> None:
    """كلمةُ **حسابات التطوير** في حقل كلمة المرور في لوحة القياس — لتجربة «الخروج ثم الدخول» (أمرُ المالك ٢٥/١٢ الثاني، البند ٢).

    **لا تمرّ في سطر أمرٍ ولا تُطبع**: تُقرأ هنا من `COMMANDS.md` (الكلمةُ المشتركةُ لحسابات خادم التجربة، وهي فيه أصلاً) وتُكتب في الهاتف مباشرة.
    **ولا تُكتب إلا في موضعٍ واحد**: الحقلُ `foundation-password` (مخفيُّ الحروف) وله التركيزُ، في تطبيق التجربة الذي يخاطب خادمَ التجربة وحدَه —
    فلا تقع في حقلٍ ظاهرٍ ولا في تطبيقٍ آخر. وكلمةُ حسابٍ حقيقيٍّ لا تُكتب بهذه الأداة ولا بغيرها."""
    from pathlib import Path

    found = re.search(r"shared password `([^`]+)`", (Path(__file__).resolve().parents[2] / "COMMANDS.md").read_text(encoding="utf-8"))
    if not found:
        sys.exit("✗ لم تُقرأ كلمةُ التطوير من COMMANDS.md")
    clear_to_touch()
    raw = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    focused = [tag for tag in re.findall(r"<node [^>]*>", raw) if 'focused="true"' in tag]
    if len(focused) != 1 or 'resource-id="foundation-password"' not in focused[0] or 'password="true"' not in focused[0]:
        sys.exit("✗ الحقلُ الذي له التركيز ليس حقلَ كلمة المرور في لوحة القياس — لا كتابة")
    if not any(f'package="{pkg}"' in focused[0] for pkg in ALLOWED):
        sys.exit("✗ الحقلُ ليس في تطبيق التجربة — لا كتابة")
    quoted = "'" + found.group(1).replace("'", "'\\''") + "'"
    adb("shell", f"input text {quoted}")
    still_ours("كتابة كلمة التطوير")


def key(name: str) -> None:
    if name not in KEYS:
        sys.exit(f"✗ زرٌّ غيرُ مأذون: {name} — المأذون: {', '.join(KEYS)}")
    clear_to_touch()
    adb("shell", "input", "keyevent", KEYS[name])
    still_ours(f"الزرّ {name}")


def nodes() -> list[dict]:
    """عناصرُ الشاشة الظاهرة — **تُقرأ إلى المخرج مباشرةً، لا ملفَّ يُكتب على الهاتف**. ولا تُقرأ إلا وتطبيقُ التجربة في الواجهة."""
    focus, _ = state()
    if not ours(focus) and "InputMethod" not in focus:
        print("✗ الواجهةُ ليست تطبيقَ التجربة — لا قراءة:", focus[:120])
        sys.exit(3)
    raw = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    found = []
    for tag in re.findall(r"<node [^>]*>", raw):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', tag))
        if attrs.get("package") not in ALLOWED:
            continue
        box = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", attrs.get("bounds", ""))
        if not box:
            continue
        x1, y1, x2, y2 = (int(v) for v in box.groups())
        found.append({
            "id": attrs.get("resource-id", ""), "text": attrs.get("text", ""), "desc": attrs.get("content-desc", ""),
            "x": (x1 + x2) // 2, "y": (y1 + y2) // 2, "box": (x1, y1, x2, y2), "enabled": attrs.get("enabled") == "true",
        })
    return found


def tap_id(test_id: str) -> None:
    """نقرةٌ على العنصر الذي معرّفُه `testID` — موضعُه يُقرأ لحظتَها، فلا إحداثيّاتٌ محفوظةٌ تخطئ بعد تمرير."""
    hits = [node for node in nodes() if node["id"] == test_id or node["id"].endswith("/" + test_id)]
    if not hits:
        print(f"✗ لا عنصرَ ظاهراً بالمعرّف {test_id}")
        sys.exit(6)
    tap(hits[0]["x"], hits[0]["y"])


if __name__ == "__main__":
    # python phoneguard.py tap X Y | tapid ID | doubleid ID | swipe X1 Y1 X2 Y2 [ms] | text STR | key back|enter|del|tab|esc | ui [كلمة] | check
    verb = sys.argv[1] if len(sys.argv) > 1 else "check"
    if verb == "tap":
        tap(int(sys.argv[2]), int(sys.argv[3]))
        print("✓ نقرة")
    elif verb == "tapid":
        tap_id(sys.argv[2])
        print("✓ نقرة على", sys.argv[2])
    elif verb == "doubleid":
        hits = [node for node in nodes() if node["id"] == sys.argv[2] or node["id"].endswith("/" + sys.argv[2])]
        if not hits:
            print(f"✗ لا عنصرَ ظاهراً بالمعرّف {sys.argv[2]}")
            sys.exit(6)
        double_tap(hits[0]["x"], hits[0]["y"])
        print("✓ ضغطتان على", sys.argv[2])
    elif verb == "text":
        text(sys.argv[2])
        print("✓ كُتب")
    elif verb == "devpass":
        dev_password()
        print("✓ كُتبت كلمةُ التطوير في حقلها (لم تُطبع)")
    elif verb == "key":
        key(sys.argv[2])
        print("✓ زرّ", sys.argv[2])
    elif verb == "ui":
        want = sys.argv[2] if len(sys.argv) > 2 else ""
        for node in nodes():
            label = node["text"] or node["desc"]
            if not (node["id"] or label):
                continue
            if want and want not in node["id"] and want not in label:
                continue
            print(f'{node["id"] or "-"} | {label[:70]} | {node["x"]},{node["y"]}' + ("" if node["enabled"] else " | معطَّل"))
    elif verb == "swipe":
        swipe(*(int(v) for v in sys.argv[2:6]), *( [int(sys.argv[6])] if len(sys.argv) > 6 else [] ))
        print("✓ سحب")
    else:
        focus, showing = state()
        print("الواجهة:", focus[:120])
        print("طافٍ فوقها:", showing or "لا شيء")
        print("يجوز اللمس:", (ours(focus) or "InputMethod" in focus) and not showing)
