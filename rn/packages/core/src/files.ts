// **حفظُ ملفٍّ في الهاتف ومشاركتُه، والرسمُ في الجهاز** (قوالبُ المؤسِّس وملصقُ الدعوة وبطاقتا الحصّالة) — فوق الوحدة المحلّيّة `modules/taxo-files`.
// الصورُ إلى `Pictures/TAXO` والـPDF إلى `Download/TAXO` كما في التطبيق السابق (`lib/media-save.ts`)، بلا إذن.

import { requireOptionalNativeModule } from 'expo';

interface TaxoFiles {
  draw(art: string, input: string, name: string): Promise<string>;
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
  return native.draw('founder', JSON.stringify({ ...input, template, preview: preview ?? null }), name);
}

/** ملصقُ السيارة صورةً — `stickerPng` في `lib/invite-sticker.ts` */
export function drawSticker(sticker: { name: string; code: string; url: string; country: string }, qr: boolean[], name: string): Promise<string> {
  return native ? native.draw('sticker', JSON.stringify({ sticker, qr }), name) : Promise.reject(new Error('files'));
}

/** بطاقةُ أسبوع الحصّالة (المبلغُ والعملةُ والسلسلة) أو بلوغِ الهدف (اسمُه ومبلغُه وعملتُه) — `lib/savings-art.ts` */
export function drawSavings(card: { week: [string, string, number] } | { goal: [string, string, string] }, name: string): Promise<string> {
  return native ? native.draw('savings', JSON.stringify(card), name) : Promise.reject(new Error('files'));
}

/** يحفظ ملفّاً رُسم باسمه — ويعيد المجلّدَ الذي ذهب إليه */
export function saveDrawn(name: string, mime: string): Promise<string> {
  return native ? native.save(name, mime) : Promise.reject(new Error('files'));
}

/** ورقةُ النظام بالملفّ نفسِه ومعه النصّ */
export function shareDrawn(name: string, mime: string, text: string): Promise<void> {
  return native ? native.share(name, mime, text) : Promise.reject(new Error('files'));
}
