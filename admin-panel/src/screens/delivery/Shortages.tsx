/** **«المبلغ ناقص»** — قال المتجرُ إن الكابتنَ دفع له أقلَّ ممّا عليه، والمشرفُ يقرّر (أمرُ المالك ٢٦/١٢، أوّلاً/٣).
 *
 * **لا شيءَ على الكابتن قبل القرار، وبسببٍ مكتوب.** والمتجرُ ينتظر سدادَ الكابتن، ولا تدفع TAXO من مالها.
 */

import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type { DeliveryShortage } from "@/api/delivery-types";
import { closeDeliveryShortage, decideDeliveryShortage, getDeliveryShortage, listDeliveryShortages } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { refreshDeliveryAttention } from "@/lib/delivery-attention";
import { currencyLabel, isOverAmount, isZeroAmount, money } from "@/lib/format";
import { useHolds } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { Area, AskReason, Btn, Card, Chip, Empty, Kv, Mo, N, Note, Opt, Page, Step, Tbl, Wait, tell, useAct, useLoad, written } from "./kit";
import { RESOLVE, no, tail, when } from "./words";

const BACK = { to: "/delivery/reports?tab=short", label: "المبلغ ناقص" };

function State({ row }: { row: DeliveryShortage }) {
  if (row.decision === null)
    return row.can_charge ? <Chip tone="wa" icon="schedule">ينتظر قرارك</Chip> : <Chip icon="schedule">الطلب عند المتجر بعد</Chip>;
  if (row.decision === "rejected") return <Chip icon="check">لم يثبت نقص</Chip>;
  if (row.state === "paid") return <Chip tone="ok" icon="check">سُدّد</Chip>;
  if (row.state === "cancelled") return <Chip icon="cancel">أُلغي</Chip>;
  return <Chip tone="wa" icon="schedule">ينتظر سداد الكابتن</Chip>;
}

export function Shortages({ country, state }: { country: CountryCode; state: string }) {
  const go = useNavigate();
  const list = useLoad(() => listDeliveryShortages(country, state), [country, state], 60);
  if (!list.data) return <Wait error={list.error} retry={() => void list.reload()} />;
  if (!list.data.length) return <Empty title={state === "open" ? "لا متجر يقول إن المبلغ ناقص" : "لم يُقرَّر شيء بعد"} />;
  const open = state === "open";
  return (
    <Tbl
      head={["الطلب", "المتجر", "الكابتن", "الحال", open ? ">على الكابتن للمتجر" : ">الناقص", ""]}
      rows={list.data.map((row) => {
        const show = () => go(`/delivery/reports/short/${row.order_id}`);
        return {
          key: row.order_id,
          onOpen: show,
          cells: [
            <span key="n">
              <N>{no(row.order_no)}</N>
              <small className="s">{when(row.claimed_at)}</small>
            </span>,
            row.merchant_name,
            row.captain.name,
            <State key="s" row={row} />,
            <Mo key="m" v={open ? row.merchant_net : row.amount} c={row.currency} />,
            <Btn key="b" kind={open ? "pr" : "sc"} small onClick={show}>
              {open ? "قرّر" : "افتح"}
            </Btn>,
          ],
        };
      })}
    />
  );
}

export function DeliveryShortageScreen() {
  const { id = "" } = useParams();
  const { data, error, reload } = useLoad(() => getDeliveryShortage(id), [id]);
  if (!data)
    return (
      <Page title="المبلغ ناقص" back={BACK}>
        <Wait error={error} retry={() => void reload()} />
      </Page>
    );
  const c = data.currency;
  return (
    <Page title={`المبلغ ناقص ${no(data.order_no)}`} back={BACK} sub={`${data.merchant_name}، ${when(data.claimed_at)}`}>
      <div className="two">
        <div className="col">
          <Card title="ماذا قال المتجر؟" end={<State row={data} />}>
            <div className="col">
              <Note icon="storefront">قال إن الكابتن دفع له أقل ممّا عليه.</Note>
              <Kv
                rows={[
                  ["المتجر", data.merchant_name],
                  ...(data.merchant_phone ? [["ينتهي رقمه بـ", <N key="p">{tail(data.merchant_phone)}</N>] as const] : []),
                  ["الكابتن", data.captain.name],
                  ...(data.captain.phone ? [["ينتهي رقمه بـ", <N key="k">{tail(data.captain.phone)}</N>] as const] : []),
                  ["أخذ الطلب من المتجر", data.picked_up_at ? when(data.picked_up_at) : "لم يأخذه بعد"],
                  ["كان عليه أن يدفع للمتجر", <Mo key="m" v={data.merchant_net} c={c} />, "tot"],
                ]}
              />
            </div>
          </Card>
          <Card title="قبل أن تقرّر">
            <Kv
              rows={[
                [`مرّات ثبت نقص على ${data.captain.name}`, <N key="c">{data.captain_shortage_count}</N>],
                ["مرّات ثبت نقص لهذا المتجر", <N key="s">{data.merchant_shortage_count}</N>],
              ]}
            />
          </Card>
        </div>
        {data.decision ? <Decided row={data} onChanged={() => void reload()} /> : <Form row={data} />}
      </div>
    </Page>
  );
}

