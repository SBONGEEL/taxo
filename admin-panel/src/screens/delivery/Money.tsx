/** **مالُ المتاجر والمحافظ** — ما على TAXO للمتاجر عمّا دُفع من المحافظ، وحوالاتُ شحن الزبائن. **واللوحةُ تسجّل ما دُفع ولا تحوّل مالاً.** */

import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type { CustomerTopup, StoreSettlement, StoreSettlementDetail } from "@/api/delivery-types";
import {
  confirmTopup,
  getSettlementTotals,
  getStoreSettlement,
  listCustomerTopups,
  listStoreSettlements,
  payStoreSettlement,
  rejectTopup,
  resolveStoreSettlement,
} from "@/api/endpoints";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention } from "@/lib/delivery-attention";
import { isZeroAmount, money } from "@/lib/format";
import { useHolds } from "@/lib/permissions";
import { AskReason, Btn, Card, Chip, Empty, Input, Kv, Mo, Modal, N, Note, Opt, Page, Pills, Tbl, Wait, tell, useAct, useLoad } from "./kit";
import type { TblRow } from "./kit";
import { CHANNELS, ENTRY, FINANCE, channel, no, period, when } from "./words";

const STATES = [
  { key: "pending", label: "تنتظر الصرف", empty: "صُرفت كل المستحقّات" },
  { key: "paid", label: "صُرفت", empty: "لا كشف ينتظر تأكيد المتجر" },
  { key: "disputed", label: "يقول المتجر لم تصل", empty: "لا اعتراض من متجر" },
  { key: "settled", label: "أكّدها المتجر", empty: "لم يؤكّد متجر استلاماً بعد" },
];

export function StoreSettlementsScreen() {
  const { country } = useCountry();
  const go = useNavigate();
  const [state, setState] = useState("pending");
  const list = useLoad(
    async () => ({ rows: await listStoreSettlements(country, state), totals: await getSettlementTotals(country, state) }),
    [country, state],
    60,
  );
  const cells = (row: StoreSettlement) => [
    row.merchant_name,
    <bdi key="p">{period(row.period_from, row.period_to)}</bdi>,
    <N key="o">{row.orders_count}</N>,
    <Mo key="w" v={row.wallet_amount} c={row.currency} />,
    <Mo key="r" v={row.refunds_amount} c={row.currency} />,
    <Mo key="c" v={row.commission_amount} c={row.currency} />,
    <b key="a">
      <Mo v={row.amount} c={row.currency} />
    </b>,
    <Btn key="b" small onClick={() => go(`/delivery/settlements/${row.id}`)}>
      افتح الكشف
    </Btn>,
  ];
  const totals = list.data?.totals;
  const sum: TblRow[] = totals
    ? [
        {
          key: "sum",
          tone: "sum",
          cells: [
            "المجموع",
            "",
            <N key="o">{totals.orders_count}</N>,
            <Mo key="w" v={totals.wallet_amount} c={totals.currency} />,
            <Mo key="r" v={totals.refunds_amount} c={totals.currency} />,
            <Mo key="c" v={totals.commission_amount} c={totals.currency} />,
            <Mo key="a" v={totals.amount} c={totals.currency} />,
            "",
          ],
        },
      ]
    : [];
  return (
    <Page title="مستحقّات المتاجر" sub="ثمن ما دُفع من محافظ الزبائن. النقد يصل المتجر من الكابتن مباشرة.">
      <Pills value={state} onPick={setState} options={STATES} />
      {!list.data ? (
        <Wait error={list.error} retry={() => void list.reload()} />
      ) : list.data.rows.length === 0 ? (
        <Empty title={STATES.find((one) => one.key === state)?.empty ?? ""} />
      ) : (
        <Tbl
          head={["المتجر", "الفترة", ">طلبات", ">من المحافظ", ">مردود", ">العمولة", ">له", ""]}
          rows={[...list.data.rows.map((row) => ({ key: row.id, onOpen: () => go(`/delivery/settlements/${row.id}`), cells: cells(row) })), ...sum]}
        />
      )}
    </Page>
  );
}

const BACK = { to: "/delivery/settlements", label: "المستحقّات" };

