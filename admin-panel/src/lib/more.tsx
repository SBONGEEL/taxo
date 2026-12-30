/** **القائمةُ كاملةً بالتمرير** (أمرُ المالك ٣٠/١٢، رابعاً) — ما بعد الصفحة الأولى يُحمَّل حين يبلغ القارئُ آخرَها، والعددُ الحقيقيُّ من الخادم.
 *
 * الشاشةُ تضع صفحتَها الأولى كما كانت؛ وهذا يعرف منها ما بعدها (`pageOf`). وتجديدٌ صامتٌ للصفحة الأولى (سجلُّ الرحلات كلَّ خمس ثوانٍ) لا
 * يُسقط ما حُمّل بعدها، وتبديلُ المرشِّح يبدأ من جديد. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { pageOf } from "@/api/client";
import { digits } from "@/lib/utils";

export interface More<T> {
  rows: T[] | null;
  /** `null`: قائمةٌ غيرُ مرقَّمة، أو خادمٌ أقدمُ لا يعدّ */
  total: number | null;
  more: boolean;
  busy: boolean;
  failed: boolean;
  next: () => void;
}

export function useMore<T>(rows: T[] | null, keyOf: (row: T) => string, onExtra?: (rows: T[]) => void): More<T> {
  const page = rows === null ? null : pageOf(rows);
  const [extra, setExtra] = useState<{ key: string; rows: T[]; done: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const live = useRef<string | null>(null);
  live.current = page?.key ?? null;
  const keyRef = useRef(keyOf);
  keyRef.current = keyOf;
  const extraRef = useRef(onExtra);
  extraRef.current = onExtra;

  useEffect(() => {
    if (rows === null) setExtra(null);
  }, [rows]);

  const mine = page !== null && extra?.key === page.key ? extra : null;
  const all = useMemo(() => {
    if (rows === null || mine === null || mine.rows.length === 0) return rows;
    const seen = new Set(rows.map((row) => keyRef.current(row)));
    return [
      ...rows,
      ...mine.rows.filter((row) => {
        const key = keyRef.current(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    ];
  }, [rows, mine]);

  const loaded = (rows?.length ?? 0) + (mine?.rows.length ?? 0);
  const more =
    page !== null && all !== null && !mine?.done && (page.total === null ? (rows?.length ?? 0) >= page.size : all.length < page.total);

  const next = useCallback(() => {
    if (!page || !more || running.current) return;
    running.current = true;
    setBusy(true);
    setFailed(false);
    page
      .load(loaded)
      .then((chunk) => {
        if (live.current !== page.key) return;
        setExtra((current) => ({
          key: page.key,
          rows: [...(current?.key === page.key ? current.rows : []), ...chunk],
          done: chunk.length < page.size,
        }));
        extraRef.current?.(chunk);
      })
      .catch(() => setFailed(true))
      .finally(() => {
        running.current = false;
        setBusy(false);
      });
  }, [page, more, loaded]);

  return { rows: all, total: page?.total ?? null, more, busy, failed, next };
}

/** «العدد: ٧٣٤» فوق القائمة — وكم حُمّل منه حتى الآن */
export function TotalLine({ list, className = "ad-total" }: { list: More<unknown>; className?: string }) {
  if (list.total === null || list.rows === null) return null;
  return (
    <p className={className} data-testid="list-total">
      العدد: <b>{digits(String(list.total))}</b>
      {list.more ? <span> · حُمّل منها {digits(String(list.rows.length))}، والباقي بالتمرير</span> : null}
    </p>
  );
}

/** آخرُ القائمة — يُحمَّل ما بعده حين يُرى، وزرٌّ لمن انقطع اتصالُه */
export function MoreRows({ list }: { list: More<unknown> }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { more, busy, failed, next } = list;
  useEffect(() => {
    const node = ref.current;
    if (!node || !more || failed) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && next(), { rootMargin: "400px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, failed, next]);
  if (!more) return null;
  return (
    <div ref={ref} className="ad-more-rows">
      <button type="button" className="ad-open" disabled={busy} onClick={next}>
        {busy ? "نحمّل الباقي…" : failed ? "تعذّر التحميل — أعد المحاولة" : "اعرض الباقي"}
      </button>
    </div>
  );
}
