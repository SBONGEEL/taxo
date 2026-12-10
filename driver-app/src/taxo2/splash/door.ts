/** **بابُ الافتتاحيّة** (لوحةُ v53، `d4Door` في مولّدها): حين تدخل القطرةُ الـX وينضغط، **يتّسع الـX باباً**:
 *
 * - **إلى الرئيسيّة**: يتّسع في مكانه فيكشف ما تحته (الرئيسيّةُ مرسومةٌ تحت الافتتاحيّة منذ الإقلاع).
 * - **إلى W1**: يكبر الـX-البابُ وينتقل حتى يطابق الـX العملاق في W1 (`door[1]`) ثمّ يتّسع فيكشف بقيّتها (`door[2]`)، **والعلامةُ
 *   تنتقل إلى مكان علامة W1 وبحجمها** ثمّ تسلّمها (تختفي لحظةَ تظهر تلك).
 * - **«تقليلُ الحركة»**: تذوب الافتتاحيّةُ كلُّها (٣٢٠ م.ث) — بلا بابٍ ولا انتقال.
 *
 * **والزمنُ من اللوحة نفسِها**: `door` = [بدءُ الباب، مطابقةُ X W1، الاكتمال] بالمللي ثانية من أوّل رسم، والتسهيلان كما هناك
 * (`E.door` و`E.move`). الرسمُ بـ`clip-path: path(evenodd)` (ثقبٌ على هيئة X في الافتتاحيّة) يُحدَّث كلَّ إطار — بلا مكتبة.
 */

interface SplashInfo {
  start: number;
  variant: "full" | "short";
  reduced: boolean;
  build: string;
  door: [number, number, number];
  xc: [number, number];
  s: number;
}

/** هندسةُ W1 على الشاشة: مركزُ الـX العملاق ونصفُ طول ذراعه ونصفُ عرضها، ومركزُ علامته وبكسلاتُها لكلِّ وحدة. */
export interface SplashWelcomeTarget {
  hero: { cx: number; cy: number; a: number; w: number };
  logo: { cx: number; cy: number; k: number };
}

/** ما وضعه سطرُ `index.html` (`plugin.ts`) — `null` حين لا افتتاحيّة (أُزيلت، أو صفحةٌ بلا إقلاع). */
export function splashInfo(): SplashInfo | null {
  const info = (window as unknown as { __taxoSplash?: SplashInfo }).__taxoSplash;
  return info && document.getElementById("boot") ? info : null;
}

/** كم بقي حتى يجوز الباب (م.ث) — صفرٌ إن مضى أو لا افتتاحيّة. */
export function splashWaitMs(): number {
  const info = splashInfo();
  return info ? Math.max(0, info.start + info.door[0] - performance.now()) : 0;
}

/** **لمسةُ «للتخطّي»** (`plugin.ts`) — تقدّم موعدَ الباب إلى الآن، فيُعاد حسابُ الانتظار. يعيد إلغاءَ الاستماع. */
export function onSplashSkip(listener: () => void): () => void {
  window.addEventListener("taxo-splash-skip", listener);
  return () => window.removeEventListener("taxo-splash-skip", listener);
}

/** مدّتا الباب من بدئه: إلى مطابقة X W1، وإلى الاكتمال — يرتّب بهما W1 دخولَ نصّه وأزراره. */
export function splashDoorSpan(): { d1: number; d: number } {
  const info = splashInfo();
  if (!info) return { d1: 0, d: 0 };
  if (info.reduced) return { d1: 0, d: 320 };
  return { d1: info.door[1] - info.door[0], d: info.door[2] - info.door[0] };
}

/** **الكاملةُ رُئيت** — تُحفظ لحظةَ الباب، فمن أغلق التطبيقَ قبله يراها كاملةً ثانيةً. */
function markSeen(info: SplashInfo): void {
  try {
    localStorage.setItem("taxo.splash.build", info.build);
  } catch {
    /* تخزينٌ محجوب: تُعاد الكاملةُ في الفتحة التالية — لا عطب */
  }
}

/** منحنى بيزييه المكعّب كما في CSS — بالتنصيف. */
function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const B = (a: number, b: number, t: number) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (B(x1, x2, m) < x) lo = m;
      else hi = m;
    }
    return B(y1, y2, (lo + hi) / 2);
  };
}
const EZ_DOOR = bezier(0.7, 0, 0.3, 1);
const EZ_MOVE = bezier(0.65, 0, 0.35, 1);

