// @taxo-shim-of driver-app/src/screens/Missions.tsx
// **بديلٌ بلا شاشة الويب**: الأصلُ شاشةٌ كاملة تستورد `lucide-react`، والنسخةُ الجديدة تحتاج منه أسماءَ المستويات وجملةَ «كم بقي» وحدَهما —
// حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

import { countOf, RIDES } from "@/lib/arabic-count";

import type { MissionProgress, MyProgress } from "@/api/types";

import { digits, cn } from "@/lib/utils"; import { tr } from "@/lib/i18n";

export const LEVEL_LABEL = [tr("مبتدئ"), tr("فضّي"), tr("ذهبي"), tr("ماسيّ")];

/** «كم بقي» — **أوّلُ مهمّةٍ ناقصةٍ هي الجواب**، وسردُ الثلاثة يخفي المطلوب. */
export function nextStep(items: MissionProgress[]): string | null {
  const pending = items.find((item) => !item.done);
  if (!pending) return null;
  if (pending.mission.metric === "min_rating") {
    return tr("ارفع تقييمك إلى {0}", { 0: digits(pending.target) });
  }
  const left = Number(pending.target) - Number(pending.value);
  return tr("أكمل {0} أيضاً", { 0: countOf(left, RIDES, true) });
}
