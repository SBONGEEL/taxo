/** **قطعُ شاشات التوصيل** — من اللوحة المعتمدة (أمرُ المالك ٢٦/١٢، https://claude.ai/artifact/D3FwENKeopraYZPUZshrxL) حرفاً.
 *
 * أسلوبُها في `delivery.css` تحت `.dlv` وحدَه، فلا يمسّ شاشةً أخرى. **والعنوانُ `role="heading"` لا `h2`**: `Topics` يجعل خمسَ بطاقاتٍ
 * بعناوينَ ألسنةً، وهذه الشاشاتُ تُقرأ كاملةً كما رُسمت.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import type { Currency } from "@/api/types";
import { Shell } from "@/components/Shell";
import { useOverlay } from "@/components/ui/useOverlay";
import { currencyLabel, money } from "@/lib/format";
import { cn, digits } from "@/lib/utils";
import { Icon } from "@/taxo2";
import "./delivery.css";

// ------------------------------------------------------------------ القراءةُ والفعل

export function said(caught: unknown): string {
  return caught instanceof ApiError || (caught instanceof Error && caught.message) ? (caught as Error).message : "تعذّر الاتصال بالخادم";
}

/** يقرأ عند الفتح وعند تغيّر `deps`، **وكلَّ `every` ثانيةٍ ما دامت الصفحةُ أمام أحد**. وجوابٌ سبقه غيرُه يُهمل */
export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[], every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const latest = useCallback(load, deps);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const got = await latest();
      if (mine !== turn.current) return;
      setData(got);
      setError(null);
    } catch (caught) {
      if (mine === turn.current) setError(said(caught));
    }
  }, [latest]);
  useEffect(() => {
    setData(null);
    void reload();
    return () => {
      turn.current += 1;
    };
  }, [reload]);
  useEffect(() => {
    if (!every) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, every * 1000);
    return () => window.clearInterval(timer);
  }, [every, reload]);
  return { data, error, reload, setData };
}

/** فعلٌ واحدٌ في المرّة: ما دام جارياً فالزرُّ مقفل، وما ردّه الخادمُ يُقال بنصِّه */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const act = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (caught) {
      setError(said(caught));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, act };
}

/** يعيد الرسمَ كلَّ `seconds` — لعدّادٍ ينزل و«منذ» تكبر */
export function useNow(seconds: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  return now;
}

// ------------------------------------------------------------------ الصفحةُ وما فوقها

/** ما يُقال بعد فعلٍ تمّ — **ويعبر الانتقالَ إلى صفحةٍ أخرى** */
let told: { text: string; at: number } | null = null;
let hear: (() => void) | null = null;
const TOLD_MS = 4000;

export function tell(text: string): void {
  told = { text, at: Date.now() };
  hear?.();
}

function Told() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let timer = 0;
    const show = () => {
      if (!told || Date.now() - told.at > TOLD_MS) return;
      setText(told.text);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setText(null), TOLD_MS);
    };
    hear = show;
    show();
    return () => {
      if (hear === show) hear = null;
      window.clearTimeout(timer);
    };
  }, []);
  return createPortal(
    <div className="dlv">
      <div className={cn("toast", text && "sh")} role="status">
        {text ? <Icon name="check" /> : null}
        {text}
      </div>
    </div>,
    document.body,
  );
}

export function Page({
  title,
  sub,
  back,
  actions,
  children,
}: {
  title: string;
  sub?: string;
  back?: { to: string; label: string };
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Shell title={title} subtitle={sub} actions={actions ? <div className="dlv acts">{actions}</div> : undefined}>
      <div className="dlv body">
        {back ? (
          <Link className="back" to={back.to}>
            <Icon name="arrow_forward" />
            {back.label}
          </Link>
        ) : null}
        {children}
      </div>
      <Told />
    </Shell>
  );
}

/** ما دام لم يصل شيء: ينتظر، أو يقول لمَ لم يصل ويعيد */
export function Wait({ error, retry }: { error: string | null; retry: () => void }) {
  if (error)
    return (
      <Note tone="no" icon="error" action={<Btn small onClick={retry}>أعد المحاولة</Btn>}>
        {error}
      </Note>
    );
  return (
    <section className="cd empty" aria-busy="true">
      <XMark kitchen={100} route={100} size={64} big />
      <span className="mu">لحظة</span>
    </section>
  );
}

