/** **دفعاتُ كليك — الأردن** (أمرُ المالك ٢٠٢٦-١٢-١٨، `design/OWNER-2026-12-18-CLIQ-JORDAN-ORDER.md`؛ اللوحة
 * https://claude.ai/artifact/DRQypoMoxirJ5pSULPsfBx).
 *
 * **طابورُ «دفعات كليك قيد المراجعة» بالأقدم** — لكلِّ دفعة: الإيصال، ورقمُ المرجع، والمبلغ، وما تُدفع له. **والقرار**: اعتمادٌ بمبلغ كشف
 * الحساب (فيُفعَّل الاشتراكُ أو يُشحن الرصيدُ أو تُشترى الباقة تلقائياً، وتصدر فاتورةٌ برقمٍ متسلسل)، أو رفضٌ بسببٍ يقرؤه صاحبُها.
 * **ومن يعتمد لا يكون صاحبَها** — والخادمُ يردّه، وهنا لا يُرسم الزرّ (`mine`). **ولا تُحذف دفعةٌ أبداً.**
 *
 * **وللمالك وحدَه بطاقةُ الإعداد أعلاها**: معرّفُ كليك واسمُ المستلم والحدّان وزرُّ التشغيل — **يكتبها المالكُ بنفسه، ولا قيمةَ لها في
 * الشيفرة**. ولا تظهر الطريقةُ للناس حتى تكتمل وتُشعل (والخادمُ يرفض الإشعالَ ناقصاً).
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  approveCliqPayment,
  cliqReceiptBlob,
  getCliqSettings,
  listCliqPayments,
  rejectCliqPayment,
  saveCliqSettings,
} from "@/api/endpoints";
import type { CliqPayment, CliqSettings, PaymentRequestStatus } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Pills, Table } from "@/components/Table";
import { Button } from "@/components/ui/Button";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { Field, Switch } from "@/components/ui/Field";
import { MoneyField } from "@/components/ui/Inputs";
import { MediaThumb, MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import { Modal } from "@/components/ui/Modal";
import { PAYMENT_REQUEST_STATUS_LABEL, PAYMENT_REQUEST_STATUS_TONE } from "@/lib/labels";
import { OPEN_MISSING, useOpenParam } from "@/lib/open-param";
import { useActsAsOwner } from "@/lib/permissions";
import { DISPLAY_LOCALE, cn, digits } from "@/lib/utils";

function when(iso: string): string {
  const at = new Date(iso);
  return `${digits(at.toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" }))} ${digits(
    at.toLocaleTimeString(DISPLAY_LOCALE, { hour: "numeric", minute: "2-digit" }),
  )}`;
}

/** **منذ متى تنتظر** — بالساعة أو بالدقيقة */
function age(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `منذ ${digits(String(minutes))} د`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `منذ ${digits(String(hours))} س`;
  return `منذ ${digits(String(Math.round(hours / 24)))} يوم`;
}

const DECIDED_BY: Record<string, string> = { reviewer: "المراجع", owner: "المالك", staff: "الماليّة" };

