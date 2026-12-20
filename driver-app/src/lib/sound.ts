/** الهوية الصوتية — `DESIGN.md` §9، **وأصواتُ المكتبات المؤقّتة** (`SPEC.md` §٦١-ك).
 *
 * **كلُّها ملفّاتٌ، ولا مذبذبَ في التطبيق** (§٦٢/١٢، ٢٠٢٦-١٠-٠٥): رفض المالكُ النغماتِ
 * المولَّدةَ برمجياً، واختار من مكتبةٍ مرخَّصةٍ أصواتاً **مؤقّتةً** بروح مثالين
 * أرسلهما — `FILES` أدناه، ومصدرُ كلِّ ملفٍّ وترخيصُه في `design/TAXO-SOUNDS.md`
 * ووصفةُ تشطيبه في `tools/sounds/`. **وتُستبدل لاحقاً بأصواتٍ تُصنع لـTAXO وحدَها.**
 * **وكانت نغماتُ «الموتيف» المركّبةُ باقيةً لما لم يُختر له صوت — فكانت أوّلَ ما
 * يُسمع** (التوقيعُ عند أوّل لمسة) **وقال المالك: «الأصواتُ ما زالت القديمة»**. فاختير
 * لها من العائلة نفسِها (`tools/sounds/sources.json`)، **و`FILES` كاملٌ بنوعه**: صوتٌ
 * بلا ملفٍّ لا يُبنى، **ولا مسارَ في الشيفرة يعزف غيرَ ملفّ** (`check:sounds`).
 *
 * **والسياقُ يُنشأ عند أول تشغيلٍ لا عند التحميل**: `AudioContext` مورِدٌ ثقيل،
 * وإنشاؤه في وحدةٍ تُستورد مع التطبيق يوقظ عتادَ الصوت لمن لن يسمع شيئاً.
 * **والملفّاتُ تُفكّ معه** (عند أوّل إيماءة) — فلا تأخيرَ لأوّل رسمٍ، **ولا تأخيرَ
 * لأوّل نغمة**: الطلبُ لا يصل قبل لمساتٍ كثيرةٍ تسبقه (الدخولُ والاتصال).
 *
 * **والمتصفحاتُ تمنع الصوتَ قبل إيماءة**: `unlock()` تُنادى من أول لمسةٍ في
 * التطبيق، وقبلها كلُّ `play` تصمت بلا خطأ. ولذلك نُقل توقيعُ الشاشة الترحيبية
 * إلى **أول لمسةٍ بعد الدخول** (قرارُ المالك §9.2): نغمةٌ لا تُسمع في أول فتحةٍ
 * هي الفتحةُ التي يُبنى فيها الانطباعُ الأول.
 *
 * **وما لا نملكه لا نَعِد به**: صوتُ الويب على iOS يمرّ بقناة الوسائط، ومفتاحُ
 * الصامت لا يوقفه دائماً. لا حيلةَ في المنصة تتجاوز ذلك — فيُذكر في `README`
 * ويبقى مفتاحُ التطبيق هو ما يملكه المستخدم فعلاً.
 */
import { pub } from "../taxo2/public-url.ts";

/** مفاتيحُ التخزين — **على الجهاز لا الحساب** كالسِمة: من يُسكت تطبيقه في
 *  اجتماعٍ لا يريد إسكاته على هاتفه في البيت. */
const KEY = "taxo.driver.sound";
/** **مفتاحُ ما عدا الطلب** — واسمُ التخزين بقي `notifications` لأن تبديلَه
 *  **يُطفئ الصوتَ عند من أشعله**: المفتاحُ محفوظٌ على جهازه، ومفتاحٌ جديدٌ
 *  يُقرأ غيابُه «مفعّل» فيعود الصوتُ لمن أطفأه. **والاسمُ في الشيفرة يقول
 *  الفئةَ، واسمُ التخزين يحفظ الاختيار.** */
const KEY_OTHER = "taxo.driver.sound.notifications";
/** **مفتاحُ الطلب الوارد وحدَه** — انظر `offerSoundEnabled`. */
const KEY_OFFER = "taxo.driver.sound.offer";
/** **مفتاحُ «صوت الإرشاد»** (§٦٢-ج/٣٤) — انظر `guidanceSoundEnabled`. */
const KEY_GUIDANCE = "taxo.driver.sound.guidance";

