/** **الشريطُ العائم v3** (لوحةُ Claude Design «الشريطُ العائم v3»، أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٦) — **نسخةٌ واحدةٌ في التطبيقات الثلاثة**.
 *
 * - **كبسولةٌ عائمةٌ منخفضة**: ٦٤ ارتفاعاً، على حافّة الأمان + ٤ فوق خطِّ الإيماءة، وعرضُها الشاشةُ − ٢٨ (وحدُّها ٥٢٠).
 * - **الظلُّ من الشكل نفسِه**: مسارٌ واحدٌ يقصّ الزجاجَ ويرسم الظلَّ (طبقتان ناعمتان) والحافّة — فيتبع الاستدارةَ والتجويفَ حرفاً، لا ظلَّ مربّعاً.
 * - **القرصُ يركب موجةً** إلى الزرّ الجديد: موجةٌ لكلِّ زرٍّ يعبره، ينضغط في القيعان ويتمدّد على القمم، والتجويفُ ينزلق معه بنابضٍ مرنٍ يتجاوز
 *   قليلاً ويرتدّ؛ ثمّ تلمع «X» TAXO حين يستقرّ.
 * - **لكلِّ زرٍّ حركتُه وأثرُه** (`fx`): الأيقونةُ تتحرّك بحركتها وتتناثر حولها شرطاتٌ أو عملاتٌ أو نجومٌ أو حلقات — وتُعاد في كلِّ نقرة.
 * - **الرئيسيّةُ في الوسط** (يفرضه الخادم: `services/nav_bars.py`)، **بلا اهتزاز**، والشارةُ باقية، و«تقليلُ الحركة» = تلاشٍ في المكان.
 *
 * والتطبيقُ يختار الأزرارَ (`items`) والنشطَ (`active`) ويتنقّل في `onPick` — هذا الملفُّ يرسم وحدَه.
 */

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { Icon } from "./Icon";
import "./floatbar.css";

/** حركةُ الأيقونة · مدّتُها · أثرُها — من اللوحة حرفاً، ومنها لما أُضيف من وجهات */
const FX: Record<string, [string, number, string]> = {
  home: ["home", 620, "ring"],
  route: ["route", 640, "dash"],
  wallet: ["wallet", 620, "coin"],
  cash: ["cash", 700, "coin"],
  medal: ["medal", 760, "star"],
  tag: ["tag", 680, "confetti"],
  person: ["person", 600, "ring2"],
  bell: ["bell", 760, "arc"],
  pin: ["pin", 640, "ground"],
  idcard: ["idcard", 620, "shine"],
  menu: ["menu", 560, "none"],
  star: ["medal", 760, "star"],
  group: ["person", 600, "ring2"],
  help: ["bell", 760, "arc"],
  card: ["idcard", 620, "shine"],
  chart: ["cash", 700, "coin"],
};

export interface FloatBarItem {
  key: string;
  label: string;
  /** اسمُ أيقونة Material Symbols */
  icon: string;
  /** مفتاحٌ في `FX` — حركةُ الأيقونة وأثرُها */
  fx: string;
  /** عددٌ يُرسم شارةً (والغيابُ بلا شارة) */
  badge?: string | null;
  /** ما يقرؤه قارئُ الشاشة بدل الاسم حين تكون شارة */
  ariaLabel?: string;
}

const BAR_H = 64;
/** **موضعُ زرَّي الطرفين** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٤ — «الأزرارُ مزدحمة»): كانا على ٦٨ من الطرف (حيث يبدأ كتفُ التجويف)
 *  فضاق ما بين الثلاثة الداخليّة — ٤٩ بكسلاً على عرض S21 (٣٦٠). فصارا على ٥٤ واتّسع الداخلُ إلى ٥٨، والقرصُ يتبعهما والتجويفُ يدخل
 *  القوسَ (`shape`). */
const REST = 54;
/** هامشُ الكبسولة من حافّتي الشاشة — كان ١٤ */
const SIDE = 10;
const DISC = 46;
/** **خطُّ التسمية المكتوب** في `floatbar.css` (`.t2-fb-label`) — منه يُحسب التصغيرُ حين لا تتّسع */
const LABEL_PX = 12;
const SPRING_MS = 460;

/** مسارُ الكبسولة والتجويفُ فوق `c` — **أوامرُه هي هي في كلِّ موضع** فيُستكمل بين موضعين (`d` و`clip-path`).
 *
 *  **والتجويفُ قرب الطرف يدخل نصفَ دائرته** (البند ٤): زرّا الطرفين صارا على `REST` (٥٤) لا ٦٨، فكتفُ التجويف (±٣٦) يقع داخل
 *  القوس — فيبدأ المسارُ (أو ينتهي) **على القوس نفسِه** عند كتفه، و`H` بينهما صفرُ الطول. الأوامرُ لا تتغيّر (M H C C H A H A Z)،
 *  فالانتقالُ بين وسطٍ وطرفٍ ناعمٌ كما كان. */
