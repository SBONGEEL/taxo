// **مشغّلُ النغمات في المتصفّح** — الوجهُ نفسُه (`sound.ts`) فوق عنصر الصوت. والمتصفّحُ لا يعزف قبل أوّل لمسة: ما سبقها يسقط صامتاً.

let next = 1;
const playing = new Map<number, HTMLAudioElement>();

function sourceOf(asset: unknown): string | null {
  if (typeof asset === 'string') return asset;
  const held = asset as { uri?: string; default?: string } | null;
  return held?.uri ?? held?.default ?? null;
}

function start(asset: unknown, loop: boolean): number {
  const source = sourceOf(asset);
  if (!source) return 0;
  const audio = new Audio(source);
  audio.loop = loop;
  const handle = next++;
  playing.set(handle, audio);
  audio.onended = () => playing.delete(handle);
  void audio.play().catch(() => playing.delete(handle));
  return handle;
}

export function soundPlayerAvailable(): boolean {
  return typeof Audio === 'function';
}
export function playSoundAsset(asset: number): number {
  return start(asset, false);
}
export function loopSoundAsset(asset: number): () => void {
  const handle = start(asset, true);
  return () => stopSound(handle);
}
export function stopSound(handle: number): void {
  playing.get(handle)?.pause();
  playing.delete(handle);
}
export function vibratePattern(pattern: readonly number[]): void {
  try {
    navigator.vibrate?.([...pattern]);
  } catch {
    // لا اهتزازَ في هذا المتصفّح
  }
}