export function CliqPayScreen() {
  const owner = useActsAsOwner();
  const [filter, setFilter] = useState<PaymentRequestStatus | "all">("pending");
  const [rows, setRows] = useState<CliqPayment[] | null>(null);
  const [open, setOpen] = useState<CliqPayment | null>(null);
  const openMissing = useOpenParam(rows, (row, id) => row.id === id, setOpen);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRows(await listCliqPayments(filter === "all" ? { all: true } : { status: filter }));
  }, [filter]);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة دفعات كليك"));
  }, [load]);

  return (
    <Shell title="دفعات كليك" subtitle="الأردن — تحويلاتٌ يدويّةٌ تنتظر الاعتماد. لا يتحرّك رصيدٌ ولا يُفعَّل اشتراكٌ قبله">
      {owner ? <SettingsCard onSaved={setDone} /> : null}
      <Pills
        value={filter}
        onPick={(key) => setFilter(key as PaymentRequestStatus | "all")}
        options={[
          { key: "pending", label: "قيد المراجعة" },
          { key: "approved", label: PAYMENT_REQUEST_STATUS_LABEL.approved },
          { key: "rejected", label: PAYMENT_REQUEST_STATUS_LABEL.rejected },
          { key: "all", label: "الكل" },
        ]}
      />
      <ErrorNote message={error} />
      <ErrorNote message={openMissing ? OPEN_MISSING : null} />
      <SuccessNote message={done} />
      <div className="mt-12">
        <Table
          search
          columns="1.1fr 0.9fr 1fr 1fr 1.1fr 0.8fr"
          headers={["صاحبها", "المبلغ", "رقم المرجع", "قُدِّمت", "الحالة", ""]}
          rows={rows}
          keyOf={(row) => row.id}
          empty={{ title: "لا دفعات", hint: "يظهر هنا كلُّ تحويلٍ بكليك في الأردن من تقديمه حتى حسمه — الأقدمُ أوّلاً." }}
          render={(row) => (
            <>
              <span className="min-w-0">
                <span className="block truncate text-11.5 text-ink">{row.first_name}</span>
                <span dir="ltr" className="block text-10.5 text-muted">
                  {row.masked_phone}
                </span>
              </span>
              <span>
                <span className="block font-semibold text-ink">{digits(row.amount)}</span>
                <span className="block text-10.5 text-muted">{row.purpose_label}</span>
              </span>
              <span dir="ltr" className="text-muted">
                {row.reference ?? "—"}
              </span>
              <span className="text-muted">
                {when(row.created_at)}
                {row.status === "pending" ? <span className="block text-10.5 font-semibold text-warn">{age(row.created_at)}</span> : null}
              </span>
              <span className={cn("font-semibold", PAYMENT_REQUEST_STATUS_TONE[row.status])}>
                {row.status === "pending" ? "قيد المراجعة" : PAYMENT_REQUEST_STATUS_LABEL[row.status]}
                {row.invoice_number ? (
                  <span dir="ltr" className="block text-10.5 font-normal text-muted">
                    {row.invoice_number}
                  </span>
                ) : null}
                {row.reviewed_at ? (
                  <span className="block text-10.5 font-normal text-muted">
                    {row.reviewed_by ? `${DECIDED_BY[row.reviewed_by] ?? ""} · ` : ""}
                    {when(row.reviewed_at)}
                  </span>
                ) : null}
                {row.rejection_reason ? <span className="block text-10.5 font-normal text-muted">{row.rejection_reason}</span> : null}
              </span>
              <span className="flex justify-end">
                <button type="button" onClick={() => setOpen(row)} className="text-11.5 font-semibold text-ink">
                  {row.status === "pending" ? "مراجعة" : "التفاصيل"}
                </button>
              </span>
            </>
          )}
        />
      </div>
      {open ? (
        <ReviewModal
          row={open}
          onClose={() => setOpen(null)}
          onDone={(message) => {
            setOpen(null);
            setDone(message);
            void load();
          }}
        />
      ) : null}
    </Shell>
  );
}