export type Cue =
  | "offer"
  | "offerExpired"
  | "rideStarted"
  | "driverArrived"
  | "rideCompleted"
  | "collected"
  | "credited"
  | "subscriptionEnding"
  | "error"
  | "notify"
  | "signature"
  | "turn"
  // **مكالمةُ الرحلة** (§٦٦-د/٤): رنينُ الوارد · نغمةُ «يرنّ» الصادرة · الإنهاء — من العائلة نفسِها لا أصواتٌ جديدة
  | "callRing"
  | "callDial"
  | "callEnd";

/** **ما اختاره المالك — يحلّ محلَّ نغمته في موضعها وتحت مفاتيحها** (§٦١-ي/١٢).
 *
 * والمساراتُ نسبةً إلى `public/` — **ملفُّ كلِّ صوتٍ واحدٌ في التطبيقين**، فما
 * يسمعه الكبتنُ لبدء الرحلة هو ما يسمعه الراكب. */
const FILES: Record<Cue, string> = {
  // **الطلبُ الوارد — الأهمُّ والأطول**: ٢٫٢ ث بالضبط، فتوقيتُ تكراره كما كان
  // (طولُه + ١٢٠ م.ث). وأعلى من البقية بـ٢ ديسيبل في ملفّه نفسِه (−٢٠ LUFS)
  // **«TAXO بيب بيب» لكلِّ طلب** (أمرُ المالك ٢٠٢٦-١١-٢٦) — الخيارُ ٥ من الثانية مرفوعاً ٢٫٥ dB بلا تشويه (−11.6 LUFS)، ولا تتبعه
  // «نغمة الإشعارات»: الطلبُ صوتٌ واحدٌ يعرفه الكبتنُ بلا نظر. وطولُه ٦٫٤ ث، والتكرارُ يقرأ طولَه من الملفّ (`durationOf`)
  offer: "sounds/offer-beep.mp3",
  rideStarted: "sounds/started.mp3",
  // **الإنهاءُ غيرُ التحصيل** (قرارُ المالك 2026-08-30): هذه لانتهاء العمل،
  // و`collected` لوصول المال — **ونغمةٌ واحدةٌ لحدثين تجعل الكبتنَ يظنّ أنه
  // قبض وهو لم يقبض بعد**. فملفّان مختلفان، كما كانت نغمتين مختلفتين.
  rideCompleted: "sounds/ended.mp3",
  // **والتحصيلُ والإيداعُ صوتٌ واحد**: «نجح دفعٌ أو شحن» — كلاهما مالٌ وصل
  collected: "sounds/payment.mp3",
  credited: "sounds/payment.mp3",
  // **الخطأُ ليس صوتاً منفّراً**: ليّنٌ قصير
  error: "sounds/error.mp3",
  // **صوتُ TAXO الرسميّ القصير** (أمرُ المالك ١٥/١٢، ٣) — «بيب بيب… TAXO» قُصّ من الملفّ الرسميّ بلا تغيير، كقنوات `.beep`
  notify: "sounds/taxo-beep.mp3",
  // **انقضاءُ الطلب** — هادئٌ نازل: فات العرضُ ولا لومَ فيه
  offerExpired: "sounds/offer-expired.mp3",
  // **وصولُ الكبتن نفسِه** — يقع وهو يقود، فليّنٌ لا يُفزع: **ملفُّه أهدأُ بـ٣ د.ب** (−٢٥ LUFS في الوصفة)
  driverArrived: "sounds/own-arrived.mp3",
  // **اشتراكٌ يقارب الانتهاء** — تذكيرٌ لا إنذار
  subscriptionEnding: "sounds/subscription.mp3",
  // **توقيعُ العلامة** — أوّلُ ما يُسمع بعد الدخول (§9.2)
  signature: "sounds/welcome.mp3",
  // **المنعطفُ القادم** (§٦٢-ج/٣٤) — نغمةٌ واحدةٌ نقيّة لا يستعملها حدثٌ آخر: تُعرف من أوّل سماعٍ وهو يقود
  turn: "sounds/turn.mp3",
  // **رنينُ المكالمة الواردة** (§٦٦-د/٤) — **ملفُّ الطلب الوارد نفسُه** (`request.mp3`): أطولُ أصوات العائلة وصُنع ليتكرّر بلا
  // فاصل. **ولكن تحت «ما عدا الطلب» لا تحت مفتاح الطلب** (`allowed`): من أسكت الطلبَ قصد الطلب، والمكالمةُ ليست طلباً
  callRing: "sounds/request.mp3",
  // **«يرنّ…» عند المتصل** — نغمةُ «تأكيد الطلب» عند الراكب (`confirm.mp3`، نُسخت من تطبيقه): قصيرةٌ واحدة، «أُرسلت»
  callDial: "sounds/confirm.mp3",
  // **انتهت المكالمة** — نغمةُ الانتهاء نفسُها: خبرٌ هادئٌ لا إنذار
  callEnd: "sounds/ended.mp3",
};



