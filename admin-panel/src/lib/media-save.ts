/** **حفظُ ملفٍّ ومشاركتُه وفتحُه** في اللوحة وتطبيق المشرف (أمرُ المالك ٢٠٢٦-١٢-٠٩ الخامسَ عشر/١).
 *
 * **العلّةُ مقيسة**: تنزيلُ بطاقات المؤسِّس كان رابطَ `download` على blob — **يعمل في المتصفّح ولا أثرَ له في WebView** تطبيق المشرف،
 * فيضغط المشرفُ «تنزيل» ولا يحدث شيء. فالمساران:
 * - **تطبيقُ المشرف** (الملحقُ `MediaSave` — `MediaSavePlugin.java`، نسخةُ تطبيق الكبتن): الصورُ إلى `Pictures/TAXO` والـPDF والـZIP إلى
 *   `Download/TAXO` بدقّتها كاملة، ويعيد عنوانَ الملفّ لزرّ «فتح».
 * - **المتصفّح** (حاسوبٌ أو هاتف): تنزيلُ ملفٍّ حقيقيٍّ باسمه ونوعه.
 * - **غلافٌ أقدمُ بلا الملحق**: **خطأٌ عربيٌّ واضح** يطلب التحديث — لا ضغطةَ بلا أثر.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

type FilePayload = { data: string; fileName: string; mime: string; text?: string };
const native = registerPlugin<{
  save(options: FilePayload): Promise<{ saved: boolean; folder: string; uri?: string }>;
  share(options: FilePayload): Promise<{ shared: boolean }>;
  open(options: { uri: string; mime: string }): Promise<{ opened: boolean }>;
}>("MediaSave");

export const OLD_SHELL_MESSAGE = "تطبيقُ المشرف المثبَّت أقدمُ من الحفظ — حدِّثه من صفحته ثمّ أعِد المحاولة.";

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("read"));
    reader.readAsDataURL(blob);
  });
}

function browserDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** في غلافٍ أصليّ؟ (تطبيقُ المشرف) */
function inShell(): boolean {
  return Capacitor.isNativePlatform();
}

export function nativeFiles(): boolean {
  return Capacitor.isPluginAvailable("MediaSave");
}

export type Saved = { folder: string | null; uri: string | null; mime: string; fileName: string; blob: Blob };

/** **يحفظ الملفّ** — ويعيد أين ذهب (`folder` فارغٌ في المتصفّح: تنزيلٌ عاديّ). يرمي برسالةٍ عربيّة إن تعذّر. */
export async function saveFile(blob: Blob, fileName: string): Promise<Saved> {
  const mime = blob.type || "application/octet-stream";
  if (nativeFiles()) {
    const answer = await native.save({ data: await base64(blob), fileName, mime });
    if (!answer.saved) throw new Error("تعذّر الحفظ على الهاتف");
    return { folder: answer.folder, uri: answer.uri || null, mime, fileName, blob };
  }
  if (inShell()) throw new Error(OLD_SHELL_MESSAGE);
  browserDownload(blob, fileName);
  return { folder: null, uri: null, mime, fileName, blob };
}

/** **يشارك الملفّ بورقة النظام** — وفي المتصفّح بـWeb Share إن قبل الملفّات، وإلا تنزيلٌ. */
export async function shareFile(blob: Blob, fileName: string, text = ""): Promise<void> {
  const mime = blob.type || "application/octet-stream";
  if (nativeFiles()) {
    await native.share({ data: await base64(blob), fileName, mime, text });
    return;
  }
  if (inShell()) throw new Error(OLD_SHELL_MESSAGE);
  const file = new File([blob], fileName, { type: mime });
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], text });
    return;
  }
  browserDownload(blob, fileName);
}

/** **«فتح»** الملفِّ المحفوظ (تطبيقُ المشرف وحدَه). */
export async function openSaved(saved: Saved): Promise<void> {
  if (!saved.uri) throw new Error("لا ملفَّ محفوظاً لفتحه");
  await native.open({ uri: saved.uri, mime: saved.mime });
}
