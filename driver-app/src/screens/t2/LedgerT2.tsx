/** **حركاتُ المحفظة** — «البطاقة»، الاقتراحُ الأوّلُ الذي أقرّه المالك ٢٠٢٦-١٢-٢٣ (https://claude.ai/artifact/2s2swCrRqh8kp8y15yfCwR).
 *
 * مجموعةٌ لكلِّ يومٍ بصافيه، وسطرٌ لكلِّ قيدٍ بأيقونة مصدره **ولونين: ما دخل وما خرج**. **ولا جمعَ ولا طرحَ هنا** (§14): الإشارةُ من القيد نفسِه،
 * والرصيدُ بعده من الدفتر، وصافي اليوم من الخلفية (`/wallet/me/driver/days`) — ويومٌ لم يصل صافيه يُكتب بلا رقم.
 */
import { useEffect, useState } from "react";

import { listLedgerDays } from "@/api/endpoints";
import type { WalletTransaction, WalletTransactionType } from "@/api/types";
import { Spinner } from "@/components/ui/Feedback";
import { useGoBack } from "@/lib/back";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, digits, formatAmount } from "@/lib/utils";
import { TRANSACTION_LABEL, isDebit, unsigned } from "@/lib/walletFormat";
import { useWalletScreen } from "@/screens/Wallet";
import { Icon } from "@/taxo2";

import "./t2.css";
import "./wallet-card.css";

/** **أيقونةُ كلِّ قيدٍ بمصدره** — والاتّجاهُ باللون والإشارة. */
const TX_ICON: Record<WalletTransactionType, string> = {
  topup: "add_card",
  ride_payment: "local_taxi",
  ride_earning: "local_taxi",
  commission: "percent",
  transfer_in: "swap_horiz",
  transfer_out: "swap_horiz",
  withdrawal: "south_west",
  refund: "undo",
  subscription_payment: "card_membership",
  adjustment: "balance",
  tip: "redeem",
  tip_payment: "redeem",
  advance: "payments",
  advance_repayment: "payments",
  cancellation_fee: "balance",
  cancellation_compensation: "balance",
  referral_bonus: "redeem",
  skin_purchase: "directions_car",
  // **الحجزُ المضمون** (§٦٣-ج/٣) — شارةُ الضمان نفسُها في «الحجوز المضمونة»
  guarantee_fee: "verified_user",
  guarantee_penalty: "verified_user",
  guarantee_hold: "verified_user",
  guarantee_refund: "verified_user",
  guarantee_compensation: "verified_user",
  // **المشوارُ الثابت** (§٦٣-ج/٦) — أيقونةُ «مشاويرُ ثابتة» نفسُها
  commute_incentive: "event_repeat",
  commute_prepay: "event_repeat",
  commute_credit: "event_repeat",
  // **بين المدن** (§٦٣-ج/٧) — أيقونةُ مدخلها في الرئيسية
  intercity_earning: "route",
  intercity_hold: "route",
  intercity_refund: "route",
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — للراكب وحدَه، وأيقونةُ المكافأة كالإحالة إن رُسم يوماً
  cashback: "redeem",
  goal_reward: "trophy",
  loyalty_reward: "workspace_premium",
  rider_plan_payment: "card_membership",
  // **التقريب** (§٧٠-ج/٦) — زائدُ «سدّد كلَّه» يعود إليه، أيقونةُ الردّ كالاسترجاع
  rounding: "undo",
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — رمزٌ مطبوعٌ صار رصيداً
  taxo_card: "qr_code_scanner",
  cross_transfer_out: "swap_horiz",
  cross_transfer_in: "swap_horiz",
  cross_transfer_fee: "swap_horiz",
  card_purchase: "confirmation_number",
  rider_offer_share: "percent",
  savings_freeze: "lock",
  savings_release: "account_balance_wallet",
  package_purchase: "account_balance_wallet",
  package_refund: "account_balance_wallet",
  delivery_order_payment: "account_balance_wallet",
  delivery_earning: "account_balance_wallet",
  store_earning: "account_balance_wallet",
  delivery_compensation: "account_balance_wallet",
  merchant_settlement: "account_balance_wallet",
  store_charge: "account_balance_wallet",
  shortage_payment: "account_balance_wallet",
  shortage_received: "account_balance_wallet",
};

/** يومُ القيد بتوقيت الجهاز `YYYY-MM-DD` — مفتاحُ التجميع وصافي اليوم. */
function dayKey(iso: string): string {
  const at = new Date(iso);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

function dayTitle(key: string): string {
  const now = new Date();
  if (key === dayKey(now.toISOString())) return tr("اليوم");
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === dayKey(yesterday.toISOString())) return tr("أمس");
  return digits(new Date(`${key}T12:00:00`).toLocaleDateString(DISPLAY_LOCALE, { weekday: "long", day: "numeric", month: "long" }));
}

