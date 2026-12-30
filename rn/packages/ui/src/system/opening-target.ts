// **أين تهبط الافتتاحيّة ومتى تُلغى** — موضعُ العلامة في رأس الرئيسيّة وارتفاعُ الرأس كما قِيسا على هذا الهاتف (`OpeningMark` و`OrangeHeader`)،
// وبابُ إلغائها: يناديه من عنده طلبٌ أو رحلةٌ أو رابطٌ يُفتح. لا رسمَ هنا.

export const openingTarget: { mark: { x: number; y: number; w: number; h: number } | null; header: number } = { mark: null, header: 0 };

let dismissed = false;
const listeners = new Set<() => void>();

/** طلبٌ وصل، أو رحلةٌ جارية، أو فُتح التطبيقُ من رابطٍ أو إشعار — تُزال في لحظتها، **ولا تبدأ إن لم تبدأ بعد** */
export function dismissOpening(): void {
  dismissed = true;
  listeners.forEach((listener) => listener());
}

export const openingDismissed = (): boolean => dismissed;

// **ولا نافذةَ فوق الافتتاحيّة** (وُجد على نسخة المتجر 2377 عند كابتنٍ مؤسِّس ٣٠/١٢): ورقةُ «سيّارتُك المرقّمة وصلت» صعدت وسطَها فقطعت آخرَها.
// الأوراقُ والنوافذُ الترحيبيّة تنتظر هذه العلامة — وما يخصّ طلباً أو رحلةً لا ينتظر (وهو نفسُه يُزيل الافتتاحيّة).
let playing = false;
const watchers = new Set<() => void>();

export function setOpeningPlaying(on: boolean): void {
  if (playing === on) return;
  playing = on;
  watchers.forEach((watcher) => watcher());
}

export const openingPlaying = (): boolean => playing;

export function onOpeningPlaying(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/** الشاشةُ أُغلقت (أُزيل التطبيقُ من القائمة) والعمليّةُ باقيةٌ لاستقبال الطلبات — فالفتحةُ التالية تشغيلٌ جديدٌ له افتتاحيّتُه */
export function resetOpening(): void {
  dismissed = false;
}

export function onOpeningDismissed(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