/** **فئاتٌ ثلاثٌ لا نغمةٌ واحدة** (قرارُ المالك 2026-08-30).
 *
 * **وكان `NOTIFICATION_CUES = {notify}`** — مفتاحٌ يحكم **نغمةً واحدة**
 * واسمُه يَعِد بفئة. فمن أطفأ «أصوات الإشعارات» ظنّ أنه أسكت ما عدا الطلب،
 * **وأسكت واحدةً من ثمان** — والباقياتُ تحت المفتاح العام معه.
 *
 * **والثلاثُ الآن**: الطلبُ وحدَه · وما عداه · والعامُّ فوقهما. **فسؤال
 * «أيُطفئ كلٌّ ما يخصّه؟» صار له جوابٌ يُقاس.**
 */
const OFFER_CUES: ReadonlySet<Cue> = new Set<Cue>(["offer", "offerExpired"]);

function enabled(key: string): boolean {
  try {
    // الغيابُ يعني **مفعّلاً**: الصوتُ ميزةٌ افتراضية يُطفئها صاحبُها، لا ميزةٌ
    // تنتظر إشعالاً — وهذا عكسُ قاعدة `feature_flags` لأن لا مالَ هنا ولا حارس
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

export function soundsEnabled(): boolean {
  return enabled(KEY);
}

export function otherSoundsEnabled(): boolean {
  return enabled(KEY_OTHER);
}

export function setSoundsEnabled(on: boolean): void {
  localStorage.setItem(KEY, on ? "on" : "off");
}

export function setOtherSoundsEnabled(on: boolean): void {
  localStorage.setItem(KEY_OTHER, on ? "on" : "off");
}

/** **الطلبُ الوارد لا يحكمه المفتاحُ العام** (قرارُ المالك §9.2).
 *
 * كبتنٌ يُطفئ الأصواتَ في اجتماعٍ ثم يفوّت طلباتٍ لا يعرف أنها وصلت **يخسر
 * دخلاً ويلوم التطبيق** — والعلاقةُ بين ما أطفأه وما خسره لا تظهر له. فلا
 * يُسكتها إلا من قصدها بعينها.
 */
export function offerSoundEnabled(): boolean {
  return enabled(KEY_OFFER);
}

export function setOfferSoundEnabled(on: boolean): void {
  localStorage.setItem(KEY_OFFER, on ? "on" : "off");
}

/** **«صوت الإرشاد» مطفأٌ حتى يُشعله** (§٦١-ط/٩، §٦٢-ج/٣٤) — **عكسُ مفاتيح الصوت فوقه**: تلك أصواتٌ قائمةٌ يُطفئها صاحبُها،
 *  وهذه نغمةٌ جديدةٌ تقع وهو يقود، فلا تُفاجئ من لم يطلبها. **وتحت المفتاح العام** كبقية ما عدا الطلب. */
export function guidanceSoundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY_GUIDANCE) === "on";
  } catch {
    return false;
  }
}

