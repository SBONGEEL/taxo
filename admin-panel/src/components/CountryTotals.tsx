/** **كم في كلِّ دولة** (أمرُ المالك ٣٠/١٢، رابعاً) — فوق قائمة الركّاب وقائمة الكباتن: المجموعُ ثمّ كلُّ دولةٍ بعددها. */
import { useEffect, useState } from "react";

import type { CountryCode } from "@/api/types";
import { countryName } from "@/lib/founder-art";
import { digits } from "@/lib/utils";

export interface Totals {
  total: number;
  by_country: Partial<Record<CountryCode, number>>;
}

export function CountryTotals({ label, read }: { label: string; read: () => Promise<Totals> }) {
  const [totals, setTotals] = useState<Totals | null>(null);
  useEffect(() => {
    let alive = true;
    read()
      .then((found) => alive && setTotals(found))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [read]);
  if (totals === null) return null;
  return (
    <p className="ad-totals" data-testid="country-totals">
      <span>
        {label}: <b>{digits(String(totals.total))}</b>
      </span>
      {Object.entries(totals.by_country).map(([country, count]) => (
        <span key={country}>
          {countryName(country as CountryCode)}: <b>{digits(String(count))}</b>
        </span>
      ))}
    </p>
  );
}
