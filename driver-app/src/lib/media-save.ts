/** **«حفظ في المعرض» و«مشاركة» بالملفّ نفسِه** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السابع/ج، SPEC §١٤٩).
 *
 * الغلافُ الجديد يحمل `MediaSave` (`MediaSavePlugin.java`): الصورُ إلى `Pictures/TAXO` والـPDF إلى `Download/TAXO` **بدقّتها كاملة**،
 * والمشاركةُ تُعطي ورقةَ النظام الملفَّ نفسَه. **والغلافُ الأقدم** بلا الإضافة: مشاركةُ الملفّ من الويب إن قبلها، وإلا تنزيلٌ عاديّ —
 * فلا يبقى زرٌّ بلا أثر (`check:native-calls`: كلُّ نداءٍ منتظَرٌ هنا، ومناديه يُمسك).
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type FilePayload = { data: string; fileName: string; mime: string; text?: string };
const native = registerPlugin<{
  save(options: FilePayload): Promise<{ saved: boolean; folder: string }>;
  share(options: FilePayload): Promise<{ shared: boolean }>;
}>("MediaSave");

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsDataURL(blob);
  });
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function nativeFiles(): boolean {
  return Capacitor.isPluginAvailable("MediaSave");
}

/** **يحفظ الملفَّ** — ويعيد المجلّدَ الذي ذهب إليه (أو `null` في المتصفّح: تنزيلٌ عاديّ) */
export async function saveFile(blob: Blob, fileName: string): Promise<string | null> {
  if (nativeFiles()) {
    const answer = await native.save({ data: await base64(blob), fileName, mime: blob.type || "image/png" });
    return answer.folder;
  }
  download(blob, fileName);
  return null;
}

/** **يشارك الملفَّ بورقة النظام** — والنصُّ معه (رابطُ التحميل) */
export async function shareFile(blob: Blob, fileName: string, text: string): Promise<void> {
  if (nativeFiles()) {
    await native.share({ data: await base64(blob), fileName, mime: blob.type || "image/png", text });
    return;
  }
  const file = new File([blob], fileName, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text });
    return;
  }
  download(blob, fileName);
}
