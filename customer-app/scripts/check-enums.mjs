/** حارسٌ ضد الاتحاد المكتوب في الواجهة بدل نسخه من الخلفية.
 *
 * وقع هذا مرتين: `awaiting_confirmation` في `PaymentStatus` — حالٌ لا وجود لها
 * في `app/models/enums.py` — فبنت عليها ثلاث شاشات، ولم يستطع كبتنٌ تأكيد
 * دفعة كاش؛ و`mixed` في `PaymentMethod` — قناةٌ لا يرسلها المزود قط، والدفعُ
 * المختلط **صفّان** لا قناة. والبناءُ أخضر في الحالتين: السلسلة عضوٌ صحيح في
 * اتحادٍ أعلنه التطبيق نفسه، فلا TypeScript يعترض ولا الاختبارات ترى واجهة.
 *
 * فيقرأ هذا السكربت أعضاء كل `StrEnum` في الخلفية، ثم كل اتحادِ سلاسلَ في
 * `src`، ويرفض ما خلط قيمةً من تعدادٍ بقيمةٍ لا وجود لها فيه — وتلك بالضبط
 * بصمةُ الاتحاد المنسوخ ثم المزيد عليه.
 *
 * يعمل ضمن `npm run build` قبل `tsc`.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { certify } from "../../tools/certify.mjs";

const BACKEND = join(process.cwd(), "..", "backend", "app");
const SRC = join(process.cwd(), "src");

/** اتحاداتُ واجهةٍ خالصة تشترك في أسماءٍ مع تعدادات الخلفية بالمصادفة.
 *  كلُّ إعفاءٍ هنا يذكر لماذا هو اتحادُ عرضٍ لا مرآةُ عقد. */
