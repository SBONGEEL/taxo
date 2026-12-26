/** **البلاغاتُ والقرارات** — بلاغُ الزبون عن طلبٍ وصل، والطلبُ الذي لم يُسلَّم. **كلُّ قرارٍ بيد المشرف وبسببٍ مكتوب** (قرارُ المالك في الأمر السادس).
 *
 * والأرقامُ كلُّها من الخادم: ما يُردّ، وما يبقى للمتجر، ومن يأخذ ماذا في كلِّ خيار. **وما لم يعتمده المالكُ يظهر مقفلاً ولا يُخفى.**
 */

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import type { DeliveryDispute, DeliveryReport, DeliveryReportQuote, DisputeOption } from "@/api/delivery-types";
import {
  decideDeliveryDispute,
  decideDeliveryReport,
  deliveryDisputePhotoBlob,
  deliveryReportPhotoBlob,
  getDeliveryOrder,
  listDeliveryDisputes,
  listDeliveryReports,
  quoteDeliveryReport,
  setDeliveryCustomerCash,
} from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { MediaThumb, MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import type { MediaItem } from "@/components/ui/MediaViewer";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention, useDeliveryAttention } from "@/lib/delivery-attention";
import { isZeroAmount, money } from "@/lib/format";
import { USERS_MANAGE, useActsAsOwner, useHolds } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { lines } from "./Now";
import { Area, AskReason, Btn, Card, Chip, Empty, Kv, Line, Mo, N, Note, Opt, Page, Pills, Seg, Step, Tbl, Wait, said, tell, useAct, useLoad, useNow, written } from "./kit";
import { Shortages } from "./Shortages";
import { RESOLVE, deadline, no, paid, plain, when } from "./words";

type Tab = "reports" | "undelivered" | "short";

export function DeliveryDecisionsScreen() {
  const { country } = useCountry();
  const [params, setParams] = useSearchParams();
  const [done, setDone] = useState<"open" | "decided">("open");
  const waiting = useDeliveryAttention(country, true, 60);
  const asked = params.get("tab");
  const tab: Tab = asked === "undelivered" || asked === "short" ? asked : "reports";
  return (
    <Page title="البلاغات والقرارات" sub={tab === "reports" ? "كل بلاغ ينتظر قرارك" : "كل طلب ينتظر قرارك"}>
      <Seg<Tab>
        value={tab}
        onPick={(key) => setParams(key === "reports" ? {} : { tab: key }, { replace: true })}
        options={[
          { key: "reports", label: "بلاغات الزبائن", count: waiting?.reports_open },
          { key: "undelivered", label: "طلبات لم تُسلَّم", count: waiting?.disputes_open },
          { key: "short", label: "المبلغ ناقص", count: waiting?.orders_short_paid },
        ]}
      />
      <Pills
        value={done}
        onPick={setDone}
        options={[
          { key: "open", label: "تنتظر القرار" },
          { key: "decided", label: "قُرّرت" },
        ]}
      />
      {tab === "reports" ? (
        <Reports key={done} country={country} state={done} />
      ) : tab === "undelivered" ? (
        <Undelivered key={done} country={country} state={done} />
      ) : (
        <Shortages key={done} country={country} state={done} />
      )}
    </Page>
  );
}

function Due({ by, overdue }: { by: string; overdue: boolean }) {
  const now = useNow(30);
  return overdue ? (
    <Chip tone="no" icon="schedule">
      {deadline(by, now)}
    </Chip>
  ) : (
    <>{deadline(by, now)}</>
  );
}

const DECIDED: Record<string, string> = { full: "رُدّ المبلغ كاملاً", partial: "رُدّ جزء منه", rejected: "لم يُردّ شيء" };
const payer = (key: string | null) => (key === "store" ? "المتجر" : key === "taxo" ? "TAXO" : "لا أحد");

