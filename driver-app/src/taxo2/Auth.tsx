/** TAXO 2.0 — قطعُ شاشات الدخول والتسجيل والرمز (R02 · R03 · R04، وأخواتُها عند الكبتن C01 · C02).
 *
 * **عرضٌ وحدَه** (§٦٢/١٦): لا نداءَ ولا إعدادَ ولا جلسةَ هنا — الشاشةُ تملك المنطق، وهذه تملك الشكل. **فتُنسخ في التطبيقين
 * بايتاً** (`check:taxo2`) ولا تستورد شيئاً من تطبيقٍ بعينه. والمقاساتُ من اللوحة في `auth.css`.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

import { Flag } from "./Flag";
import { Icon } from "./Icon";
import { Wordmark } from "./Wordmark";
import "./auth.css"; import { tr } from "@/lib/i18n";
import { useBackLayer } from "@/lib/back-layers";

/** **أيُّ شكلٍ تلبسه الصفحة** — `v43` (لوحةُ Claude Design v43 المعتمدة: رأسٌ برتقاليٌّ وورقةٌ تحته) أو القديم. يقرؤه ما في داخلها. */
const AuthLook = createContext<"v43" | "legacy" | null>(null);

/** هل هذه الشاشةُ بشكل اللوحة المعتمدة (v43)؟ — لمن يرسم داخل `AuthPage` شيئاً يختلف بين الشكلين. */
export function useAuthV43(): boolean {
  return useContext(AuthLook) === "v43";
}

/** الصفحة — **من الحافة إلى الحافة، والمحتوى داخل المنطقة الآمنة** (§٦٢/٩).
 *
 * **شكلُ اللوحة المعتمدة** (v43، U5 — أمرُ المالك ٢٠٢٦-١٢-١٠): **رأسٌ برتقاليٌّ** (الرجوعُ والخطوةُ والعنوانُ وسطرُه، ودائرةٌ وأيقوناتُ TAXO
 * خافتة) **وورقةٌ تحته** بزاويتين ٣٤ فيها الحقولُ والأزرار، فاتحاً وداكناً. **والورقةُ تبدأ حيث ينتهي آخرُ ما في الرأس** — يُقاس بعد الرسم
 * ومع كلِّ تغيّرٍ في الحجم، فتصحّ كلُّ شاشةٍ أيّاً كان من يرسم عنوانها (الشاشةُ أو `VerifyCode`) بلا تغييرٍ في ترتيبها.
 * **`legacy`**: ما ليس في اللوحة بعدُ (اختيارُ المدينة، مقدّمةُ الأذونات) يبقى بشكله حتى يُرسم ويُعتمد. **وصفحةٌ داخل صفحة** تصير محتواها وحدَه. */