export function setGuidanceSoundEnabled(on: boolean): void {
  localStorage.setItem(KEY_GUIDANCE, on ? "on" : "off");
}

let context: AudioContext | null = null;
let unlocked = false;

/** يُنادى من أول إيماءةٍ في التطبيق — وبدونها كلُّ تشغيلٍ يصمت بلا خطأ.
 *  **ومعه تُفكّ الملفّاتُ كلُّها**، فأوّلُ نغمةٍ تُعزف من الذاكرة لا من الشبكة. */
export function unlock(): void {
  if (unlocked) return;
  try {
    context ??= new AudioContext();
    void context.resume();
    unlocked = context.state === "running";
  } catch {
    unlocked = false;
  }
  if (context) for (const cue of Object.keys(FILES) as Cue[]) void load(cue);
}

export function isUnlocked(): boolean {
  return unlocked;
}

function allowed(cue: Cue): boolean {
  // **الطلبُ الوارد يتخطّى المفتاحَ العام** — ومعه نغمةُ انقضائه: من قصد
  // إسكاتَ الطلب قصد إسكاتَ طرفَيه، **ونصفُ حدثٍ مسموعٌ أربكُ من صامتٍ كلِّه**
  if (OFFER_CUES.has(cue)) return offerAlways || offerSoundEnabled();
  // **ونغمةُ المنعطف تحت مفتاحها وتحت العام** — لا تحت «أصوات الرحلة والإشعارات»: من أشعل الإرشادَ قصده بعينه
  if (cue === "turn") return soundsEnabled() && guidanceSoundEnabled();
  // **وما عداه فئةٌ واحدةٌ تحت مفتاحها، وكلاهما تحت العام**: إطفاءُ العامِّ
  // يُسكت الفئتين، وإطفاءُ فئةٍ لا يمسّ الأخرى
  return soundsEnabled() && otherSoundsEnabled();
}

// ------------------------------------------------------------- الملفّات

const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();

/** يفكّ ملفَّ النغمة مرّةً ويحفظه — **وتعذُّرُه يُكتب ولا يُبدَّل بغيره**: نغمةٌ
 *  قديمةٌ تُعزف مكانه **تُخفي أنّ الملفَّ لم يصل** (الشكلُ الثاني عشر)، والمحاولةُ
 *  تُعاد في التشغيل التالي. */
function load(cue: Cue): Promise<AudioBuffer | null> {
  const file = fileOf(cue);
  const ctx = context;
  if (!file || !ctx) return Promise.resolve(null);
  const ready = buffers.get(file);
  if (ready) return Promise.resolve(ready);
  let pending = loading.get(file);
  if (!pending) {
    pending = fetch(pub(file)) // ببصمة المجلّد (`taxo2/public-url.ts`، أمرُ المالك ٢٠/١٢ أ٦)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        buffers.set(file, buffer);
        return buffer;
      })
      .catch((caught: unknown) => {
        console.warn(`[sound] تعذّر تحميل ${file}`, caught);
        return null;
      })
      .finally(() => loading.delete(file));
    loading.set(file, pending);
  }
  return pending;
}

/** نغماتُ الطلب الجارية — **ليوقفها الرفضُ لحظتَه** لا في آخر دورتها. */
const offerVoices = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();

function sound(ctx: AudioContext, cue: Cue, buffer: AudioBuffer): void {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(ctx.destination);
  if (cue === "offer") {
    const voice = { source, gain };
    offerVoices.add(voice);
    source.onended = () => offerVoices.delete(voice);
  }
  source.start();
}

/** يعزف نغمةً — ويصمت بلا خطأ إن كان الصوتُ مطفأً أو لم تقع إيماءةٌ بعد.
 *
 * **والاهتزازُ معها لا في مسارٍ ثانٍ** (قرارُ المالك 2026-08-30): بابٌ واحدٌ
 * يقرّر «أيُسمَع؟» — **ومناداةُ الاهتزاز من مواضعَ متفرّقةٍ تجعل نغمةً تُطفأ
 * ويبقى جيبُه يهتزّ**، وهو ما لا يفسّره له شيء.
 */
