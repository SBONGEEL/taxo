/** **الترحيب W1 «التقاطع»** (اختيارُ المالك ونسختُه المصقولة — لوحةُ Claude Design v43 ثمّ v53، معتمدةٌ ٢٠٢٦-١٢-٠٩/١٠).
 *
 * الـX العملاقُ من العلامة نفسِها بطلُ الشاشة (القضيبُ الحبريُّ −٥٠° والجمرُ +٥٠°)، والعلامةُ تحته يميناً (و«الكابتن» بجانبها
 * للكابتن)، ثمّ العنوانُ وسطرُه وسطرُ الحقائق بعلامة X صغيرة، ثمّ الزرّان والشروط. **الأرقامُ من اللوحة حرفاً**: إطارُها ٣٩٠×٨٤٤،
 * والفنُّ (الـX والعلامة) يُقاس بعرض الشاشة (`--w1-s`)، والنصُّ والأزرارُ بحجمها الحقيقيّ.
 *
 * **ويكمل من الافتتاحيّة**: حين يُعطى `entrance` (مدّتا الباب) تبقى العلامةُ مخفيّةً حتى تصلها علامةُ الافتتاحيّة، ويصعد النصُّ
 * والأزرارُ بالتوقيت الذي في اللوحة (`welcomeV(1, …, { at: d1 − 120, hand: d2, still: true })`). و`artRef`/`logoRef` يقيسهما الباب.
 * عرضٌ وحدَه: الشاشةُ تملك الوجهات.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from "react";

import { tr } from "@/lib/i18n";
import "./w1.css";

/** حدودُ حروف العلامة الستّة (T ساق، T عارضة، A عارضة، A جسم، O خارج، O داخل) — متّجهاتُ الافتتاحيّة نفسُها. */
const GLYPH_D =
  "M21.363 77.500L21.363 57.381L28.586 57.381L28.586 77.500L21.363 77.500ZM12.745 60.667L12.745 54.250L37.204 54.250L37.204" +
  " 60.667L12.745 60.667ZM55.924 73.315L39.990 73.315L39.990 67.549L55.924 67.549L55.924 73.315ZM43.307 54.250L52.855 54.25" +
  "0L63.271 77.500L55.552 77.500L47.120 57.381L49.073 57.381L40.610 77.500L32.922 77.500L43.307 54.250ZM106.051 78.027L106." +
  "051 78.027Q101.866 78.027 98.719 76.508Q95.573 74.989 93.821 72.261Q92.070 69.533 92.070 65.875L92.070 65.875Q92.070 62." +
  "217 93.821 59.489Q95.573 56.761 98.719 55.242Q101.866 53.723 106.051 53.723L106.051 53.723Q110.236 53.723 113.382 55.242" +
  "Q116.529 56.761 118.280 59.489Q120.032 62.217 120.032 65.875L120.032 65.875Q120.032 69.533 118.280 72.261Q116.529 74.989" +
  " 113.382 76.508Q110.236 78.027 106.051 78.027ZM106.051 71.610L106.051 71.610Q108.128 71.610 109.631 70.912Q111.135 70.21" +
  "5 111.941 68.928Q112.747 67.642 112.747 65.875L112.747 65.875Q112.747 64.108 111.941 62.822Q111.135 61.535 109.631 60.83" +
  "7Q108.128 60.140 106.051 60.140L106.051 60.140Q103.974 60.140 102.470 60.837Q100.967 61.535 100.161 62.822Q99.355 64.108" +
  " 99.355 65.875L99.355 65.875Q99.355 67.642 100.161 68.928Q100.967 70.215 102.470 70.912Q103.974 71.610 106.051 71.610Z";

export interface W1Guest {
  onPress: () => void;
  busy?: boolean;
  /** رسالةُ الخادم إن فشل البدء — تُعرض تحت الزرّ بالأحمر */
  error?: string | null;
}

export interface W1Copy {
  title: string;
  sub: string;
  facts: [string, string];
  create: string;
}

