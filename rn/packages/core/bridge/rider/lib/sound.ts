// **بديلُ `lib/sound` لتطبيق الراكب** — الأصلُ (`customer-app/src/lib/sound.ts`) يعزف بصوت المتصفّح (`AudioContext`)،
// ولا متصفّحَ هنا. (انظر `bridge/README.md`: بديلٌ كاملٌ بالأسماء المصدَّرة نفسِها حين أصلُ الملفّ مكتبةُ ويب.)
//
// **المنطقُ منطقُ الأصل سطراً بسطر**: المفتاحان بأسماء تخزينهما نفسِها (فما أطفأه الراكبُ في التطبيق الحاليّ يبقى مطفأً بعد
// الترقية)، و`allowed` و`fileOf` و`TONED`/`TONED2` كما هي — **والراكبُ بلا اهتزازٍ مع النغمة كما في الأصل**.
// **والذي تبدّل وحدَه وسيلةُ العزف**: ملفّاتُ التطبيق الحاليّ نفسُها (`packages/core/sounds/`، منسوخةً بايتاً) تُعزف
// بالوحدة المحلّيّة `TaxoSound` عبر `src/sound.ts` — لا مكتبةَ صوتٍ من خارج المشروع.
//
// **فرقٌ مقصودٌ عن الأصل**: لا تحميلَ ولا فكَّ ترميز — الملفُّ محزوم، فـ`durationOf` تعيد المدّةَ المقيسة (ffprobe) من أوّل
// لحظة، والأصلُ يعيد صفراً حتى يُحمَّل.

import { loopSoundAsset, playSoundAsset, soundPlayerAvailable, vibratePattern } from '../../../src/sound';

const KEY = 'taxo.sound';
const KEY_NOTIFICATIONS = 'taxo.sound.notifications';

export type Cue =
  | 'request'
  | 'accepted'
  | 'approaching'
  | 'arrived'
  | 'started'
  | 'ended'
  | 'paid'
  | 'topup'
  | 'error'
  | 'notify'
  | 'signature'
  // **الافتتاحيّة** (الأمرُ العشرون ٢٨/١٢) — ليست في الأصل: نقراتُ الفسيفساء، بإعداد الأصوات نفسِه
  | 'opening'
  | 'callRing'
  | 'callDial'
  | 'callEnd';

const FILES: Record<Cue, string> = {
  request: 'sounds/confirm.mp3',
  accepted: 'sounds/accepted.mp3',
  approaching: 'sounds/approaching.mp3',
  arrived: 'sounds/arrived.mp3',
  started: 'sounds/started.mp3',
  ended: 'sounds/ended.mp3',
  paid: 'sounds/payment.mp3',
  topup: 'sounds/payment.mp3',
  error: 'sounds/error.mp3',
  notify: 'sounds/taxo-beep.mp3',
  signature: 'sounds/welcome.mp3',
  opening: 'sounds/opening.wav',
  callRing: 'sounds/request.mp3',
  callDial: 'sounds/confirm.mp3',
  callEnd: 'sounds/ended.mp3',
};