const UI_UNIONS = new Set([
  // **«ملاحظاتي» و«تقييمك يهمّنا»** (SPEC §١٦٢) — الحالُ (`feedback.state_of`) والمصدرُ (`app_rating.SOURCES`) في الخلفيّة
  // `Literal`/ثوابتُ لا تعداد، فلا تعدادَ يُقارَن به؛ والخلفيّةُ ترفض ما سواهما (422)
  "FeedbackState",
  "RatePromptSource",
  // **مجموعاتُ صفوف «حسابي»** (الأمرُ السادسَ عشر/B٧، `screens/t2/AccountT2.tsx`) — عناوينُ عرضٍ تجمع صفوفاً قائمة، لا مرآةُ عقدٍ ولا قيمةٌ تُرسل
  "AccountRowGroup",
  // **حالُ إشارةٍ أو إذنٍ على الجهاز** (`lib/location-help.ts` · `lib/permissions-center.ts`) — من النظام لا من الخلفيّة؛ وصار في الخلفيّة
  // تعدادٌ فيه «off» (`ServesLowerMode`، §١٢٠ ٢٦/١١) فالتقيا اسماً لا معنىً
  "SignalState",
  "PermissionState",
  // **نغماتُ الرنين** — أسماءُ ملفّاتٍ في التطبيق، و**قيمةُ «default» هنا من النظام لا من الخلفيّة**، وصار في الخلفيّة تعدادٌ فيه «default» (`ReleaseSource`، ٢٠/١١ السابع) فالتقيا اسماً لا معنىً
  "RingTone",
  // **طورُ فقاعة الراكب** (SPEC §١١٠، src/lib/rider-bubble-core.ts) — يُكتب لـ`RiderBubble.java` في تفضيلات الجهاز وحدَها، لا حقلُ عقدٍ؛
  // و`searching`/`arrived`/`in_progress` توافق حالَ الرحلة بالصدفة، و`assigned` اسمُ «كابتنٌ في الطريق» في الفقاعة
  "RiderPhase",
  // **طورُ «تعديل الوجهة»** (SPEC §١٠٩-أ، src/lib/destination-change.ts) — ثابتا `models/destination_change.PHASE_*` نصّاً لا `StrEnum`،
  // و`searching` فيه يوافق حالَ رحلةٍ بالصدفة لا بالمرآة
  "DestinationPhase",
  // **مصدرُ دبّوس الانطلاق وشكلُ سطره** (أمرُ المالك ٢٠٢٦-١١-١٩، src/lib/pickup-confirm.ts) — حالُ عرضٍ في الجهاز وحدَه، لا يُرسل إلى الخلفيّة
  "PickupSource",
  "PickupLineKind",
  "LocationState",
  // **فعلُ اختصار الأيقونة** (SPEC §١٠٣/10) — يحمله ملحقُ `Launcher` الأصليّ إلى الويب، لا حقلُ عقدٍ مع الخلفيّة
  "RiderAction",
  // **أين وقع فتحُ صفحة الإذن** (SPEC §١٠٣/٢٨) — جوابُ ملحق `Permissions` الأصليّ لا حقلُ عقدٍ مع الخلفيّة، فلا تعدادَ له هناك
  "OpenedAt",
  // **حالُ قائمة البحث الجديدة** (`components/home/PlaceSearchV2.tsx`، SPEC §١٠٤/١٣) — هيكلٌ أو نتائجُ أو لا نتيجةَ أو لا شبكة، لا عمودَ لها
  "Status",
  // **خياراتُ ورقة الطلب الجديدة** (`lib/order-sheet.ts`، SPEC §١٠٢) — أسماءُ شاراتٍ على الشاشة تُشتق من حال الورقة، لا عمودَ لها
  "OptionKey",
  // حالُ الاتصال كما يعيشها المستخدم (`lib/connection.ts`) — تُشتق من المتصفّح وردِّ الحافّة، لا عمودَ لها
  "ConnectionState",
  // حالُ الاشتراك الأربع تُشتق في `Subscription.tsx::stateOf` من
  // `is_active` و`days_remaining` و`coverage_until` — لا عمودَ لها
  "State",
  // اختيارُ المظهر: حالةُ عرضٍ في `localStorage` لا عمودَ في القاعدة
  "ThemeChoice",
  // قنواتُ شاشة الشحن: `manual` **تسميةُ شاشة** لا قيمةَ مزود — تصف
  // «حوّل ثم أدخل المرجع»، وما يُرسل للخلفية `method: "cliq"` نفسه.
  // والقناتان تختلفان في الخطوات لا في القيمة المخزَّنة
  "Channel",
  // نغماتُ الهوية الصوتية (§9): أسماءُ **لحظاتٍ في الواجهة** لا قيمَ خلفية —
  // «قبولُ كبتن» لحظةٌ يسمعها الراكب، و`accepted` في `RideStatus` حالُ صفٍّ في
  // القاعدة. تشابهُ بعض الأسماء مصادفةٌ لا مرآة
  "Cue",
  // مآلُ ضغطِ الصورة قبل الرفع (`lib/shrink.ts`): أربعُ حالاتٍ **تُعرض في
  // سطرٍ واحدٍ لصاحبها** ولا يخرج منها شيءٌ على السلك — لا صفَّ في القاعدة
  // ولا حقلَ في أيِّ حمولة.
  // **ويُعلَن هنا لأنه اتحادٌ مختلط**: `failed` قيمةٌ تعرفها الخلفيةُ في
  // تعدادٍ آخر، والثلاثةُ الباقيةُ لا — وهو بعينه الشكلُ الذي بُني الحارسُ له
  // (درسُ `SettlementState.none`). فالإعلانُ تصريحٌ بأنه واجهةٌ لا مرآة.
  // **والنصُّ هو نصُّ تطبيق الكبتن حرفاً** لأن الاتحادَ هو هو (نفسُ العقد)
  "ShrinkOutcome",
  // **حالُ بطاقة «رحلةٌ لم يكتمل دفعها»** (SPEC §٦٤-ز): مرآةُ `RiderUnconfirmedState` — **`Literal` في
  // `schemas/unconfirmed_payment.py` لا `StrEnum`**، وهذا الحارسُ يقرأ التعداداتِ وحدَها فلا يعرف أعضاءه.
  // **ويُعلَن لأنه مختلطٌ في عينه**: `disputed` يوافق `PaymentStatus` بالاسم لا بالعقد، والثلاثةُ الباقيةُ حالاتٌ
  // تشتقّها الخدمةُ (`_rider_state` · `payment_due`). فالإعلانُ هنا تصريحٌ بمرآة `Literal` لا قيمةٍ مخترعة
  "RiderUnconfirmedState",
  // **مآلُ «شارك التطبيق»** (`lib/share-app.ts`، أمرُ المالك ٢٠٢٦-١٠-٢٧): ما فعلته ورقةُ المشاركة أو الحافظةُ على الجهاز، **يُقال
  // لصاحبه سطراً ولا يخرج على السلك** — لا صفَّ ولا حقل. **ويُعلَن لأنه مختلط**: `cancelled` و`failed` قيمتان تعرفهما الخلفيةُ في
  // تعداداتٍ أخرى بالاسم لا بالعقد
  "ShareOutcome",
]);