function Reports({ country, state }: { country: CountryCode; state: string }) {
  const go = useNavigate();
  const list = useLoad(() => listDeliveryReports(country, state), [country, state], 60);
  if (!list.data) return <Wait error={list.error} retry={() => void list.reload()} />;
  if (!list.data.length) return <Empty title={state === "open" ? "لا بلاغات تنتظر" : "لم يُقرَّر بلاغ بعد"} />;
  const open = state === "open";
  return (
    <Tbl
      head={["الطلب", "المشكلة", "الزبون", "المتجر", open ? "الموعد" : "القرار", ">دفع", ""]}
      rows={list.data.map((report) => {
        const show = () => go(`/delivery/reports/${report.id}`);
        return {
          key: report.id,
          onOpen: show,
          cells: [
            <span key="n">
              <N>{no(report.order_no)}</N>
              <small className="s">{when(report.opened_at)}</small>
            </span>,
            <span key="w">
              <b>{plain(report.reason_text)}</b>
              {report.note ? <small className="s">{report.note}</small> : null}
            </span>,
            report.customer.name,
            report.merchant_name,
            open ? <Due key="d" by={report.decide_by} overdue={report.is_overdue} /> : (DECIDED[report.decision ?? ""] ?? report.decision),
            <span key="t">
              <Mo v={report.total} c={report.currency} />
              <small className="s">{paid(report.payment_method)}</small>
            </span>,
            <Btn key="b" kind={open ? "pr" : "sc"} small onClick={show}>
              {open ? "قرّر" : "افتح"}
            </Btn>,
          ],
        };
      })}
    />
  );
}

function Undelivered({ country, state }: { country: CountryCode; state: string }) {
  const go = useNavigate();
  const list = useLoad(() => listDeliveryDisputes(country, state), [country, state], 60);
  if (!list.data) return <Wait error={list.error} retry={() => void list.reload()} />;
  if (!list.data.length) return <Empty title={state === "open" ? "لا طلبات تنتظر قراراً" : "لم يُقرَّر شيء بعد"} />;
  const open = state === "open";
  return (
    <Tbl
      head={["الطلب", "السبب", "الزبون", "الكابتن", "المتجر", open ? "الموعد" : "القرار", ">الطلب بـ", ""]}
      rows={list.data.map((row) => {
        const show = () => go(`/delivery/reports/undelivered/${row.id}`);
        return {
          key: row.id,
          onOpen: show,
          cells: [
            <span key="n">
              <N>{no(row.order_no)}</N>
              <small className="s">{when(row.opened_at)}</small>
            </span>,
            <span key="w">
              <b>{plain(row.reason_text)}</b>
              {row.note ? <small className="s">{row.note}</small> : null}
            </span>,
            row.customer.name,
            row.captain.name,
            row.merchant_name,
            open ? <Due key="d" by={row.decide_by} overdue={row.is_overdue} /> : plain(row.decided_title ?? "—"),
            <span key="t">
              <Mo v={row.total} c={row.currency} />
              <small className="s">{paid(row.payment_method)}</small>
            </span>,
            <Btn key="b" kind={open ? "pr" : "sc"} small onClick={show}>
              {open ? "قرّر" : "افتح"}
            </Btn>,
          ],
        };
      })}
    />
  );
}

/** لا بابَ لسطرٍ واحد: يُقرأ من قائمته — المنتظرُ أوّلاً ثمّ المقرَّر */
async function pick<T extends { id: string }>(list: (state: string) => Promise<T[]>, id: string): Promise<T | "missing"> {
  for (const state of ["open", "decided"]) {
    const found = (await list(state)).find((one) => one.id === id);
    if (found) return found;
  }
  return "missing";
}

function Photos({ items }: { items: MediaItem[] }) {
  const cache = useMediaCache();
  const [seen, setSeen] = useState<number | null>(null);
  return (
    <>
      <div className="ops c3">
        {items.map((item, index) => (
          <MediaThumb key={item.key} cache={cache} item={item} onOpen={() => setSeen(index)} className="pht" />
        ))}
      </div>
      {seen !== null ? <MediaViewer cache={cache} items={items} index={seen} onIndex={setSeen} onClose={() => setSeen(null)} /> : null}
    </>
  );
}

function OrderCard({ id }: { id: string }) {
  const order = useLoad(() => getDeliveryOrder(id), [id]);
  if (!order.data) return <Wait error={order.error} retry={() => void order.reload()} />;
  return (
    <Card
      title={
        <>
          الطلب <N>{no(order.data.order_no)}</N>
        </>
      }
    >
      <Kv rows={lines(order.data)} />
    </Card>
  );
}

