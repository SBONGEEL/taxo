// **بيانُ البناء** — يُخبز عند الحزم (`EXPO_PUBLIC_*` تُستبدل نصّاً في الحزمة)، فكلُّ حزمةٍ تقول من أيِّ إيداعٍ هي.
// بلا قيمةٍ (تشغيلٌ محلّيّ) يُقال «محلّيّ» لا رقمٌ مختلَق.

export type AppKind = 'rider' | 'captain';

export interface BuildInfo {
  app: AppKind;
  /** الإيداعُ الذي بُنيت منه الحزمة (سبعةُ أحرف)، أو «محلّيّ» */
  commit: string;
  /** `versionCode` = عددُ الإيداعات، أو 0 محلّيّاً */
  versionCode: number;
}

export function buildInfo(app: AppKind): BuildInfo {
  const commit = (process.env.EXPO_PUBLIC_TAXO_COMMIT ?? '').slice(0, 7);
  const code = Number(process.env.EXPO_PUBLIC_TAXO_VERSION_CODE ?? '0');
  return {
    app,
    commit: commit || 'محلّيّ',
    versionCode: Number.isFinite(code) ? code : 0,
  };
}
