/** TAXO 2.0 — قطعُ شاشات الدخول والتسجيل والرمز (R02 · R03 · R04، وأخواتُها عند الكبتن C01 · C02).
 *
 * **عرضٌ وحدَه** (§٦٢/١٦): لا نداءَ ولا إعدادَ ولا جلسةَ هنا — الشاشةُ تملك المنطق، وهذه تملك الشكل. **فتُنسخ في التطبيقين
 * بايتاً** (`check:taxo2`) ولا تستورد شيئاً من تطبيقٍ بعينه. والمقاساتُ من اللوحة في `auth.css`.
 */
import { useEffect, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";

import { Flag } from "./Flag";
import { Icon } from "./Icon";
import "./auth.css"; import { tr } from "@/lib/i18n";
import { useBackLayer } from "@/lib/back-layers";

/** الصفحة — **من الحافة إلى الحافة، والمحتوى داخل المنطقة الآمنة** (§٦٢/٩). */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div className="t2 t2-night t2-auth t2-auth-mood">
      <div className="t2-auth-body">
        {children}
        <AuthScenery />
      </div>
    </div>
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

/** الرأس: رجوعٌ دائريّ — **و«١ / ٢» ومسارُه** حين تكون الشاشةُ خطوةً من خطوات (R03 · R04). */
export function AuthTop({ onBack, step, total }: { onBack?: () => void; step?: number; total?: number }) {
  return (
    <div className="t2-auth-top">
      {onBack ? (
        <button type="button" className="t2-auth-back" onClick={onBack} aria-label={tr("رجوع")}>
          <Icon name="arrow_forward" />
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
}: {
  label: string;
  htmlFor?: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="t2-auth-block">
      <label className="t2-auth-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <AuthError message={error} /> : hint ? <p className="t2-auth-hint">{hint}</p> : null}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & { invalid?: boolean };

/** جوفٌ نصيّ. */
export function AuthInput({ invalid, ...input }: InputProps) {
  return (
    <div className={invalid ? "t2-auth-field error" : "t2-auth-field"}>
      <input aria-invalid={invalid || undefined} {...input} />
    </div>
  );
}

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
      <input inputMode="tel" autoComplete="tel-national" aria-invalid={invalid || undefined} {...input} />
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
}: {
  length: number;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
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