export function play(cue: Cue): void {
  const ctx = context;
  if (!unlocked || !ctx || !allowed(cue)) return;
  if (!(tone === "vibrate" && TONED[cue] && !OFFER_CUES.has(cue))) {
    void load(cue).then((buffer) => {
      if (buffer) sound(ctx, cue, buffer);
    });
  }
  buzz(cue);
}

/** نبضتان لا واحدة — **وطلبٌ يفوت أثقلُ من إشعارٍ يفوت** (قرارُ المالك).
 *
 * **والطويلةُ تطابق نبضةَ القناة الأصليّة** (`OfferAlert`: 350/200/350) — فمن
 * سمعه في الخلفية وفي المقدّمة أحسّ الشيءَ نفسَه، **ونبضتان مختلفتان لحدثٍ
 * واحدٍ تُقرآن حدثين**.
 *
 * **ولا يُدَّعى أنه يعمل حيث لا يعمل**: `navigator.vibrate` غائبةٌ في سفاري
 * وأكثرِ أجهزة iOS، **وتُرجع `false` صامتةً في كروم بلا تفاعلٍ سابق** — فهو
 * زيادةٌ على الصوت لا بديلٌ عنه.
 */
function buzz(cue: Cue): void {
  // **ونغمةُ المنعطف بلا اهتزاز**: اختار صوتاً، والهاتفُ في حامل السيارة يطقطق مع كلِّ منعطف
  if (cue === "turn") return;
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(
      // **والمكالمةُ الواردةُ بنبضة الطلب** — حدثٌ ينتظر جواباً الآن، لا خبرٌ يُقرأ لاحقاً
      cue === "offer" || cue === "callRing" ? [350, 200, 350] : [120],
    );
  } catch {
    // جهازٌ يعلن الدالّةَ ويمنعها — ولا شيءَ يُفعل، والصوتُ قائم
  }
}

/** طولُ النغمة بالثواني — **من الملفّ نفسِه** حين يكون ملفّاً، فلا رقمَ ثانٍ
 *  لطولٍ واحد يفترق عنه أوّلَ مرّةٍ يُستبدل الملفّ. وصفرٌ لملفٍّ لم يُفكّ بعد. */
export function durationOf(cue: Cue): number {
  return buffers.get(fileOf(cue))?.duration ?? 0;
}

/** **يكرّر نغمةً حتى يُوقفها من طلبها** — رنينُ المكالمة الواردة (§٦٦-د/٤). ويعيد ما يوقفها.
 *
 * **بـ`loop` المصدر نفسِه لا بمؤقّت** — بخلاف حلقة الطلب (`startOfferLoop`) التي تُعيد بالمؤقّت لأن الاهتزازَ يصحب كلَّ دورة:
 * الرنينُ يهتزّ مرّةً عند بدئه (`buzz`) ويتكرّر صوتُه من الذاكرة بلا فاصل. **وبالمفتاح نفسِه** (`allowed`) — والمكالمةُ تُرى على
 * شاشتها كاملةً فلا تفوته صامتة. **ووقفٌ يقع قبل فكّ الملفّ يمنع بدءَه** — لا رنينَ لمكالمةٍ رُدّ عليها. */
export function loop(cue: Cue): () => void {
  let stopped = false;
  let source: AudioBufferSourceNode | null = null;
  const ctx = context;
  if (unlocked && ctx && allowed(cue)) {
    buzz(cue);
    void load(cue).then((buffer) => {
      if (!buffer || stopped) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(ctx.destination);
      source.start();
    });
  }
  return () => {
    stopped = true;
    try {
      source?.stop();
    } catch {
      // انتهت أو لم تبدأ — ولا شيءَ يُوقَف
    }
    source = null;
  };
}


// ------------------------------------------------------- تكرارُ الطلب الوارد

let loopTimer: number | null = null;
/** **رقمُ الحلقة الجارية** — يزيد مع كلِّ إيقاف: ملفٌّ يُفكّ بعد الرفض **لا يبدأ
 *  حلقةً لعرضٍ انتهى** (وهو بعينه عطبُ «النغمةُ تبقى بعد الرفض»، §٦١-ي/٩). */
let loopRun = 0;

