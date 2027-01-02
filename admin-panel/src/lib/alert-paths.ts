/** **سجلُّ الإشعار ← مسارُه في اللوحة** (SPEC §٨١) — بلا استيراد، فيقرؤه الجرسُ والقائمةُ ونقرُ الهاتف معاً بلا حلقة.
 *
 * **ولا مسارَ يصل من الخادم ولا من الإشعار**: نوعُ الإشعار ونوعُ السجلّ ومعرّفُه وحدَها — فإشعارٌ مزوَّرٌ لا يفتح بابَ شيء.
 *
 * **«كلُّ إشعارٍ يفتح صفحتَه بالضبط»** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٢ — `design/OWNER-2026-12-07-NIGHT-PHONE-DEEPLINKS-PANEL.md`):
 * كابتنٌ جديدٌ ⇐ صفحةُ مراجعته · وثائقُ ⇐ صفحةُ وثائق حسابه (هي صفحةُ المراجعة) · شكوى ⇐ نزاعُها · دفعةٌ ⇐ سجلُّها · قناةٌ سقطت ⇐ صفحةُ
 * قنوات الرمز. **فالنوعُ يُقرأ قبل السجلّ** — سجلُّ الشكوى رحلتُها، وفتحُ الرحلة لا يفتح الشكوى. **والصفُّ المجموعُ** (بلا سجلّ) يفتح
 * صفحةَ نوعه لا قائمةَ الإشعارات، وما لا صفحةَ له وحدَه يفتح القائمةَ مرشَّحةً به.
 *
 * **ونسختُه في عامل المتصفّح** (`public/alerts-sw.js`) — العاملُ لا يستورد من الحزمة. **ويقيسهما `check:alert-paths`** على كلِّ نوعٍ
 * في فهرس الخلفية (`services/admin_alerts._KINDS`) بكلِّ نوعِ سجلّ: النسختان تُعطيان المسارَ نفسَه، **وكلُّ مسارٍ صفحةٌ قائمةٌ في
 * `App.tsx`** — فلا تفترق نسخةٌ عن نسخة، ولا يُفتح إشعارٌ على «نظرة عامة» لأنه سُمّي بمسارٍ لا صفحةَ له.
 */

export interface AlertRecord {
  record_type: string | null;
  record_id: string | null;
  kind: string;
}

/* ═══ بدايةُ الجسم المنسوخ في العامل — `check:alert-paths` يقارنه بنسخته هناك ═══ */
const ALERT_SIGNAL_PAGE: Record<string, string> = {
  otp_channel_switch: "/otp-channels",
  otp_channel_restored: "/otp-channels",
  whatsapp_engine_down: "/otp-channels",
  otp_locks_burst: "/otp-locks",
  gateway_down: "/payment-protection",
  gateway_up: "/payment-protection",
  payment_method_hidden: "/payment-protection",
  reconciliation_mismatch: "/payment-protection",
  maps_fallback: "/providers",
  maps_restored: "/providers",
  transfer_duplicate: "/transfers",
};

/** **صفحةُ المراجعة** — كابتنٌ سجّل أو وثائقُه تحرّكت: «الوثائقُ والمركبةُ والقرار في صفحةٍ واحدة» */
const ALERT_REVIEW_KINDS = [
  "captain_signup",
  "documents_submitted",
  "documents_completed",
  "documents_approved",
  "documents_rejected",
];

/** **الصفُّ المجموع** — «٣ كباتن جدد» بلا سجلٍّ واحد ⇐ صفحةُ نوعه */
const ALERT_KIND_PAGE: Record<string, string> = {
  rider_signup: "/riders",
  captain_signup: "/drivers/review",
  documents_submitted: "/drivers/review",
  documents_completed: "/drivers/review",
  documents_approved: "/drivers",
  documents_rejected: "/drivers",
  debt_cap_reached: "/drivers",
  ride_requested: "/rides",
  ride_accepted: "/rides",
  ride_completed: "/rides",
  ride_cancelled: "/rides",
  low_rating: "/rides",
  complaint: "/disputes",
  feedback: "/feedback",
  emergency: "/emergencies",
  support_message: "/support",
  lost_item: "/support",
  app_error: "/errors",
  app_closing: "/errors",
  ride_stuck: "/rides",
  ride_unserved: "/waiting-rides",
  withdrawal_requested: "/finance",
  withdrawal_paid: "/finance",
  withdrawal_rejected: "/finance",
  topup_requested: "/finance?tab=topups",
  wallet_topup: "/finance?tab=topups",
  payment_succeeded: "/payments",
  payment_failed: "/payments",
  payment_cancelled: "/payment-system",
  payment_expired: "/payment-system",
  payment_stuck: "/payment-system",
  payment_extra: "/payment-system",
  payment_unmatched: "/payment-system",
  package_loss: "/rider-packages",
  server_payment_due: "/overview",
  transfer_approved: "/transfers",
  transfer_rejected: "/transfers",
  subscription_purchased: "/subscriptions",
  refund: "/payments",
  manual_adjustment: "/finance",
  subscription_payment_pending: "/finance/inbox",
  package_payment_pending: "/finance/inbox",
  finance_request_stale: "/finance/inbox",
  card_payment_succeeded: "/payments",
};

const ALERT_RECORD_PAGE: Record<string, string> = {
  ride: "/rides?open=",
  driver: "/drivers?open=",
  rider: "/riders?open=",
  withdrawal: "/finance?open=",
  topup_request: "/finance?tab=topups&open=",
  payment_request: "/payment-system?open=",
  transfer: "/transfers?open=",
  cliq: "/cliq?open=",
  feedback: "/feedback?open=",
  emergency: "/emergencies?open=",
  chat_report: "/chat-reports?open=",
  photo_report: "/photo-reports?open=",
  support_ticket: "/support?open=",
  error_group: "/errors?open=",
};

export function recordPath(alert: AlertRecord): string {
  const kind = alert.kind || "";
  if (ALERT_SIGNAL_PAGE[kind]) return ALERT_SIGNAL_PAGE[kind];
  const id = alert.record_id ? encodeURIComponent(alert.record_id) : "";
  if (id && alert.record_type === "driver" && ALERT_REVIEW_KINDS.includes(kind)) return `/drivers/${id}/review`;
  // **الشكوى سجلُّها رحلتُها** — والنزاعُ يُفتح بمعرّف رحلته (`Disputes → open`)
  if (id && alert.record_type === "ride" && kind === "complaint") return `/disputes?open=${id}`;
  if (id && kind === "ride_unserved") return `/waiting-rides?ride=${id}`;
  if (id && alert.record_type && ALERT_RECORD_PAGE[alert.record_type]) return ALERT_RECORD_PAGE[alert.record_type] + id;
  if (ALERT_KIND_PAGE[kind]) return ALERT_KIND_PAGE[kind];
  return `/alerts?kind=${encodeURIComponent(kind)}`;
}
/* ═══ نهايةُ الجسم المنسوخ ═══ */
