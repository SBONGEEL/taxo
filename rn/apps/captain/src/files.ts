// **اختيارُ ملفٍّ من الهاتف** — منتقي ملفّات النظام (`expo-document-picker`): **بلا إذن**، وهو ما يفعله `<input type="file">` في التطبيق
// الحاليّ (الذي لا يحمل إذنَ الكاميرا ولا إذنَ التخزين). الملفُّ يُنسخ إلى مخزن التطبيق المؤقّت ثمّ يُرفع منه.
//
// **فرقٌ يُقال**: منتقي النظام يعرض الصورَ والملفّات، ولا يعرض «التقط صورة» — من أراد تصويرَ إيصالٍ صوّره بكاميرا هاتفه ثمّ اختاره.

import { IS_TRIAL } from '@taxo/core';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

/** ملفٌّ اختاره صاحبُه — بما يكفي لعرض اسمه ورفعه */
export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size: number | null;
}

/** صورةٌ أو PDF — كما يقبلها الخادم لإيصالٍ أو وثيقة */
export const RECEIPT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

function typeOf(name: string, given: string | undefined): string {
  if (given && given !== 'application/octet-stream') return given;
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return given ?? 'application/octet-stream';
}

// ——— **بناءُ التجربة وحدَه**: صورةٌ من خادم التجربة بدل ملفّات الهاتف — التجربةُ على هاتفٍ شخصيٍّ لا تفتح صورَ صاحبه (الأمرُ العاشر ٢٠٢٦-١٢-٢٧).
// تُشغَّل من شاشة القياس، ولا شاشةَ قياسٍ في حزمة الناس.
const SAMPLE_KEY = 'taxo.trial.sample-file';
const SAMPLE_URL = 'https://dev-driver.tajora.ly/icons/icon-512.png';

export function toggleSampleFile(): boolean {
  const on = localStorage.getItem(SAMPLE_KEY) !== '1';
  if (on) localStorage.setItem(SAMPLE_KEY, '1');
  else localStorage.removeItem(SAMPLE_KEY);
  return on;
}

