/** **الحسابات** (أمرُ المالك ٢٠٢٦-١٢-١٣، ٤ج — SPEC §١٦٧، لوحةُ التصميم المعتمدة 7nQtGephB7z4yH8vzYUXbv «PanelAccounts»).
 *
 * **مبنيّةٌ على «ماليّة الدولة» لا بجانبها**: كلُّ رقمٍ من كتالوجها أو من دفتر الباقات أو من المصاريف اليدويّة — دولةٌ وعملتُها وحدَها.
 * الدخل · المصاريف · صافي الربح، ثمّ «لي» و«عليّ» و«من يريد منّي». **و«كيلومتراتُ باقاتٍ لم تُستعمل» = «باقية علينا» في باقات الركّاب حرفاً.**
 * والمصروفُ اليدويُّ قيدٌ لا يُعدَّل ولا يُحذف؛ والتصحيحُ مصروفٌ سالبٌ بسببه. **والتصديرُ** ملفُّ CSV يفتحه Excel، والطباعةُ PDF.
 */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { accountsView, addAccountsExpense, type AccountsLine, type AccountsView } from "@/api/endpoints";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { day, money, sinceNow } from "@/lib/format";
import { FormErrors, useFormError } from "@/lib/form-errors";

const PERIODS: { value: string; label: string }[] = [
  { value: "today", label: "اليوم" },
  { value: "week", label: "الأسبوع" },
  { value: "month", label: "الشهر" },
];
const CATEGORY_LABEL: Record<string, string> = {
  server: "الخادم",
  license: "الترخيص",
  salaries: "الرواتب",
  marketing: "التسويق",
  gateway_fees: "رسومُ بوّابات الدفع",
  other: "أخرى",
};

function Lines({ lines, currency }: { lines: AccountsLine[]; currency: string }) {
  return (
    <ul className="flex flex-col">
      {lines.map((line) => (
        <li key={line.key} className="flex min-h-44 items-center justify-between gap-10 border-b border-line py-6 text-13 last:border-b-0">
          <span>
            {line.label}
            <small className="block text-11 text-muted">{line.hint}</small>
          </span>
          <b className="shrink-0">{money(line.amount, currency)}</b>
        </li>
      ))}
    </ul>
  );
}

