/** **خطورةُ العطل ورقمُ بنائه** (البند ١٧، §١٣٥) — منطقٌ صرفٌ بلا واجهة، يقيسه `tests/error-digest.test.ts`. */

/** **أوّلُ بناءٍ يحمل الإصلاحات** — ما ظهر آخرَ مرّةٍ من بناءٍ أقدم يُقال قديماً */
export const FIXED_BUILD = 1573;

export type Severity = "high" | "medium" | "low";

/** شاشةٌ توقّفت أو عشرةُ مستخدمين فأكثر: عالية · ثلاثةٌ فأكثر: متوسّطة · وما دون: منخفضة */
export function severityOf(row: { kind: string; user_count: number }): Severity {
  if (row.kind === "boundary" || row.user_count >= 10) return "high";
  if (row.user_count >= 3) return "medium";
  return "low";
}

/** **رقمُ البناء من علامة الإصدار** (`1.0.0+1573`) — بلا علامةٍ أو بلا رقمٍ ⇐ `null` */
export function buildOf(release: string | null): number | null {
  if (!release) return null;
  const match = /\+(\d+)/.exec(release) ?? /^(\d+)$/.exec(release);
  return match ? Number(match[1]) : null;
}

/** **أقديمٌ هو؟** — آخرُ ظهوره من بناءٍ أقدم من الإصلاح */
export function fromOldBuild(release: string | null): boolean {
  const build = buildOf(release);
  return build !== null && build < FIXED_BUILD;
}
