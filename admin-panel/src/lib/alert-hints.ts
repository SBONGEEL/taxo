/** **وصفٌ قصيرٌ لكلِّ إشعار** (أمرُ المالك ١٨/١٢ الثاني، البند ٢: «كلُّ إشعارٍ بسطرٍ واضح: اسمُه، ووصفٌ قصير، والمفتاح»).
 *
 * **في اللوحة لا في الخلفية**: الاسمُ يأتي من فهرس الخلفية (`/admin/alerts/catalog`) وهو نفسُه في الإشعار والقائمة؛ والوصفُ شرحٌ لشاشة
 * الإعداد وحدَها. **ونوعٌ جديدٌ بلا وصفٍ هنا يُرسم باسمه وحدَه** ولا يسقط — فمن أضاف نوعاً إلى `_KINDS` في `services/admin_alerts.py`
 * يضيف وصفَه هنا.
 */

export const ALERT_HINTS: Record<string, string> = {
  // الحسابات
  rider_signup: "حسابُ راكبٍ أُنشئ",
  captain_signup: "حسابُ كابتنٍ أُنشئ",
  documents_submitted: "كابتنٌ رفع وثيقةً أو أكثر",
  documents_completed: "وثائقُه كاملةٌ وتحتاج مراجعة",
  documents_approved: "وثائقُ كابتنٍ قُبلت",
  documents_rejected: "وثائقُ كابتنٍ رُفضت ويُعاد رفعُها",
  // المال
  payment_succeeded: "دفعةٌ وصلت ونُفِّذت",
  wallet_topup: "رصيدٌ أُضيف إلى محفظة",
  subscription_purchased: "كابتنٌ اشترى اشتراكاً",
  topup_requested: "طلبُ شحنٍ يدويٍّ ينتظر من يعتمده",
  subscription_payment_pending: "كابتنٌ دفع اشتراكه يدويّاً وينتظر من يعتمده",
  package_payment_pending: "راكبٌ دفع باقةً يدويّاً وينتظر من يعتمده",
  finance_request_stale: "طلبٌ ينتظر أكثرَ من المهلة المضبوطة للبلد",
  card_payment_succeeded: "دفعٌ بالبطاقة وصل ونُفِّذ",
  withdrawal_requested: "كابتنٌ طلب سحبَ أرباحه",
  withdrawal_paid: "سحبٌ صُرف لصاحبه",
  withdrawal_rejected: "طلبُ سحبٍ رُفض",
  payment_cancelled: "دفعةٌ أُلغيت قبل اكتمالها",
  payment_expired: "دفعةٌ لم تكتمل في مهلتها",
  refund: "مالٌ أُعيد لصاحبه",
  manual_adjustment: "قيدُ تصحيحٍ يدويٌّ في محفظة",
  payment_failed: "محاولةُ دفعٍ لم تنجح",
  gateway_down: "وسيطُ الدفع لا يستجيب",
  gateway_up: "وسيطُ الدفع عاد يعمل",
  payment_stuck: "المالُ وصل والخدمةُ لم تُفعَّل بعد",
  payment_method_hidden: "طريقةُ دفعٍ أُخفيت لتعطّلها",
  reconciliation_mismatch: "أرقامُ الوسيط لا تطابق دفترَنا اليوم",
  payment_extra: "دُفع مرّتين — الزائدُ في المحفظة",
  payment_unmatched: "مالٌ وصل بلا طلبٍ يطابقه",
  transfer_duplicate: "رقمُ تحويلٍ استُعمل من قبل",
  transfer_approved: "تحويلٌ يدويٌّ اعتُمد",
  transfer_rejected: "تحويلٌ يدويٌّ رُفض",
  debt_cap_reached: "كابتنٌ بلغ أعلى دَينٍ مسموح",
  package_loss: "باقةٌ كلّفت أكثرَ ممّا جلبت هذا الأسبوع",
  server_payment_due: "موعدُ دفع فاتورة الخادم يقترب",
  // الرحلات
  ride_requested: "راكبٌ طلب رحلة",
  ride_accepted: "كابتنٌ قبل رحلة",
  ride_completed: "رحلةٌ انتهت",
  ride_cancelled: "رحلةٌ أُلغيت",
  ride_stuck: "رحلةٌ لم تتقدّم منذ مدّة",
  ride_unserved: "راكبٌ ينتظر ولا كابتنَ يمكن إرسالُه إليه — ومعه السبب",
  // الدعم والتشغيل
  complaint: "شكوى جديدة من راكبٍ أو كابتن",
  low_rating: "رحلةٌ قُيّمت تقييماً منخفضاً",
  feedback: "ملاحظةٌ أو اقتراحٌ من مستخدم",
  emergency: "زرُّ الطوارئ ضُغط في رحلة",
  service_down: "التطبيقُ لا يُبلَغ من الإنترنت",
  service_up: "التطبيقُ عاد يُبلَغ",
  maps_fallback: "خرائطُ Google متوقّفة ويعمل البديل",
  maps_restored: "خرائطُ Google عادت تعمل",
  otp_channel_switch: "قناةُ رمز التحقّق تعذّرت فتحوّل الرمز",
  otp_channel_restored: "قناةُ رمز التحقّق عادت",
  whatsapp_engine_down: "واتساب انفصل عن الخادم",
  otp_locks_burst: "أرقامٌ كثيرةٌ قُفلت عن رمز التحقّق",
  support_message: "رسالةُ دعمٍ تنتظر ردّاً",
  lost_item: "مستخدمٌ أبلغ عن غرضٍ مفقود",
  app_error: "خطأٌ جديدٌ ظهر في أحد التطبيقات",
  app_closing: "تطبيقٌ أُغلق فجأةً عند أكثر من مستخدمٍ خلال ساعة",
};

export function alertHint(kind: string): string | undefined {
  return ALERT_HINTS[kind];
}
