// **اختيارُ ملفٍّ في المتصفّح** — الوجهُ نفسُه (`files.ts`)؛ والمرفوعُ هو `File` المتصفّحِ نفسُه.

export interface PickedFile {
  uri: string;
  name: string;
  type: string;
  size: number | null;
}

export const RECEIPT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

const held = new Map<string, File>();

export function pickFile(types: readonly string[]): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = types.join(',');
    input.style.display = 'none';
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      const uri = URL.createObjectURL(file);
      held.set(uri, file);
      resolve({ uri, name: file.name, type: file.type, size: file.size });
    };
    input.oncancel = () => {
      input.remove();
      resolve(null);
    };
    document.body.appendChild(input);
    input.click();
  });
}

export function asUpload(file: PickedFile): File {
  return held.get(file.uri) as File;
}
