// **حفظُ ملفٍّ في الهاتف ومشاركتُه، ورسمُ قوالب المؤسِّس** — فوق الوحدة المحلّيّة `modules/taxo-files`.
// الصورُ إلى `Pictures/TAXO` والـPDF إلى `Download/TAXO` كما في التطبيق السابق (`lib/media-save.ts`)، بلا إذن.

import { requireOptionalNativeModule } from 'expo';

interface TaxoFiles {
  founder(input: string, name: string): Promise<string>;
  save(name: string, mime: string): Promise<string>;
  share(name: string, mime: string, text: string): Promise<void>;
}

const native = requireOptionalNativeModule<TaxoFiles>('TaxoFiles');

/** ما يحتاجه القالب — `FounderArt` في `lib/founder-art.ts` والصورتان نصَّين (`data:`) */
export interface FounderInput {
  art: { name: string; number: number; country: string; foundedAt: string; code: string | null };
  photo: string | null;
  signature: string | null;
  /** خاناتُ رمز التحقّق صفّاً صفّاً */
  qr: boolean[];
}

/** يرسم القالبَ ويعيد مسارَ ملفِّه في الذاكرة المؤقّتة؛ و`preview` عرضُ المعاينة (بلا قيمةٍ ⇒ الملفُّ بدقّته كاملة) */
export function drawFounder(input: FounderInput, template: string, name: string, preview?: number): Promise<string> {
  if (!native) return Promise.reject(new Error('files'));
  return native.founder(JSON.stringify({ ...input, template, preview: preview ?? null }), name);
}

/** يحفظ ملفّاً رُسم باسمه — ويعيد المجلّدَ الذي ذهب إليه */
export function saveDrawn(name: string, mime: string): Promise<string> {
  return native ? native.save(name, mime) : Promise.reject(new Error('files'));
}

/** ورقةُ النظام بالملفّ نفسِه ومعه النصّ */
export function shareDrawn(name: string, mime: string, text: string): Promise<void> {
  return native ? native.share(name, mime, text) : Promise.reject(new Error('files'));
}
