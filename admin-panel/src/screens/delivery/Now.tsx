/** **«التوصيل الآن»** — ما ينتظر المشرفَ أوّلاً، ثمّ كلُّ طلبٍ جارٍ أين وصل، ثمّ يومُه. وفتحُ الطلب درجٌ فيه خطواتُه ومالُه وفعلاه. */

import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import type { DeliveryOrderDetail, DeliveryOrderRow } from "@/api/delivery-types";
import { cancelDeliveryOrder, getDeliveryOrder, getDeliveryStats, listDeliveryOrders, unassignDeliveryOrder } from "@/api/endpoints";
import type { Currency } from "@/api/types";
import { useNarrow } from "@/components/ui/Sheet";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention, useDeliveryAttention } from "@/lib/delivery-attention";
import { isZeroAmount, money, sinceNow } from "@/lib/format";
import { useHolds } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { Area, AskReason, Btn, Chip, Drawer, Empty, Kv, Mo, Modal, N, Note, Opt, Page, Pills, Tbl, Wait, XMark, tell, useAct, useLoad, useNow, written } from "./kit";
import type { KvRow } from "./kit";
import { CANCEL_REASONS, RESOLVE, clock, face, no, orders as ordersOf, paid, tail } from "./words";

export function DeliveryNowScreen() {
  const { country } = useCountry();
  const narrow = useNarrow();
  const now = useNow(1);
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState<"all" | "alone">("all");
  const waiting = useDeliveryAttention(country, true, 15);
  const live = useLoad(() => listDeliveryOrders(country, { live: true }), [country], 15);
  const stats = useLoad(() => getDeliveryStats(country), [country], 60);

  const open = params.get("order");
  const openOrder = (id: string | null) => setParams(id ? { order: id } : {}, { replace: id === null });
  const reload = () => {
    void live.reload();
    void refreshDeliveryAttention(country);
  };

  // ما ينتظر المشرفَ في صفحة القرارات ليس طلباً يسير
  const moving = (live.data ?? []).filter((order) => order.status !== "pending_review");
  const alone = moving.filter((order) => order.status === "ready" && !order.courier);
  const rows = show === "alone" ? alone : moving;
  const today = stats.data?.days.at(-1);

  return (
    <Page title="التوصيل الآن" sub="يتحدّث وحده كل ربع دقيقة">
      {waiting ? (
        <>
          <div className="tiles">
            <Tile
              icon="person_search"
              count={waiting.orders_without_captain}
              label="طلب بلا كابتن"
              hint={waiting.stuck_since ? `جاهز ${sinceNow(waiting.stuck_since, now)}` : "كل طلب له كابتن"}
              hot={waiting.orders_without_captain > 0}
              onOpen={() => setShow("alone")}
            />
            <Tile
              icon="report"
              count={waiting.reports_open}
              label="بلاغ من الزبائن"
              hint={late(waiting.reports_overdue)}
              hot={waiting.reports_overdue > 0}
              onOpen={() => go("/delivery/reports")}
            />
            <Tile
              icon="wrong_location"
              count={waiting.disputes_open}
              label="طلب لم يُسلَّم"
              hint={waiting.disputes_open ? (waiting.disputes_overdue ? late(waiting.disputes_overdue) : "ينتظر قرارك") : "لا شيء"}
              hot={waiting.disputes_overdue > 0}
              onOpen={() => go("/delivery/reports?tab=undelivered")}
            />
            <Tile
              icon="storefront"
              count={waiting.stores_waiting}
              label="متجر ينتظر الاعتماد"
              hint={waiting.stores_waiting ? "راجع وثائقه" : "لا شيء"}
              onOpen={() => go("/delivery/stores")}
            />
            <Tile
              icon="payments"
              count={waiting.settlements_to_pay}
              label="مستحقّات للدفع"
              hint={money(waiting.settlements_amount, waiting.currency)}
              onOpen={() => go("/delivery/settlements")}
            />
            <Tile
              icon="account_balance_wallet"
              count={waiting.topups_waiting}
              label="شحن ينتظر التأكيد"
              hint={money(waiting.topups_amount, waiting.currency)}
              onOpen={() => go("/delivery/topups")}
            />
          </div>
          {waiting.devices_silent ? (
            <Note tone="wa" icon="wifi_off" action={<Btn kind="gh" small onClick={() => go("/delivery/devices")}>الأجهزة</Btn>}>
              أجهزة كاشير لم تتّصل منذ يوم: <N>{waiting.devices_silent}</N>
            </Note>
          ) : null}
          {waiting.orders_not_printed ? (
            <Note tone="wa" icon="receipt_long">
              طلبات جارية لم يؤكّد جهاز المتجر طباعتها: <N>{waiting.orders_not_printed}</N>. تصل المتجر على هاتفه أيضاً.
            </Note>
          ) : null}
        </>
      ) : null}

      {live.data === null ? (
        <Wait error={live.error} retry={() => void live.reload()} />
      ) : moving.length === 0 ? (
        <Empty title="لا طلبات الآن" hint="أوّل طلب يظهر هنا وحده" />
      ) : (
        <>
          <Pills
            value={show}
            onPick={setShow}
            options={[
              { key: "all", label: "الطلبات الجارية", count: moving.length },
              { key: "alone", label: "بلا كابتن", count: alone.length },
            ]}
          />
          {rows.length === 0 ? (
            <Empty title="كل طلب جاهز له كابتن" />
          ) : narrow ? (
            rows.map((order) => <LiveCard key={order.id} order={order} now={now} onOpen={() => openOrder(order.id)} />)
          ) : (
            <Tbl
              head={["الطلب", "المتجر والزبون", "أين وصل", "الكابتن", ">المبلغ"]}
              rows={rows.map((order) => ({ key: order.id, onOpen: () => openOrder(order.id), cells: cells(order, now) }))}
            />
          )}
        </>
      )}

      {today && stats.data ? (
        <section className="cd cp">
          <div className="foot">
            <Total name="سُلّم اليوم">
              <N>{today.orders}</N>
            </Total>
            <Total name="مبيعات المتاجر">
              <Mo v={today.subtotal} c={stats.data.currency} />
            </Total>
            <Total name="أجور التوصيل">
              <Mo v={today.delivery_fee} c={stats.data.currency} />
            </Total>
            <Total name="إيراد TAXO">
              <Mo v={today.taxo_revenue} c={stats.data.currency} />
            </Total>
          </div>
        </section>
      ) : null}
      {open ? <OrderDrawer key={open} id={open} onClose={() => openOrder(null)} onChanged={reload} /> : null}
    </Page>
  );
}

