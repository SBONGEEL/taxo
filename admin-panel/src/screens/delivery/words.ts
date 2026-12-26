/** **كلماتُ التوصيل في اللوحة** — كلُّ مفتاحٍ من الخادم واسمُه للمشرف، في موضعٍ واحد. وما لا اسمَ له يُعرض كما وصل. */

import type { CashierDevice, DeliveryOrderRow } from "@/api/delivery-types";
import { sinceNow } from "@/lib/format";
import { DISPLAY_LOCALE, counted, digits } from "@/lib/utils";

/** حسمُ الطلبات والنزاعات — مرآةُ `AdminPermission.PAYMENTS_RESOLVE` */
export const RESOLVE = "payments.resolve";
/** الصرفُ والشحنُ وتسجيلُ السداد — مرآةُ `AdminPermission.FINANCE_MANAGE` */
export const FINANCE = "finance.manage";

export const CATEGORY: Record<string, string> = {
  restaurant: "مطعم",
  cafe: "قهوة",
  bakery: "مخبز",
  sweets: "حلويات",
  grocery: "بقالة",
  produce: "خضار وفواكه",
  pharmacy: "صيدلية",
  other: "متجر",
};
export const CYCLES = [
  { key: "daily", label: "كل يوم", short: "يومي" },
  { key: "weekly", label: "كل أسبوع", short: "أسبوعي" },
  { key: "biweekly", label: "كل أسبوعين", short: "أسبوعان" },
  { key: "monthly", label: "كل شهر", short: "شهري" },
];
export const cycle = (key: string | null, short = false): string => {
  const found = CYCLES.find((one) => one.key === key);
  return found ? (short ? found.short : found.label) : "لم يُحدَّد";
};
export const CHANNELS = [
  { key: "transfer", label: "تحويل" },
  { key: "office", label: "من المكتب" },
  { key: "cash", label: "نقداً" },
];
export const channel = (key: string | null): string => CHANNELS.find((one) => one.key === key)?.label ?? "—";
export const AGREEMENTS = [
  { key: "gift", label: "هدية" },
  { key: "deposit", label: "أمانة" },
  { key: "rent", label: "إيجار" },
  { key: "commission_deduction", label: "خصم من العمولة" },
];
export const agreement = (key: string | null): string => AGREEMENTS.find((one) => one.key === key)?.label ?? "لم يُسجَّل";
/** سطورُ كشف المتجر */
export const ENTRY: Record<string, string> = {
  store_earning: "دُفع من المحفظة",
  store_charge: "مردود إلى الزبون، قرّره المشرف",
  refund: "مبلغ أُعيد للزبون",
  shortage_received: "نقص سدّده الكابتن",
  adjustment: "تصحيح",
};
export const CANCEL_REASONS = [
  { key: "customer_asked", label: "الزبون طلب الإلغاء" },
  { key: "store_silent", label: "المتجر لا يردّ" },
  { key: "no_captain", label: "لا كابتن متاح" },
  { key: "suspicious", label: "طلب مشبوه" },
  { key: "admin_other", label: "سبب آخر" },
];
/** من أنهى ما لم يُسلَّم */
export const ENDED_BY: Record<string, string> = {
  customer: "الزبون",
  merchant: "المتجر",
  driver: "الكابتن",
  admin: "المشرف",
  system: "لم يردّ المتجر",
};

