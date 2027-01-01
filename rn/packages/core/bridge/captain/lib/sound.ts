// **بديلُ `lib/sound` لتطبيق الكابتن** — الأصلُ (`driver-app/src/lib/sound.ts`) يعزف بصوت المتصفّح (`AudioContext`)،
// ولا متصفّحَ هنا. (انظر `bridge/README.md`: بديلٌ كاملٌ بالأسماء المصدَّرة نفسِها حين أصلُ الملفّ مكتبةُ ويب.)
//
// **المنطقُ منطقُ الأصل سطراً بسطر**: المفاتيحُ بأسماء تخزينها نفسِها (فما أطفأه الكابتنُ في التطبيق الحاليّ يبقى مطفأً بعد
// الترقية)، و`allowed` و`fileOf` و`TONED`/`TONED2` و`buzz` وحلقةُ الطلب كما هي. **والذي تبدّل وحدَه وسيلةُ العزف**:
// ملفّاتُ التطبيق الحاليّ نفسُها (`packages/core/sounds/`، منسوخةً بايتاً) تُعزف بالوحدة المحلّيّة `TaxoSound` عبر
// `src/sound.ts` — لا مكتبةَ صوتٍ من خارج المشروع.
//
// **فرقان مقصودان عن الأصل**: (١) لا تحميلَ ولا فكَّ ترميز — الملفُّ محزوم، فـ`durationOf` تعيد المدّةَ المقيسة (ffprobe)
// من أوّل لحظة، والأصلُ يعيد صفراً حتى يُحمَّل. (٢) إسكاتُ نغمة الطلب إيقافٌ فوريّ لا خفوتٌ في ٣٠ ملّي ثانية.

import { loopSoundAsset, playSoundAsset, soundPlayerAvailable, stopSound, vibratePattern } from '../../../src/sound';
import { noteRing } from '../../../src/ring-proof';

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
  // **الافتتاحيّة** (الأمرُ العشرون ٢٨/١٢) — ليست في الأصل: نقراتُ الفسيفساء، بإعداد الأصوات نفسِه
  | 'opening'
  | 'turn'
  | 'callRing'
  | 'callDial'
  | 'callEnd';

const FILES: Record<Cue, string> = {
  offer: 'sounds/offer-beep.mp3',
  rideStarted: 'sounds/started.mp3',
  rideCompleted: 'sounds/ended.mp3',
  collected: 'sounds/payment.mp3',
  credited: 'sounds/payment.mp3',
  error: 'sounds/error.mp3',
  notify: 'sounds/taxo-beep.mp3',
  offerExpired: 'sounds/offer-expired.mp3',
  driverArrived: 'sounds/own-arrived.mp3',
  subscriptionEnding: 'sounds/subscription.mp3',
  signature: 'sounds/welcome.mp3',
  opening: 'sounds/opening.wav',
  turn: 'sounds/turn.mp3',
  callRing: 'sounds/request.mp3',
  callDial: 'sounds/confirm.mp3',
  callEnd: 'sounds/ended.mp3',
};

/** **كلُّ ملفٍّ قد تعيده `fileOf`** — أصلُه المحزوم ومدّتُه بالثواني (مقيسةً بـffprobe على الملفّ نفسِه).
 *  نغماتُ `request_*` ليست هنا بقصد: `fileOf("offer")` تعيد `FILES.offer` دائماً، ورنينُ الطلب المختارُ يعزفه الأصليّ. */