const late = (count: number) => (count ? `متأخّر: ${ordersOf(count)}` : "لا متأخّر");

function Total({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="mu">{name}</span>
      {children}
    </div>
  );
}

function Tile({ icon, count, label, hint, hot = false, onOpen }: { icon: string; count: number; label: string; hint: string; hot?: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={cn("tile", hot ? "hot" : count === 0 && "zero")} onClick={onOpen}>
      <span className="tt">
        <Icon name={icon} />
        <N>{count}</N>
        <Icon name="chevron_left" className="go" />
      </span>
      <span className="l">{label}</span>
      <small>{hint}</small>
    </button>
  );
}

function cells(order: DeliveryOrderRow, now: number) {
  const at = face(order, now);
  return [
    <N key="no">{no(order.order_no)}</N>,
    <span key="who">
      <b>{order.merchant_name}</b>
      <small className="s">{order.customer.name}</small>
    </span>,
    <span key="at" className="xs">
      <XMark kitchen={at.kitchen} route={at.route} size={22} />
      <span>
        {at.alert ? (
          <Chip tone="no" icon="error">
            {at.label}
          </Chip>
        ) : (
          at.label
        )}
        <small className="s">{at.hint}</small>
        {order.short_paid_at ? <small className="s">قال المتجر إن الكابتن دفع ناقصاً</small> : null}
      </span>
    </span>,
    order.courier ? order.courier.name : <span className="mu">لا أحد</span>,
    <span key="sum">
      <Mo v={order.total} c={order.currency} />
      <small className="s">{paid(order.payment_method)}</small>
    </span>,
  ];
}

function LiveCard({ order, now, onOpen }: { order: DeliveryOrderRow; now: number; onOpen: () => void }) {
  const at = face(order, now);
  return (
    <button type="button" className="lc" onClick={onOpen}>
      <XMark kitchen={at.kitchen} route={at.route} size={30} />
      <span className="f1">
        <b>{order.merchant_name}</b>
        <small>
          {order.customer.name}، {order.courier ? order.courier.name : "لا كابتن"}
        </small>
        <small>{at.label}</small>
      </span>
      <span className="e">
        {at.alert ? <Chip tone="no">بلا كابتن</Chip> : <small>{at.hint}</small>}
        <Mo v={order.total} c={order.currency} />
      </span>
    </button>
  );
}

// ------------------------------------------------------------------ الطلبُ الواحد