export function StoreSettlementScreen() {
  const { country } = useCountry();
  const { id = "" } = useParams();
  const mayPay = useHolds(FINANCE) === true;
  const [ask, setAsk] = useState<"pay" | "was" | "not" | null>(null);
  const { data: bill, error, reload, setData } = useLoad(() => getStoreSettlement(id), [id]);
  if (!bill)
    return (
      <Page title="كشف المتجر" back={BACK}>
        <Wait error={error} retry={() => void reload()} />
      </Page>
    );
  const c = bill.currency;
  const keep = (fresh: StoreSettlementDetail, text: string) => {
    setData(fresh);
    setAsk(null);
    void refreshDeliveryAttention(country);
    tell(text);
  };
  return (
    <Page
      title={`كشف ${bill.merchant_name}`}
      back={BACK}
      sub={period(bill.period_from, bill.period_to)}
      actions={
        bill.status === "pending" && mayPay ? (
          <Btn kind="pr" icon="payments" onClick={() => setAsk("pay")}>
            {`اصرف ${money(bill.amount, c)}`}
          </Btn>
        ) : undefined
      }
    >
      <State bill={bill} mayPay={mayPay} onAsk={setAsk} />
      <div className="two">
        <Tbl
          head={["الطلب", "النوع", "متى", ">المبلغ"]}
          rows={bill.entries.map((entry, index) => ({
            key: String(index),
            cells: [<N key="n">{no(entry.order_no)}</N>, ENTRY[entry.kind] ?? entry.kind, when(entry.at), <Mo key="a" v={entry.amount} c={c} />],
          }))}
        />
        <div className="col">
          <Card title="الحساب">
            <Kv
              rows={[
                ["من المحافظ", <Mo key="w" v={bill.wallet_amount} c={c} />],
                ["العمولة", <Mo key="m" v={bill.commission_amount} c={c} />],
                ["مردود على المتجر", <Mo key="r" v={bill.refunds_amount} c={c} />],
                ...(isZeroAmount(bill.other_amount) ? [] : [["غير ذلك", <Mo key="o" v={bill.other_amount} c={c} />] as const]),
                ["له", <Mo key="a" v={bill.amount} c={c} />, "tot"],
              ]}
            />
          </Card>
          <Note>بعد الصرف يصل المتجرَ الكشفُ، ويؤكّد أنه استلم.</Note>
        </div>
      </div>
      {ask === "pay" ? <Payout bill={bill} onClose={() => setAsk(null)} onDone={(fresh) => keep(fresh, "سُجّل الصرف، ووصل الكشف إلى المتجر")} /> : null}
      {ask === "was" || ask === "not" ? (
        <AskReason
          title={ask === "was" ? "أثبت أن المبلغ وصل المتجر" : "لم يصل، أعده إلى المستحقّات"}
          hint={ask === "was" ? "كيف تأكّدت؟ مثل رقم الحوالة" : "ماذا حدث؟ يراه المشرفون"}
          action={ask === "was" ? "وصل" : "أعده لنصرفه"}
          onClose={() => setAsk(null)}
          onSend={async (note) =>
            keep(await resolveStoreSettlement(bill.id, ask === "was", note), ask === "was" ? "ثبت أنه وصل" : "عاد إلى ما ينتظر الصرف")
          }
        />
      ) : null}
    </Page>
  );
}

function State({ bill, mayPay, onAsk }: { bill: StoreSettlementDetail; mayPay: boolean; onAsk: (what: "was" | "not") => void }) {
  if (bill.status === "pending") return null;
  const how = `${channel(bill.channel)}${bill.payment_reference ? `، رقم ${bill.payment_reference}` : ""}${bill.paid_at ? `، ${when(bill.paid_at)}` : ""}`;
  if (bill.status === "disputed")
    return (
      <Card title="يقول المتجر إن المبلغ لم يصل" end={<Chip tone="no">ينتظر قرارك</Chip>}>
        <Kv
          rows={[
            ["كيف صُرف", how],
            ["قال المتجر", bill.dispute_note ?? "—"],
          ]}
        />
        {mayPay ? (
          <div className="mf">
            <Btn onClick={() => onAsk("not")}>لم يصل فعلاً</Btn>
            <Btn kind="pr" onClick={() => onAsk("was")}>
              وصل، وهذا الإثبات
            </Btn>
          </div>
        ) : null}
      </Card>
    );
  return (
    <Note tone={bill.status === "settled" ? "ok" : undefined} icon={bill.status === "settled" ? "check" : "schedule"}>
      صُرف: {how}. {bill.status === "settled" ? `أكّد المتجر أنه استلم${bill.acknowledged_at ? ` ${when(bill.acknowledged_at)}` : ""}.` : "ينتظر تأكيد المتجر."}
    </Note>
  );
}

