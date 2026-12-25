// **اختيارُ ملفٍّ من الهاتف** — منتقي ملفّات النظام (`expo-document-picker`): **بلا إذن**، وهو ما يفعله `<input type="file">` في التطبيق
// الحاليّ (الذي لا يحمل إذنَ الكاميرا ولا إذنَ التخزين). الملفُّ يُنسخ إلى مخزن التطبيق المؤقّت ثمّ يُرفع منه.
//
// **فرقٌ يُقال**: منتقي النظام يعرض الصورَ والملفّات، ولا يعرض «التقط صورة» — من أراد تصويرَ إيصالٍ صوّره بكاميرا هاتفه ثمّ اختاره.
//
// **ولا تصغيرَ للصورة هنا**: تطبيقُ الراكب الحاليّ يرفع إيصالَ الدفع كما هو (التصغيرُ في تطبيق الكابتن وحدَه، لوثائقه) — فلا تُحمل
// مكتبةُ معالجة الصور في تطبيق الراكب. والقطعةُ منسوخةٌ من `apps/captain/src/files.ts` بلا قسم التصغير.

import * as DocumentPicker from 'expo-document-picker';

/** ملفٌّ اختاره صاحبُه — بما يكفي لعرض اسمه ورفعه */
export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size: number | null;
}

/** صورةٌ أو PDF — كما يقبلها الخادم لإيصال */
export const RECEIPT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
/** صورةٌ وحدَها — للصورة الشخصيّة */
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

/** يفتح منتقي النظام ويعيد الملفَّ المختار، أو `null` إن أغلقه صاحبُه بلا اختيار */
export async function pickFile(types: readonly string[]): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: [...types], copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.name, type: typeOf(asset.name, asset.mimeType), size: asset.size ?? null };
}

/** **الملفُّ كما يأخذه نموذجُ الرفع** — `FormData` في هذه المنصّة تقبل `{ uri, name, type }` حيث يأخذ المتصفّحُ `File`؛
 *  وأبوابُ الخادم المنقولةُ مكتوبةٌ بنوع المتصفّح، فيُمرَّر بهذا التحويل وحدَه */
export function asUpload(file: PickedFile): File {
  return { uri: file.uri, name: file.name, type: file.type } as unknown as File;
}