// ------------------------------------------------------------------ بلاغُ الزبون

const REPORTS = { to: "/delivery/reports", label: "البلاغات" };

export function DeliveryReportScreen() {
  const { country } = useCountry();
  const { id = "" } = useParams();
  const { data, error, reload } = useLoad(() => pick((state) => listDeliveryReports(country, state), id), [country, id]);
  if (!data || data === "missing")
    return (
      <Page title="البلاغ" back={REPORTS}>
        {data ? <Empty title="لا نجد هذا البلاغ" hint="تأكّد من الدولة المختارة أعلى الصفحة" /> : <Wait error={error} retry={() => void reload()} />}
      </Page>
    );
  const items: MediaItem[] = Array.from({ length: data.photo_count }, (_, index) => ({
    key: `${data.id}:${index}`,
    label: "صورة البلاغ",
    load: () => deliveryReportPhotoBlob(data.id, index + 1),
  }));
  return (
    <Page title={`بلاغ ${data.customer.name}`} back={REPORTS} sub={`${data.merchant_name}، ${when(data.opened_at)}`}>
      <div className="two">
        <div className="col">
          <Card title={plain(data.reason_text)} end={data.decided_at ? undefined : <Due by={data.decide_by} overdue={data.is_overdue} />}>
            <div className="col">
              {data.note ? <span>«{data.note}»</span> : null}
              {items.length ? <Photos items={items} /> : <Note icon="photo_camera">لم يرفق الزبون صورة. النقص لا يحتاج صورة.</Note>}
            </div>
          </Card>
          <OrderCard id={data.order_id} />
          <Card title="قبل أن تقرّر">
            <Kv
              rows={[
                [`بلاغات ${data.customer.name} السابقة`, <N key="c">{data.customer_report_count}</N>],
                ["بلاغات على المتجر هذا الشهر", <N key="m">{data.merchant_report_count}</N>],
                ["المتجر", data.merchant_name],
                ["سُلّم الطلب", data.delivered_at ? when(data.delivered_at) : "—"],
              ]}
            />
          </Card>
        </div>
        {data.decided_at ? <ReportDecided report={data} /> : <ReportForm report={data} country={country} />}
      </div>
    </Page>
  );
}

function ReportDecided({ report }: { report: DeliveryReport }) {
  return (
    <Card title="القرار" end={<Chip tone="ok" icon="check">{DECIDED[report.decision ?? ""] ?? report.decision}</Chip>}>
      <Kv
        rows={[
          ["رُدّ إلى محفظة الزبون", <Mo key="r" v={report.refund_amount} c={report.currency} />],
          ["دفعه", payer(report.paid_by)],
          ["قرّره", report.decided_by_name ?? "—"],
          ["متى", report.decided_at ? when(report.decided_at) : "—"],
          ["السبب", report.decision_note ?? "—"],
        ]}
      />
    </Card>
  );
}

/** ما سيقع لو قُرّر هكذا — يُسأل الخادمُ بعد سكون الكتابة، **ولا يُحسب هنا** */
function useQuote(id: string, decision: string | null, amount: string) {
  const [quote, setQuote] = useState<DeliveryReportQuote | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    setQuote(null);
    setRefused(null);
    if (!decision || decision === "rejected" || (decision === "partial" && !amount)) return;
    let live = true;
    const timer = window.setTimeout(
      () =>
        void quoteDeliveryReport(id, decision, decision === "partial" ? amount : undefined)
          .then((answer) => live && setQuote(answer))
          .catch((caught: unknown) => live && setRefused(said(caught))),
      decision === "partial" ? 350 : 0,
    );
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [id, decision, amount]);
  return { quote, refused };
}