function Payout({ bill, onClose, onDone }: { bill: StoreSettlementDetail; onClose: () => void; onDone: (fresh: StoreSettlementDetail) => void }) {
  const [how, setHow] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const { busy, error, act } = useAct();
  const number = reference.trim();
  return (
    <Modal
      title={
        <>
          صرف <Mo v={bill.amount} c={bill.currency} />
        </>
      }
      onClose={onClose}
    >
      <span className="mu">{bill.merchant_name}</span>
      <div className="ops c3">
        {CHANNELS.map((one) => (
          <Opt key={one.key} on={how === one.key} onPick={() => setHow(one.key)} title={one.label} />
        ))}
      </div>
      <Input label="رقم الحوالة أو الإيصال" value={reference} onChange={setReference} placeholder="كما في إيصالك" numeric />
      <Note tone="wa">سجّله بعد أن تدفع. اللوحة لا تحوّل المال بنفسها.</Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          disabled={!how || !number}
          busy={busy}
          onClick={() => void act(async () => onDone(await payStoreSettlement(bill.id, how ?? "", number)))}
        >
          {!how ? "اختر كيف دفعت" : !number ? "اكتب الرقم" : "صرفتُه"}
        </Btn>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ شحنُ المحافظ

export function CustomerTopupsScreen() {
  const { country } = useCountry();
  const mayConfirm = useHolds(FINANCE) === true;
  const list = useLoad(() => listCustomerTopups(country), [country], 30);
  const [ask, setAsk] = useState<{ row: CustomerTopup; ok: boolean } | null>(null);
  const done = (text: string) => {
    setAsk(null);
    tell(text);
    void list.reload();
    void refreshDeliveryAttention(country);
  };
  return (
    <Page title="شحن محافظ الزبائن" sub="طابق الحوالة في حساب الشركة قبل التأكيد">
      {!list.data ? (
        <Wait error={list.error} retry={() => void list.reload()} />
      ) : list.data.length === 0 ? (
        <Empty title="لا شحن ينتظر" />
      ) : (
        <Tbl
          head={["الزبون", "الطريقة", "رقم الحوالة ينتهي بـ", "أرسلها", ">المبلغ", ""]}
          rows={list.data.map((row) => ({
            key: row.id,
            cells: [
              <b key="n">{row.customer.name}</b>,
              METHOD[row.method] ?? row.method,
              row.reference_tail ? <N key="r">{row.reference_tail}</N> : "—",
              when(row.created_at),
              <b key="a">
                <Mo v={row.amount} c={row.currency} />
              </b>,
              mayConfirm ? (
                <span key="b" className="mf">
                  <Btn kind="pr" small icon="check" onClick={() => setAsk({ row, ok: true })}>
                    وصلت، أضف الرصيد
                  </Btn>
                  <Btn kind="dg" small onClick={() => setAsk({ row, ok: false })}>
                    لم تصل
                  </Btn>
                </span>
              ) : (
                ""
              ),
            ],
          }))}
        />
      )}
      {ask?.ok ? <ConfirmTopup row={ask.row} onClose={() => setAsk(null)} onDone={() => done("أُضيف الرصيد إلى محفظة الزبون")} /> : null}
      {ask && !ask.ok ? (
        <AskReason
          title={`لم تصل حوالة ${ask.row.customer.name}`}
          hint="لماذا؟ يقرؤه الزبون"
          action="ارفض الشحن"
          danger
          onClose={() => setAsk(null)}
          onSend={async (reason) => {
            await rejectTopup(ask.row.id, reason);
            done("رُفض الشحن، ووصل السبب إلى الزبون");
          }}
        />
      ) : null}
    </Page>
  );
}

const METHOD: Record<string, string> = { cliq: "CliQ", card: "بطاقة", cash: "نقداً" };

function ConfirmTopup({ row, onClose, onDone }: { row: CustomerTopup; onClose: () => void; onDone: () => void }) {
  const { busy, error, act } = useAct();
  return (
    <Modal
      title={
        <>
          أضف <Mo v={row.amount} c={row.currency} /> إلى محفظة {row.customer.name}
        </>
      }
      onClose={onClose}
    >
      <Note tone="wa">تأكّد أن الحوالة وصلت حساب الشركة بالمبلغ نفسه. الرصيد يُضاف فوراً ولا يُسحب.</Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          busy={busy}
          onClick={() =>
            void act(async () => {
              await confirmTopup(row.id);
              onDone();
            })
          }
        >
          وصلت، أضف الرصيد
        </Btn>
      </div>
    </Modal>
  );
}