const ORDERS = { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلباً", bare: "طلب" };
export const orders = (count: number): string => (count === 0 ? "لا طلبات" : counted(count, ORDERS));
const HOURS = { one: "ساعة", two: "ساعتان", few: "ساعات", many: "ساعة", bare: "ساعة" };

export const paid = (method: string): string => (method === "cash" ? "نقداً" : "محفظة");
export const tail = (phone: string | null): string => (phone ? digits(phone.slice(-4)) : "—");
export const no = (order: number | null): string => (order === null ? "—" : `#${digits(order)}`);

export function clock(iso: string | null): string {
  return iso ? digits(new Date(iso).toLocaleTimeString(DISPLAY_LOCALE, { hour: "numeric", minute: "2-digit" })) : "";
}

/** «اليوم 8:31» · «أمس 6:05» · «24/12» */
export function when(iso: string): string {
  const at = new Date(iso);
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const gone = Math.round((day(new Date()) - day(at)) / 86_400_000);
  if (gone === 0) return `اليوم ${clock(iso)}`;
  if (gone === 1) return `أمس ${clock(iso)}`;
  return date(iso);
}

export function date(iso: string): string {
  const at = new Date(iso);
  return digits(`${at.getDate()}/${at.getMonth() + 1}`);
}

/** فترةُ الكشف — **ونهايتُها في القاعدة أوّلُ لحظةٍ بعدها**، فيُعرض آخرُ يومٍ فيها */
export function period(from: string, to: string): string {
  const first = date(from);
  const last = date(new Date(new Date(to).getTime() - 1).toISOString());
  return first === last ? first : `${first} حتى ${last}`;
}

/** نصٌّ من الخادم بلا حركاتٍ على أواخره — والشدّةُ والتنوينُ يبقيان، كما في بقيّة الشاشة */
export const plain = (text: string): string => text.replace(/[\u064E\u064F\u0650\u0652]/g, "");

const minutes = (iso: string, now: number) => Math.round((new Date(iso).getTime() - now) / 60_000);

/** موعدُ قرارٍ: «باقٍ 22 ساعة» أو «تأخّر ساعتين» */
export function deadline(iso: string, now: number): string {
  const left = minutes(iso, now);
  const away = Math.abs(left);
  const span = away < 60 ? `${digits(away)} د` : counted(Math.round(away / 60), HOURS);
  return left >= 0 ? `باقٍ ${span}` : `تأخّر ${span}`;
}

export interface OrderFace {
  label: string;
  hint: string;
  /** المتجر: كم أنجز من تجهيزه، والكابتن: كم قطع من طريقه إلى المتجر */
  kitchen: number;
  route: number;
  alert: boolean;
}

/** **أين وصل الطلب** — بكلامٍ لا يلتبس: «قَبِله الكابتن» غيرُ «عند المتجر» غيرُ «استلمه» (ملاحظةُ المالك على الطلب 4820) */
export function face(order: DeliveryOrderRow, now: number): OrderFace {
  const route = !order.courier ? 0 : order.captain_arrived_at || order.picked_up_at ? 100 : 50;
  const alert = order.is_stuck;
  switch (order.status) {
    case "placed": {
      const seconds = Math.max(0, Math.round((new Date(order.accept_by).getTime() - now) / 1000));
      const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      return { label: "جديد عند المتجر", hint: seconds ? `يقبل خلال ${digits(left)}` : "انتهت مهلة المتجر", kitchen: 0, route, alert };
    }
    case "accepted":
    case "preparing": {
      const left = order.expected_ready_at ? minutes(order.expected_ready_at, now) : 0;
      const whole = order.expected_ready_at && order.accepted_at ? minutes(order.expected_ready_at, new Date(order.accepted_at).getTime()) : 0;
      const kitchen = whole > 0 ? Math.min(95, Math.max(8, Math.round((1 - left / whole) * 100))) : 40;
      const hint = left > 0 ? `جاهز بعد ${digits(left)} د` : "تأخّر التجهيز";
      const label = !order.courier ? "يُجهَّز" : order.captain_arrived_at ? "يُجهَّز، والكابتن ينتظر عند المتجر" : "يُجهَّز، وقَبِله كابتن";
      return { label, hint, kitchen, route, alert };
    }
    case "ready": {
      const since = order.ready_at ? sinceNow(order.ready_at, now) : "";
      if (!order.courier) return { label: "جاهز، لا كابتن", hint: since, kitchen: 100, route, alert };
      if (order.captain_arrived_at)
        return { label: "الكابتن عند المتجر، لم يستلمه بعد", hint: sinceNow(order.captain_arrived_at, now), kitchen: 100, route, alert };
      return { label: "جاهز، والكابتن في طريقه إلى المتجر", hint: since, kitchen: 100, route, alert };
    }
    case "picked_up": {
      const left = order.eta_to ? minutes(order.eta_to, now) : 0;
      return { label: "استلمه الكابتن، في الطريق إلى الزبون", hint: left > 0 ? `يصل خلال ${digits(left)} د` : "تأخّر عن موعده", kitchen: 100, route, alert };
    }
    case "pending_review":
      return { label: "ينتظر قرار المشرف", hint: "لم يُسلَّم", kitchen: 100, route: 100, alert: true };
    case "delivered":
      return { label: "سُلّم", hint: clock(order.delivered_at), kitchen: 100, route: 100, alert: false };
    default:
      return { label: ENDED[order.status] ?? order.status, hint: clock(order.closed_at), kitchen: 0, route: 0, alert: false };
  }
}
const ENDED: Record<string, string> = { cancelled: "أُلغي", rejected: "اعتذر المتجر", expired: "لم يردّ المتجر" };

export function deviceFace(device: CashierDevice): { label: string; tone: "ok" | "no" | "wa" | undefined; icon: string | undefined } {
  if (device.status === "assigned") {
    if (!device.is_paired) return { label: "ينتظر رمز الربط", tone: "wa", icon: "schedule" };
    return device.is_silent ? { label: "صامت", tone: "no", icon: "wifi_off" } : { label: "يعمل", tone: "ok", icon: "wifi" };
  }
  return { label: STOCK[device.status] ?? device.status, tone: undefined, icon: undefined };
}
const STOCK: Record<string, string> = { in_stock: "في المخزن", returned: "رجع من المتجر", lost: "مفقود", revoked: "أُوقف" };
export const DEVICE_ENDS = [
  { key: "in_stock", label: "رجع سليماً إلى المخزن" },
  { key: "returned", label: "رجع ويحتاج فحصاً" },
  { key: "lost", label: "مفقود" },
  { key: "revoked", label: "أوقفه عن العمل" },
];