function Form({ row }: { row: DeliveryShortage }) {
  const go = useNavigate();
  const mayDecide = useHolds(RESOLVE) === true;
  const [decision, setDecision] = useState<"owed" | "rejected" | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  const c = row.currency;
  const owed = decision === "owed";
  const typed = !isZeroAmount(amount || "0");
  const over = typed && isOverAmount(amount, row.merchant_net);
  const priced = !owed || (typed && !over);
  const ready = mayDecide && decision !== null && priced && written(note);
  const label = !mayDecide
    ? "القرار لمن يفصل النزاعات"
    : !decision
      ? "اختر القرار"
      : owed && !typed
        ? "اكتب المبلغ الناقص"
        : owed && over
          ? `أكثر من ${money(row.merchant_net, c)}`
          : !written(note)
            ? "اكتب السبب"
            : owed
              ? `سجّل ${money(amount, c)} على الكابتن`
              : "لا نقص، أغلق البلاغ";
  const send = () =>
    act(async () => {
      if (!decision) return;
      await decideDeliveryShortage(row.order_id, { decision, amount: owed ? amount : null, note: note.trim() });
      void refreshDeliveryAttention(row.country_code);
      tell(owed ? "سُجّل على الكابتن، ووصل الخبر إليه وإلى المتجر" : "أُغلق البلاغ، ووصل الخبر إلى المتجر والكابتن");
      go(BACK.to);
    });
  return (
    <Card>
      <Step no={1} done={decision !== null && priced}>
        هل دفع أقل ممّا عليه؟
      </Step>
      <div className="ops">
        <Opt
          on={owed}
          onPick={() => setDecision("owed")}
          locked={!row.can_charge}
          title="نعم، المبلغ ناقص"
          small={row.can_charge ? undefined : "يُقرَّر بعد أن يأخذ الطلب من المتجر"}
        />
        {owed ? (
          <label className="in">
            <input
              className="n"
              inputMode="decimal"
              aria-label="كم الناقص؟"
              placeholder="كم الناقص؟"
              value={amount}
              onChange={(event) => setAmount(digits(event.target.value).trim())}
            />
            <small>
              {currencyLabel(c)}، حتى {money(row.merchant_net, c)}
            </small>
          </label>
        ) : null}
        <Opt on={decision === "rejected"} onPick={() => setDecision("rejected")} title="لا، دفع كاملاً" />
      </div>
      <Step no={2} done={written(note)}>
        السبب
      </Step>
      <Area value={note} onChange={setNote} label="السبب" placeholder="يقرؤه الكابتن والمتجر" />
      <div className="gap">
        {owed ? (
          <Note icon="schedule">يدفعه الكابتن، ويصل المتجر حين يسدّده. لا تدفع TAXO منه شيئاً.</Note>
        ) : null}
        {error ? (
          <Note tone="no" icon="error">
            {error}
          </Note>
        ) : null}
        <Btn kind="pr" wide icon={ready ? "check" : undefined} disabled={!ready} busy={busy} onClick={() => void send()}>
          {label}
        </Btn>
      </div>
    </Card>
  );
}

function Decided({ row, onChanged }: { row: DeliveryShortage; onChanged: () => void }) {
  const mayDecide = useHolds(RESOLVE) === true;
  const [ask, setAsk] = useState<"paid_at_store" | "cancelled" | null>(null);
  const c = row.currency;
  const owed = row.decision === "owed";
  const byHand = ask === "paid_at_store";
  return (
    <Card title="القرار" end={<State row={row} />}>
      <Kv
        rows={[
          ["ما قُرّر", owed ? "المبلغ ناقص" : "دفع كاملاً"],
          ["قرّره", row.decided_by_name ?? "—"],
          ["متى", row.decided_at ? when(row.decided_at) : "—"],
          ["السبب", row.note ?? "—"],
          ...(owed
            ? [
                ["الناقص", <Mo key="a" v={row.amount} c={c} />] as const,
                ["سدّد الكابتن منه", <Mo key="p" v={row.paid_amount} c={c} />] as const,
                ["بقي عليه", <Mo key="l" v={row.left_amount} c={c} />, "tot"] as const,
              ]
            : []),
        ]}
      />
      {row.state === "waiting" ? (
        <div className="gap">
          <Note icon="schedule">يصل المتجر من الكابتن حين يسدّده. لا تدفع TAXO منه شيئاً.</Note>
          {mayDecide ? (
            <>
              <Btn wide icon="storefront" onClick={() => setAsk("paid_at_store")}>
                سلّمه الكابتن للمتجر بيده
              </Btn>
              <Btn wide kind="dg" icon="cancel" onClick={() => setAsk("cancelled")}>
                كان القرار خطأ، ألغِه
              </Btn>
            </>
          ) : null}
        </div>
      ) : null}
      {ask ? (
        <AskReason
          title={byHand ? `استلم المتجر ${money(row.left_amount, c)} من الكابتن؟` : `ألغِ ${money(row.left_amount, c)} عن الكابتن`}
          hint={byHand ? "كيف تأكّدت؟ يراه المشرفون" : "لماذا؟ يراه المشرفون"}
          action={byHand ? "نعم، استلمه" : "ألغِه"}
          danger={!byHand}
          onClose={() => setAsk(null)}
          onSend={async (reason) => {
            await closeDeliveryShortage(row.order_id, ask, reason);
            tell(byHand ? "أُغلق، ووصل الخبر إلى المتجر" : "أُلغي، ووصل الخبر إلى المتجر والكابتن");
            setAsk(null);
            onChanged();
          }}
        />
      ) : null}
    </Card>
  );
}