/** **كلُّ ملفٍّ قد تعيده `fileOf`** — أصلُه المحزوم ومدّتُه بالثواني (مقيسةً بـffprobe على الملفّ نفسِه). */
/* eslint-disable @typescript-eslint/no-require-imports */
const ASSETS: Readonly<Record<string, readonly [asset: number, seconds: number]>> = {
  'sounds/confirm.mp3': [require('../../../sounds/confirm.mp3'), 0.758],
  'sounds/accepted.mp3': [require('../../../sounds/accepted.mp3'), 1.724],
  'sounds/approaching.mp3': [require('../../../sounds/approaching.mp3'), 1.254],
  'sounds/arrived.mp3': [require('../../../sounds/arrived.mp3'), 2.038],
  'sounds/started.mp3': [require('../../../sounds/started.mp3'), 0.836],
  'sounds/ended.mp3': [require('../../../sounds/ended.mp3'), 1.802],
  'sounds/payment.mp3': [require('../../../sounds/payment.mp3'), 1.985],
  'sounds/error.mp3': [require('../../../sounds/error.mp3'), 0.862],
  'sounds/taxo-beep.mp3': [require('../../../sounds/taxo-beep.mp3'), 1.104],
  'sounds/welcome.mp3': [require('../../../sounds/welcome.mp3'), 1.776],
  'sounds/opening.wav': [require('../../../sounds/opening.wav'), 2.1],
  'sounds/request.mp3': [require('../../../sounds/request.mp3'), 2.247],
  'sounds/tones/update_1.mp3': [require('../../../sounds/tones/update_1.mp3'), 0.84],
  'sounds/tones/update_2.mp3': [require('../../../sounds/tones/update_2.mp3'), 0.744],
  'sounds/tones/update_3.mp3': [require('../../../sounds/tones/update_3.mp3'), 0.936],
  'sounds/tones/arrived_1.mp3': [require('../../../sounds/tones/arrived_1.mp3'), 1.536],
  'sounds/tones/arrived_2.mp3': [require('../../../sounds/tones/arrived_2.mp3'), 1.392],
  'sounds/tones/arrived_3.mp3': [require('../../../sounds/tones/arrived_3.mp3'), 1.824],
  'sounds/tones2/accepted_1.mp3': [require('../../../sounds/tones2/accepted_1.mp3'), 1.464],
  'sounds/tones2/accepted_2.mp3': [require('../../../sounds/tones2/accepted_2.mp3'), 1.464],
  'sounds/tones2/accepted_3.mp3': [require('../../../sounds/tones2/accepted_3.mp3'), 1.464],
  'sounds/tones2/accepted_4.mp3': [require('../../../sounds/tones2/accepted_4.mp3'), 1.464],
  'sounds/tones2/accepted_5.mp3': [require('../../../sounds/tones2/accepted_5.mp3'), 1.464],
  'sounds/tones2/arrived_1.mp3': [require('../../../sounds/tones2/arrived_1.mp3'), 2.136],
  'sounds/tones2/arrived_2.mp3': [require('../../../sounds/tones2/arrived_2.mp3'), 2.136],
  'sounds/tones2/arrived_3.mp3': [require('../../../sounds/tones2/arrived_3.mp3'), 2.136],
  'sounds/tones2/arrived_4.mp3': [require('../../../sounds/tones2/arrived_4.mp3'), 2.136],
  'sounds/tones2/arrived_5.mp3': [require('../../../sounds/tones2/arrived_5.mp3'), 2.136],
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

/** **صوتُ الإشعار العامّ بمفتاحه**، وكلُّ ما عداه بمفتاح الأصوات. */
const NOTIFICATION_CUES: ReadonlySet<Cue> = new Set<Cue>(['notify']);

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

export function notificationSoundEnabled(): boolean {
  return enabled(KEY_NOTIFICATIONS);
}

export function setSoundsEnabled(on: boolean): void {
  store(KEY, on);
}

export function setNotificationSoundEnabled(on: boolean): void {
  store(KEY_NOTIFICATIONS, on);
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
  if (NOTIFICATION_CUES.has(cue)) return notificationSoundEnabled();
  return soundsEnabled();
}

function assetOf(cue: Cue, chosen: RingTone = tone): readonly [number, number] | null {
  return ASSETS[fileOf(cue, chosen)] ?? ASSETS[FILES[cue]] ?? null;
}

export function play(cue: Cue): void {
  if (!unlocked || !allowed(cue)) return;
  // «اهتزاز فقط» يُسكت ما له نغمةٌ مختارة
  if (tone === 'vibrate' && TONED[cue]) return;
  const asset = assetOf(cue);
  if (asset) playSoundAsset(asset[0]);
}

/** طولُ النغمة بالثواني — من الملفّ نفسِه */
export function durationOf(cue: Cue): number {
  return assetOf(cue)?.[1] ?? 0;
}

export function loop(cue: Cue): () => void {
  let stop: (() => void) | null = null;
  if (unlocked && allowed(cue)) {
    const asset = assetOf(cue);
    if (asset) stop = loopSoundAsset(asset[0]);
  }
  return () => {
    stop?.();
    stop = null;
  };
}

// ------------------------------------------------------------- «نغمة الإشعارات»
export type RingTone = 'default' | 's2_1' | 's2_2' | 's2_3' | 's2_4' | 's2_5' | 's1_1' | 's1_2' | 's1_3' | 'vibrate';

export const NEW_DEFAULT: RingTone = 's2_5';

export function effectiveTone(saved: RingTone): RingTone {
  return saved === 'default' ? NEW_DEFAULT : saved;
}

// في الذاكرة كما في الأصل — تضبطها تفضيلاتُ الحساب من الخادم، لا تخزينٌ هنا
let tone: RingTone = 'default';

export function currentTone(): RingTone {
  return tone;
}

export function setTone(next: RingTone): void {
  tone = next;
}

const TONED: Partial<Record<Cue, string>> = { accepted: 'update', arrived: 'arrived', started: 'update', ended: 'update', paid: 'update', topup: 'update' };
const TONED2: Partial<Record<Cue, string>> = { accepted: 'accepted', arrived: 'arrived', started: 'started', ended: 'ended', paid: 'payment', topup: 'payment' };
const PREVIEW_CUE: Cue = 'arrived';

function fileOf(cue: Cue, chosen: RingTone = tone): string {
  if ((chosen === 'default' || chosen === NEW_DEFAULT) && TONED2[cue]) return FILES.notify;
  const n = chosen.startsWith('s1_') || chosen.startsWith('s2_') ? chosen.slice(3) : null;
  if (chosen.startsWith('s2_')) {
    const kind2 = TONED2[cue];
    return kind2 && n ? `sounds/tones2/${kind2}_${n}.mp3` : FILES[cue];
  }
  const kind = TONED[cue];
  return kind && n ? `sounds/tones/${kind}_${n}.mp3` : FILES[cue];
}

/** معاينةُ نغمةٍ في الإعدادات — تُعزف ولو كانت الأصواتُ مطفأة: صاحبُها ضغط زرَّها ليسمعها */
export function preview(chosen: RingTone): void {
  if (chosen === 'vibrate') {
    // نمطُ الأصل كما هو (`navigator.vibrate([0, 350, 200, 350])`)
    vibratePattern([0, 350, 200, 350]);
    return;
  }
  const asset = assetOf(PREVIEW_CUE, effectiveTone(chosen));
  if (asset) playSoundAsset(asset[0]);
}