async function sampleFile(): Promise<PickedFile | null> {
  const image = await ImageManipulator.manipulate(SAMPLE_URL).renderAsync();
  const saved = await image.saveAsync({ compress: QUALITY, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: 'sample.jpg', type: 'image/jpeg', size: null };
}

/** يفتح منتقي النظام ويعيد الملفَّ المختار، أو `null` إن أغلقه صاحبُه بلا اختيار */
export async function pickFile(types: readonly string[]): Promise<PickedFile | null> {
  if (IS_TRIAL && localStorage.getItem(SAMPLE_KEY) === '1') return sampleFile();
  const result = await DocumentPicker.getDocumentAsync({ type: [...types], copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.name, type: typeOf(asset.name, asset.mimeType), size: asset.size ?? null };
}

// ───────────────────────────────────────────── تصغيرُ الصورة قبل الرفع (من `lib/shrink.ts` — الثوابتُ والأحوالُ والنصوصُ حرفاً) ──
// الخادمُ لا يقبل وثيقةً فوق 2 م.ب، وصورةُ الهاتف تزيد عليه — فالتصغيرُ شرطُ الرفع لا تحسينٌ له. الأصلُ يرسم على لوحة المتصفّح؛
// وهنا مكتبةُ `expo-image-manipulator` (مجّانيّة، بلا إذن) تفعل الشيءَ نفسَه: أطولُ ضلعٍ 1600 وJPEG بجودة 0.8.

/** أطولُ ضلعٍ بعد التصغير — يكفي لقراءة وثيقةٍ ولا يحمل ما لا يُقرأ */
export const MAX_EDGE = 1600;
export const QUALITY = 0.8;
/** ما دونه لا يستحقّ إعادةَ ترميز */
const SKIP_BELOW_BYTES = 120 * 1024;

export type ShrinkOutcome = 'shrunk' | 'no_gain' | 'failed' | 'not_an_image';

export interface ShrinkResult {
  file: PickedFile;
  outcome: ShrinkOutcome;
  /** الحجمُ قبل — يُعرض لصاحبه فيرى ما وقع */
  before: number;
  after: number;
}

async function sizeOf(uri: string): Promise<number> {
  const blob = await (await fetch(uri)).blob();
  return blob.size;
}

export async function shrinkImage(file: PickedFile, options: { quality?: number; name?: string } = {}): Promise<ShrinkResult> {
  let before = file.size ?? 0;
  try {
    if (before === 0) before = await sizeOf(file.uri);
  } catch {
    // الحجمُ لم يُقرأ — يُكمَل، والخبرُ يقول ما عُرف
  }
  const unchanged: ShrinkResult = { file, before, after: before, outcome: 'no_gain' };

  if (!file.type.startsWith('image/')) return { ...unchanged, outcome: 'not_an_image' };
  if (file.type === 'image/gif') return { ...unchanged, outcome: 'not_an_image' }; // متحرّكةٌ تفقد إطاراتِها
  if (before > 0 && before <= SKIP_BELOW_BYTES) return unchanged;

  try {
    const context = ImageManipulator.manipulate(file.uri);
    const whole = await context.renderAsync();
    const scale = Math.min(1, MAX_EDGE / Math.max(whole.width, whole.height));
    const image = scale < 1 ? await context.resize({ width: Math.round(whole.width * scale), height: Math.round(whole.height * scale) }).renderAsync() : whole;
    const saved = await image.saveAsync({ compress: options.quality ?? QUALITY, format: SaveFormat.JPEG });
    const after = await sizeOf(saved.uri);
    // **ولا يُقبل ما كبر**: إعادةُ الترميز قد تزيد حجمَ صورةٍ مضغوطةٍ سلفاً، فالأصلُ يبقى — «لا يضرّ» لا «يُضغط دائماً»
    if (before > 0 && after >= before) return unchanged;
    const renamed = options.name ?? `${file.name.replace(/\.[^.]+$/, '')}.jpg`;
    return { file: { uri: saved.uri, name: renamed, type: 'image/jpeg', size: after }, before, after, outcome: 'shrunk' };
  } catch {
    // صورةٌ تالفةٌ أو نوعٌ لا يُفتح — يُرفع الأصل
    return { ...unchanged, outcome: 'failed' };
  }
}

/** ميجابايت بخانةٍ عشريةٍ واحدة — وما دون عُشر الميجا بالكيلوبايت */
function megabytes(bytes: number): string {
  if (bytes < 0.1 * 1024 * 1024) return tr('{0} ك.ب', { 0: digits(String(Math.max(1, Math.round(bytes / 1024)))) });
  return tr('{0} م.ب', { 0: digits((bytes / (1024 * 1024)).toFixed(1)) });
}

/** يصف التصغيرَ في سطرٍ واحد — من رفع صورةً بثمانية ميجا ورآها تُرفع في ثانيتين يظنّ أن شيئاً نقص منها */
export function describeShrink(result: ShrinkResult): string | null {
  switch (result.outcome) {
    case 'shrunk':
      return tr('صُغِّرت قبل الرفع: {0} ← {1}', { 0: megabytes(result.before), 1: megabytes(result.after) });
    case 'no_gain':
      return tr('رُفعت كما هي ({0}) — لا حاجة للضغط', { 0: megabytes(result.before) });
    case 'failed':
      return tr('تعذّر الضغط — رُفعت كما هي ({0})', { 0: megabytes(result.before) });
    case 'not_an_image':
      return null;
  }
}

/** **الملفُّ كما يأخذه نموذجُ الرفع** — `FormData` في هذه المنصّة تقبل `{ uri, name, type }` حيث يأخذ المتصفّحُ `File`؛
 *  وأبوابُ الخادم المنقولةُ مكتوبةٌ بنوع المتصفّح، فيُمرَّر بهذا التحويل وحدَه */
export function asUpload(file: PickedFile): File {
  return { uri: file.uri, name: file.name, type: file.type } as unknown as File;
}