/* eslint-disable @typescript-eslint/no-require-imports */
const ASSETS: Readonly<Record<string, readonly [asset: number, seconds: number]>> = {
  'sounds/offer-beep.mp3': [require('../../../sounds/offer-beep.mp3'), 6.452],
  'sounds/started.mp3': [require('../../../sounds/started.mp3'), 0.836],
  'sounds/ended.mp3': [require('../../../sounds/ended.mp3'), 1.802],
  'sounds/payment.mp3': [require('../../../sounds/payment.mp3'), 1.985],
  'sounds/error.mp3': [require('../../../sounds/error.mp3'), 0.862],
  'sounds/taxo-beep.mp3': [require('../../../sounds/taxo-beep.mp3'), 1.104],
  'sounds/offer-expired.mp3': [require('../../../sounds/offer-expired.mp3'), 1.672],
  'sounds/own-arrived.mp3': [require('../../../sounds/own-arrived.mp3'), 1.254],
  'sounds/subscription.mp3': [require('../../../sounds/subscription.mp3'), 1.384],
  'sounds/welcome.mp3': [require('../../../sounds/welcome.mp3'), 1.776],
  'sounds/opening.wav': [require('../../../sounds/opening.wav'), 2.1],
  'sounds/turn.mp3': [require('../../../sounds/turn.mp3'), 1.202],
  'sounds/request.mp3': [require('../../../sounds/request.mp3'), 2.247],
  'sounds/confirm.mp3': [require('../../../sounds/confirm.mp3'), 0.758],
  'sounds/tones/update_1.mp3': [require('../../../sounds/tones/update_1.mp3'), 0.84],
  'sounds/tones/update_2.mp3': [require('../../../sounds/tones/update_2.mp3'), 0.744],
  'sounds/tones/update_3.mp3': [require('../../../sounds/tones/update_3.mp3'), 0.936],
  'sounds/tones2/started_1.mp3': [require('../../../sounds/tones2/started_1.mp3'), 1.536],
  'sounds/tones2/started_2.mp3': [require('../../../sounds/tones2/started_2.mp3'), 1.536],
  'sounds/tones2/started_3.mp3': [require('../../../sounds/tones2/started_3.mp3'), 1.536],
  'sounds/tones2/started_4.mp3': [require('../../../sounds/tones2/started_4.mp3'), 1.536],
  'sounds/tones2/started_5.mp3': [require('../../../sounds/tones2/started_5.mp3'), 1.536],
  'sounds/tones2/ended_1.mp3': [require('../../../sounds/tones2/ended_1.mp3'), 1.68],
  'sounds/tones2/ended_2.mp3': [require('../../../sounds/tones2/ended_2.mp3'), 1.68],
  'sounds/tones2/ended_3.mp3': [require('../../../sounds/tones2/ended_3.mp3'), 1.68],
  'sounds/tones2/ended_4.mp3': [require('../../../sounds/tones2/ended_4.mp3'), 1.68],
  'sounds/tones2/ended_5.mp3': [require('../../../sounds/tones2/ended_5.mp3'), 1.68],
  'sounds/tones2/payment_1.mp3': [require('../../../sounds/tones2/payment_1.mp3'), 1.656],
  'sounds/tones2/payment_2.mp3': [require('../../../sounds/tones2/payment_2.mp3'), 1.656],
  'sounds/tones2/payment_3.mp3': [require('../../../sounds/tones2/payment_3.mp3'), 1.656],
  'sounds/tones2/payment_4.mp3': [require('../../../sounds/tones2/payment_4.mp3'), 1.656],
  'sounds/tones2/payment_5.mp3': [require('../../../sounds/tones2/payment_5.mp3'), 1.656],
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** **إشعاراتُ الطلب تُمنح وتُمنع بمفتاحها الخاصّ**، وكلُّ ما عداها بمفتاح «باقي الأصوات». */
const OFFER_CUES: ReadonlySet<Cue> = new Set<Cue>(['offer', 'offerExpired']);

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

/** **صوتُ الإرشاد مطفأٌ حتى يُشعله الكابتن** — الأصلُ يقرأ `=== "on"` لا `!== "off"`. */
export function guidanceSoundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY_GUIDANCE) === 'on';
  } catch {
    return false;
  }
}

export function setGuidanceSoundEnabled(on: boolean): void {
  store(KEY_GUIDANCE, on);
}

// في الويب: أوّلُ لمسةٍ تفتح الصوت. هنا لا قفلَ على الصوت، لكنّ **المعنى محفوظ**: `isUnlocked` قبل `unlock` تميّز أوّلَ
// لمسةٍ (فتُعزف نغمةُ الترحيب مرّةً واحدة)، و«مفتوح» يعني أنّ في هذا البناء مشغّلَ نغمات.
let unlocked = false;

export function unlock(): void {
  if (unlocked) return;
  unlocked = soundPlayerAvailable();
}

export function isUnlocked(): boolean {
  return unlocked;
}

function allowed(cue: Cue): boolean {
  if (OFFER_CUES.has(cue)) return offerAlways || offerSoundEnabled();
  if (cue === 'turn') return soundsEnabled() && guidanceSoundEnabled();
  return soundsEnabled() && otherSoundsEnabled();
}

function assetOf(cue: Cue, chosen: RingTone = tone): readonly [number, number] | null {
  return ASSETS[fileOf(cue, chosen)] ?? ASSETS[FILES[cue]] ?? null;
}

// نغماتُ الطلب الجارية — لتُسكَت كلُّها لحظةَ القبول أو الرفض
const offerVoices = new Set<number>();

function sound(cue: Cue, asset: readonly [number, number]): void {
  const handle = playSoundAsset(asset[0]);
  if (cue === 'offer' && handle !== 0) {
    offerVoices.add(handle);
    setTimeout(() => offerVoices.delete(handle), asset[1] * 1000 + 400);
  }
}