/** علامةُ TAXO متّجهاتٍ بموضعها في W1 (المركز ٢٩٩، ٤٤٦، مقياسُ ١٫٢٥). */
function W1Logo({ logoRef, style }: { logoRef?: Ref<SVGSVGElement>; style?: CSSProperties }) {
  return (
    <svg
      ref={logoRef}
      className="t2-w1-logo"
      viewBox="12.2 53.2 108.3 25.3"
      role="img"
      aria-label="TAXO"
      style={style}
    >
      <path d={GLYPH_D} fill="var(--w1-ink)" />
      <rect x="61.016" y="62.5" width="31" height="7" rx="3.5" fill="var(--w1-ink)" transform="rotate(-50 76.516 66)" />
      <rect x="61.016" y="62.5" width="31" height="7" rx="3.5" fill="var(--w1-acc)" transform="rotate(50 76.516 66)" />
    </svg>
  );
}

/**
 * **النصُّ لا يدخل تحت الأزرار** (فحصُ الحوافّ ١٥/١٢ — أمرُ المالك الثالث): النصُّ في موضع اللوحة (٤٨٦ × المقياس) والأزرارُ من الأسفل؛
 * وفي شاشةٍ أقصرَ من نسبة اللوحة، أو بخطِّ الهاتف الكبير، أو بعنوان «غيرُ متاحٍ في منطقتك» بسطرين، كانت الأزرارُ تغطّي آخرَ النصّ.
 * **فيُرفع النصُّ والفنُّ معاً بقدر ما يلزم** (`--w1-lift`) — لا يُصغَّر خطٌّ ولا يُخفى سطر، والـX يخرج من أعلى الشاشة كما يخرج من جانبيها.
 */
function useLift(copy: RefObject<HTMLDivElement | null>, actions: RefObject<HTMLDivElement | null>, s: number): number {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const text = copy.current;
      const buttons = actions.current;
      if (!text || !buttons) return;
      const natural = 486 * s;
      const need = natural + text.offsetHeight + 16 - buttons.offsetTop;
      setLift(Math.max(0, Math.min(Math.ceil(need), Math.floor(natural - 72))));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (copy.current) observer?.observe(copy.current);
    if (actions.current) observer?.observe(actions.current);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [copy, actions, s]);
  return lift;
}

