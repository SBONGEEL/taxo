/** **الطريقُ المقدَّر لرحلة** — يُجلب وحدَه بعد التفاصيل فلا تنتظره، **وتعذّرُه لا يُسقط شيئاً**: تبقى النقطتان وما سار فعلاً. */
import { useEffect, useState } from "react";

import { getPlannedLine } from "@/api/endpoints";

const NONE: number[][] = [];

export function usePlannedLine(rideId: string | null): number[][] {
  const [line, setLine] = useState<{ id: string; points: number[][] } | null>(null);
  useEffect(() => {
    if (rideId === null) return;
    let alive = true;
    getPlannedLine(rideId)
      .then((answer) => alive && setLine({ id: rideId, points: answer.points }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [rideId]);
  return line !== null && line.id === rideId ? line.points : NONE;
}
