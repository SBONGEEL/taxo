/** **سؤالٌ دوريّ** — كلَّ `ms` والصفحةُ ظاهرة، ويقف حين تُخفى ويُقرأ فوراً حين تعود. والخطأُ العابرُ يُبقي آخرَ ما قُرئ معروضاً. */
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/client";

export function usePoll<T>(read: (() => Promise<T>) | null, ms: number, key: string): { data: T | null; error: string | null; refresh: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(read);
  latest.current = read;
  const turn = useRef(0);

  const refresh = useCallback(() => {
    const ask = latest.current;
    if (!ask) return;
    const mine = ++turn.current;
    ask()
      .then((value) => {
        if (mine !== turn.current) return;
        setData(value);
        setError(null);
      })
      .catch((caught) => mine === turn.current && setError(caught instanceof ApiError ? caught.message : "تعذّر الاتصال — نحاول من جديد"));
  }, []);

  const on = read !== null;
  useEffect(() => {
    turn.current += 1;
    setData(null);
    setError(null);
    if (!on) return undefined;
    refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, ms);
    const back = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [on, ms, key, refresh]);

  return { data, error, refresh };
}
