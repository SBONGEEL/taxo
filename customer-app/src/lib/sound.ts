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
 * **والملفّاتُ تُفكّ معه** (عند أوّل إيماءة) — فلا تأخيرَ لأوّل رسمٍ ولا لأوّل نغمة.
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
const KEY = "taxo.sound";
const KEY_NOTIFICATIONS = "taxo.sound.notifications";

export type Cue =
  | "request"
  | "accepted"
  | "approaching"
  | "arrived"
  | "started"
  | "ended"
  | "paid"
  | "topup"
  | "error"
  | "notify"
  | "signature"
  // **مكالمةُ الرحلة** (§٦٦-د/٤): رنينُ الوارد · نغمةُ «يرنّ» الصادرة · الإنهاء — من العائلة نفسِها لا أصواتٌ جديدة
  | "callRing"
  | "callDial"
  | "callEnd";

/** **ما اختاره المالك — يحلّ محلَّ نغمته في موضعها وتحت مفاتيحها** (§٦١-ي/١٢).
 *
 * والمساراتُ نسبةً إلى `public/` — **ملفُّ كلِّ صوتٍ واحدٌ في التطبيقين**، فما
 * يسمعه الراكبُ لبدء الرحلة هو ما يسمعه الكبتن. */
const FILES: Record<Cue, string> = {
  // **تأكيدُ الطلب** — أُرسل طلبُك (كان أوّلَ نغمتين من الموتيف)
  request: "sounds/confirm.mp3",
  // **قبولُ كبتن — الأهم**
  accepted: "sounds/accepted.mp3",
  // **«الكبتن يقترب»** (§٦١-ي/١١): نغمةٌ واحدةٌ ليّنة — تنبيهٌ لا يُقلق
  approaching: "sounds/approaching.mp3",
  arrived: "sounds/arrived.mp3",
  started: "sounds/started.mp3",
  ended: "sounds/ended.mp3",
  // **والدفعُ والشحنُ صوتٌ واحد**: «نجح دفعٌ أو شحن» — كلاهما مالٌ وصل
  paid: "sounds/payment.mp3",
  topup: "sounds/payment.mp3",
  // **الخطأُ ليس صوتاً منفّراً**: ليّنٌ قصير
  error: "sounds/error.mp3",
  // **صوتُ TAXO الرسميّ القصير** (أمرُ المالك ١٥/١٢، ٣) — «بيب بيب… TAXO» قُصّ من الملفّ الرسميّ بلا تغيير، كقنوات `.beep`
  notify: "sounds/taxo-beep.mp3",
  // **توقيعُ العلامة** — أوّلُ ما يُسمع بعد الدخول (§9.2)
  signature: "sounds/welcome.mp3",
  // **رنينُ المكالمة الواردة** (§٦٦-د/٤) — **ملفُّ «الطلب الوارد» عند الكبتن بعينه** (`request.mp3`، نُسخ من تطبيقه): أطولُ
  // أصوات العائلة (٢٫٢ ث) وصُنع ليتكرّر بلا فاصلٍ مسموع — وهو ما يحتاجه رنين. **وتحت المفتاح العام** كبقية أصوات الرحلة
  callRing: "sounds/request.mp3",
  // **«يرنّ…» عند المتصل** — نغمةٌ قصيرةٌ واحدة: «أُرسلت» كتأكيد الطلب، لا رنينٌ يملأ أذنَ من ينتظر
  callDial: "sounds/confirm.mp3",
  // **انتهت المكالمة** — نغمةُ الانتهاء نفسُها: خبرٌ هادئٌ لا إنذار
  callEnd: "sounds/ended.mp3",
};

/** النغماتُ التي يحكمها مفتاحُ الإشعارات لا المفتاحُ العام. */
const NOTIFICATION_CUES: ReadonlySet<Cue> = new Set<Cue>(["notify"]);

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

export function notificationSoundEnabled(): boolean {
  return enabled(KEY_NOTIFICATIONS);
}

export function setSoundsEnabled(on: boolean): void {
  localStorage.setItem(KEY, on ? "on" : "off");
}

export function setNotificationSoundEnabled(on: boolean): void {
  localStorage.setItem(KEY_NOTIFICATIONS, on ? "on" : "off");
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
  if (NOTIFICATION_CUES.has(cue)) return notificationSoundEnabled();
  return soundsEnabled();
}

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

/** يعزف نغمةً — ويصمت بلا خطأ إن كان الصوتُ مطفأً أو لم تقع إيماءةٌ بعد. */
export function play(cue: Cue): void {
  const ctx = context;
  if (!unlocked || !ctx || !allowed(cue)) return;
  if (tone === "vibrate" && TONED[cue]) return;
  void load(cue).then((buffer) => {
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
  });
}

/** طولُ النغمة بالثواني — **من الملفّ نفسِه** (صفرٌ قبل فكّه). */
export function durationOf(cue: Cue): number {
  return buffers.get(fileOf(cue))?.duration ?? 0;
}

/** **يكرّر نغمةً حتى يُوقفها من طلبها** — رنينُ المكالمة الواردة (§٦٦-د/٤). ويعيد ما يوقفها.
 *
 * **بـ`loop` المصدر نفسِه لا بمؤقّت**: نغمةٌ تُعاد من مؤقّتٍ تنجرف عن طولها وتفغر فجوةً أو تتراكب، والمصدرُ الحلقيُّ يعيدها
 * من الذاكرة بلا فاصل. **وبالمفتاح نفسِه** (`allowed`) — من أطفأ أصواتَ التطبيق لا يرنّ هاتفُه برنين الويب، **والمكالمةُ
 * تُرى على شاشتها كاملةً** فلا تفوته. **ووقفٌ يقع قبل فكّ الملفّ يمنع بدءَه** (`stopped`) — لا رنينَ لمكالمةٍ رُدّ عليها. */
export function loop(cue: Cue): () => void {
  let stopped = false;
  let source: AudioBufferSourceNode | null = null;
  const ctx = context;
  if (unlocked && ctx && allowed(cue)) {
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
  // **الافتراضيُّ صوتُ TAXO** (أمرُ المالك ١٥/١٢، ٣) — لأحداث الرحلة والدفع كقنوات `.beep` في الخلفية (`channels.py → CHANNELS_V7`)؛
  // و`NEW_DEFAULT` معنى «الافتراضيّ» حين يشتعل المفتاح (لا يُختار بنفسه). **وما اختاره صاحبُه من النغمات يبقى**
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
const TONED: Partial<Record<Cue, string>> = { accepted: "update", arrived: "arrived", started: "update", ended: "update", paid: "update", topup: "update" };
/** **المجموعةُ الثانية** (`design/sounds-v2/`) — لكلِّ حدثٍ صوتُه، بأسمائها في `public/sounds/tones2/` */
const TONED2: Partial<Record<Cue, string>> = { accepted: "accepted", arrived: "arrived", started: "started", ended: "ended", paid: "payment", topup: "payment" };
const PREVIEW_CUE: Cue = "arrived";