/** الـX مضلَّعاً (ذراعان بزاويتَي ±٥٠°) — `xPolyAt` في المولّد حرفاً، مساراً لا مضلَّعاً ليُثقب. */
function xPath(cx: number, cy: number, a: number, w: number): string {
  const angs = [-50, 50, 130, 230].map((d) => (d * Math.PI) / 180);
  const P: Array<[number, number]> = [];
  for (let i = 0; i < 4; i++) {
    const f = angs[i];
    const g = angs[(i + 1) % 4];
    const d = [Math.cos(f), Math.sin(f)];
    const n = [-Math.sin(f), Math.cos(f)];
    P.push([cx + a * d[0] - w * n[0], cy + a * d[1] - w * n[1]], [cx + a * d[0] + w * n[0], cy + a * d[1] + w * n[1]]);
    const bis = [d[0] + Math.cos(g), d[1] + Math.sin(g)];
    const bl = Math.hypot(bis[0], bis[1]);
    const half = Math.abs(((g - f + 2 * Math.PI) % (2 * Math.PI)) / 2);
    const rr = w / Math.sin(half);
    P.push([cx + (rr * bis[0]) / bl, cy + (rr * bis[1]) / bl]);
  }
  return "M" + P.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L") + "Z";
}

/** يُزيل الافتتاحيّة — تُحذف العقدةُ لا تُخفى (عقدةٌ `fixed` باقيةٌ فوق كلِّ شيءٍ تبتلع اللمس). */
export function removeSplash(): void {
  document.getElementById("boot")?.remove();
}

/** **يفتح الباب** — إلى W1 (`target`) أو إلى ما تحته (`null`)، ثمّ يُزيل الافتتاحيّةَ ويستدعي `done`. يعيد ما يُلغيه (ويُزيلها). */
export function openSplashDoor(target: SplashWelcomeTarget | null, done: () => void): () => void {
  const info = splashInfo();
  const boot = document.getElementById("boot");
  if (!info || !boot) {
    done();
    return () => undefined;
  }
  markSeen(info);
  boot.style.pointerEvents = "none";
  let raf = 0;
  let timer = 0;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    window.cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    removeSplash();
    done();
  };
  if (info.reduced) {
    boot.style.transition = "opacity 320ms cubic-bezier(.4,0,.2,1)";
    boot.style.opacity = "0";
    timer = window.setTimeout(finish, 320);
    return () => {
      window.clearTimeout(timer);
      removeSplash();
    };
  }
  const W = window.innerWidth;
  const H = window.innerHeight;
  const s = info.s;
  // مركزُ الـX على الشاشة: المسرحُ ٣٩٠×٨٤٤ في وسطها بمقياس `s`
  const xc = { x: W / 2 + (info.xc[0] - 195) * s, y: H / 2 + (info.xc[1] - 422) * s };
  const D1 = info.door[1] - info.door[0];
  const D = info.door[2] - info.door[0];
  const frame = `M0 0H${W}V${H}H0Z`;
  const under = target ? (boot.querySelector(".sp-under") as HTMLElement | null) : boot;
  const mark = boot.querySelector(".sp-mkw") as HTMLElement | null;
  const move = target
    ? { dx: target.logo.cx - W / 2, dy: target.logo.cy - H / 2, r: target.logo.k / (2.3 * s) }
    : null;
  const t0 = performance.now();
  const step = () => {
    const t = performance.now() - t0;
    let cx = xc.x;
    let cy = xc.y;
    let a: number;
    let w: number;
    if (!target) {
      const p = EZ_DOOR(t / D);
      a = 0.01 + (2000 * s - 0.01) * p;
      w = 0.01 + (650 * s - 0.01) * p;
    } else if (t < D1) {
      const p = EZ_DOOR(t / D1);
      cx += (target.hero.cx - cx) * p;
      cy += (target.hero.cy - cy) * p;
      a = 0.01 + (target.hero.a - 0.01) * p;
      w = 0.01 + (target.hero.w - 0.01) * p;
    } else {
      const p = EZ_MOVE((t - D1) / (D - D1));
      cx = target.hero.cx;
      cy = target.hero.cy;
      a = target.hero.a + (2000 * s - target.hero.a) * p;
      w = target.hero.w + (650 * s - target.hero.w) * p;
    }
    if (under) under.style.clipPath = `path(evenodd, "${frame}${xPath(cx, cy, a, w)}")`;
    if (move && mark) {
      const q = EZ_MOVE(t / D);
      mark.style.transform = `translate(${(move.dx * q).toFixed(2)}px, ${(move.dy * q).toFixed(2)}px) scale(${(1 + (move.r - 1) * q).toFixed(4)})`;
    }
    if (t >= D) {
      finish();
      return;
    }
    raf = window.requestAnimationFrame(step);
  };
  raf = window.requestAnimationFrame(step);
  // **والإطاراتُ قد تتوقّف** (الشاشةُ مخفيّة، التطبيقُ في الخلفيّة) — فيُختم البابُ بموعده ولا تبقى الافتتاحيّةُ فوق التطبيق تبتلع اللمس
  timer = window.setTimeout(finish, D + 150);
  // **ولا تبقى افتتاحيّةٌ نصفُ مفتوحة** فوق التطبيق إن أُلغي الباب
  return () => {
    ended = true;
    window.cancelAnimationFrame(raf);
    window.clearTimeout(timer);
    removeSplash();
  };
}
