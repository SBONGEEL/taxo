/** **أهذا المقبسُ حيٌّ حقّاً؟** (أمرُ المالك ٢٠٢٦-١٢-٢٦ الثامن، ٢/٢: «لا تظهر كلمة «متصل» إلا إذا كان الاتصال يعمل حقاً»).
 *
 * **العطبُ مقيسٌ على S21**: قُطعت الشبكةُ وبقي الزرُّ يقول «متصل» بعد ٤٥ ثانية — فالمتصفّحُ لا يعلم بموت مقبسٍ لم يُغلَق، والخادمُ لا
 * يردّ على نبضة الكابتن. **فيُسأل الخادمُ ويُنتظر جوابُه** (`ping` ⇐ `pong`)، وكلُّ إطارٍ يصل جوابٌ أيضاً.
 *
 * **والقرارُ هنا صِرفٌ ليُختبر بلا متصفّح** (`tests/socket-liveness.test.ts`):
 * - **`wait`** — لا شيءَ يُفعل الآن.
 * - **`ping`** — مضى وقتٌ بلا خبرٍ من الخادم: يُسأل.
 * - **`drop`** — سُئل ولم يُجب، أو لم يقبلنا أصلاً في المهلة: المقبسُ ميتٌ يُسقَط ويُعاد الوصل.
 */
export type LivenessVerdict = "wait" | "ping" | "drop";

/** كم يُنتظر قبولُ الخادم (`connected`) من لحظة فتح المقبس */
export const HANDSHAKE_MS = 15_000;
/** **إطاراتٌ يجدّد بها الخادمُ حضورَ الكابتن** (`ws/routes.py`) — وما عداها (`ping` · `visibility` · `offer_seen` · `missed_shown`) لا أثرَ له
 *  فيه، فلا يؤخّر النبضة */
const PRESENCE_FRAMES: ReadonlySet<string> = new Set(["location", "locations", "heartbeat"]);
export function renewsPresence(type: string): boolean {
  return PRESENCE_FRAMES.has(type);
}
/** كم يُسكَت عن مقبسٍ لم يقل شيئاً قبل أن يُسأل — والتطبيقُ أمام صاحبه يرى الكلمةَ فيُسأل أسرع */
export const QUIET_VISIBLE_MS = 15_000;
export const QUIET_HIDDEN_MS = 45_000;
/** كم يُنتظر الجواب */
export const ANSWER_MS = 8_000;
/** دورةٌ تأخّرت أكثرَ من هذا: كان الهاتفُ نائماً أو المؤقّتُ مخنوقاً — **فالصمتُ في نومه ليس دليلَ موت** */
const SLEPT_MS = 5_000;

export interface Liveness {
  now: number;
  /** متى دارت الدورةُ السابقة — والفجوةُ تقول أكان الهاتفُ نائماً */
  lastTickAt: number;
  /** متى فُتح هذا المقبس */
  openedAt: number;
  /** قال الخادمُ `connected` عليه */
  accepted: boolean;
  /** آخرُ إطارٍ وصل من الخادم */
  heardAt: number;
  /** آخرُ سؤالٍ لم يصل بعده شيء — و`null` لا سؤالَ معلَّق */
  askedAt: number | null;
  /** كم سؤالاً متتالياً بلا جواب */
  unanswered: number;
  /** **أجاب خادمُه مرّةً على سؤال** — وخادمٌ أقدمُ لا يعرف السؤالَ فلا يُحكم عليه بالصمت (يبقى كما كان) */
  answers: boolean;
  hidden: boolean;
}

export function liveness(state: Liveness): LivenessVerdict {
  const { now } = state;
  const slept = now - state.lastTickAt > SLEPT_MS;
  if (!state.accepted) return now - state.openedAt >= HANDSHAKE_MS ? "drop" : "wait";
  if (state.askedAt !== null) {
    if (now - state.askedAt < ANSWER_MS) return "wait";
    // **خادمٌ لا يجيب أبداً** لا يُسقَط — ولا يُغرَق بالأسئلة: سؤالٌ لكلِّ فترة هدوء
    if (!state.answers) return now - state.askedAt >= quiet(state) ? "ping" : "wait";
    // **نام الهاتفُ والسؤالُ معلَّق**: الجوابُ قد يكون في الطابور لم يُقرأ — يُسأل ثانيةً مرّةً، ثمّ يُحكم
    if (slept && state.unanswered < 2) return "ping";
    return "drop";
  }
  return now - state.heardAt >= quiet(state) ? "ping" : "wait";
}

function quiet(state: Liveness): number {
  return state.hidden ? QUIET_HIDDEN_MS : QUIET_VISIBLE_MS;
}