function shape(c: number, w: number): string {
  const f = (n: number) => n.toFixed(1);
  // ارتفاعُ القوس عند `x` — صفرٌ على الحافّة المستقيمة
  const arcY = (x: number) => {
    const d = x < 32 ? 32 - x : x > w - 32 ? x - (w - 32) : 0;
    return d ? 32 - Math.sqrt(Math.max(0, 32 * 32 - d * d)) : 0;
  };
  const l = c - 36;
  const r = c + 36;
  const sx = Math.min(32, l);
  const sy = arcY(sx);
  const ey = arcY(r);
  return (
    `M${f(sx)} ${f(sy)} H${f(l)} C${f(c - 21)} 0 ${f(c - 25)} 30 ${f(c)} 30 C${f(c + 25)} 30 ${f(c + 21)} 0 ${f(r)} ${f(ey)} ` +
    `H${f(Math.max(r, w - 32))} A32 32 0 0 1 ${f(w - 32)} 64 H32 A32 32 0 0 1 ${f(sx)} ${f(sy)} Z`
  );
}

/** موجةُ القرص: قمّةٌ لكلِّ زرٍّ يعبره (تنخفض قليلاً كلّما بعُد) وقاعٌ بينها — كإطارات اللوحة `waveN` */
function waveFrames(m: number): Keyframe[] {
  const frames: Keyframe[] = [{ offset: 0, transform: "translateY(0) scale(1, 1)" }];
  for (let j = 0; j < m; j++) {
    const peak = -13 * (1 - (m > 1 ? (0.25 * j) / (m - 1) : 0));
    frames.push({ offset: (j + 0.45) / m, transform: `translateY(${(peak * 0.555).toFixed(1)}px) scale(0.96, 1.05)` });
    frames.push({ offset: (j + 1) / m - 0.5 / m, transform: `translateY(${peak.toFixed(1)}px) scale(0.94, 1.08)` });
    if (j < m - 1) frames.push({ offset: (j + 1) / m, transform: `translateY(${(peak * 0.255).toFixed(1)}px) scale(1.06, 0.95)` });
  }
  frames.push({ offset: 1, transform: "translateY(0) scale(1, 1)" });
  // القمّةُ قبل نصف المقطع والقبلُ قبلها — تُرتَّب فلا تتعاكس الإزاحات
  return frames.sort((a, b) => Number(a.offset) - Number(b.offset));
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const ANGLES = [0, 60, 120, 180, 240, 300];

export function FloatBar({
  items,
  active,
  onPick,
  label,
}: {
  items: FloatBarItem[];
  /** موضعُ النشط في `items` (−١: صفحةٌ يظهر عليها الشريطُ وليست منه) */
  active: number;
  onPick: (index: number) => void;
  label: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const wave = useRef<HTMLDivElement>(null);
  const core = useRef<HTMLDivElement>(null);
  const spark = useRef<HTMLDivElement>(null);
  const mask = `t2fb-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const [box, setBox] = useState({ w: typeof window === "undefined" ? 390 : window.innerWidth, rtl: true });
  const [taps, setTaps] = useState<Record<number, number>>({});
  const [lag, setLag] = useState({ at: -1, ms: 0, d: SPRING_MS });
  const rm = reducedMotion();

  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth || window.innerWidth, rtl: getComputedStyle(el).direction === "rtl" });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = items.length;
  const w = Math.min(Math.max(box.w - 2 * SIDE, 200), 560);
  const left = (box.w - w) / 2;
  const step = n > 1 ? (w - 2 * REST) / (n - 1) : 0;
  const centre = (i: number) => {
    const v = box.rtl ? n - 1 - i : i;
    return n > 1 ? REST + v * step : w / 2;
  };
  const on = active >= 0 && active < n;
  // **القرصُ لا يختفي أبداً** (أمرُ المالك ٢٠٢٦-١٢-١٢: «الدائرةُ البرتقاليّة تختفي أحياناً») — صفحةٌ يظهر عليها الشريطُ وليست من أزراره
  // (`/subscription` والشريطُ بلا «الاشتراك» مثلاً) كانت تُخفي القرصَ وتترك التجويفَ فارغاً في الوسط. **فيبقى على آخر زرٍّ نشط**، أو على
  // الرئيسيّة (الوسط) إن لم يكن قبله شيء — و`aria-current` للصفحة الحقيقيّة وحدَها.
  const lastOn = useRef(on ? active : Math.floor(n / 2));
  if (on) lastOn.current = active;
  const at = on ? active : lastOn.current >= 0 && lastOn.current < n ? lastOn.current : Math.floor(n / 2);
  const last = useRef(at);
  const c = centre(at);
  const path = shape(c, w);

  // **الموجةُ حين يتبدّل النشط** — عددُ قممها عددُ الأزرار التي عبرها، ومدّتُها تطول معه
  useEffect(() => {
    const from = last.current;
    last.current = at;
    if (from === at || from < 0 || at < 0) return;
    const dist = Math.min(Math.abs(at - from), 4);
    const d = SPRING_MS + 120 * dist;
    setLag({ at, ms: Math.round(d * 0.55), d });
    if (rm) {
      wave.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" });
      return;
    }
    wave.current?.animate(waveFrames(dist), { duration: d, easing: "cubic-bezier(.45,0,.35,1)" });
    spark.current?.animate(
      [
        { opacity: 0, transform: "scale(0.5) rotate(-12deg)" },
        { opacity: 0.55, offset: 0.22 },
        { opacity: 0, transform: "scale(1.2) rotate(0deg)" },
      ],
      { duration: 560, delay: Math.round(d * 0.78), easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" },
    );
  }, [at, rm]);

  const pick = (i: number) => {
    setTaps((t) => ({ ...t, [i]: (t[i] ?? 0) + 1 }));
    if (i === active) {
      // **النشطُ ثانيةً: نبضةٌ تستقرّ** وأثرُه — ولا تنقّل
      if (!rm) {
        core.current?.animate(
          [
            { transform: "scale(1, 1)" },
            { transform: "scale(1.12, 0.86)", offset: 0.3 },
            { transform: "scale(0.96, 1.05)", offset: 0.62 },
            { transform: "scale(1, 1)" },
          ],
          { duration: 360, easing: "cubic-bezier(.34,1.56,.64,1)" },
        );
      }
      setLag({ at: -1, ms: 0, d: lag.d });
    }
    onPick(i);
  };

  // **التسميةُ تُصغَّر حتى تتّسع ولا تُقصّ** (أمرُ المالك ٢٠٢٦-١٢-١٥: «الخط الكبير والأكبر… لا نص مقطوع ولا متداخل») — قِيس على S21
  // بخطّ الهاتف ١٣٠٪ وحجمِ عرضٍ كبير (٣٠٨ نقطة): «عروض…» و«الرئيـ…» و«المحفـ…» مقصوصةٌ يلمس بعضُها بعضاً. فتُقاس كلُّ تسميةٍ في
  // خانتها، وما فاض يُصغَّر خطُّه بنسبة ما فاض — **من ١٢ المكتوبة لا من المحسوبة**: تكبيرُ نصِّ الهاتف يُضرب فيها بعدُ فتأتي على قدرها
  const labels = items.map((item) => item.label).join("|");
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    let alive = true;
    const fit = () => {
      if (!alive) return;
      // **الحجمُ على النصّ لا على التسمية**: ما وُضع على التسمية يغلبه حجمٌ مكتوبٌ على النصّ نفسِه (تكبيرٌ يكتب حجمَ كلِّ عنصر) فيبقى مقصوصاً
      for (const text of el.querySelectorAll<HTMLElement>(".t2-fb-text")) {
        const box = text.parentElement;
        if (!box) continue;
        text.style.removeProperty("font-size");
        const room = box.clientWidth;
        // **يُكرَّر حتى يتّسع** (قِيس ١٥/١٢ في اللوحة على ٣٢٠): عرضُ النصّ العربيّ لا يتناسب مع الحجم تماماً — «الإشعارات» صُغِّرت إلى ١٠٫٨ بالنسبة
        // وبقيت ٤٨ في خانةٍ ٤٦. فخمسُ خطواتٍ حدّاً، وكلُّ خطوةٍ بنسبة ما بقي فائضاً
        let size = LABEL_PX;
        let need = text.offsetWidth;
        for (let step = 0; step < 5 && room > 0 && need > room + 0.5 && size > 7; step++) {
          size = Math.max(7, Math.floor(((size * room) / need) * 0.98 * 10) / 10);
          text.style.fontSize = `${size}px`;
          need = text.offsetWidth;
        }
      }
    };
    fit();
    void document.fonts?.ready.then(fit);
    // **ويُعاد كلّما تغيّر عرضُ النصّ نفسِه** (١٥/١٢، مقيسٌ في اللوحة على ٣٢٠ وبخطٍّ ١٣٠٪): الخطُّ يصل بعد الحساب، وتكبيرُ نصِّ الهاتف يُطبَّق
    // بعد فتح الصفحة — فكانت «الإشعارات» تُحسب بخطٍّ احتياطيٍّ أضيق ثمّ تُقصّ. النصُّ في `.t2-fb-text` (كتلةٌ في سطر) فيُرصد عرضُه
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => requestAnimationFrame(fit));
    for (const node of el.querySelectorAll<HTMLElement>(".t2-fb-text")) ro?.observe(node);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [box.w, at, labels]);

  const slide: CSSProperties = rm ? { transition: "none" } : { transitionDuration: `${lag.d}ms` };
  const shapeStyle = { d: `path('${path}')`, ...slide } as CSSProperties;

  return (
    <nav ref={nav} aria-label={label} className="t2 t2-fb" style={{ ["--fb-w" as string]: `${w}px`, ["--fb-l" as string]: `${left}px` }}>
      <svg className="t2-fb-shadow" aria-hidden="true" width={w} height={BAR_H} viewBox={`0 0 ${w} ${BAR_H}`}>
        <defs>
          <mask id={mask} maskUnits="userSpaceOnUse" x={-60} y={-60} width={w + 120} height={BAR_H + 120}>
            <rect x={-60} y={-60} width={w + 120} height={BAR_H + 120} fill="#fff" />
            <path className="t2-fb-morph" fill="#000" style={shapeStyle} />
          </mask>
        </defs>
        <g mask={`url(#${mask})`}>
          <path className="t2-fb-morph t2-fb-sh1" style={shapeStyle} />
          <path className="t2-fb-morph t2-fb-sh2" style={shapeStyle} />
        </g>
      </svg>
      <div className="t2-fb-glass t2-fb-morph" aria-hidden="true" style={{ clipPath: `path('${path}')`, ...slide }}>
        <div className="t2-fb-glow t2-fb-slide" style={{ transform: `translateX(${c - 75}px)`, ...slide }} />
      </div>
      <svg className="t2-fb-edge" aria-hidden="true" width={w} height={BAR_H} viewBox={`0 0 ${w} ${BAR_H}`}>
        <path className="t2-fb-morph" style={shapeStyle} />
      </svg>
      <div
        className="t2-fb-disc t2-fb-slide"
        aria-hidden="true"
        style={{ transform: `translateX(${left + c - DISC / 2}px)`, ...slide }}
      >
        <div ref={wave} className="t2-fb-wave">
          <div ref={spark} className="t2-fb-spark">
            <span />
            <span />
          </div>
          <div ref={core} className="t2-fb-core" />
        </div>
      </div>
      {items.map((item, i) => {
        // **مرسومٌ نشطاً** حيث القرص (`at`)؛ و`aria-current` للصفحة الحقيقيّة وحدَها (`active`)
        const isOn = i === at;
        const count = taps[i] ?? 0;
        const q = count % 2;
        const play = !rm && count > 0;
        const [anim, ms, kind] = FX[item.fx] ?? FX.home;
        const delay = isOn && lag.at === i ? lag.ms : 0;
        const x = left + centre(i);
        const bw = n > 1 ? Math.min(step, 2 * REST) : w;
        const iconStyle: CSSProperties = { transitionDelay: rm ? "0ms" : `${delay}ms` };
        const fxStyle: CSSProperties = play ? { animation: `t2fb-${anim}${q} ${ms}ms cubic-bezier(.3,.7,.3,1) ${delay}ms both` } : {};
        const partDelay = (base: number, sel: number) => `${isOn && lag.at === i ? lag.ms + sel : base}ms`;
        return (
          <button
            key={item.key}
            type="button"
            className={isOn ? "t2-fb-tab on" : "t2-fb-tab"}
            aria-current={i === active ? "page" : undefined}
            aria-label={item.ariaLabel ?? item.label}
            style={{ left: `${x - bw / 2}px`, width: `${bw}px` }}
            onClick={() => pick(i)}
          >
            <span className="t2-fb-ico" style={iconStyle}>
              <span className="t2-fb-press">
                {play && kind !== "none" ? (
                  <span key={`p${count}`} className={`t2-fb-fx t2-fb-${kind}`} style={{ ["--fb-d" as string]: partDelay(40, 120) }}>
                    {kind === "ring" || kind === "ring2" ? (
                      <>
                        <i className="r1" />
                        {kind === "ring2" ? <i className="r2" /> : null}
                      </>
                    ) : kind === "arc" ? (
                      <>
                        <i className="al" />
                        <i className="ar" />
                      </>
                    ) : kind === "ground" || kind === "shine" ? (
                      <i />
                    ) : (
                      ANGLES.map((a) => <i key={a} style={{ ["--a" as string]: `${a}deg` }} />)
                    )}
                  </span>
                ) : null}
                <span className="t2-fb-glyph" style={fxStyle}>
                  <Icon name={item.icon} fill={isOn} />
                </span>
              </span>
              {item.badge ? (
                <span className="t2-fb-badge" aria-hidden="true">
                  {item.badge}
                </span>
              ) : null}
            </span>
            <span className="t2-fb-label" aria-hidden="true">
              <span className="t2-fb-text">{item.label}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