/** يكرّر نغمةَ الطلب حتى `stopOfferLoop()` — **بلا فاصلٍ مسموع** بين الدورات.
 *
 * الفاصلُ محسوبٌ من طول النغمة نفسِها (`durationOf`) لا رقمٌ يُكتب هنا: رقمان
 * لطولٍ واحد يفترقان أوّلَ مرةٍ تُعدَّل نغمةٌ في الجدول، فتتراكب الدورتان أو
 * تفغر بينهما فجوة.
 *
 * **و`since` لبدءٍ مؤجَّل** (§٦١-ل/٥): الطلبُ والتطبيقُ في الخلفية ينتظر جوابَ
 * التنبيه الأصليّ — أيرنّ هو أم لا — **ورفضٌ يقع أثناء الانتظار يُبقيها صامتة**:
 * كلُّ إيقافٍ بعد `offerLoopToken()` يُبطل البدءَ الذي طلبه.
 */
/** **من يرنّ الطلبَ بدل الويب** — الحزمةُ على مجرى المنبّه (`offer-alert.ts → ringNatively`)، تسجّله حين تُحمَّل. */
let nativeRing: { start: () => Promise<boolean>; stop: () => void } | null = null;
export function registerNativeOfferRing(ring: { start: () => Promise<boolean>; stop: () => void }): void {
  nativeRing = ring;
}

export function startOfferLoop(since?: number): void {
  if (since !== undefined && since !== loopRun) return;
  stopOfferLoop();
  if (!allowed("offer")) return;
  const run = loopRun;
  // **الحزمةُ أوّلاً** (أمرُ المالك ٢٠٢٦-١١-٢٦): تصيح والهاتفُ صامتٌ والكبتنُ أمام التطبيق كما تصيح في الخلفية — **وحزمةٌ أقدمُ
  // أو متصفّحٌ يرنّ فيهما الويبُ كما كان**
  if (nativeRing) {
    void nativeRing.start().then((sounding) => {
      if (!sounding && run === loopRun) webOfferLoop(run);
    });
    return;
  }
  webOfferLoop(run);
}

function webOfferLoop(run: number): void {
  if (!unlocked) return;
  void load("offer").then((buffer) => {
    if (!buffer || run !== loopRun) return;
    // **والاهتزازُ يقع داخل `play`** — فلا نداءَ ثانٍ هنا
    play("offer");
    loopTimer = window.setInterval(() => play("offer"), durationOf("offer") * 1000 + 120);
  });
}

/** **ختمُ اللحظة** — يُعطى لـ`startOfferLoop(since)` فلا تبدأ حلقةٌ أُوقف عرضُها بعده. */
export function offerLoopToken(): number {
  return loopRun;
}

/** يوقف الحلقةَ **ونغمتَها الجاريةَ معها** — بخفوتٍ ٣٠ م.ث لا قطعٍ يُسمع نقرة. */
export function stopOfferLoop(): void {
  loopRun += 1;
  nativeRing?.stop();
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  const ctx = context;
  if (!ctx) return;
  for (const { source, gain } of offerVoices) {
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.03);
    try {
      source.stop(now + 0.035);
    } catch {
      // انتهت وحدَها في اللحظة نفسِها — ولا شيءَ يُوقَف
    }
  }
  offerVoices.clear();
}


// ------------------------------------------------------------- «نغمة الإشعارات»

/** **«نغمة الإشعارات»** (أمرُ المالك ٢٠٢٦-١١-١٧، ج/١) — `default` الصوتُ الحاليّ، و`s1_N` خيارُ المجموعة الأولى، و`vibrate` اهتزازٌ
 *  بلا صوت. **تُضبط من تفضيلات الحساب** (`/me/notification-preferences`) حين يشتعل مفتاحُ السوق، **ومطفأً تبقى `default`** */