const timeOf = (iso: string) => digits(new Date(iso).toLocaleTimeString(DISPLAY_LOCALE, { hour: "numeric", minute: "2-digit" }));

/** صافي الأيّام من الخلفية — وتعذّرُه يترك الأيّامَ بلا رقمٍ لا بلا حركات. */
function useDayNets(version: number): Record<string, string> {
  const [nets, setNets] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    listLedgerDays()
      .then((rows) => !cancelled && setNets(Object.fromEntries(rows.map((row) => [row.day, row.net_amount]))))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version]);
  return nets;
}

/** «+5.45» و«−2.00» — **الإشارةُ من النصّ كما وصل**. */
const signed = (amount: string, currency: string) => `${isDebit(amount) ? "−" : "+"}${formatAmount(unsigned(amount), currency)}`;

export function LedgerDaysT2({ entries, currency }: { entries: WalletTransaction[]; currency: string }) {
  const nets = useDayNets(entries.length);
  const groups: { key: string; rows: WalletTransaction[] }[] = [];
  for (const entry of entries) {
    const key = dayKey(entry.created_at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(entry);
    else groups.push({ key, rows: [entry] });
  }
  return (
    <>
      {groups.map(({ key, rows }) => (
        <section key={key} className="wc-day">
          <div className="wc-day-head">
            <span>{dayTitle(key)}</span>
            {nets[key] !== undefined ? <span dir="ltr">{signed(nets[key], currency)}</span> : null}
          </div>
          <div className="wc-day-rows">
            {rows.map((entry) => {
              const out = isDebit(entry.amount);
              return (
                <div key={entry.id} className={out ? "wc-row out" : "wc-row"}>
                  <span className="wc-row-icon" aria-hidden="true">
                    <Icon name={TX_ICON[entry.type]} />
                  </span>
                  <span className="wc-row-main">
                    {/* **«عمولة TAXO» باسمها** (§25.11) */}
                    <span className="wc-row-title">{entry.type === "commission" ? tr("عمولة TAXO") : TRANSACTION_LABEL[entry.type]}</span>
                    <span className="wc-row-sub">
                      {timeOf(entry.created_at)}
                      {entry.commission_percent !== null && entry.commission_percent !== undefined ? (
                        <> · {digits(entry.commission_percent)}{tr("٪")}</>
                      ) : null}{" "}
                      · {tr("الرصيد")}{" "}<span dir="ltr">{formatAmount(entry.balance_after, currency)}</span>
                    </span>
                  </span>
                  <span className="wc-row-amount" dir="ltr">{signed(entry.amount, currency)}</span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

type Side = "all" | "in" | "out";

/** **«الحركات» كلُّها** — بمرشِّح «داخل · خارج» على ما حُمِّل، و«عرض المزيد» يكمل من الخلفية. */
export function LedgerT2Screen() {
  const w = useWalletScreen();
  const goBack = useGoBack("/wallet");
  const [side, setSide] = useState<Side>("all");
  const shown = w.entries.filter((entry) => side === "all" || isDebit(entry.amount) === (side === "out"));
  const sides: { key: Side; label: string }[] = [
    { key: "all", label: tr("الكل") },
    { key: "in", label: tr("داخل") },
    { key: "out", label: tr("خارج") },
  ];
  return (
    <div className="t2 wc-page scr">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={() => goBack()}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("الحركات")}</h1>
      </div>
      <div className="wc-sides" role="tablist" aria-label={tr("الحركات")}>
        {sides.map(({ key, label }) => (
          <button key={key} type="button" role="tab" aria-selected={side === key} className={side === key ? "wc-side on" : "wc-side"} onClick={() => setSide(key)}>
            {label}
          </button>
        ))}
      </div>
      {w.error ? (
        <p className="t2-note danger" role="alert">
          <Icon name="error" />
          {w.error}
        </p>
      ) : null}
      {!w.wallet ? (
        w.error ? null : (
          <div className="t2-wal-wait">
            <Spinner />
          </div>
        )
      ) : shown.length === 0 ? (
        <div className="t2-empty t2-wal-empty">
          <b>{tr("لا حركات بعد")}</b>
        </div>
      ) : (
        <LedgerDaysT2 entries={shown} currency={w.wallet.currency} />
      )}
      {w.more ? (
        <button type="button" className="t2-more t2-wal-more" disabled={w.busy} onClick={() => void w.loadMore()}>
          {w.busy ? "…" : tr("عرض المزيد")}
        </button>
      ) : null}
    </div>
  );
}
