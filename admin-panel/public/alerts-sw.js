/* عاملُ خدمة اللوحة — **إشعاراتُ المالك واللسانُ مغلق** (SPEC §٨١/٢)، **وعاملُ تثبيتها على الهاتف** (`manifest.webmanifest`).
 *
 * **ما يرسمه**: رسالةٌ بياناتٍ وحدَها (`type: admin_alert`) تصل حين لا تكون اللوحةُ أمامَ صاحبها — فيرسمها بأيقونة فئتها وشارة TAXO
 * وزرَّي «افتح» و«مقروء». **واللوحةُ مفتوحةً** يسلّمها Firebase للصفحة فيُسأل الجرسُ ويُعزف صوتُ الفئة هناك. **ومغلقةً يعزف المتصفّحُ
 * صوتَ النظام** — العاملُ لا يعزف ملفّاً (قيدُ المتصفّح، وتقوله صفحةُ الإعداد).
 *
 * **والإعدادُ وعنوانُ الخادم في رابط التسجيل** (`lib/alert-push.ts`) لا مكتوبان هنا — قيمٌ تعيش في عقد FCM وفي البناء.
 *
 * **والمسارُ يُشتقّ من نوع السجلّ ومعرّفه** كـ`recordPath` في `src/lib/alert-paths.ts` — **ولا مسارَ يُقرأ من الإشعار**. وهذه نسخةٌ ثانيةٌ
 * لا مفرَّ منها (العاملُ لا يستورد من الحزمة)، **و`check:alert-paths` يقيس أنهما تُعطيان المسارَ نفسَه لكلِّ نوع**.
 *
 * **ولا يخبّئ شيئاً**: لا `respondWith` — كلُّ طلبٍ يمضي إلى الشبكة كما كان، و`/api/` خاصّةً لا يُخبّأ أبداً.
 */

importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

const params = new URL(self.location.href).searchParams;
const API = params.get("api") || "";

/* ═══ بدايةُ الجسم المنسوخ من `src/lib/alert-paths.ts` — `check:alert-paths` يقيس تطابقَهما ═══ */
const ALERT_SIGNAL_PAGE = {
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
const ALERT_KIND_PAGE = {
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

const ALERT_RECORD_PAGE = {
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

function recordPath(alert) {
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

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
// **وجودُه شرطُ التثبيت على بعض المتصفّحات** — ولا يجيب عن شيء، فكلُّ طلبٍ يمضي كما كان
self.addEventListener("fetch", () => undefined);

self.addEventListener("notificationclick", (event) => {
  const data = (event.notification && event.notification.data) || {};
  event.notification.close();

  if (event.action === "read") {
    if (!API || !data.read_receipt || !data.alert_id) return;
    event.waitUntil(
      fetch(`${API}/alerts/${encodeURIComponent(data.alert_id)}/read-by-receipt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: data.user_id, receipt: data.read_receipt }),
      }).catch(() => undefined),
    );
    return;
  }

  const target = recordPath(data);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          client.postMessage({ type: "taxo:admin-alert-open", target });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

try {
  const config = JSON.parse(params.get("config") || "{}");
  if (config.projectId) {
    firebase.initializeApp(config);
    firebase.messaging().onBackgroundMessage((payload) => {
      const data = payload.data || {};
      if (data.type !== "admin_alert") return;
      const actions = [{ action: "open", title: "افتح" }];
      if (data.read_receipt) actions.push({ action: "read", title: "مقروء" });
      // **علامةُ «من اليمين» (U+200F) أوّلَ النصّ** (§٨١، 2026-10-21): `dir` يُهمله بعضُ أنظمة الحاسوب (إشعاراتُ ويندوز)، فيبدأ سطرٌ
      // أوّلُه رقمٌ («2 طلبات رحلة · الأردن») من اليسار ويتأخّر الرقمُ عن جملته. والعلامةُ لا تُرى، وتثبّت اتجاهَ السطر أيّاً كان الراسم
      const rtl = (text) => (text ? `\u200f${text}` : text);
      return self.registration.showNotification(rtl(data.title) || "TAXO", {
        body: rtl(data.body) || "",
        icon: `/icons/alerts/alert_${data.tone || "account"}.png`,
        badge: "/icons/alerts/alert_badge.png",
        dir: "rtl",
        lang: "ar",
        // **مفتاحُ الجمع**: صفٌّ يكبر يستبدل إشعارَه بلا صوتٍ ثانٍ — وما عداه يُسمع
        tag: data.tag || data.alert_id || "taxo-admin",
        renotify: data.bumped !== "1",
        data,
        actions,
      });
    });
  }
} catch (error) {
  console.warn("TAXO: إعداد FCM غير صالح", error);
}