export function play(cue: Cue): void {
  if (!unlocked || !allowed(cue)) return;
  // «اهتزاز فقط» يُسكت ما له نغمةٌ مختارة — إلا إشعاراتِ الطلب
  if (!(tone === 'vibrate' && TONED[cue] && !OFFER_CUES.has(cue))) {
    const asset = assetOf(cue);
    if (asset) sound(cue, asset);
  }
  buzz(cue);
}

function buzz(cue: Cue): void {
  if (cue === 'opening') return;
  if (cue === 'turn') return;
  vibratePattern(cue === 'offer' || cue === 'callRing' ? [350, 200, 350] : [120]);
}

export function durationOf(cue: Cue): number {
  return assetOf(cue)?.[1] ?? 0;
}

export function loop(cue: Cue): () => void {
  let stop: (() => void) | null = null;
  if (unlocked && allowed(cue)) {
    buzz(cue);
    const asset = assetOf(cue);
    if (asset) stop = loopSoundAsset(asset[0]);
  }
  return () => {
    stop?.();
    stop = null;
  };
}

// ------------------------------------------------------------ رنينُ الطلب الوارد
let loopTimer: ReturnType<typeof setInterval> | null = null;
let loopRun = 0;
let nativeRing: { start: () => Promise<boolean>; stop: () => void } | null = null;

export function registerNativeOfferRing(ring: { start: () => Promise<boolean>; stop: () => void }): void {
  nativeRing = ring;
}

/** **`since` لبدءٍ مؤجَّل** كما في الأصل: كلُّ إيقافٍ بعد `offerLoopToken()` يُبطل البدءَ الذي طلبه. */
export function startOfferLoop(since?: number): void {
  if (since !== undefined && since !== loopRun) return;
  stopOfferLoop();
  if (!allowed('offer')) return;
  const run = loopRun;
  if (nativeRing) {
    // الرنينُ الأصليُّ أوّلاً (يعلو ولو كان الهاتفُ مقفلاً)، وإن لم يرنّ فنغمةُ التطبيق
    void nativeRing
      .start()
      .catch(() => false)
      .then((sounding) => {
        if (!sounding && run === loopRun) appOfferLoop(run);
      });
    return;
  }
  appOfferLoop(run);
}

function appOfferLoop(run: number): void {
  if (!unlocked || run !== loopRun) return;
  play('offer');
  if (offerVoices.size > 0) noteRing(true);
  loopTimer = setInterval(() => play('offer'), durationOf('offer') * 1000 + 120);
}

export function offerLoopToken(): number {
  return loopRun;
}

export function stopOfferLoop(): void {
  loopRun += 1;
  nativeRing?.stop();
  if (loopTimer !== null) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
  for (const handle of offerVoices) stopSound(handle);
  offerVoices.clear();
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

const TONED: Partial<Record<Cue, string>> = { offer: 'request', rideStarted: 'update', rideCompleted: 'update', collected: 'update', credited: 'update' };
const TONED2: Partial<Record<Cue, string>> = { offer: 'request', rideStarted: 'started', rideCompleted: 'ended', collected: 'payment', credited: 'payment' };
const PREVIEW_CUE: Cue = 'offer';

function fileOf(cue: Cue, chosen: RingTone = tone): string {
  if (cue === 'offer') return FILES.offer;
  if (chosen === 'vibrate' && OFFER_CUES.has(cue)) chosen = NEW_DEFAULT;
  if ((chosen === 'default' || chosen === NEW_DEFAULT) && TONED2[cue]) return FILES.notify;
  const n = chosen.startsWith('s1_') || chosen.startsWith('s2_') ? chosen.slice(3) : null;
  if (chosen.startsWith('s2_')) {
    const kind2 = TONED2[cue];
    return kind2 && n ? `sounds/tones2/${kind2}_${n}.mp3` : FILES[cue];
  }
  const kind = TONED[cue];
  return kind && n ? `sounds/tones/${kind}_${n}.mp3` : FILES[cue];
}

/** معاينةُ النغمة في الإعدادات — تعزف ولو كانت الأصواتُ مطفأة (من يختار نغمةً يريد سماعَها). */
export function preview(chosen: RingTone): void {
  if (chosen === 'vibrate') {
    // نمطُ الأصل كما هو (`navigator.vibrate([0, 350, 200, 350])`)
    vibratePattern([0, 350, 200, 350]);
    return;
  }
  const asset = assetOf(PREVIEW_CUE, effectiveTone(chosen));
  if (asset) playSoundAsset(asset[0]);
}

let offerAlways = false;
export function setOfferAlways(on: boolean): void {
  offerAlways = on;
}

/** «الطلبُ يرنّ دائماً» كما ضبطه ملفُّ الكابتن — تقرؤه شاشةُ الإعدادات حين تُبنى. */
export function offerAlwaysOn(): boolean {
  return offerAlways;
}
