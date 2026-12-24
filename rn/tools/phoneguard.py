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
ALLOWED = ("ly.tajora.rider.rn", "ly.tajora.driver.rn")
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


def swipe(x1: int, y1: int, x2: int, y2: int, ms: int = 300) -> None:
    clear_to_touch()
    adb("shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))
    still_ours("السحب")


if __name__ == "__main__":
    # python phoneguard.py tap X Y | swipe X1 Y1 X2 Y2 [ms] | check
    verb = sys.argv[1] if len(sys.argv) > 1 else "check"
    if verb == "tap":
        tap(int(sys.argv[2]), int(sys.argv[3]))
        print("✓ نقرة")
    elif verb == "swipe":
        swipe(*(int(v) for v in sys.argv[2:6]), *( [int(sys.argv[6])] if len(sys.argv) > 6 else [] ))
        print("✓ سحب")
    else:
        focus, showing = state()
        print("الواجهة:", focus[:120])
        print("طافٍ فوقها:", showing or "لا شيء")
        print("يجوز اللمس:", (ours(focus) or "InputMethod" in focus) and not showing)