/** أصنافُ الطلب ومالُه — في الدرج وفي صفحتَي القرار */
export function lines(order: DeliveryOrderDetail): KvRow[] {
  const c: Currency = order.currency;
  return [
    ...order.items.map(
      (item): KvRow => [
        <span key={item.item_name}>
          {item.qty > 1 ? <N>{`${item.qty}×`}</N> : null} {item.item_name}
          {item.options.length ? <small className="s"> {item.options.map((one) => one.option).join("، ")}</small> : null}
        </span>,
        <Mo key="v" v={item.line_total} c={c} />,
      ],
    ),
    ["أجر التوصيل", <Mo key="fee" v={order.delivery_fee} c={c} />],
    ...(isZeroAmount(order.service_fee) ? [] : [["رسم الخدمة", <Mo key="service" v={order.service_fee} c={c} />] as const]),
    [`${order.closed_at || order.payment_method !== "cash" ? "دفع" : "يدفع"} الزبون ${order.payment_method === "cash" ? "نقداً" : "من محفظته"}`, <Mo key="total" v={order.total} c={c} />, "tot"],
  ];
}

/** خطواتُ الطلب: ما وقع بوقته، وما لم يقع باهتاً. **قبولُ الكابتن واستلامُه خطوتان لا كلمةٌ واحدة** */
function Timeline({ order, now }: { order: DeliveryOrderDetail; now: number }) {
  const who = order.courier?.name;
  const steps: { name: string; at: string | null; note?: string }[] = [
    { name: "طلبه الزبون", at: order.placed_at },
    { name: "قَبِله المتجر", at: order.accepted_at },
    { name: "جهّزه المتجر", at: order.ready_at },
    { name: who ? `قَبِله الكابتن ${who}` : "نبحث عن كابتن", at: who ? order.assigned_at : null, note: !who && order.ready_at ? sinceNow(order.ready_at, now) : undefined },
    { name: "وصل الكابتن إلى المتجر", at: order.captain_arrived_at },
    { name: "استلمه الكابتن من المتجر", at: order.picked_up_at },
    { name: "سلّمه إلى الزبون", at: order.delivered_at },
  ];
  // خطوةٌ مرّت بلا وقتٍ مسجَّل (قُبل بعد أن وصل) لا تُعرض ناقصةً بعد ما تمّ بعدها
  const last = steps.reduce((found, step, index) => (step.at ? index : found), 0);
  const shown = steps.filter((step, index) => step.at || index > last);
  const returned = order.steps.filter((step) => step.step === "released" || step.step === "unassigned");
  return (
    <>
      <div className="tl">
        {shown.map((step) => (
          <div key={step.name} className={step.at ? undefined : "w"}>
            <i />
            <b>{step.name}</b>
            <span className="t">{step.at ? clock(step.at) : (step.note ?? "")}</span>
          </div>
        ))}
      </div>
      {returned.map((step) => (
        <Note key={step.at} icon="person_remove">
          {step.step === "released" ? "تركه كابتن قبل استلامه" : "سحبه المشرف من كابتن"}، {clock(step.at)}
          {step.note ? `: ${step.note}` : ""}
        </Note>
      ))}
    </>
  );
}

const ENDED = new Set(["delivered", "cancelled", "rejected", "expired", "pending_review"]);

function OrderDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const now = useNow(1);
  const go = useNavigate();
  const mayDecide = useHolds(RESOLVE) === true;
  const [ask, setAsk] = useState<"cancel" | "unassign" | null>(null);
  const { data: order, error, reload, setData } = useLoad(() => getDeliveryOrder(id), [id], 15);
  if (!order)
    return (
      <Drawer head="الطلب" onClose={onClose}>
        <Wait error={error} retry={() => void reload()} />
      </Drawer>
    );
  const at = face(order, now);
  const running = !ENDED.has(order.status);
  const done = (fresh: DeliveryOrderDetail, text: string) => {
    setData(fresh);
    setAsk(null);
    tell(text);
    onChanged();
  };
  return (
    <>
      <Drawer
        head={
          <>
            <XMark kitchen={at.kitchen} route={at.route} size={30} big />
            <span>
              طلب <N>{no(order.order_no)}</N>
            </span>
            <Chip tone={at.alert ? "no" : undefined} icon={at.alert ? "error" : undefined}>
              {at.label}
            </Chip>
          </>
        }
        foot={
          running && mayDecide ? (
            <>
              {order.courier && order.status !== "picked_up" ? (
                <Btn icon="person_remove" onClick={() => setAsk("unassign")}>
                  اسحب الكابتن
                </Btn>
              ) : null}
              <Btn kind="dg" icon="cancel" onClick={() => setAsk("cancel")}>
                ألغِ الطلب
              </Btn>
            </>
          ) : order.dispute_id ? (
            <Btn kind="pr" onClick={() => go(`/delivery/reports/undelivered/${order.dispute_id}`)}>
              افتح القرار
            </Btn>
          ) : undefined
        }
        onClose={onClose}
      >
        <Timeline order={order} now={now} />
        {order.short_paid_at ? (
          <Note
            tone="wa"
            icon="payments"
            action={
              <Btn small onClick={() => go(`/delivery/reports/short/${order.id}`)}>
                افتحه
              </Btn>
            }
          >
            قال المتجر {clock(order.short_paid_at)} إن ما دفعه الكابتن ناقص.
          </Note>
        ) : null}
        {order.cancel_note ? <Note icon="cancel">{order.cancel_note}</Note> : null}
        <Kv
          rows={[
            ["المتجر", order.merchant_name],
            [
              "الزبون",
              <span key="c">
                {order.customer.name}، ينتهي رقمه بـ <N>{tail(order.customer.phone)}</N>
              </span>,
            ],
            ["الكابتن", order.courier ? order.courier.name : "لا أحد بعد"],
            ["العنوان", order.address_text],
            ...(order.customer_note ? [["ملاحظة الزبون", order.customer_note] as const] : []),
          ]}
        />
        <Kv rows={lines(order)} />
      </Drawer>
      {ask === "unassign" ? (
        <AskReason
          title={`اسحب الطلب من ${order.courier?.name ?? "الكابتن"}`}
          hint="يُعرض الطلب على كابتن آخر فوراً. السبب يراه المشرفون"
          action="اسحبه منه"
          onClose={() => setAsk(null)}
          onSend={async (reason) => done(await unassignDeliveryOrder(order.id, reason), "سُحب منه، ونبحث عن كابتن آخر")}
        />
      ) : null}
      {ask === "cancel" ? <CancelOrder order={order} onClose={() => setAsk(null)} onDone={done} /> : null}
    </>
  );
}

function CancelOrder({
  order,
  onClose,
  onDone,
}: {
  order: DeliveryOrderDetail;
  onClose: () => void;
  onDone: (fresh: DeliveryOrderDetail, text: string) => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  const carried = order.status === "picked_up";
  const chosen = CANCEL_REASONS.find((one) => one.key === reason);
  // «سببٌ آخر» لا يقول شيئاً لمن يقرؤه — فيُكتب
  const must = reason === "admin_other" && !written(note);
  const send = () =>
    act(async () => {
      if (!chosen) return;
      const fresh = await cancelDeliveryOrder(order.id, chosen.key, written(note) ? note.trim() : chosen.label);
      onDone(fresh, carried ? "صار ينتظر قرارك في صفحة القرارات" : "أُلغي الطلب، ووصل الإشعار إلى الزبون والمتجر");
    });
  return (
    <Modal
      title={
        <>
          لماذا نلغي الطلب <N>{no(order.order_no)}</N>؟
        </>
      }
      onClose={onClose}
    >
      <div className="ops c2">
        {CANCEL_REASONS.map((one) => (
          <Opt key={one.key} on={reason === one.key} onPick={() => setReason(one.key)} title={one.label} />
        ))}
      </div>
      {reason ? (
        <Area value={note} onChange={setNote} label="تفصيل السبب" placeholder={reason === "admin_other" ? "اكتب السبب، يقرؤه الزبون والمتجر" : "زِد كلمة إن أردت، يقرؤها الزبون والمتجر"} />
      ) : null}
      <Note icon={carried ? "gavel" : "payments"}>
        {carried
          ? "الطلب مع الكابتن الآن، فلا يُلغى وحده: ينتقل إلى «طلبات لم تُسلَّم» وتختار من يتحمّل ماذا."
          : order.payment_method === "cash"
            ? "الدفع نقداً ولم يُدفع شيء بعد. يصل الإشعار إلى الزبون والمتجر."
            : "يعود المبلغ كاملاً إلى محفظة الزبون. ويصل الإشعار إليه وإلى المتجر."}
      </Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind="pr" disabled={!reason || must} busy={busy} onClick={() => void send()}>
          {!reason ? "اختر السبب" : must ? "اكتب السبب" : "ألغِ الطلب"}
        </Btn>
      </div>
    </Modal>
  );
}
