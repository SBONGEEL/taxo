/**
 * **موعدُ دفع الخادم** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦ — لوحةُ https://claude.ai/artifact/KubDnocB7omqKhfhhWP6J2).
 *
 * بطاقةٌ في الرئيسيّة **للمالك وحدَه**: إلى متى الخادمُ مدفوع، وكم بقي؛ وحقلُ التاريخ، و«دفعتُ — مدّد شهراً». والتنبيهُ يأتي من الخادم
 * (`server_payment_due`): قبل ٧ أيّامٍ ثمّ ٣ ثمّ كلَّ يومٍ من يومٍ قبله حتى التأكيد. **لا دفعَ من هنا** — تاريخٌ وتأكيدٌ وحدَهما.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { confirmServerPaid, getServerBilling, saveServerPaidUntil, type ServerBilling } from "@/api/endpoints";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

/** `2026-12-19` ⇐ `19/12/2026` — أرقامٌ لاتينيّة كما في اللوحة كلِّها */
const dmy = (iso: string | null): string => (iso ? iso.split("-").reverse().join("/") : "—");

function standing(left: number | null): { tone: "ok" | "soon" | "late"; pill: string; note: string } {
  if (left === null) return { tone: "soon", pill: "بلا تاريخ", note: "اكتب تاريخَ انتهاء المدفوع ليعمل التنبيه" };
  if (left < 0) return { tone: "late", pill: `متأخّر ${digits(String(-left))} يوم`, note: "الخادمُ قد يتوقّف — ادفع من لوحة المزوِّد ثمّ اضغط «دفعتُ»" };
  if (left === 0) return { tone: "late", pill: "اليوم", note: "آخرُ يومٍ مدفوع — ادفع اليوم" };
  if (left === 1) return { tone: "soon", pill: "غداً", note: "ينتهي المدفوعُ غداً — تنبيهٌ كلَّ يومٍ حتى تؤكّد" };
  if (left <= 7) return { tone: "soon", pill: `بعد ${digits(String(left))} أيام`, note: "قريب — تنبيهٌ قبل 3 أيام ثمّ كلَّ يومٍ من يومٍ قبله" };
  return { tone: "ok", pill: `بعد ${digits(String(left))} يوماً`, note: "لا تنبيهَ قبل 7 أيام من الموعد" };
}

function BillingRow({ row, onSaved }: { row: ServerBilling; onSaved: (next: ServerBilling) => void }) {
  const [value, setValue] = useState(row.paid_until ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setValue(row.paid_until ?? ""), [row.paid_until]);
  const state = standing(row.days_left);
  const run = async (job: () => Promise<ServerBilling>) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await job());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "تعذّر الحفظ — أعد المحاولة");
    } finally {
      setBusy(false);
    }
  };
  const inputId = `srv-paid-${row.provider}`;
  return (
    <div className={`ad-srv ad-srv-${state.tone}`} data-testid={`server-billing-${row.provider}`}>
      <div className="ad-qn-head">
        <span className="ad-qn-icon" aria-hidden>
          <Icon name="event" />
        </span>
        <div className="ad-qn-copy">
          <h2 className="ad-home-box-title">دفعُ الخادم</h2>
          <p className="ad-qn-hint">{row.label}</p>
        </div>
        <span className="ad-srv-pill">{state.pill}</span>
      </div>
      <div className="ad-srv-date">
        <span className="ad-srv-label">مدفوعٌ حتى</span>
        <span className="ad-srv-day" dir="ltr">
          {dmy(row.paid_until)}
        </span>
        <span className="ad-srv-note">{state.note}</span>
      </div>
      <label className="ad-srv-label" htmlFor={inputId}>
        تاريخُ انتهاء المدفوع
      </label>
      <div className="ad-srv-edit">
        <input
          id={inputId}
          type="date"
          className="ad-srv-input"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={busy}
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || value === (row.paid_until ?? "")}
          onClick={() => void run(() => saveServerPaidUntil(row.provider, value || null))}
        >
          حفظ
        </Button>
      </div>
      <Button disabled={busy} onClick={() => void run(() => confirmServerPaid(row.provider))}>
        دفعتُ — مدّد شهراً
      </Button>
      <ErrorNote message={error} />
      <p className="ad-qn-hint">
        {row.confirmed_at
          ? `آخرُ تأكيد: ${dmy(row.confirmed_at.slice(0, 10))}${row.confirmed_by_name ? ` — ${row.confirmed_by_name}` : ""}`
          : "لم يُؤكَّد دفعٌ من اللوحة بعد."}
      </p>
      <p className="ad-qn-hint">
        التنبيه: قبل {digits(String(row.alert_days[0] ?? 7))} أيام ثمّ {digits(String(row.alert_days[1] ?? 3))} ثمّ كلَّ يومٍ من يومٍ قبل
        الموعد حتى تؤكّد — في جرس اللوحة وعلى هاتفك.
      </p>
    </div>
  );
}

export function ServerBillingCard() {
  // **المالكُ بدوره وحدَه — لا نظيرُه الكامل** (أمرُ المالك ١٦/١٢، ٣أ): «لا يراه أيُّ مشرفٍ آخر حتى لو كانت صلاحياته كاملة»؛ والخادمُ يحرس الباب
  const owner = Boolean(useSession().user?.roles?.includes("owner"));
  const [rows, setRows] = useState<ServerBilling[] | null>(null);
  const load = useCallback(() => {
    getServerBilling()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);
  useEffect(() => {
    if (owner) load();
  }, [owner, load]);
  if (!owner || !rows || rows.length === 0) return null;
  return (
    <section className="ad-home-box ad-srv-card" aria-label="موعد دفع الخادم" data-testid="home-server-billing" data-topic-icon="payments">
      {rows.map((row) => (
        <BillingRow
          key={row.provider}
          row={row}
          onSaved={(next) => setRows((current) => (current ?? []).map((item) => (item.provider === next.provider ? next : item)))}
        />
      ))}
    </section>
  );
}
