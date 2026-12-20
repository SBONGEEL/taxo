/** **رابطُ ملفٍّ من `public/` ببصمة مجلّده** (أمرُ المالك ٢٠٢٦-١٢-٢٠ أ٦، `public-version/plugin.ts`).
 *
 *   pub("cars/economy-34-day-320.webp")  →  "/cars/economy-34-day-320.webp?v=3f9a…"
 *
 * **كلُّ صورةٍ وصوتٍ وأيقونةٍ من `public/` تمرّ من هنا** — رابطٌ بلا بصمةٍ يُحفظ ساعةً لا سنة، فلا يكسر شيئاً لكنه يُنزَّل أكثر.
 * وفي الاختبارات (بلا البناء) لا بصمةَ: الرابطُ كما كان.
 */
declare const __TAXO_PUBLIC_V__: Record<string, string> | undefined;

const VERSIONS: Record<string, string> = typeof __TAXO_PUBLIC_V__ === "undefined" ? {} : __TAXO_PUBLIC_V__;

function base(): string {
  try {
    return import.meta.env?.BASE_URL ?? "/";
  } catch {
    return "/";
  }
}

export function pub(path: string, versions: Record<string, string> = VERSIONS, root: string = base()): string {
  const clean = path.replace(/^\/+/, "");
  const folder = clean.split("/", 1)[0];
  const version = versions[folder];
  const url = `${root.endsWith("/") ? root : `${root}/`}${clean}`;
  return version ? `${url}${url.includes("?") ? "&" : "?"}v=${version}` : url;
}
