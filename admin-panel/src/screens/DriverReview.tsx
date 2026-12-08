/** **«مراجعة الكباتن»** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٧) — قائمةُ من ينتظر المراجعة، **وصفحةٌ كاملةٌ لكلِّ كابتن** بالتالي والسابق.
 *
 *  **والصفحةُ هي الدرجُ نفسُه** (`DriverDrawer` بـ`page`) — وثائقُه بعارضها وبتّتُها، ومركبتُه، والاعتمادُ الدائمُ والمؤقّت (البند ٥)، ورفعُ
 *  الوثائق عنه (البند ٩) — **فلا نسختان تفترقان أوّلَ تعديل** (الشكلُ الثامن). والقرارُ يحرسه الخادمُ كما في الدرج. */
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { listDrivers } from "@/api/endpoints";
import type { AdminDriverRow } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { useSession } from "@/lib/session";
import { digits } from "@/lib/utils";
import { DriverDrawer } from "@/screens/Drivers";

function useQueue() {
  const { country } = useCountry();
  const [queue, setQueue] = useState<AdminDriverRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setQueue(await listDrivers({ status: "pending", country_code: country, limit: 200 }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة القائمة");
    }
  }, [country]);
  useEffect(() => {
    void load();
  }, [load]);
  return { queue, error, load };
}

/** `/drivers/:id/review` — صفحةُ كابتنٍ واحد */
export function DriverReviewScreen() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useSession();
  const { queue, load: reloadQueue } = useQueue();
  const [row, setRow] = useState<AdminDriverRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const found = await listDrivers({ driver_id: id, limit: 1 });
      if (found.length === 0) setError("الكابتن غير موجود");
      setRow(found[0] ?? null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الكابتن");
    }
  }, [id]);

  useEffect(() => {
    setRow(null);
    void load();
  }, [load]);

  const at = (queue ?? []).findIndex((r) => r.driver_id === id);
  const others = (queue ?? []).filter((r) => r.driver_id !== id);
  const next = at >= 0 ? queue?.[at + 1] ?? null : others[0] ?? null;
  const previous = at > 0 ? queue?.[at - 1] ?? null : null;
  // **«⋮» في صفحة «الكباتن» تقصد قسماً** (`#documents` · `#gift` · `#days`) — يُمرَّر إليه حين يُرسم
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash || row === null) return;
    const timer = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }), 300);
    return () => window.clearTimeout(timer);
  }, [hash, row]);
  const changed = (message: string) => {
    setDone(message);
    void load();
    void reloadQueue();
  };

  return (
    <Shell title="مراجعة الكابتن" subtitle="الوثائقُ والمركبةُ والقرار في صفحةٍ واحدة">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="mb-12 flex flex-wrap items-center gap-8">
        <Button variant="secondary" onClick={() => navigate("/drivers?tab=review")}>
          قائمة المراجعة{queue ? ` (${digits(String(queue.length))})` : ""}
        </Button>
        <Button variant="secondary" disabled={!previous} onClick={() => previous && navigate(`/drivers/${previous.driver_id}/review`)}>
          السابق
        </Button>
        <Button disabled={!next} onClick={() => next && navigate(`/drivers/${next.driver_id}/review`)}>
          التالي{next ? `: ${next.name}` : ""}
        </Button>
      </div>
      {row === null ? (
        error ? null : <Spinner />
      ) : (
        <DriverDrawer
          key={row.driver_id}
          page
          row={row}
          canDecide={isAdmin}
          onClose={() => navigate("/drivers?tab=review")}
          onChanged={changed}
          onDone={changed}
        />
      )}
    </Shell>
  );
}
