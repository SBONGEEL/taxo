/** **المبدّلُ المقطَّع** — «اليوم · الأسبوع · الشهر» كما رسمته C09: وعاءُ السطح، والمختارُ ورقٌ على الإسفلت وحبرٌ على الحجر.
 *
 * **ولمَ ليس `Pills`**: الحبّاتُ فلترةُ قائمةٍ تلتفّ، **وهذا اختيارٌ واحدٌ من قليلٍ يغيّر معنى الأرقام كلِّها** — فيُرسم كتلةً
 * واحدةً في رأس الصفحة، **ويُعلَن `radiogroup`** فيُقرأ أيُّها قائمٌ لا من اللون (قرارُ المالك 2026-08-28).
 */
import { useState } from "react";

import { Sheet, SheetRow, useNarrow } from "@/components/ui/Sheet";
import { Icon } from "@/taxo2";


export function Segmented<T extends string>({
  value,
  options,
  onPick,
  label,
}: {
  value: T;
  options: { key: T; label: string }[];
  onPick: (key: T) => void;
  /** اسمُ المجموعة لقارئ الشاشة («المدى»). */
  label: string;
}) {
  const narrow = useNarrow();
  const [sheet, setSheet] = useState(false);
  // **على الهاتف، وأكثرُ من ثلاثة ⇐ زرٌّ ولوحٌ سفليّ** (تطبيقُ المشرف ٠٧/١٢، البند ١): مجموعةٌ تُمرَّر جانباً تُخفي خياراتها، والأمرُ «لا تمريرَ أفقيّ»
  if (narrow && options.length > 3) {
    const current = options.find((option) => option.key === value)?.label ?? "";
    return (
      <>
        <button type="button" className="ad-filter-btn" aria-haspopup="dialog" aria-label={`${label}: ${current}`} onClick={() => setSheet(true)}>
          <span className="ad-filter-btn-text">
            <b>{current}</b>
          </span>
          <Icon name="expand_more" />
        </button>
        {sheet ? (
          <Sheet title={label} onClose={() => setSheet(false)}>
            {options.map((option) => (
              <SheetRow
                key={option.key}
                on={value === option.key}
                onClick={() => {
                  setSheet(false);
                  onPick(option.key);
                }}
              >
                {option.label}
              </SheetRow>
            ))}
          </Sheet>
        ) : null}
      </>
    );
  }
  return (
    <div role="radiogroup" aria-label={label} className="ad-seg">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={value === option.key}
          onClick={() => onPick(option.key)}
          className={value === option.key ? "ad-seg-opt on" : "ad-seg-opt"}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