/** مقياسُ الفنّ: إطارُ اللوحة ٣٩٠ بعرض الشاشة. */
function useArtScale(): number {
  const [s, setS] = useState(() => window.innerWidth / 390);
  useEffect(() => {
    const measure = () => setS(window.innerWidth / 390);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return s;
}

export function WelcomeW1({
  copy,
  captain = false,
  onCreate,
  onLogin,
  onTerms,
  onPrivacy,
  entrance,
  artRef,
  logoRef,
  extra,
  guest = null,
  outside = false,
}: {
  copy: W1Copy;
  /** «الكابتن» بجانب العلامة */
  captain?: boolean;
  onCreate: () => void;
  onLogin: () => void;
  onTerms: () => void;
  onPrivacy: () => void;
  /** مدّتا الباب (م.ث من بدئه) — حين تُعطى يدخل النصُّ والأزرارُ بتوقيت اللوحة، والعلامةُ عند اكتماله */
  entrance?: { d1: number; d: number } | null;
  artRef?: Ref<HTMLDivElement>;
  logoRef?: Ref<SVGSVGElement>;
  extra?: ReactNode;
  /** **«تجربة كضيف»** (اللوحة v53، حالة ٤) — حين يفتح المشرفُ وضعَ الضيف في البلد: زرٌّ نصّيٌّ ثالثٌ تحت «تسجيل الدخول»، وخطؤه تحته */
  guest?: W1Guest | null;
  /** **خارج أسواقنا** (حالة ٥) — عنوانٌ أصغر وجملةٌ واحدة بلا الحقائق، و«تجربة كضيف» أوّلاً ثمّ «لديّ حساب — دخول». لا يُرسم بلا ضيف */
  outside?: boolean;
}) {
  const s = useArtScale();
  const copyRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const lift = useLift(copyRef, actionsRef, s);
  const away = Boolean(outside && guest);
  const at = entrance ? entrance.d1 - 120 : null;
  const up = (delay: number): CSSProperties | undefined =>
    at === null ? undefined : { animation: `t2-w1-up 560ms cubic-bezier(.2,.8,.2,1) ${Math.max(0, Math.round(delay))}ms both` };
  return (
    <div
      className={["t2 t2-w1 t2-ico", guest && !away ? "has-guest" : null, away ? "is-outside" : null].filter(Boolean).join(" ")}
      dir="rtl"
      style={{ ["--w1-s" as string]: String(s), ["--w1-lift" as string]: `${lift}px` }}
    >
      <div className="t2-w1-art" ref={artRef} aria-hidden="true">
        <span className="t2-w1-bar ink" />
        <span className="t2-w1-bar acc" />
      </div>
      <div className="t2-w1-art t2-w1-art-top">
        <W1Logo
          logoRef={logoRef}
          style={entrance ? { animation: `t2-w1-show 1ms linear ${Math.round(entrance.d)}ms both` } : undefined}
        />
        {captain ? (
          <span
            className="t2-w1-tag"
            style={entrance ? { animation: `t2-w1-fade 320ms cubic-bezier(.2,.8,.2,1) ${Math.round(entrance.d - 120)}ms both` } : undefined}
          >
            <span className="t2-w1-tag-line" />
            <span>{tr("الكابتن")}</span>
          </span>
        ) : null}
      </div>
      <div className="t2-w1-copy" ref={copyRef} style={up((at ?? 0) + 220)}>
        <h1>{away ? tr("TAXO غيرُ متاحٍ في منطقتك بعد") : copy.title}</h1>
        <p>{away ? tr("نتوسّع قريباً — وتستطيع أن تجرّب التطبيقَ كاملاً الآن كضيف، بلا رقمٍ ولا حساب.") : copy.sub}</p>
        {away ? null : (
        <div className="t2-w1-facts">
          {copy.facts.map((fact) => (
            <span key={fact}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <line x1="2.5" y1="9.5" x2="9.5" y2="2.5" stroke="var(--w1-ink)" strokeWidth="2.6" strokeLinecap="round" />
                <line x1="2.5" y1="2.5" x2="9.5" y2="9.5" stroke="var(--w1-acc)" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
              {fact}
            </span>
          ))}
        </div>
        )}
      </div>
      <div className="t2-w1-actions" ref={actionsRef} style={up((at ?? 0) + 320)}>
        {away && guest ? (
          <>
            <button type="button" className="t2-w1-btn primary" onClick={guest.onPress} disabled={guest.busy} aria-busy={guest.busy || undefined}>
              {tr("تجربة كضيف")}
            </button>
            <button type="button" className="t2-w1-btn secondary" onClick={onLogin}>
              {tr("لديّ حساب — دخول")}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="t2-w1-btn primary" onClick={onCreate}>
              {copy.create}
            </button>
            <button type="button" className="t2-w1-btn secondary" onClick={onLogin}>
              {tr("تسجيل الدخول")}
            </button>
            {guest ? (
              <button type="button" className="t2-w1-guest" onClick={guest.onPress} disabled={guest.busy} aria-busy={guest.busy || undefined}>
                {tr("تجربة كضيف — بلا رقمٍ ولا حساب")}
              </button>
            ) : null}
          </>
        )}
        {guest?.error ? (
          <p className="t2-w1-guest-error" role="alert">
            {guest.error}
          </p>
        ) : null}
        {extra}
        <p className="t2-w1-terms">
          {tr("بالمتابعة توافق على")}{" "}
          <button type="button" onClick={onTerms}>
            {tr("الشروط")}
          </button>{" "}
          {tr("و")}
          <button type="button" onClick={onPrivacy}>
            {tr("سياسة الخصوصية")}
          </button>
        </p>
      </div>
    </div>
  );
}