function ReportForm({ report, country }: { report: DeliveryReport; country: CountryCode }) {
  const go = useNavigate();
  const mayDecide = useHolds(RESOLVE) === true;
  const [decision, setDecision] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [by, setBy] = useState<"store" | "taxo" | null>(null);
  const [note, setNote] = useState("");
  const items = useLoad(() => getDeliveryOrder(report.order_id), [report.order_id]);
  const { quote, refused } = useQuote(report.id, decision, amount);
  const { busy, error, act } = useAct();
  const c = report.currency;
  const refunds = decision === "full" || decision === "partial";
  const short = quote !== null && !quote.store_can_pay;
  const from = short && by === "store" ? null : by;
  const ready = decision === "rejected" ? written(note) : refunds && quote !== null && from !== null && written(note);
  const label = !mayDecide
    ? "القرار لمن يفصل النزاعات"
    : !decision
      ? "اختر القرار"
      : refunds && !quote
        ? decision === "partial"
          ? "اكتب المبلغ المردود"
          : "لحظة"
        : refunds && !from
          ? "اختر من يدفع"
          : !written(note)
            ? "اكتب السبب"
            : quote && refunds
              ? `ردّ ${money(quote.refund_amount, c)} على ${payer(from)}`
              : "ارفض البلاغ";
  const send = () =>
    act(async () => {
      if (!decision) return;
      await decideDeliveryReport(report.id, {
        decision,
        refund_amount: decision === "partial" ? amount : null,
        paid_by: refunds ? from : null,
        note: note.trim(),
      });
      void refreshDeliveryAttention(country);
      tell(refunds ? "وصل المبلغ إلى محفظة الزبون" : "رُفض البلاغ، ووصل الردّ إلى الزبون");
      go("/delivery/reports");
    });
  return (
    <Card>
      <Step no={1} done={decision !== null}>
        القرار
      </Step>
      <div className="ops">
        <Opt on={decision === "full"} onPick={() => setDecision("full")} title="ردّ المبلغ كاملاً" right={<Mo v={report.total} c={c} />} />
        <Opt on={decision === "partial"} onPick={() => setDecision("partial")} title="ردّ جزءاً منه" />
        {decision === "partial" ? (
          <>
            {items.data ? (
              <Pills
                value={amount}
                onPick={setAmount}
                options={items.data.items.map((item) => ({ key: item.line_total, label: `${item.item_name} ${money(item.line_total, c)}` }))}
              />
            ) : null}
            <label className="in">
              <input
                className="n"
                inputMode="decimal"
                aria-label="المبلغ المردود"
                placeholder="المبلغ"
                value={amount}
                onChange={(event) => setAmount(digits(event.target.value).trim())}
              />
              <small>أقل من {money(report.total, c)}</small>
            </label>
          </>
        ) : null}
        <Opt on={decision === "rejected"} onPick={() => setDecision("rejected")} title="لا نردّ شيئاً" />
        {refused ? (
          <Note tone="no" icon="error">
            {refused}
          </Note>
        ) : null}
      </div>
      {decision === "rejected" ? null : (
        <>
          <Step no={2} done={from !== null}>
            من يدفع؟
          </Step>
          <div className="ops c2 k2">
            <Opt
              on={from === "store"}
              onPick={() => setBy("store")}
              locked={short}
              title="المتجر"
              small={
                <>
                  المتاح له {money(quote?.store_balance ?? report.store_balance, c)}
                  {short ? "، لا يكفي" : ""}
                </>
              }
            />
            <Opt on={from === "taxo"} onPick={() => setBy("taxo")} title="TAXO" small="من مال الشركة" />
          </div>
        </>
      )}
      <Step no={decision === "rejected" ? 2 : 3} done={written(note)}>
        السبب
      </Step>
      <Area value={note} onChange={setNote} label="السبب" placeholder={from === "store" ? "يراه المشرفون والمتجر" : "يراه المشرفون"} />
      <div className="gap">
        {refunds && quote && from ? (
          <Note tone="ok" icon="account_balance_wallet">
            يصل {money(quote.refund_amount, c)} إلى محفظة {report.customer.name}
            {report.payment_method === "cash" ? " مع أن الدفع كان نقداً" : ""}
            {from === "store"
              ? `، ويظهر في كشف المتجر. يبقى له ${money(quote.store_left_amount, c)}.`
              : "، والمتجر لا يُخصم منه شيء."}
          </Note>
        ) : null}
        {error ? (
          <Note tone="no" icon="error">
            {error}
          </Note>
        ) : null}
        <Btn kind="pr" wide icon={ready && mayDecide ? "check" : undefined} disabled={!ready || !mayDecide} busy={busy} onClick={() => void send()}>
          {label}
        </Btn>
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ طلبٌ لم يُسلَّم

const UNDELIVERED = { to: "/delivery/reports?tab=undelivered", label: "طلبات لم تُسلَّم" };

export function DeliveryDisputeScreen() {
  const { country } = useCountry();
  const { id = "" } = useParams();
  const { data, error, reload } = useLoad(() => pick((state) => listDeliveryDisputes(country, state), id), [country, id]);
  if (!data || data === "missing")
    return (
      <Page title="لم يُسلَّم" back={UNDELIVERED}>
        {data ? <Empty title="لا نجد هذا الطلب" hint="تأكّد من الدولة المختارة أعلى الصفحة" /> : <Wait error={error} retry={() => void reload()} />}
      </Page>
    );
  const cash = data.payment_method === "cash";
  const called = data.kind === "merchant_cancel";
  const c = data.currency;
  return (
    <Page
      title={called ? `ألغاه المتجر ${no(data.order_no)}` : `لم يُسلَّم ${no(data.order_no)}`}
      back={UNDELIVERED}
      sub={`${data.merchant_name}، ${when(data.opened_at)}`}
    >
      <div className="two w">
        <div className="col">
          <Card title={plain(data.reason_text)} end={data.decided_at ? undefined : <Due by={data.decide_by} overdue={data.is_overdue} />}>
            <div className="col">
              {data.note ? <Note icon={called ? "storefront" : "call"}>{data.note}</Note> : null}
              {data.has_photo ? (
                <Photos items={[{ key: data.id, label: "صورة من الكابتن", load: () => deliveryDisputePhotoBlob(data.id) }]} />
              ) : null}
              <Kv
                rows={[
                  ["الزبون", data.customer.name],
                  ["الكابتن", data.captain.name],
                  [cash && !called ? "دفع الكابتن للمتجر من جيبه" : "حقّ المتجر", <Mo key="g" v={data.merchant_net} c={c} />],
                  ["أجر التوصيل", <Mo key="f" v={data.delivery_fee} c={c} />],
                  [cash ? "كان الزبون سيدفع نقداً" : "دفع الزبون من محفظته", <Mo key="t" v={data.total} c={c} />, "tot"],
                ]}
              />
            </div>
          </Card>
          <Card title="أين الطلب الآن؟">
            <Kv
              rows={[
                called
                  ? ["عند المتجر", "ألغاه والكابتن في الطريق، ورُدّ للزبون ما دفعه"]
                  : ["مع الكابتن", data.decided_at ? data.captain.name : `${data.captain.name}، ينتظر قرارك`],
              ]}
            />
          </Card>
          <CustomerCash dispute={data} onChanged={() => void reload()} />
        </div>
        {data.decided_at ? (
          <Card title="القرار" end={<Chip tone="ok" icon="check">قُرّر</Chip>}>
            <Kv
              rows={[
                ["ما قُرّر", plain(data.decided_title ?? "—")],
                ["متى", when(data.decided_at)],
                ["السبب", data.decision_note ?? "—"],
              ]}
            />
          </Card>
        ) : (
          <DisputeForm dispute={data} country={country} />
        )}
      </div>
    </Page>
  );
}

/** من يأخذ ماذا لو اختير — والطرفُ الذي لا يصله شيءٌ يُقال بصفره */
function Outcome({ option, dispute }: { option: DisputeOption; dispute: DeliveryDispute }): ReactNode {
  const c = dispute.currency;
  const bears = option.taxo_amount.startsWith("-");
  return (
    <div className="nt ok">
      <span className="f1">
        <Kv
          rows={[
            ["يُردّ إلى الزبون", <Mo key="r" v={option.refund_amount} c={c} />],
            ["يصل المتجر", <Mo key="s" v={option.store_amount} c={c} />],
            ...(isZeroAmount(option.store_charge_amount) ? [] : [["يُخصم من المتجر", <Mo key="x" v={option.store_charge_amount} c={c} />] as const]),
            ["يصل الكابتن", <Mo key="k" v={option.captain_amount} c={c} />],
            [bears ? "تدفعه TAXO من مالها" : "يبقى لـTAXO", <Mo key="t" v={option.taxo_amount.replace("-", "")} c={c} />, "tot"],
          ]}
        />
      </span>
    </div>
  );
}

function DisputeForm({ dispute, country }: { dispute: DeliveryDispute; country: CountryCode }) {
  const go = useNavigate();
  const owner = useActsAsOwner();
  const mayDecide = useHolds(RESOLVE) === true;
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  const locked = dispute.options.some((option) => !option.approved);
  const ready = mayDecide && picked !== null && written(note);
  const send = () =>
    act(async () => {
      if (!picked) return;
      await decideDeliveryDispute(dispute.id, picked, note.trim());
      void refreshDeliveryAttention(country);
      tell(picked === "retry" ? "عاد الطلب إلى الكابتن ليحاول ثانية" : "ثُبّت القرار، ووصل الخبر إلى أطرافه");
      go("/delivery/reports?tab=undelivered");
    });
  return (
    <Card>
      <Step no={1} done={picked !== null}>
        القرار
      </Step>
      <div className="ops">
        {dispute.options.map((option) => (
          <div key={option.key} className="ops">
            <Opt
              on={picked === option.key}
              onPick={() => setPicked(option.key)}
              title={plain(option.title)}
              small={option.approved ? undefined : "ينتظر اعتماد المالك من الإعدادات"}
              locked={!option.approved}
            />
            {picked === option.key && option.key !== "retry" ? <Outcome option={option} dispute={dispute} /> : null}
          </div>
        ))}
        {locked ? (
          <Note
            icon="lock"
            action={
              owner ? (
                <Btn kind="gh" small onClick={() => go("/delivery/settings?tab=choices")}>
                  الإعدادات
                </Btn>
              ) : undefined
            }
          >
            ما يصرف من مال TAXO أو يحبس مال الزبون لا يعمل قبل أن يعتمده المالك.
          </Note>
        ) : null}
      </div>
      <Step no={2} done={written(note)}>
        السبب
      </Step>
      <Area value={note} onChange={setNote} label="السبب" placeholder="يراه المشرفون" />
      <div className="gap">
        {error ? (
          <Note tone="no" icon="error">
            {error}
          </Note>
        ) : null}
        <Btn kind="pr" wide icon={ready ? "check" : undefined} disabled={!ready} busy={busy} onClick={() => void send()}>
          {!mayDecide ? "القرار لمن يفصل النزاعات" : !picked ? "اختر القرار" : !written(note) ? "اكتب السبب" : "ثبّت القرار"}
        </Btn>
      </div>
    </Card>
  );
}

/** طلباتٌ لم تُسلَّم بسبب الزبون نفسِه، ومنعُ النقد عنه أو إعادتُه — **بيد المشرف وبسببه** */
function CustomerCash({ dispute, onChanged }: { dispute: DeliveryDispute; onChanged: () => void }) {
  const mayManage = useHolds(USERS_MANAGE) === true;
  const [ask, setAsk] = useState(false);
  const blocked = dispute.customer_cash_blocked;
  return (
    <Card title="الزبون">
      <Line title="طلبات لم تُسلَّم بسببه">
        <N>{dispute.customer_undeliverable_count}</N>
      </Line>
      <Line title="الدفع نقداً" small={blocked ? "ممنوع عنه، ويطلب من محفظته" : "متاح له"}>
        {mayManage ? (
          <Btn small kind={blocked ? "sc" : "dg"} onClick={() => setAsk(true)}>
            {blocked ? "أعده له" : "امنعه عنه"}
          </Btn>
        ) : null}
      </Line>
      {ask ? (
        <AskReason
          title={blocked ? `أعد الدفع نقداً إلى ${dispute.customer.name}` : `امنع الدفع نقداً عن ${dispute.customer.name}`}
          hint="لماذا؟ يراه المشرفون"
          action={blocked ? "أعده له" : "امنعه عنه"}
          danger={!blocked}
          onClose={() => setAsk(false)}
          onSend={async (reason) => {
            await setDeliveryCustomerCash(dispute.customer.id, !blocked, reason);
            tell(blocked ? "عاد له الدفع نقداً" : "مُنع عنه الدفع نقداً");
            setAsk(false);
            onChanged();
          }}
        />
      ) : null}
    </Card>
  );
}