export function AuthPage({ children, legacy = false }: { children: ReactNode; legacy?: boolean }) {
  const outer = useContext(AuthLook);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (outer || legacy || !el) return;
    const place = () => {
      const heads = el.querySelectorAll<HTMLElement>(".t2-auth-top, .t2-auth-title, .t2-auth-sub");
      const last = heads.length ? heads[heads.length - 1] : null;
      const top = last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0;
      el.style.setProperty("--t2-auth-sheet", `${Math.round(top)}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [outer, legacy]);
  if (outer) return <>{children}</>;
  if (legacy) {
    return (
      <AuthLook.Provider value="legacy">
        <div className="t2 t2-night t2-auth t2-auth-mood">
          <div className="t2-auth-body">
            {children}
            <AuthScenery />
          </div>
        </div>
      </AuthLook.Provider>
    );
  }
  return (
    <AuthLook.Provider value="v43">
      <div ref={root} className="t2 t2-auth t2-auth-v43">
        <div className="t2-ico-head t2-auth-headico" aria-hidden="true" />
        <div className="t2 t2-ico t2-auth-sheet" aria-hidden="true" />
        <div className="t2-auth-body">{children}</div>
      </div>
    </AuthLook.Provider>
  );
}

/** **المنظرُ في الفراغ وحدَه** (الأمرُ الثاني عشر/B ٤، SPEC §١٥٩): خطوطُ خريطةٍ خافتةٌ ومسارٌ يضيء بالجمر بين نقطتين —
 *  **صندوقٌ في التدفّق بعد آخر زرّ** يأخذ ما بقي من الشاشة، **فلا يقع تحت حقلٍ ولا عنوانٍ ولا تسميةٍ ولا زرٍّ بالبناء** لا بالحساب؛
 *  وإن لم يبقَ فراغٌ صار صفراً فلا يُرى. زينةٌ لا تُقرأ (`aria-hidden`) ولا تلتقط لمسة، ولا مدينةَ عليها (§٩٥). */
function AuthScenery() {
  return (
    <div className="t2-auth-scenery" aria-hidden="true">
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" focusable="false">
        <g className="t2-auth-streets">
          <path d="M-20 60 L160 90 L420 40" />
          <path d="M-20 170 L130 190 L280 160 L420 200" />
          <path d="M-20 270 L210 250 L420 290" />
          <path d="M70 -20 L95 150 L80 320" />
          <path d="M235 -20 L215 140 L250 320" />
          <path d="M355 -20 L340 170 L370 320" />
          <path className="minor" d="M-20 120 L420 135" />
          <path className="minor" d="M-20 225 L420 215" />
          <path className="minor" d="M160 -20 L170 320" />
          <path className="minor" d="M300 -20 L295 320" />
        </g>
        <path className="t2-auth-route-glow" d="M60 260 L95 230 L90 180 L215 150 L240 105 L340 80 L350 40" />
        <path className="t2-auth-route" d="M60 260 L95 230 L90 180 L215 150 L240 105 L340 80 L350 40" />
        <circle className="t2-auth-pin from" cx="60" cy="260" r="7" />
        <circle className="t2-auth-pin to" cx="350" cy="40" r="9" />
      </svg>
    </div>
  );
}

/** **رأسُ اللوحة المعتمدة** (v43): رجوعٌ في دائرةٍ فاتحة، و«٢ من ٣» في الطرف الآخر — **وفي الخطوة الأولى نقاطٌ تحته** و`aside`
 *  (رابطُ «تسجيل الدخول») مكانَ العدد، كما في اللوحة حرفاً. */
export function AuthTopV43({ onBack, step, total, aside }: { onBack?: () => void; step?: number; total?: number; aside?: ReactNode }) {
  const first = step === 1 && total;
  return (
    <div className="t2-auth-top">
      {onBack ? (
        <button type="button" className="t2-auth-back" onClick={onBack} aria-label={tr("رجوع")}>
          <Icon name="arrow_forward" className="t2-icon-dir" />
        </button>
      ) : (
        <span />
      )}
      {aside ? (
        aside
      ) : step && total && !first ? (
        <span className="t2-auth-count">{tr("{0} من {1}", { 0: step, 1: total })}</span>
      ) : null}
      {first ? (
        <div className="t2-auth-track" role="img" aria-label={tr("الخطوة {0} من {1}", { 0: step, 1: total })}>
          {Array.from({ length: total }, (_, index) => (
            <span key={index} className={index === 0 ? "on" : undefined} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** الرأس: رجوعٌ دائريّ — **و«١ / ٢» ومسارُه** حين تكون الشاشةُ خطوةً من خطوات (R03 · R04). وفي شكل اللوحة المعتمدة رأسُها (`AuthTopV43`). */
export function AuthTop({ onBack, step, total, aside }: { onBack?: () => void; step?: number; total?: number; aside?: ReactNode }) {
  const v43 = useAuthV43();
  if (v43) return <AuthTopV43 onBack={onBack} step={step} total={total} aside={aside} />;
  return (
    <div className="t2-auth-top">
      {onBack ? (
        <button type="button" className="t2-auth-back" onClick={onBack} aria-label={tr("رجوع")}>
          {/* **شيفرونٌ كالمرجع** (الأمرُ الثالثَ عشر) — ويتّجه مع اللغة: يميناً في العربيّة */}
          <Icon name="chevron_right" className="t2-icon-dir" />
        </button>
      ) : null}
      {step && total ? (
        <>
          <div className="t2-auth-track" aria-hidden="true">
            {Array.from({ length: total }, (_, index) => (
              <span key={index} className={index < step ? "on" : undefined} />
            ))}
          </div>
          <span className="t2-auth-count" aria-label={tr("الخطوة {0} من {1}", { 0: step, 1: total })}>
            {step} / {total}
          </span>
        </>
      ) : null}
    </div>
  );
}

/** العنوانُ وسطرُه — `step` يصغّره كما في R03 · R04. */
export function AuthTitle({ title, sub, step = false }: { title: string; sub?: ReactNode; step?: boolean }) {
  return (
    <>
      <h1 className={step ? "t2-auth-title step" : "t2-auth-title"}>{title}</h1>
      {sub ? <p className="t2-auth-sub">{sub}</p> : null}
    </>
  );
}

/** سطرُ الخطأ تحت الحقل — **سببُه بالعربية حيث وقع** (§٦٢/٢٠). */
export function AuthError({ message, id }: { message: string | null | undefined; id?: string }) {
  if (!message) return null;
  return (
    <p className="t2-auth-error" id={id} role="alert">
      <Icon name="error" />
      <span>{message}</span>
    </p>
  );
}

/** حقلٌ بعنوانه وسطرِ خطئه أو تلميحه. `children` هو الجوف (`AuthInput` · `AuthPhone` · `AuthSecret`). */
export function AuthBlock({
  label,
  htmlFor,
  error,
  hint,
  children,
  inside = false,
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  /** **التسميةُ داخل الحقل** (الأمرُ الثالثَ عشر): تبقى لقارئ الشاشة وتُخفى بصريّاً، والنائبُ يقولها */
  inside?: boolean;
}) {
  // **في شكل اللوحة المعتمدة التسميةُ فوق الحقل دائماً**، و«(اختياري)» بلونٍ أخفت كما هناك
  const v43 = useAuthV43();
  const optional = v43 ? /^(.*?)\s*(\(.+\))$/.exec(label) : null;
  return (
    <div className="t2-auth-block">
      <label className={inside && !v43 ? "t2-auth-label t2-auth-sr" : "t2-auth-label"} htmlFor={htmlFor}>
        {optional ? (
          <>
            {optional[1]} <span className="t2-auth-opt">{optional[2]}</span>
          </>
        ) : (
          label
        )}
      </label>
      {children}
      {error ? <AuthError message={error} /> : hint ? <p className="t2-auth-hint">{hint}</p> : null}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & { invalid?: boolean };

/** جوفٌ نصيّ. */
export function AuthInput({ invalid, icon, ...input }: InputProps & { icon?: string }) {
  return (
    <div className={invalid ? "t2-auth-field error" : "t2-auth-field"}>
      {icon ? <Icon name={icon} className="t2-auth-lead" /> : null}
      <input aria-invalid={invalid || undefined} {...input} />
    </div>
  );
}

/** **نائبُ حقل الرقم** (الأمرُ الثالثَ عشر — المرجعُ يُظهر رقماً مثالاً): شكلُ الرقم الوطنيّ لكلِّ مفتاحٍ منشور. */
const SAMPLE_NUMBER: Record<string, string> = { "962": "791234567", "218": "912345678", "213": "551234567" };

/** الهاتف: «+962 | 79 555 01» من اليسار كما رُسم، **وعلامةُ صحّةٍ حين يكتمل** (R03).
 *
 * **ومع `country` يصير المفتاحُ زرَّ مُختار الدولة** (SPEC §٧٤-أ/٤، لوحةُ «تسجيل — حقل الهاتف»): العلمُ والمفتاحُ وسهمٌ، **ولمسةٌ
 * تفتح ورقةَ الدول** (`AuthCountrySheet`). وبلاه كما كان حرفاً — حقولُ الهاتف خارج المصادقة (التحويل · «اطلب لغيرك») لم تتغيّر.
 */
export function AuthPhone({
  dial,
  valid,
  invalid,
  country,
  fixed,
  ...input
}: InputProps & {
  dial: string | null;
  valid?: boolean;
  country?: { code: string; name: string; onOpen: () => void; disabled?: boolean };
  /** **دولةٌ ثابتةٌ لا تُختار** (أمرُ المالك ٢٠٢٦-١١-٢١): رقمُ شخصٍ آخر من دولة الحساب وحدَها — العلمُ والمفتاحُ بلا زرٍّ ولا سهم */
  fixed?: { code: string; name: string };
}) {
  return (
    <div className={invalid ? "t2-auth-field phone error" : "t2-auth-field phone"}>
      {country ? (
        <button
          type="button"
          className="t2-auth-country"
          onClick={country.onOpen}
          disabled={country.disabled}
          aria-haspopup="dialog"
          aria-label={tr("الدولة: {0}، +{1} — غيّرها", { 0: country.name, 1: dial ?? "" })}
        >
          <Flag code={country.code} label={country.name} size={26} />
          <span className="t2-auth-dial">+{dial ?? ""}</span>
          <Icon name="expand_more" />
        </button>
      ) : fixed ? (
        <span className="t2-auth-country is-static">
          <Flag code={fixed.code} label={fixed.name} size={22} />
          <span className="t2-auth-dial" dir="ltr">+{dial ?? ""}</span>
        </span>
      ) : (
        <span className="t2-auth-dial">+{dial ?? ""}</span>
      )}
      <span className="t2-auth-sep" aria-hidden="true" />
      {/* **رقمٌ مثالٌ نائباً** كالمرجع — بطول الدولة وشكلها، ولا يُرسل شيئاً؛ ومن مرّر نائبَه غلب */}
      <input
        inputMode="tel"
        autoComplete="tel-national"
        aria-invalid={invalid || undefined}
        placeholder={dial ? SAMPLE_NUMBER[dial] : undefined}
        {...input}
      />
      {valid ? <Icon name="check_circle" fill className="t2-auth-ok" /> : null}
    </div>
  );
}

/** دولةٌ في ورقة المُختار — **`state`** (أمرُ المالك ٢٠٢٦-١١-١٠ البند ٥، و١٨/١١ الثاني): «قريباً» **علمٌ ملوّنٌ** بشارته · «متوقفة» **علمٌ
 *  رماديّ** بشارته — والضغطُ عليهما لا يختارهما بل يقول نصَّها (`notice`) بلا رمز · **«ظاهرة» كالعاملة شكلاً**: علمٌ ملوّنٌ بلا شارة،
 *  والضغطُ يقول رسالتَها ويعرض «أعلمني» (`notify`) — **ولا حساب**. والمخفيّةُ لا تصل هنا أصلاً (يصفّيها المُنادي، فلا يجدها البحث). */
export type AuthCountryOption = { code: string; name: string; dial: string; state?: "soon" | "stopped" | "visible" };

/** **ورقةُ الدول** (لوحاتُ «تسجيل — ورقة الدول» · «دخول — كلُّ دولة» · «وضعُ النساء» · الفرنسيّة): العلمُ والاسمُ والمفتاح، والمختارةُ
 * بحافّةٍ مزدوجةٍ وعلامة، والمغلقةُ في التسجيل «قريباً» بحافّةٍ متقطّعة. **تُغلق بالظلّ وبـEscape، واختيارٌ يغلقها.**
 */
export function AuthCountrySheet({
  open,
  title,
  sub,
  note,
  options,
  value,
  onPick,
  onClose,
  notice,
  notify = null,
}: {
  /** **«أعلمني فور الإطلاق»** تحت رسالة «ظاهرة» — `send` يُرجع `true` حين يُحفظ الرقم */
  notify?: { dial: string; send: (phone: string) => Promise<boolean> } | null;
  open: boolean;
  title: string;
  sub?: string;
  note?: ReactNode;
  /** **نصُّ حالِ دولةٍ ضُغطت وهي غيرُ نشطة** — «قريباً في …» أو «خادم الدولة متوقف حالياً» */
  notice?: string | null;
  options: AuthCountryOption[];
  value: string;
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  // **وزرُّ الرجوع يغلقها** (SPEC §٩٣-ب)
  useBackLayer(open, onClose);
  const [query, setQuery] = useState("");
  if (!open) return null;
  // **البحثُ بالاسم أو بالرمز** — والأرقامُ العربيّةُ تُقرأ لاتينيّة
  const needle = query.trim().replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/^\+/, "").toLowerCase();
  const shown = needle
    ? options.filter((option) => option.name.toLowerCase().includes(needle) || option.dial.startsWith(needle) || option.code.toLowerCase() === needle)
    : options;
  return (
    <div className="t2 t2-country">
      <button type="button" className="t2-country-scrim" aria-label={tr("إغلاق")} onClick={onClose} />
      <div className="t2-country-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <span className="t2-country-handle" aria-hidden="true" />
        <h2 className="t2-country-title">{title}</h2>
        {sub ? <p className="t2-country-sub">{sub}</p> : null}
        {options.length > 6 ? (
          <input
            className="t2-country-search"
            type="search"
            value={query}
            placeholder={tr("ابحث عن دولتك")}
            aria-label={tr("ابحث عن دولتك")}
            onChange={(event) => setQuery(event.target.value)}
          />
        ) : null}
        {notice ? (
          <p className="t2-country-notice" role="status">
            {notice}
          </p>
        ) : null}
        {notice && notify ? <CountryNotifyForm key={notify.dial} notify={notify} /> : null}
        <div className="t2-country-list">
          {shown.map((option) => {
            const on = option.code === value;
            // **«ظاهرة» تُرسم كالعاملة** — لا حافّةَ متقطّعةً ولا شارة؛ و«قريباً» علمُها ملوّنٌ، و«متوقفة» وحدَها رماديّة
            const soon = option.state === "soon" || option.state === "stopped";
            return (
              <button
                key={option.code}
                type="button"
                className={soon ? "soon" : undefined}
                aria-pressed={on && !option.state}
                onClick={() => onPick(option.code)}
              >
                <Flag code={option.code} label={option.name} size={30} muted={option.state === "stopped"} />
                <span className="t2-country-name">{option.name}</span>
                <span className="t2-country-dial" dir="ltr">
                  +{option.dial}
                </span>
                {soon ? (
                  <span className="t2-country-soon">{option.state === "stopped" ? tr("متوقفة") : tr("قريباً")}</span>
                ) : null}
                {on && !option.state ? <Icon name="check_circle" fill className="t2-country-on" /> : null}
              </button>
            );
          })}
        </div>
        {note ? <p className="t2-country-note">{note}</p> : null}
      </div>
    </div>
  );
}

/** **«أعلمني فور الإطلاق»** — رقمٌ يُترك بيد صاحبه في دولةٍ «ظاهرة»؛ **والأرقامُ تُكتب لاتينيّة** أيّاً كانت لوحةُ المفاتيح. */
function CountryNotifyForm({ notify }: { notify: { dial: string; send: (phone: string) => Promise<boolean> } }) {
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const digits = phone.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, "");
  if (state === "done") {
    return (
      <p className="t2-country-notice" role="status">
        {tr("سجّلنا رقمك، وسنُعلمك فور الإطلاق.")}
      </p>
    );
  }
  return (
    <form
      className="t2-country-notify"
      onSubmit={(event) => {
        event.preventDefault();
        if (digits.length < 6 || state === "busy") return;
        setState("busy");
        void notify.send(digits).then((ok) => setState(ok ? "done" : "error"));
      }}
    >
      <span className="t2-country-dial" dir="ltr">
        +{notify.dial}
      </span>
      <input
        className="t2-country-search"
        type="tel"
        inputMode="numeric"
        dir="ltr"
        value={digits}
        placeholder={tr("رقم هاتفك")}
        aria-label={tr("رقم هاتفك")}
        onChange={(event) => setPhone(event.target.value)}
      />
      <button type="submit" className="t2-button action" disabled={digits.length < 6 || state === "busy"}>
        {tr("أعلمني فور الإطلاق")}
      </button>
      {state === "error" ? <span className="t2-country-soon">{tr("تعذّر الحفظ — حاول مجدّداً")}</span> : null}
    </form>
  );
}

/** كلمةُ المرور — **والعينُ تُظهرها وتخفيها** (R02 · R03). */
export function AuthSecret({ invalid, ...input }: InputProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className={invalid ? "t2-auth-field secret error" : "t2-auth-field secret"}>
      <input
        type={shown ? "text" : "password"}
        className={shown ? "shown" : undefined}
        aria-invalid={invalid || undefined}
        dir="auto"
        {...input}
      />
      <button
        type="button"
        className="t2-auth-eye"
        onClick={() => setShown((value) => !value)}
        aria-label={shown ? tr("إخفاء كلمة المرور") : tr("إظهار كلمة المرور")}
      >
        <Icon name={shown ? "visibility_off" : "visibility"} />
      </button>
    </div>
  );
}

/** شروطُ الحقل كما تنشرها الخلفية — **علامةٌ لا لونٌ وحدَه**. */
export function AuthConditions({ items }: { items: Array<{ key: string; label: string; ok: boolean }> }) {
  if (!items.length) return null;
  return (
    <ul className="t2-auth-conds">
      {items.map((item) => (
        <li key={item.key} className={item.ok ? "ok" : undefined}>
          <Icon name={item.ok ? "check_circle" : "radio_button_unchecked"} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** اختيارٌ من خيارين أو أكثر — **والمختارُ بحافّةٍ مزدوجةٍ وعلامة**؛ و`women` يرسمه بالبرقوق (R03 «راكبة»). */
export function AuthChoice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | null;
  options: Array<{ value: T; label: string; women?: boolean }>;
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div className="t2-auth-choice" role="group" aria-label={label}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={option.women ? "women" : undefined}
            aria-pressed={on}
            onClick={() => onChange(option.value)}
          >
            {on ? <Icon name="check_circle" /> : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** سطرُ الخدمة النسائية تحت «راكبة» (R03). */
export function AuthWomenNote({ children }: { children: ReactNode }) {
  return (
    <div className="t2-auth-women">
      <Icon name="woman" />
      <span>{children}</span>
    </div>
  );
}

/** الموافقةُ على السياسات — **مربّعٌ لكلِّ وثيقة** (بندُ اللوحة ١٠، قائمةُ المالك ٢٠٢٦-١١-١٠): الخصوصيّةُ وحدَها والشروطُ وحدَها،
 * فموافقةٌ على واحدةٍ لا تُقرأ موافقةً على الأخرى. والوثائقُ تُفتح فقرةً فقرة (§٣٤ و§٦١-أ). */
export function AuthConsent({
  accepted,
  onToggle,
  docs,
}: {
  /** معرّفاتُ ما وافق عليه بعينه */
  accepted: readonly string[];
  onToggle: (id: string) => void;
  docs: Array<{ id: string; title: string; body: string }>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!docs.length) return null;
  const shown = docs.find((doc) => doc.id === open);
  return (
    <div className="t2-auth-consent">
      {docs.map((doc) => (
        <button
          key={doc.id}
          type="button"
          role="checkbox"
          aria-checked={accepted.includes(doc.id)}
          className="t2-auth-consent-row"
          onClick={() => onToggle(doc.id)}
        >
          <span className="t2-auth-box" aria-hidden="true">
            <Icon name="check" />
          </span>
          <span>{tr("قرأتُ ووافقتُ على {0}", { 0: doc.title })}</span>
        </button>
      ))}
      <div className="t2-auth-docs">
        {docs.map((doc) => (
          <button key={doc.id} type="button" aria-expanded={open === doc.id} onClick={() => setOpen(open === doc.id ? null : doc.id)}>
            {doc.title}
          </button>
        ))}
      </div>
      {shown ? (
        <div className="t2-auth-doc">
          {shown.body.split(/\n{2,}/).map((para, index) => (para.trim() ? <p key={index}>{para.trim()}</p> : null))}
        </div>
      ) : null}
    </div>
  );
}

/** خاناتُ الرمز — **تعرض ما يُكتب في حقلٍ واحدٍ خلفها** فيبقى الملءُ الآليُّ من الرسالة (`one-time-code`) ولوحةُ مفاتيح النظام. */
export function AuthCode({
  length,
  value,
  onChange,
  invalid,
  disabled,
  autoFocus = true,
  keypad = false,
}: {
  length: number;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** **مع لوحة الأرقام داخل التطبيق** (`AuthKeypad`، الأمرُ الثالثَ عشر): لا تركيزَ آليّ — فلا تُغطّي لوحةُ النظام لوحتَنا. **والملءُ الآليُّ باقٍ**:
   *  الحقلُ نفسُه `one-time-code` ولمسةٌ على الخانات تفتح لوحةَ النظام باقتراحها، و**WebOTP** يملأ رسالةَ SMS حيث يدعمه المتصفّح */
  keypad?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (autoFocus && !keypad) input.current?.focus();
  }, [autoFocus, keypad]);
  useEffect(() => {
    if (!keypad || disabled || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const abort = new AbortController();
    const otp = { transport: ["sms"] };
    (navigator.credentials.get({ otp, signal: abort.signal } as CredentialRequestOptions) as Promise<(Credential & { code?: string }) | null>)
      .then((found) => {
        const digits = (found?.code ?? "").replace(/\D/g, "").slice(0, length);
        if (digits) onChange(digits);
      })
      .catch(() => undefined);
    return () => abort.abort();
    // `onChange` يتغيّر مع كلِّ رسم — والطلبُ واحدٌ ما دامت الشاشة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keypad, disabled, length]);
  const classes = ["t2-auth-code", length <= 4 ? "four" : null, invalid ? "error" : null].filter(Boolean).join(" ");
  return (
    <div className={classes} onClick={() => input.current?.focus()}>
      {Array.from({ length }, (_, index) => (
        <span key={index} className={focused && index === Math.min(value.length, length - 1) ? "at" : undefined} aria-hidden="true">
          {value[index] ?? ""}
        </span>
      ))}
      <input
        ref={input}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={tr("رمز التحقق")}
        aria-invalid={invalid || undefined}
        maxLength={length}
        value={value}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, length))}
      />
    </div>
  );
}

/** «أو» بين خطّين (R02). */
export function AuthOr() {
  return <div className="t2-auth-or">{tr("أو")}</div>;
}

/** **لوحةُ الأرقام داخل التطبيق** (الأمرُ الثالثَ عشر، شاشةُ «رمز التحقق» في المرجع): بلاطاتٌ مستديرةٌ ٣×٤ والحذفُ في آخرها.
 *  **من اليسار كالأرقام** (`dir=ltr`)، وكلُّ بلاطةٍ زرٌّ بهدف لمسٍ ≥ ٤٨. */
export function AuthKeypad({
  onDigit,
  onDelete,
  disabled,
}: {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
  return (
    <div className="t2-auth-keypad" dir="ltr" role="group" aria-label={tr("لوحة الأرقام")}>
      {keys.map((key, index) =>
        key === "" ? (
          <span key={index} aria-hidden="true" />
        ) : key === "del" ? (
          <button key={index} type="button" className="del" onClick={onDelete} disabled={disabled} aria-label={tr("حذف")}>
            <Icon name="backspace" />
          </button>
        ) : (
          <button key={index} type="button" onClick={() => onDigit(key)} disabled={disabled}>
            {key}
          </button>
        ),
      )}
    </div>
  );
}

/** **دائرةُ الصورة الشخصيّة** (الأمرُ الثالثَ عشر، «بياناتك الشخصية»): حلقةٌ برتقاليّةٌ وشارةُ كاميرا، والملفُّ يُختار هنا ويُرفع بعد فتح الحساب
 *  (الشاشةُ تملك الرفع). **`required`** للكبتن (وثيقةُ `profile_photo`)، واختياريّةٌ للراكب — والوسمُ تحتها يقول أيَّهما. */
export function AuthAvatar({
  file,
  onPick,
  required,
  invalid,
}: {
  file: File | null;
  onPick: (file: File | null) => void;
  required: boolean;
  invalid?: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className={invalid ? "t2-auth-avatar error" : "t2-auth-avatar"}>
      <button
        type="button"
        className="t2-auth-avatar-ring"
        onClick={() => picker.current?.click()}
        aria-label={file ? tr("غيّر الصورة الشخصية") : tr("أضف صورتك الشخصية")}
      >
        <span className="t2-auth-avatar-face">
          {preview ? <img src={preview} alt="" /> : <Icon name="person" fill />}
        </span>
        <span className="t2-auth-avatar-cam" aria-hidden="true">
          <Icon name="photo_camera" fill />
        </span>
      </button>
      <span className="t2-auth-avatar-tag">{required ? tr("الصورة الشخصية · مطلوبة") : tr("الصورة الشخصية · اختياري")}</span>
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          onPick(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />
    </div>
  );
}

/** «2001-05-14» ← «14/05/2001» — أرقامٌ لاتينيّةٌ من اليسار (§٦٢/٢٠). */
function birthFace(value: string): string {
  const [y, m, d] = value.split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
}

/** **تاريخُ الميلاد** (الأمرُ الثالثَ عشر): حقلٌ بأيقونة تقويمٍ وتسميةٍ داخله وسهمٍ، **ومنتقي النظام نفسُه** (`showPicker`) — والحقلُ الأصليُّ
 *  مخفيٌّ بصريّاً لا مُزال، كـ`DateField` (لا «ةنس/رهش/موي» معكوسة). */
export function AuthBirth({
  id,
  value,
  onChange,
  optional,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  optional: boolean;
  invalid?: boolean;
}) {
  const native = useRef<HTMLInputElement>(null);
  const today = new Date();
  const max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const label = optional ? tr("تاريخ الميلاد (اختياري)") : tr("تاريخ الميلاد");
  function open() {
    const input = native.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  }
  return (
    <div className={invalid ? "t2-auth-field t2-auth-pick error" : "t2-auth-field t2-auth-pick"}>
      <button
        type="button"
        id={id}
        className="t2-auth-pick-btn"
        onClick={open}
        aria-label={value ? `${label}: ${birthFace(value)}` : label}
      >
        <Icon name="calendar_month" className="t2-auth-lead" />
        <span className="t2-auth-pick-main">
          <span className="t2-auth-pick-label">{label}</span>
          <span className={value ? "t2-auth-pick-value" : "t2-auth-pick-value empty"} dir={value ? "ltr" : undefined}>
            {value ? birthFace(value) : tr("اختر التاريخ")}
          </span>
        </span>
        <Icon name="expand_more" className="t2-auth-pick-chev" />
      </button>
      <input
        ref={native}
        className="t2-auth-native"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        min="1900-01-01"
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/** **حقلُ اللوحة مقسوماً بعلم الدولة** (الأمرُ الثالثَ عشر، «بيانات المركبة»): أجزاءٌ قصيرةٌ من اليسار بينها «-»، والعلمُ في أوّلها.
 *  **ويُحفظ نصّاً واحداً** («5-12345») كما كان — لا عقدَ يتغيّر؛ وقيمةٌ قديمةٌ بلا «-» تُقرأ في الجزء الأخير كاملةً فلا يضيع منها حرف. */
export function AuthPlate({
  id,
  value,
  onChange,
  parts,
  country,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  /** أطوالُ الأجزاء من اليسار — مثلاً `[2, 6]` */
  parts: number[];
  country: { code: string; name: string };
  invalid?: boolean;
}) {
  const raw = value.split("-");
  const pieces =
    raw.length === parts.length ? raw : [...Array(Math.max(0, parts.length - 1)).fill(""), value.replace(/-/g, "")];
  function set(index: number, next: string) {
    const copy = [...pieces];
    copy[index] = next.replace(/[^0-9A-Za-z\u0600-\u06FF]/g, "").slice(0, parts[index] + 2);
    onChange(copy.every((piece) => piece === "") ? "" : copy.join("-"));
  }
  return (
    <div className={invalid ? "t2-auth-field t2-auth-plate error" : "t2-auth-field t2-auth-plate"} dir="ltr">
      {parts.map((width, index) => (
        <span key={index} className="t2-auth-plate-part" style={{ flex: `${width} 1 0` }}>
          {index > 0 ? <span className="t2-auth-plate-dash" aria-hidden="true">-</span> : null}
          <input
            id={index === 0 ? id : undefined}
            name={index === 0 ? id : undefined}
            inputMode="text"
            autoCapitalize="characters"
            aria-label={tr("رقم اللوحة — الجزء {0} من {1}", { 0: index + 1, 1: parts.length })}
            aria-invalid={invalid || undefined}
            value={pieces[index] ?? ""}
            onChange={(event) => set(index, event.target.value)}
          />
        </span>
      ))}
      <Flag code={country.code} label={country.name} size={24} />
    </div>
  );
}

/** **الترحيب** (الأمرُ الثالثَ عشر، الشاشةُ الأولى في المرجع): الشعارُ أعلى، طريقٌ منحنٍ مضيءٌ بدبّوس، «انطلق مع» و**TAXO** كبيراً، سطران،
 *  حبّةُ «ابدأ التسجيل» ورابطُ «لدي حساب بالفعل» — **وقوسٌ في الركن**. عرضٌ وحدَه: الشاشةُ تملك الوجهات. */
export function AuthWelcome({
  sub,
  onStart,
  onLogin,
  extra,
}: {
  sub: [string, string];
  onStart: () => void;
  onLogin: () => void;
  /** ما يبقى من الشاشة السابقة ولا يُحذف (تجربةُ الضيف) — سطرٌ صغيرٌ تحت الرابط */
  extra?: ReactNode;
}) {
  return (
    <div className="t2 t2-night t2-auth t2-auth-mood t2-auth-welcome">
      <svg className="t2-auth-welcome-swoosh" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="t2wsw" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffb547" />
            <stop offset="1" stopColor="#ff6a33" />
          </linearGradient>
        </defs>
        <path d="M60 200 C 110 170 160 120 200 60 L 200 200 Z" fill="url(#t2wsw)" opacity="0.92" />
        <path d="M20 200 C 90 175 150 130 200 30" fill="none" stroke="#ffb547" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
      </svg>
      <div className="t2-auth-body">
        <div className="t2-auth-welcome-logo">
          <Wordmark size={30} />
        </div>
        <svg className="t2-auth-welcome-road" viewBox="0 0 320 260" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="t2wrd" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#ffb547" stopOpacity="0.15" />
              <stop offset="0.55" stopColor="#ff8a3d" stopOpacity="0.85" />
              <stop offset="1" stopColor="#ff6a33" />
            </linearGradient>
          </defs>
          <g className="t2-auth-welcome-grid">
            <path d="M0 70 L320 40" /><path d="M0 150 L320 120" /><path d="M0 230 L320 200" />
            <path d="M60 0 L40 260" /><path d="M170 0 L150 260" /><path d="M270 0 L255 260" />
          </g>
          <path className="glow" d="M40 260 C 60 200 150 210 130 160 C 110 110 180 110 230 80 L 262 62" />
          <path className="road" d="M40 260 C 60 200 150 210 130 160 C 110 110 180 110 230 80 L 262 62" stroke="url(#t2wrd)" />
          <path className="lane" d="M40 260 C 60 200 150 210 130 160 C 110 110 180 110 230 80 L 262 62" />
          <g transform="translate(262 30)">
            <path className="pin" d="M0 34 C -4 26 -13 19 -13 9 A 13 13 0 0 1 13 9 C 13 19 4 26 0 34 Z" />
            <circle className="pin-dot" cx="0" cy="9" r="5" />
          </g>
        </svg>
        <h1 className="t2-auth-welcome-title">
          <span>{tr("انطلق مع")}</span>
          <span className="brand" dir="ltr">TAXO</span>
        </h1>
        <p className="t2-auth-welcome-sub">
          {sub[0]}
          <br />
          {sub[1]}
        </p>
        <div className="t2-auth-actions">
          <button type="button" className="t2-button primary" onClick={onStart}>
            {tr("ابدأ التسجيل")}
          </button>
          <button type="button" className="t2-auth-welcome-login" onClick={onLogin}>
            {tr("لدي حساب بالفعل")}
            <Icon name="chevron_left" className="t2-icon-dir" />
          </button>
          {extra}
        </div>
      </div>
    </div>
  );
}