function ReviewModal({ row, onClose, onDone }: { row: CliqPayment; onClose: () => void; onDone: (message: string) => void }) {
  const media = useMediaCache();
  const [viewing, setViewing] = useState(false);
  const receipt = { key: row.id, label: `إيصال ${row.public_ref}`, load: () => cliqReceiptBlob(row.id) };
  const [credited, setCredited] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = row.status === "pending";

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (approve) {
        const answer = await approveCliqPayment(row.id, credited);
        onDone(`اعتُمدت الدفعة — ${row.purpose_label}${answer.invoice_number ? ` · الفاتورة ${answer.invoice_number}` : ""}`);
      } else {
        await rejectCliqPayment(row.id, reason.trim());
        onDone("رُفضت الدفعة — ويصل صاحبَها السببُ في إشعار");
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر التنفيذ");
    } finally {
      setBusy(false);
    }
  }

  const facts: [string, string, boolean][] = [
    ["المبلغ", digits(row.amount), false],
    ["لِما", row.purpose_label, false],
    ["رقم المرجع", row.reference ?? "—", true],
    ["مرجع TAXO", row.public_ref, true],
    ["صاحبها", row.first_name, false],
    ["هاتفه", row.masked_phone, true],
    ["قُدِّمت", when(row.created_at), false],
    ...(row.invoice_number ? ([["الفاتورة", row.invoice_number, true]] as [string, string, boolean][]) : []),
    ...(row.credited_amount ? ([["المعتمَد", digits(row.credited_amount), false]] as [string, string, boolean][]) : []),
  ];

  return (
    <Modal title={`دفعة كليك ${row.public_ref}`} onClose={onClose} wide>
      <div className="grid gap-8">
        {facts.map(([label, value, ltr]) => (
          <div key={label} className="flex items-baseline justify-between rounded-14 border border-line bg-surface-2 px-14 py-10">
            <span className="text-12 text-muted">{label}</span>
            <span dir={ltr ? "ltr" : undefined} className="text-13 font-semibold text-ink">
              {value}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-14">
        {row.has_receipt ? (
          <MediaThumb cache={media} item={receipt} onOpen={() => setViewing(true)} className="tall" />
        ) : (
          <p className="text-12 text-muted">لا إيصالَ مرفق.</p>
        )}
        {viewing ? (
          <MediaViewer cache={media} items={[receipt]} index={0} onIndex={() => undefined} onClose={() => setViewing(false)} />
        ) : null}
      </div>
      {pending && row.mine ? (
        <p className="mt-14 rounded-14 border border-warn bg-surface-2 px-14 py-12 text-12 leading-note text-ink">
          هذه دفعتُك أنت — يعتمدها موظّفٌ ماليٌّ غيرُك.
        </p>
      ) : null}
      {pending && !row.mine ? (
        <>
          <p className="mt-14 rounded-14 border border-warn bg-surface-2 px-14 py-12 text-12 leading-note text-ink">
            اعتمِد فقط إن وصل المبلغُ في كشف حساب كليك برقم المرجع نفسِه. اكتب المبلغَ كما في الكشف إن خالف ما كُتب هنا؛ وفارغاً يُعتمد بمبلغه.
            الاعتمادُ ينفّذ ما دُفع له تلقائياً ولا يُلغى.
          </p>
          {rejecting ? (
            <Field
              label="سببُ الرفض — يقرؤه صاحبُ الدفعة كما تكتبه"
              name="reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          ) : (
            <div className="mt-10">
              <MoneyField label="المبلغُ كما في كشف الحساب (اختياريّ)" name="credited" value={credited} onChange={setCredited} currency={row.currency} />
            </div>
          )}
        </>
      ) : null}
      <ErrorNote message={error} />
      <div className="mt-18 flex gap-10">
        {pending && !row.mine && !rejecting ? (
          <>
            <Button className="flex-1" size="md" loading={busy} onClick={() => void decide(true)}>
              اعتماد
            </Button>
            <Button className="flex-1" size="md" variant="secondary" onClick={() => setRejecting(true)}>
              رفض
            </Button>
          </>
        ) : null}
        {pending && !row.mine && rejecting ? (
          <Button className="flex-1" size="md" loading={busy} disabled={reason.trim().length < 3} onClick={() => void decide(false)}>
            ارفض بهذا السبب
          </Button>
        ) : null}
        <Button className="flex-1" size="md" variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      </div>
    </Modal>
  );
}

/** **بطاقةُ المالك** — المعرّفُ واسمُ المستلم والحدّان وزرُّ التشغيل؛ يكتبها المالكُ بنفسه */
function SettingsCard({ onSaved }: { onSaved: (message: string) => void }) {
  const [current, setCurrent] = useState<CliqSettings | null>(null);
  const [alias, setAlias] = useState("");
  const [recipient, setRecipient] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fill = useCallback((answer: CliqSettings) => {
    setCurrent(answer);
    setAlias(answer.alias ?? "");
    setRecipient(answer.recipient ?? "");
    setMin(answer.min_amount ?? "");
    setMax(answer.max_amount ?? "");
    setEnabled(answer.enabled);
  }, []);

  useEffect(() => {
    getCliqSettings()
      .then(fill)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الإعداد"));
  }, [fill]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      fill(
        await saveCliqSettings({
          alias: alias.trim() || null,
          recipient: recipient.trim() || null,
          min_amount: min.trim() || null,
          max_amount: max.trim() || null,
          enabled,
        }),
      );
      onSaved(enabled ? "حُفظ — والدفعُ بكليك ظاهرٌ للناس في الأردن" : "حُفظ — والدفعُ بكليك مخفيٌّ عن الناس");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-16 rounded-18 border border-line bg-surface px-16 py-14">
      <div className="mb-10 flex items-baseline justify-between gap-10">
        <h2 className="text-14 font-bold text-ink">إعداد كليك — للمالك وحدَه</h2>
        <span className={cn("text-11.5 font-semibold", current?.enabled ? "text-ok" : "text-muted")}>
          {current === null ? "" : current.enabled ? "ظاهرٌ للناس" : current.configured ? "مكتمل · مخفيّ" : "لم يُضبط · مخفيّ"}
        </span>
      </div>
      <div className="grid gap-10 md:grid-cols-2">
        <Field
          label="معرّف كليك (Alias)"
          name="cliq_alias"
          dir="ltr"
          autoComplete="off"
          value={alias}
          onChange={(event) => setAlias(event.target.value.toUpperCase())}
        />
        <Field label="اسمُ المستلم كما يظهر في كليك" name="cliq_recipient" value={recipient} onChange={(event) => setRecipient(event.target.value)} />
        <div className="grid grid-cols-2 gap-10 md:col-span-2">
          <MoneyField label="أقلُّ مبلغ" name="min_amount" value={min} onChange={setMin} currency={current?.currency} />
          <MoneyField label="أكثرُ مبلغ" name="max_amount" value={max} onChange={setMax} currency={current?.currency} />
        </div>
      </div>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-10">
        <Switch checked={enabled} onChange={setEnabled} label="أظهِر الدفعَ بكليك للناس في تطبيقَي الراكب والكابتن" />
        <Button size="md" loading={busy} onClick={() => void save()}>
          حفظ
        </Button>
      </div>
      <ErrorNote message={error} />
    </section>
  );
}
