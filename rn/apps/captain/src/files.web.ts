// **اختيارُ وثيقةٍ وتصغيرُها في المتصفّح** — الوجهُ والأحوالُ نفسُها (`files.ts`)؛ التصغيرُ على لوحة الرسم، والمرفوعُ `File` المتصفّحِ نفسُه.

import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size: number | null;
}

export const RECEIPT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

const held = new Map<string, File>();

function keep(file: File): PickedFile {
  const uri = URL.createObjectURL(file);
  held.set(uri, file);
  const pdf = file.name.toLowerCase().endsWith('.pdf');
  return { uri, name: file.name, type: file.type || (pdf ? 'application/pdf' : 'application/octet-stream'), size: file.size };
}

export function toggleSampleFile(): boolean {
  return false;
}

export function pickFile(types: readonly string[]): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = types.join(',');
    input.style.display = 'none';
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      resolve(file ? keep(file) : null);
    };
    input.oncancel = () => {
      input.remove();
      resolve(null);
    };
    document.body.appendChild(input);
    input.click();
  });
}

export const MAX_EDGE = 1600;
export const QUALITY = 0.8;
const SKIP_BELOW_BYTES = 120 * 1024;

export type ShrinkOutcome = 'shrunk' | 'no_gain' | 'failed' | 'not_an_image';

export interface ShrinkResult {
  file: PickedFile;
  outcome: ShrinkOutcome;
  before: number;
  after: number;
}

export async function shrinkImage(file: PickedFile, options: { quality?: number; name?: string } = {}): Promise<ShrinkResult> {
  const before = file.size ?? 0;
  const unchanged: ShrinkResult = { file, before, after: before, outcome: 'no_gain' };
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return { ...unchanged, outcome: 'not_an_image' };
  if (before > 0 && before <= SKIP_BELOW_BYTES) return unchanged;
  try {
    const image = new Image();
    image.src = file.uri;
    await image.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', options.quality ?? QUALITY));
    if (!blob) return { ...unchanged, outcome: 'failed' };
    if (before > 0 && blob.size >= before) return unchanged;
    const name = options.name ?? `${file.name.replace(/\.[^.]+$/, '')}.jpg`;
    return { file: keep(new File([blob], name, { type: 'image/jpeg' })), before, after: blob.size, outcome: 'shrunk' };
  } catch {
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

export function asUpload(file: PickedFile): File {
  return held.get(file.uri) as File;
}
