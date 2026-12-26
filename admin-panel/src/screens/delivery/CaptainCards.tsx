/** **بطاقتا التوصيل في صفحة الكابتن** — يومُه في التوصيل ودينُه، وقواعدُه الخاصّة. **ولا يتغيّر في صفحته شيءٌ غيرُهما** (اللوحة المعتمدة ٢٦/١٢). */

import { useRef, useState } from "react";

import type { CaptainDeliveryRules, CaptainRulesPatch } from "@/api/delivery-types";
import { getCaptainDeliveryRules, recordCaptainDebtPayment, setCaptainDeliveryRules } from "@/api/endpoints";
import { currencyLabel, isZeroAmount, money } from "@/lib/format";
import { USERS_MANAGE, useHolds } from "@/lib/permissions";
import { Area, Btn, Card, Chip, Input, Kv, Line, Mo, Modal, N, Note, Num, Opt, Sw, Wait, tell, useAct, useLoad } from "./kit";
import { FINANCE } from "./words";

export function DeliveryCaptainCards({ driverId }: { driverId: string }) {
  const { data, error, reload, setData } = useLoad(() => getCaptainDeliveryRules(driverId), [driverId]);
  return (
    <div className="dlv body ad-pf-span">
      {data ? (
        <div className="half">
          <Today rules={data} onPaid={() => void reload()} />
          <Rules key={JSON.stringify(data)} rules={data} onSaved={setData} />
        </div>
      ) : (
        <Wait error={error} retry={() => void reload()} />
      )}
    </div>
  );
}

function Today({ rules, onPaid }: { rules: CaptainDeliveryRules; onPaid: () => void }) {
  const mayRecord = useHolds(FINANCE) === true;
  const [paying, setPaying] = useState(false);
  const c = rules.currency;
  const owes = !isZeroAmount(rules.debt_amount);
  return (
    <Card title="التوصيل اليوم" end={rules.in_delivery_mode ? <Chip tone="ink" icon="package_2">وضع التوصيل</Chip> : undefined}>
      <Kv
        rows={[
          ["طلبات سلّمها", <N key="o">{rules.today_orders}</N>],
          ["أجره", <Mo key="e" v={rules.today_earned_amount} c={c} />],
          ["طلبات معه الآن", <N key="n">{rules.orders_carried}</N>],
          ["نقد طلبات معه الآن", <Mo key="c" v={rules.cash_out} c={c} />],
          ...(isZeroAmount(rules.store_debt_amount) ? [] : [["نقص عليه لمتاجر", <Mo key="s" v={rules.store_debt_amount} c={c} />] as const]),
          [isZeroAmount(rules.store_debt_amount) ? "عليه" : "كل ما عليه", <Mo key="d" v={rules.debt_amount} c={c} />, "tot"],
        ]}
      />
      {owes && mayRecord ? (
        <div className="gap">
          <Btn icon="payments" onClick={() => setPaying(true)}>
            سجّل سداداً
          </Btn>
        </div>
      ) : null}
      {paying ? <PayDebt rules={rules} onClose={() => setPaying(false)} onPaid={onPaid} /> : null}
    </Card>
  );
}

function Rules({ rules, onSaved }: { rules: CaptainDeliveryRules; onSaved: (fresh: CaptainDeliveryRules) => void }) {
  const mayWrite = useHolds(USERS_MANAGE) === true;
  const [exception, setException] = useState(rules.delivery_exception_enabled);
  const [many, setMany] = useState(String(rules.max_concurrent_orders));
  const [cap, setCap] = useState(rules.cash_exposure_cap_override ?? "");
  const { busy, error, act } = useAct();
  const patch: CaptainRulesPatch = {};
  if (exception !== rules.delivery_exception_enabled) patch.delivery_exception_enabled = exception;
  if (many !== String(rules.max_concurrent_orders)) patch.max_concurrent_orders = Number(many);
  if (cap !== (rules.cash_exposure_cap_override ?? "")) patch.cash_exposure_cap_override = cap || null;
  const dirty = Object.keys(patch).length > 0;
  return (
    <Card title="قواعده الخاصّة">
      <Line title="تصله رحلات أثناء التوصيل" small="استثناء له وحده">
        <Sw on={exception} label="تصله رحلات أثناء التوصيل" disabled={!mayWrite} onToggle={() => setException((value) => !value)} />
      </Line>
      <Line title="طلبات معه في وقت واحد" small="من 1 حتى 10">
        <Num value={many} onChange={setMany} unit="طلب" label="طلبات معه في وقت واحد" disabled={!mayWrite} />
      </Line>
      <Line title="سقف نقد أقل" small={`فارغ: سقف الدولة ${money(rules.country_cash_cap, rules.currency)}`}>
        <Num value={cap} onChange={setCap} unit={currencyLabel(rules.currency)} label="سقف نقد أقل" disabled={!mayWrite} />
      </Line>
      {rules.cash_on_hand_limit ? (
        <Line title="ما قاله إنه يحمله اليوم" small="يكتبه الكابتن في تطبيقه">
          <Mo v={rules.cash_on_hand_limit} c={rules.currency} />
        </Line>
      ) : null}
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      {dirty ? (
        <div className="gap">
          <Btn
            kind="pr"
            icon="check"
            busy={busy}
            onClick={() =>
              void act(async () => {
                onSaved(await setCaptainDeliveryRules(rules.driver_id, patch));
                tell("حُفظت قواعده");
              })
            }
          >
            احفظ
          </Btn>
        </div>
      ) : null}
    </Card>
  );
}

const WAYS = [
  { key: "office", label: "في المكتب" },
  { key: "transfer", label: "بحوالة" },
];

function PayDebt({ rules, onClose, onPaid }: { rules: CaptainDeliveryRules; onClose: () => void; onPaid: () => void }) {
  const [amount, setAmount] = useState(rules.debt_amount);
  const [way, setWay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  // **مفتاحٌ واحدٌ لهذه النافذة**: ضغطةٌ ثانيةٌ أو شبكةٌ انقطعت لا تُسجَّل سدادين
  const key = useRef(crypto.randomUUID());
  const c = rules.currency;
  return (
    <Modal title={`سداد ${rules.name}`} onClose={onClose}>
      <Input label={`كم دفع؟ عليه ${money(rules.debt_amount, c)}`} value={amount} onChange={setAmount} unit={currencyLabel(c)} numeric />
      <div className="ops c2 k2">
        {WAYS.map((one) => (
          <Opt key={one.key} on={way === one.key} onPick={() => setWay(one.key)} title={one.label} />
        ))}
      </div>
      <Area value={note} onChange={setNote} label="ملاحظة" placeholder="رقم الحوالة أو ملاحظة" />
      <Note tone="wa">سجّله بعد أن يصلك المال.</Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn
          kind="pr"
          disabled={!way || !amount || isZeroAmount(amount)}
          busy={busy}
          onClick={() =>
            void act(async () => {
              const done = await recordCaptainDebtPayment(rules.driver_id, {
                amount,
                channel: way ?? "",
                note: note.trim() || null,
                request_key: key.current,
              });
              tell(isZeroAmount(done.left_amount) ? "سُدّد كل ما عليه" : `سُجّل ${money(done.paid_amount, c)}، ويبقى ${money(done.left_amount, c)}`);
              onClose();
              onPaid();
            })
          }
        >
          {!way ? "اختر كيف دفع" : "وصلني، سجّله"}
        </Btn>
      </div>
    </Modal>
  );
}