function csvOf(view: AccountsView): string {
  const rows: string[][] = [["القسم", "البند", "المبلغ", view.currency]];
  const add = (section: string, lines: AccountsLine[]) => lines.forEach((line) => rows.push([section, line.label, line.amount, ""]));
  add("الدخل", view.income);
  rows.push(["الدخل", "المجموع", view.income_total, ""]);
  add("المصاريف", view.expenses);
  rows.push(["المصاريف", "المجموع", view.expense_total, ""]);
  rows.push(["", "صافي الربح", view.net, ""]);
  add("لي", view.receivable);
  add("عليّ", view.payable);
  rows.push(["من يريد منّي", "طلباتُ سحبٍ منتظرة", view.withdrawals_total, ""]);
  add("شحنُ المحافظ", view.topups);
  view.manual_expenses.forEach((row) => rows.push(["مصروفٌ يدويّ", `${row.spent_on} ${CATEGORY_LABEL[row.category] ?? row.category} ${row.note ?? ""}`, row.amount, ""]));
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

export function AccountsScreen() {
  const { country } = useCountry();
  const form = useFormError();
  const [period, setPeriod] = useState("month");
  const [view, setView] = useState<AccountsView | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expense, setExpense] = useState<{ spent_on: string; category: string; amount: string; note: string } | null>(null);

  const load = useCallback(async () => setView(await accountsView(country, period)), [country, period]);

  useEffect(() => {
    setView(null);
    load().catch((caught) => form.capture(caught, "تعذّر قراءة الحسابات"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const exportCsv = () => {
    if (!view) return;
    const blob = new Blob(["﻿", csvOf(view)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `taxo-accounts-${view.country}-${view.from}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const saveExpense = async () => {
    if (!expense) return;
    setBusy(true);
    try {
      await addAccountsExpense(country, { ...expense, note: expense.note.trim() || null });
      setExpense(null);
      setDone("سُجّل المصروف — لا يُعدَّل ولا يُحذف، والتصحيحُ مصروفٌ سالبٌ بسببه.");
      form.clear();
      await load();
    } catch (caught) {
      form.capture(caught, "تعذّر تسجيل المصروف");
    } finally {
      setBusy(false);
    }
  };

  const currency = view?.currency ?? "";
  const netNegative = view ? view.net.startsWith("-") : false;

  return (
    <FormErrors value={form.field}>
      <Shell
        title="الحسابات"
        subtitle="الدخلُ والمصاريفُ وما لي وما عليّ — دولةٌ وعملتُها وحدَها، ومن أرقام «ماليّة الدولة» نفسِها."
        actions={
          <div className="flex flex-wrap items-center gap-8">
            <div className="flex gap-4 rounded-14 bg-surface-2 p-4" role="group" aria-label="الفترة">
              {PERIODS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={period === option.value}
                  className={`min-h-40 rounded-10 px-12 text-13 ${period === option.value ? "bg-surface font-semibold" : "text-muted"}`}
                  onClick={() => setPeriod(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!view}>
              Excel
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.print()} disabled={!view}>
              PDF
            </Button>
          </div>
        }
      >
        <ErrorNote message={form.message} />
        <SuccessNote message={done} />
        {view === null ? (
          <Spinner />
        ) : (
          <div className="flex flex-col gap-12" data-testid="accounts">
            <p className="text-12 text-muted">
              من {day(view.from)} حتى {day(view.to)} · {currency}
            </p>
            <div className="grid gap-12 md:grid-cols-3">
              <div className="flex flex-col gap-2 rounded-16 border border-line bg-surface p-16">
                <span className="text-13 font-semibold">الدخل</span>
                <span className="text-11 text-muted">ما صار لـTAXO في الفترة — لا يدخله مالُ المحافظ ولا الباقاتُ قبل استعمالها</span>
                <span className="mt-4 text-26 font-bold">{money(view.income_total, currency)}</span>
              </div>
              <div className="flex flex-col gap-2 rounded-16 border border-line bg-surface p-16">
                <span className="text-13 font-semibold">المصاريف</span>
                <span className="text-11 text-muted">ما خرج في الفترة، ومنه أجورُ رحلات الباقات للكباتن</span>
                <span className="mt-4 text-26 font-bold">{money(view.expense_total, currency)}</span>
              </div>
              <div className={`flex flex-col gap-2 rounded-16 border bg-surface p-16 ${netNegative ? "border-danger" : "border-ok"}`}>
                <span className={`text-13 font-semibold ${netNegative ? "text-danger" : "text-ok"}`}>صافي الربح</span>
                <span className="text-11 text-muted">الدخل − المصاريف</span>
                <span className={`mt-4 text-26 font-bold ${netNegative ? "text-danger" : "text-ok"}`}>{money(view.net, currency)}</span>
              </div>
            </div>

            <div className="grid gap-12 lg:grid-cols-3">
              <section className="rounded-16 border border-line bg-surface px-16 py-12">
                <h2 className="mb-4 text-16 font-bold">
                  لي <span className="text-12 font-normal text-muted">· ما لم يصلني بعد</span>
                </h2>
                <Lines lines={view.receivable} currency={currency} />
              </section>
              <section className="rounded-16 border border-line bg-surface px-16 py-12">
                <h2 className="mb-4 text-16 font-bold">
                  عليّ <span className="text-12 font-normal text-muted">· مالُ غيري عندي</span>
                </h2>
                <Lines lines={view.payable} currency={currency} />
              </section>
              <section className="rounded-16 border border-accent bg-[var(--t2-accent-soft)] px-16 py-12">
                <h2 className="mb-4 text-16 font-bold">
                  من يريد منّي{" "}
                  <span className="text-12 font-normal text-muted">
                    · طلباتُ سحبٍ منتظرة · {money(view.withdrawals_total, currency)}
                  </span>
                </h2>
                <ul className="flex flex-col">
                  {view.withdrawals.map((row) => (
                    <li key={row.id} className="flex min-h-44 items-center justify-between gap-8 border-b border-line text-13 last:border-b-0">
                      <span className="flex-1">
                        {row.name} · {sinceNow(row.since)}
                      </span>
                      <b>{money(row.amount, currency)}</b>
                    </li>
                  ))}
                  {view.withdrawals.length === 0 ? <li className="py-8 text-13 text-muted">لا طلباتِ سحبٍ منتظرة.</li> : null}
                </ul>
                <Link to="/finance" className="mt-8 inline-flex min-h-40 items-center text-13 font-semibold text-accent">
                  الاعتمادُ والرفضُ في «المحافظ والسحب» ←
                </Link>
              </section>
            </div>

            <div className="grid gap-12 lg:grid-cols-2">
              <section className="rounded-16 border border-line bg-surface px-16 py-12">
                <h2 className="mb-4 text-16 font-bold">الدخلُ حسب المصدر</h2>
                <Lines lines={view.income} currency={currency} />
              </section>
              <section className="rounded-16 border border-line bg-surface px-16 py-12">
                <div className="mb-4 flex items-center justify-between gap-8">
                  <h2 className="text-16 font-bold">المصاريف</h2>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setExpense({ spent_on: view.to, category: "server", amount: "", note: "" })}
                  >
                    + مصروفٌ يدويّ
                  </Button>
                </div>
                <Lines lines={view.expenses} currency={currency} />
                {expense ? (
                  <div className="mt-8 flex flex-wrap items-end gap-8 rounded-12 bg-surface-2 p-8">
                    <Field label="التاريخ" type="date" dir="ltr" value={expense.spent_on} onChange={(e) => setExpense({ ...expense, spent_on: e.target.value })} />
                    <Select label="البند" value={expense.category} onChange={(e) => setExpense({ ...expense, category: e.target.value })}>
                      {view.expense_categories.map((key) => (
                        <option key={key} value={key}>
                          {CATEGORY_LABEL[key] ?? key}
                        </option>
                      ))}
                    </Select>
                    <Field label={`المبلغ (${currency})`} dir="ltr" inputMode="decimal" value={expense.amount} onChange={(e) => setExpense({ ...expense, amount: e.target.value })} />
                    <Field label="ملاحظة (والسببُ إن كان تصحيحاً سالباً)" value={expense.note} maxLength={500} onChange={(e) => setExpense({ ...expense, note: e.target.value })} />
                    <Button size="sm" onClick={() => void saveExpense()} disabled={busy || !expense.amount}>
                      تسجيل
                    </Button>
                  </div>
                ) : null}
                {view.manual_expenses.length > 0 ? (
                  <ul className="mt-8 flex flex-col gap-4 text-12 text-muted">
                    {view.manual_expenses.map((row) => (
                      <li key={row.id} className="flex justify-between gap-8">
                        <span>
                          {day(row.spent_on)} · {CATEGORY_LABEL[row.category] ?? row.category}
                          {row.note ? ` · ${row.note}` : ""}
                        </span>
                        <span>{money(row.amount, currency)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            </div>

            <section className="rounded-16 border border-line bg-surface px-16 py-12">
              <h2 className="mb-4 text-16 font-bold">شحنُ المحافظ في الفترة</h2>
              <Lines lines={view.topups} currency={currency} />
              <p className="mt-6 text-12 text-muted">
                هذا مالُ الركّاب والكباتن في محافظهم — يظهر في «عليّ» لا في الدخل. ورصيدُ الحساب البنكيّ لا يقرؤه النظام.
              </p>
            </section>
          </div>
        )}
      </Shell>
    </FormErrors>
  );
}
