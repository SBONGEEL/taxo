// **صورةٌ من الهاتف بلا إذن** — منتقي النظام، ثمّ تُصغَّر قبل الرفع: صورةُ الكاميرا أثقلُ ممّا يقبله الخادم.
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export interface Photo {
  uri: string;
  name: string;
  type: string;
}

const EDGE = 1600;

/** `null` = أغلق المنتقي بلا اختيار. وصورةٌ لا تُفتح ترمي خطأً */
export async function pickPhoto(): Promise<Photo | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true, multiple: false });
  const file = picked.canceled ? undefined : picked.assets[0];
  if (!file) return null;
  const whole = await ImageManipulator.manipulate(file.uri).renderAsync();
  const scale = Math.min(1, EDGE / Math.max(whole.width, whole.height));
  const image = scale < 1 ? await ImageManipulator.manipulate(file.uri).resize({ width: Math.round(whole.width * scale), height: Math.round(whole.height * scale) }).renderAsync() : whole;
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: 'photo.jpg', type: 'image/jpeg' };
}

/** كما يأخذها نموذجُ الرفع في هذه المنصّة */
export function asUpload(photo: Photo): Blob {
  return photo as unknown as Blob;
}