export type RingTone = "default" | "s2_1" | "s2_2" | "s2_3" | "s2_4" | "s2_5" | "s1_1" | "s1_2" | "s1_3" | "vibrate";
/** **الصوتُ الافتراضيُّ للجميع** (قرارُ المالك ١٧/١١/٢٠٢٦): الخيارُ ٥ من المجموعة الثانية — «TAXO» بصوتٍ أنثويّ مع بوق «بيب بيب».
 *  **ومعناه حين يشتعل المفتاح وحدَه**؛ مطفأً تبقى الأصواتُ القديمة (`default`). يطابق `channels.NEW_DEFAULT` في الخلفية */
export const NEW_DEFAULT: RingTone = "s2_5";
/** **ما يُعزف فعلاً** لاختيارٍ محفوظ والمفتاحُ مشتعل — «الافتراضيّ» هو `NEW_DEFAULT` */
export function effectiveTone(saved: RingTone): RingTone {
  return saved === "default" ? NEW_DEFAULT : saved;
}
let tone: RingTone = "default";

export function currentTone(): RingTone {
  return tone;
}

export function setTone(next: RingTone): void {
  tone = next;
}

/** **أيُّ ملفٍّ تعزفه النغمةُ** — ما ليس في `TONED` يبقى ملفَّه هو، فالمكالمةُ والخطأُ والمنعطفُ لا تتغيّر */
function fileOf(cue: Cue, chosen: RingTone = tone): string {
  if (cue === "offer") return FILES.offer;
  // **الطلبُ يرنّ دائماً والكبتنُ متّصل** (قرارُ المالك): «اهتزاز فقط» لا يُسكته، فيرنّ بالافتراضيّ الجديد
  if (chosen === "vibrate" && OFFER_CUES.has(cue)) chosen = NEW_DEFAULT;
  // **الافتراضيُّ صوتُ TAXO** (أمرُ المالك ١٥/١٢، ٣) — لأحداث الرحلة والدفع كقنوات `.beep` (`channels.py → CHANNELS_V7`)؛ والطلبُ
  // فوقُ بملفّه الرسميّ الكامل. **وما اختاره صاحبُه من النغمات يبقى**
  if ((chosen === "default" || chosen === NEW_DEFAULT) && TONED2[cue]) return FILES.notify;
  const n = chosen.startsWith("s1_") || chosen.startsWith("s2_") ? chosen.slice(3) : null;
  if (chosen.startsWith("s2_")) {
    const kind2 = TONED2[cue];
    return kind2 && n ? `sounds/tones2/${kind2}_${n}.mp3` : FILES[cue];
  }
  const kind = TONED[cue];
  return kind && n ? `sounds/tones/${kind}_${n}.mp3` : FILES[cue];
}

/** **معاينةُ نغمةٍ في الإعدادات** — تُعزف ولو كانت الأصواتُ مطفأة: صاحبُها ضغط زرَّها ليسمعها */
export function preview(chosen: RingTone): void {
  const ctx = context;
  if (!ctx) return;
  if (chosen === "vibrate") {
    try {
      navigator.vibrate?.([0, 350, 200, 350]);
    } catch {
      /* لا اهتزاز */
    }
    return;
  }
  void ctx.resume();
  const file = fileOf(PREVIEW_CUE, effectiveTone(chosen));
  void fetch(file)
    .then((response) => response.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes))
    .then((buffer) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
    })
    .catch(() => undefined);
}

/** **ما تتبعه النغمة** — ملفّاتُ `design/sounds/` بأسمائها في `public/sounds/tones/` */
const TONED: Partial<Record<Cue, string>> = { offer: "request", rideStarted: "update", rideCompleted: "update", collected: "update", credited: "update" };
/** **المجموعةُ الثانية** (`design/sounds-v2/`) — لكلِّ حدثٍ صوتُه، بأسمائها في `public/sounds/tones2/` */
const TONED2: Partial<Record<Cue, string>> = { offer: "request", rideStarted: "started", rideCompleted: "ended", collected: "payment", credited: "payment" };
const PREVIEW_CUE: Cue = "offer";

/** **الطلبُ يرنّ دائماً والكبتنُ متّصل** حين يشتعل «نغمة الإشعارات» (أمرُ المالك ج/١/٤) — فمفتاحُ إسكاته يُخفى ولا يُقرأ */
let offerAlways = false;
export function setOfferAlways(on: boolean): void {
  offerAlways = on;
}