/** يمحو تعليقات `/* *\/` و`//` ويترك ما عداها بطوله.
 *
 * لا يفهم السلاسل، فـ`"// ليس تعليقاً"` داخل نصٍّ يُمحى خطأً — وهو مقبولٌ هنا:
 * الضررُ الوحيد أن يفحص الحارس اتحاداً بعضوٍ ناقص، لا أن يتخطّى اتحاداً.
 * والخطأُ في هذا الاتجاه هو الاتجاه الصحيح للخطأ في حارس.
 */
function stripComments(text) {
  const block = /\/\*[\s\S]*?\*\//g;
  const line = new RegExp("//[^\n]*", "g");
  return text.replace(block, " ").replace(line, " ");
}

function walk(dir, test) {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === "__pycache__" || entry === "node_modules") return [];
    const path = join(dir, entry);
    return statSync(path).isDirectory()
      ? walk(path, test)
      : test(path)
        ? [path]
        : [];
  });
}

// ------------------------------------------------------------- الخلفية
const enumValues = new Set();
for (const file of walk(BACKEND, (p) => p.endsWith(".py"))) {
  const text = readFileSync(file, "utf8");
  for (const member of text.matchAll(/^\s{4}[A-Z_0-9]+\s*=\s*"([^"]+)"/gm)) {
    enumValues.add(member[1]);
  }
  // أسماءُ الأحداث المبثوثة عقدٌ كذلك وإن لم تكن تعداداً في كل موضع
  for (const event of text.matchAll(/"type":\s*"([a-z_]+)"/g)) {
    enumValues.add(event[1]);
  }
}

// ------------------------------------------------------------- الواجهة
const problems = [];
for (const file of walk(SRC, (p) => /\.tsx?$/.test(p))) {
  // **التعليقات تُحذف قبل المطابقة.** النمطُ أدناه يقبل سلاسلَ وأنابيبَ فقط،
  // فتعليقٌ بين أعضاء الاتحاد يجعله لا يطابق — فيمر الاتحادُ **بلا فحص**
  // والبناءُ أخضر. وقع هذا فعلاً في `AuditAction` بلوحة الإدارة: شرحُ
  // `read` كُتب بين العضوين فتوقّف الحارس عن رؤية الاتحاد كله، ولا شيء
  // يقول ذلك. حارسٌ يُتخطّى بصمتٍ أسوأ من حارسٍ غائب — الغائبُ يُعرف.
  const text = stripComments(readFileSync(file, "utf8"));
  for (const match of text.matchAll(
    /type\s+(\w+)\s*=\s*((?:\s*\|?\s*"[^"]+")+)\s*;/g,
  )) {
    const [, name, body] = match;
    if (UI_UNIONS.has(name)) continue;
    const members = [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    if (members.length < 2) continue;
    const known = members.filter((value) => enumValues.has(value));
    const strays = members.filter((value) => !enumValues.has(value));
    // اتحادٌ **بعضُه** من الخلفية وبعضُه لا: منسوخٌ ثم زِيد عليه
    if (known.length > 0 && strays.length > 0) {
      problems.push(
        `${file.replace(process.cwd(), ".")}: ${name} — ${strays.join(", ")}`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error("اتحاداتٌ فيها قيمٌ لا يعرفها أيُّ تعدادٍ في الخلفية:\n");
  for (const problem of [...new Set(problems)]) console.error("  " + problem);
  console.error(
    "\nانسخ القيم من `backend/app/models/enums.py` كما هي." +
      " وإن كان اتحادَ عرضٍ لا مرآةَ عقد، أضف اسمه إلى `UI_UNIONS` بسببه.",
  );
  process.exit(1);
}
certify("check:enums", "✓ كل اتحادات السلاسل تطابق تعدادات الخلفية");