export function Modal({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const shade = useOverlay(true, onClose);
  return createPortal(
    <div className="dlv">
      <div className="scrim" {...shade}>
        <div className="mdl" role="dialog" aria-modal="true">
          <div className="mh" role="heading" aria-level={2}>
            {title}
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ head, foot, onClose, children }: { head: ReactNode; foot?: ReactNode; onClose: () => void; children: ReactNode }) {
  const shade = useOverlay(true, onClose);
  return createPortal(
    <div className="dlv">
      <div className="scrim" {...shade}>
        <aside className="drw" role="dialog" aria-modal="true">
          <div className="dh" role="heading" aria-level={2}>
            {head}
            <button type="button" className="rnd" onClick={onClose} aria-label="إغلاق">
              <Icon name="close" />
            </button>
          </div>
          <div className="db">{children}</div>
          {foot ? <div className="df">{foot}</div> : null}
        </aside>
      </div>
    </div>,
    document.body,
  );
}

/** **سببٌ يُكتب ثمّ فعل** — الإيقافُ والرفضُ والإعادةُ وسحبُ الكابتن */
export function AskReason({
  title,
  hint,
  action,
  danger = false,
  onSend,
  onClose,
}: {
  title: ReactNode;
  hint: string;
  action: string;
  danger?: boolean;
  onSend: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const { busy, error, act } = useAct();
  const ready = written(reason);
  return (
    <Modal title={title} onClose={onClose}>
      <Area value={reason} onChange={setReason} label="السبب" placeholder={hint} />
      {error ? <Note tone="no" icon="error">{error}</Note> : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind={danger ? "dg" : "pr"} disabled={!ready} busy={busy} onClick={() => void act(() => onSend(reason.trim()))}>
          {ready ? action : "اكتب السبب"}
        </Btn>
      </div>
    </Modal>
  );
}

/** الخادمُ يطلب ثلاثةَ أحرفٍ على الأقلّ */
export const written = (text: string) => text.trim().length > 2;

// ------------------------------------------------------------------ الأرقام

export function N({ children }: { children: ReactNode }) {
  return <span className="n">{typeof children === "string" || typeof children === "number" ? digits(children) : children}</span>;
}

/** المبلغُ كما يصل من الخادم، وعملتُه أصغر بجانبه */
export function Mo({ v, c }: { v: string; c: Currency }) {
  const label = currencyLabel(c);
  const text = money(v, c);
  const figure = label && text.endsWith(label) ? text.slice(0, text.lastIndexOf(label)).trim() : text;
  return (
    <span className="mo">
      <span className="n">{figure}</span>
      <small>{label}</small>
    </span>
  );
}

/** **علامةُ X**: الأسودُ تجهيزُ المتجر، والبرتقاليُّ طريقُ الكابتن إليه — كما في تطبيقَي المتجر والزبون */
export function XMark({ kitchen, route, size, big = false }: { kitchen: number; route: number; size: number; big?: boolean }) {
  const line = (kind: string, x1: number, x2: number, done: number) => (
    <>
      <line className="t" x1={x1} y1={3} x2={x2} y2={21} pathLength={100} />
      {done ? <line className={kind} x1={x1} y1={3} x2={x2} y2={21} pathLength={100} strokeDasharray={`${done} 100`} /> : null}
    </>
  );
  return (
    <svg
      className={cn("xm", big && "big")}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={4.6}
      strokeLinecap={kitchen && route ? "round" : "butt"}
      aria-hidden="true"
    >
      {line("a", 20, 4, kitchen)}
      {line("b", 4, 20, route)}
    </svg>
  );
}

// ------------------------------------------------------------------ القطع

type ChipTone = "ok" | "wa" | "no" | "ink";

export function Chip({ tone, icon, children }: { tone?: ChipTone; icon?: string; children: ReactNode }) {
  return (
    <span className={cn("ch", tone)}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </span>
  );
}

export function Btn({
  kind = "sc",
  icon,
  small = false,
  wide = false,
  busy = false,
  disabled = false,
  onClick,
  children,
}: {
  kind?: "pr" | "sc" | "dg" | "gh";
  icon?: string;
  small?: boolean;
  wide?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn("btn", kind, small && "sm", wide && "wd")}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function Card({ title, small, end, children }: { title?: ReactNode; small?: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section className="cd cp">
      {title ? (
        <div className="ct0">
          <span role="heading" aria-level={2}>
            {title}
          </span>
          {small ? <small>{small}</small> : null}
          {end ? <span className="end">{end}</span> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export type KvRow = readonly [ReactNode, ReactNode, "tot"?];

export function Kv({ rows }: { rows: readonly KvRow[] }) {
  return (
    <div className="kv">
      {rows.map(([name, value, total], index) => (
        <div key={index} className={total}>
          <span>{name}</span>
          <span>{value}</span>
        </div>
      ))}
    </div>
  );
}

export interface TblRow {
  key: string;
  cells: ReactNode[];
  onOpen?: () => void;
  tone?: "sum";
}

/** الجدول — **وعلى الهاتف كلُّ صفٍّ بطاقة** (`lib/card-tables.ts` يكتب اسمَ العمود على كلِّ خليّة). والعمودُ الذي يبدأ اسمُه بـ`>` في آخر السطر */
export function Tbl({ head, rows }: { head: readonly string[]; rows: readonly TblRow[] }) {
  return (
    <section className="cd tb">
      <table>
        <thead>
          <tr>
            {head.map((name, index) => (
              <th key={index} className={name.startsWith(">") ? "e" : undefined}>
                {name.replace(">", "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={cn(row.onOpen && "go", row.tone)} onClick={row.onOpen}>
              {row.cells.map((cell, index) => (
                <td key={index} className={head[index]?.startsWith(">") ? "e" : undefined}>
                  {index === 0 && row.onOpen ? (
                    <button
                      type="button"
                      className="rb"
                      onClick={(event) => {
                        event.stopPropagation();
                        row.onOpen?.();
                      }}
                    >
                      {cell}
                    </button>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Note({ tone, icon = "info", action, children }: { tone?: ChipTone; icon?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("nt", tone)} role={tone === "no" ? "alert" : undefined}>
      <Icon name={icon} />
      <span className="f1">{children}</span>
      {action}
    </div>
  );
}

export interface Choice<T extends string> {
  key: T;
  label: string;
  count?: number;
}

function Choices<T extends string>({ value, options, onPick, box, item }: { value: T; options: readonly Choice<T>[]; onPick: (key: T) => void; box: string; item: string }) {
  // **المختارُ يُرى كاملاً** — على الهاتف يُمرَّر الصفُّ أفقيّاً، فلا يبقى المفتوحُ مقصوصاً عند الحافة
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [value]);
  return (
    <div className={box} ref={row}>
      {options.map((one) => (
        <button key={one.key} type="button" className={cn(item, value === one.key && "on")} aria-pressed={value === one.key} onClick={() => onPick(one.key)}>
          {one.label}
          {one.count === undefined ? null : <N>{one.count}</N>}
        </button>
      ))}
    </div>
  );
}

export function Seg<T extends string>(props: { value: T; options: readonly Choice<T>[]; onPick: (key: T) => void }) {
  return <Choices {...props} box="sgs" item="" />;
}

export function Pills<T extends string>(props: { value: T; options: readonly Choice<T>[]; onPick: (key: T) => void }) {
  return <Choices {...props} box="pills" item="pl" />;
}

/** خيارٌ من مجموعة — **والمقفلُ يُعرض بقفله ولا يُخفى** */
export function Opt({
  on,
  onPick,
  title,
  small,
  right,
  locked = false,
}: {
  on: boolean;
  onPick: () => void;
  title: ReactNode;
  small?: ReactNode;
  right?: ReactNode;
  locked?: boolean;
}) {
  return (
    <button type="button" className={cn("opt", on && "on")} aria-pressed={on} disabled={locked} onClick={onPick}>
      {locked ? <Icon name="lock" /> : <i />}
      <span className="f1">
        {title}
        {small ? <small>{small}</small> : null}
      </span>
      {right ? <span className="r">{right}</span> : null}
    </button>
  );
}

export function Sw({ on, label, onToggle, disabled = false }: { on: boolean; label: string; onToggle: () => void; disabled?: boolean }) {
  return <button type="button" className={cn("sw", on && "on")} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onToggle} />;
}

export function Num({
  value,
  onChange,
  unit,
  label,
  placeholder,
  disabled = false,
}: {
  value: string;
  onChange: (next: string) => void;
  unit: string;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="num">
      <input
        className="n"
        inputMode="decimal"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(digits(event.target.value).trim())}
      />
      <small className="mu">{unit}</small>
    </label>
  );
}

export function Line({ title, small, children }: { title: ReactNode; small?: ReactNode; children?: ReactNode }) {
  return (
    <div className="st">
      <span className="f1">
        <b>{title}</b>
        {small ? <small>{small}</small> : null}
      </span>
      {children}
    </div>
  );
}

export function Input({
  label,
  value,
  onChange,
  placeholder,
  unit,
  numeric = false,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  unit?: string;
  numeric?: boolean;
  type?: "text" | "date";
}) {
  return (
    <label>
      <span className="fl">{label}</span>
      <span className="in">
        <input
          className={numeric ? "n" : undefined}
          type={type}
          inputMode={numeric ? "decimal" : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(numeric ? digits(event.target.value).trim() : event.target.value)}
        />
        {unit ? <small>{unit}</small> : null}
      </span>
    </label>
  );
}

export function Area({ value, onChange, label, placeholder }: { value: string; onChange: (next: string) => void; label: string; placeholder: string }) {
  return <textarea aria-label={label} placeholder={placeholder} value={value} maxLength={300} onChange={(event) => onChange(event.target.value)} />;
}

export function Step({ no, done, children }: { no: number; done: boolean; children: ReactNode }) {
  return (
    <div className={cn("stp", done && "dn")}>
      <em>{digits(no)}</em>
      {children}
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <section className="cd empty">
      <XMark kitchen={100} route={100} size={84} big />
      <b>{title}</b>
      {hint ? <span className="mu">{hint}</span> : null}
    </section>
  );
}

/** سطرٌ بشريط — **والطولُ من الخادم** (`bar_percent`) */
export function Bar({ name, percent, value }: { name: string; percent: number; value: ReactNode }) {
  return (
    <div className="rw">
      <span>{name}</span>
      <span className="tk">
        <i style={{ width: `${percent}%` }} />
      </span>
      <span>{value}</span>
    </div>
  );
}
