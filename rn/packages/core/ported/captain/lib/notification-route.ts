/** أين يذهب إشعارٌ حين يُنقر — **بيتٌ واحدٌ للنقرتين**.
 *
 * صفُّ صندوق الوارد وإشعارُ النظام **حدثٌ واحدٌ بوجهين**: `kind` هو
 * `data.type` نفسُه (SPEC القسم 10). فلو حسب كلٌّ وجهتَه لَفتحت النقرتان
 * شاشتين مختلفتين لنفس الخبر — **وهي قاعدةٌ كانت مكتوبةً في `CLAUDE.md` بلا
 * بيتٍ يطبّقها**، لأن مسارَ النظام لم يكن موجوداً أصلاً.
 */

/** **عرضُ الرحلة يفتح الرئيسيةَ ومعه معرِّفُه** — لا الرئيسيةَ وحدَها.
 *
 * البطاقةُ تُرسم في `Home` وحدَها، **والرحلةُ ليست له بعد** — فـ
 * `GET /rides/{id}` يردّ منعاً لا بطاقة.
 *
 * **وأولُ صياغةٍ فتحت الرئيسيةَ عاريةً، وكان ذلك نصفَ إصلاح** (تصحيحُ
 * المالك): الشاشةُ تفتح فارغةً ثم تنقضي المهلةُ فيُقرأ ذلك عطباً. **فالنقرةُ
 * تحمل المعرّف**، والشاشةُ **تنتظر أن تصير الرحلةُ له** — والعرضُ المعلَّق
 * يصل مع أول اتصالٍ بالمقبس (`dispatch.pending_offer_frame`)، فالانتظارُ
 * انتظارُ حدثٍ قادمٍ لا سؤالٌ مرةً ويأس.
 */
const HOME = "/";

export function destinationFor(
  kind: string | undefined,
  data: Record<string, string> | null | undefined,
): string | null {
  if (!kind) return null;
  // **حملةٌ برابط شاشة** (§١٤٣، «إرسال إشعار» من الرئيسيّة) — مسارٌ داخليٌّ وحدَه؛ وبلا رابطٍ لا وجهة (الرئيسيّة كما كانت)
  if (kind === "campaign") {
    const link = data?.link;
    return link && link.startsWith("/") && !link.startsWith("//") ? link : null;
  }
  if (kind === "ride_offer") {
    return data?.ride_id ? `${HOME}?offer=${data.ride_id}` : HOME;
  }
  // **الحجزُ المضمون** (§٦٣-ج/٣): «هل أنت في الطريق؟» وسحبُه بلا ردّ — **إلى صفحته حيث يؤكّد أو يرى ما بقي**. والحمولةُ
  // تحمل `booking_id` لا رحلة: الرحلةُ تُنشأ بالتأكيد نفسِه
  if (kind.startsWith("guarantee_")) return "/guarantees";
  // **المدفوعاتُ غيرُ المؤكَّدة** (`services/unconfirmed_payments.py`: التذكيرُ · النزاعُ · الإتمامُ الآليّ) — **«الإشعارُ يفتح
  // البطاقةَ نفسَها»** (`design/PAYMENTS-UNCONFIRMED.md` §٣): «ركّابٌ ينتظرون تأكيدك» لا تفاصيلُ الرحلة، ولذلك قبل `ride_id`
  // الذي تحمله الحمولةُ أيضاً
  if (kind === "payment_reminder" || kind === "payment_disputed" || kind === "payment_auto_confirmed") {
    return "/payments/unconfirmed";
  }
  // **طلباتي** (البندان ٨ و٩) — ردُّ الفريق أو قرارُه، أو راكبٌ يبحث عن غرضٍ في رحلتي
  if (kind === "support_update" && data?.ticket_id) return `/support/${data.ticket_id}`;
  const rideId = data?.ride_id;
  if (rideId) return `/rides/${rideId}`;
  // **ومعها `subscription_gift`** («عدد أيام» و«سفير TAXO»، SPEC §١١١-د/٤)
  if (kind.startsWith("subscription_")) return "/subscription";
  // **«شُحنت محفظتك ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١)
  if (kind === "taxo_card_topup") return "/wallet";
  // **ملخّصُ الأسبوع** (البند ١٧، ٢٠٢٦-١١-١٠) — «أرباحي» ومنها الملخّصُ تحتها
  if (kind === "weekly_digest") return "/wallet/earnings";
  // **«درجتك تحتاج انتباهاً»** (البند ٣) — «درجتي» تحت «أرباحي»
  if (kind === "quality_warning") return "/wallet/earnings";
  // **أهدافُ الكبتن** (البند ١٦) — «اقتربت» و«وصلت المكافأة»
  if (kind === "goal_update") return "/wallet/earnings";
  if (kind.startsWith("document_")) return "/account/vehicle";
  // **ذكرى المؤسِّس** (§١٤٤/٩) — إلى بطاقته
  if (kind === "founder_anniversary") return "/account/founder";
  // **«حصّالة الكابتن»** (§١٤٦) — تذكيراتُ السيّارة إلى الحصّالة
  if (kind.startsWith("savings_")) return "/account/savings";
  return null;
}
