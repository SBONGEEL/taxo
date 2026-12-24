// **بديلُ `lib/sound` لتطبيق الكابتن** — الأصلُ يعزف بصوت المتصفّح (`AudioContext`)، ولا متصفّحَ هنا.
// (انظر `bridge/README.md`: بديلٌ كاملٌ بالأسماء المصدَّرة نفسِها حين أصلُ الملفّ مكتبةُ ويب.)
//
// **ما يعمل**: رنينُ الطلب الوارد — من الحزمة الأصليّة نفسِها (`OfferAlert.ring`، يسجّله `lib/offer-alert` المنقول
// عبر `registerNativeOfferRing`)، **وتحت مفتاحَيه كما في الأصل** (العامّ، والطلب). ومفاتيحُ الإعداد **بأسماء تخزينها نفسِها**،
// فما أطفأه الكابتنُ في التطبيق الحاليّ يبقى مطفأً بعد الترقية.
//
// **ما لم يُبنَ بعد** — النغماتُ القصيرة (بدءُ الرحلة، الوصول، التحصيل، البلاغ…): `play` صامتةٌ حتى تُبنى مع رحلة الكابتن
// (المهمّة ٦)، وهي مكتوبةٌ عالقةً في `docs/rn/PROGRESS.md`. **لا مكتبةَ صوتٍ تُضاف بلا موافقة المالك.**

const KEY = 'taxo.driver.sound';
const KEY_OTHER = 'taxo.driver.sound.notifications';
const KEY_OFFER = 'taxo.driver.sound.offer';
const KEY_GUIDANCE = 'taxo.driver.sound.guidance';

export type Cue =
  | 'offer'
  | 'offerExpired'
  | 'rideStarted'
  | 'driverArrived'
  | 'rideCompleted'
  | 'collected'
  | 'credited'
  | 'subscriptionEnding'
  | 'error'
  | 'notify'
  | 'signature'
  | 'turn'
  | 'callRing'
  | 'callDial'
  | 'callEnd';

function enabled(key: string): boolean {
  try {
    // الغيابُ يعني **مفعّلاً** — كما في الأصل
    return localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

function store(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // تخزينٌ محجوب — يبقى الاختيارُ لهذه الجلسة
  }
}

export function soundsEnabled(): boolean {
  return enabled(KEY);
}

export function otherSoundsEnabled(): boolean {
  return enabled(KEY_OTHER);
}

export function setSoundsEnabled(on: boolean): void {
  store(KEY, on);
}

export function setOtherSoundsEnabled(on: boolean): void {
  store(KEY_OTHER, on);
}

export function offerSoundEnabled(): boolean {
  return enabled(KEY_OFFER);
}

export function setOfferSoundEnabled(on: boolean): void {
  store(KEY_OFFER, on);
}

export function guidanceSoundEnabled(): boolean {
  return enabled(KEY_GUIDANCE);
}

export function setGuidanceSoundEnabled(on: boolean): void {
  store(KEY_GUIDANCE, on);
}

/** في الويب: أوّلُ لمسةٍ تفتح الصوت. هنا لا قفلَ على الصوت. */
export function unlock(): void {}

export function isUnlocked(): boolean {
  return true;
}

/** **النغماتُ القصيرة لم تُبنَ بعد** — صامتة (انظر رأسَ الملفّ). */
export function play(_cue: Cue): void {}

export function durationOf(_cue: Cue): number {
  return 0;
}

export function loop(_cue: Cue): () => void {
  return () => undefined;
}

// ------------------------------------------------------------ رنينُ الطلب الوارد
let nativeRing: { start: () => Promise<boolean>; stop: () => void } | null = null;
let loopRun = 0;

export function registerNativeOfferRing(ring: { start: () => Promise<boolean>; stop: () => void }): void {
  nativeRing = ring;
}

/** **`since` لبدءٍ مؤجَّل** كما في الأصل: كلُّ إيقافٍ بعد `offerLoopToken()` يُبطل البدءَ الذي طلبه. */
export function startOfferLoop(since?: number): void {
  if (since !== undefined && since !== loopRun) return;
  stopOfferLoop();
  if (!soundsEnabled() || !offerSoundEnabled()) return;
  void nativeRing?.start().catch(() => false);
}

export function offerLoopToken(): number {
  return loopRun;
}

export function stopOfferLoop(): void {
  loopRun += 1;
  nativeRing?.stop();
}

// ------------------------------------------------------------ نغمةُ الطلب المختارة
export type RingTone = 'default' | 's2_1' | 's2_2' | 's2_3' | 's2_4' | 's2_5' | 's1_1' | 's1_2' | 's1_3' | 'vibrate';

export const NEW_DEFAULT: RingTone = 's2_5';

export function effectiveTone(saved: RingTone): RingTone {
  return saved === 'default' ? NEW_DEFAULT : saved;
}

// في الذاكرة كما في الأصل — يضبطها ملفُّ الكابتن من الخادم عند كلِّ دخول، لا تخزينٌ هنا
let tone: RingTone = 'default';

export function currentTone(): RingTone {
  return tone;
}

export function setTone(next: RingTone): void {
  tone = next;
}

/** معاينةُ النغمة في الإعدادات — تُبنى مع شاشتها. */
export function preview(_chosen: RingTone): void {}

let offerAlways = false;
export function setOfferAlways(on: boolean): void {
  offerAlways = on;
}

/** «الطلبُ يرنّ دائماً» كما ضبطه ملفُّ الكابتن — تقرؤه شاشةُ الإعدادات حين تُبنى. */
export function offerAlwaysOn(): boolean {
  return offerAlways;
}
