/** **«نطاق الكباتن»** — أوّلُ ما في الرئيسيّة (أمرُ المالك ٢٠٢٦-١٢-٣٠، أوّلاً: «ظاهرة دون تمرير على الحاسوب والهاتف»).
 *
 * سطرٌ لكلِّ دولة: الدوائرُ الثلاثُ التي يبحث فيها التوزيع، والمتّصلون الآن، وطلباتُ اليوم بلا كابتن — **و«عدّل» يفتح الأرقامَ الأربعةَ في مكانها**.
 * التعديلُ يسري على الطلب التالي بلا نشر. **والحدودُ والترتيبُ والصلاحيّةُ في الخادم** (`captain_range`)؛ وما هنا يمنع إرسالَ ما سيُردّ.
 *
 * **وعنوانُها ليس `h2` بقصد**: `Topics` يجعل كلَّ قسمٍ بعنوانه لساناً يُخفى — وهذه تبقى فوق الألسنة في أوّلها.
 */
import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";

import { ApiError } from "@/api/client";
import { listCaptainRanges, updateCaptainRange } from "@/api/endpoints";
import type { CaptainRange, CaptainRangeUpdate } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { moment } from "@/lib/format";
import { useHolds } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

/** مرآةُ `AdminPermission.MARKETS_MANAGE` — للمالك ومن يأذن له بالاسم */
const RANGE_MANAGE = "markets.manage";
const MIN_KM = 1;
const MAX_KM = 50;
const REFRESH_MS = 60_000;

const NAME: Record<string, string> = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" };
const FIELDS: { key: keyof CaptainRangeUpdate; label: string }[] = [
  { key: "search_radius_km", label: "البداية" },
  { key: "expanded_radius_km", label: "التوسعة الأولى" },
  { key: "max_radius_km", label: "الأقصى" },
  { key: "offline_radius_km", label: "غير المتصلين" },
];

const n = (value: number) => digits(String(value));

/** سببُ الرفض قبل الإرسال — و`null` لما يُقبل */
export function rangeProblem(draft: CaptainRangeUpdate): string | null {
  if (FIELDS.some(({ key }) => !Number.isInteger(draft[key]) || draft[key] < MIN_KM || draft[key] > MAX_KM)) return `كلُّ رقمٍ من ${n(MIN_KM)} إلى ${n(MAX_KM)} كم`;
  if (draft.search_radius_km > draft.expanded_radius_km || draft.expanded_radius_km > draft.max_radius_km) return "البداية ثم التوسعة ثم الأقصى: من الأصغر إلى الأكبر";
  return null;
}

function Editor({ row, onSaved, onClose }: { row: CaptainRange; onSaved: (next: CaptainRange) => void; onClose: () => void }) {
  const id = useId();
  const [draft, setDraft] = useState(() => Object.fromEntries(FIELDS.map(({ key }) => [key, String(row[key])])) as Record<keyof CaptainRangeUpdate, string>);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const values = Object.fromEntries(FIELDS.map(({ key }) => [key, Number(draft[key])])) as unknown as CaptainRangeUpdate;
    const problem = rangeProblem(values);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      onSaved(await updateCaptainRange(row.country_code, values));
      onClose();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "تعذّر الحفظ — أعد المحاولة");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ad-range-form" onSubmit={(event) => void save(event)}>
      {FIELDS.map(({ key, label }) => (
        <label key={key} className="ad-range-field" htmlFor={`${id}-${key}`}>
          <span>{label}</span>
          <input
            id={`${id}-${key}`}
            type="number"
            inputMode="numeric"
            min={MIN_KM}
            max={MAX_KM}
            step={1}
            className="ad-srv-input"
            value={draft[key]}
            onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
            disabled={busy}
          />
        </label>
      ))}
      <div className="ad-range-actions">
        <Button size="sm" type="submit" disabled={busy}>
          حفظ
        </Button>
        <Button size="sm" type="button" variant="secondary" onClick={onClose} disabled={busy}>
          إلغاء
        </Button>
      </div>
      <ErrorNote message={error} />
      {row.last_change ? (
        <p className="ad-range-last">
          آخرُ تعديل: {row.last_change.by ?? "—"} · {moment(row.last_change.at)} ·{" "}
          {FIELDS.filter(({ key }) => row.last_change?.changes[key])
            .map(({ key, label }) => `${label} كان ${n(row.last_change?.changes[key].before ?? 0)}`)
            .join("، ")}
        </p>
      ) : null}
    </form>
  );
}

export function CaptainRangeCard() {
  const may = useHolds(RANGE_MANAGE) === true;
  const [rows, setRows] = useState<CaptainRange[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      listCaptainRanges()
        .then((value) => alive && setRows(value))
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  if (rows === null) return null;
  return (
    <div className="ad-home-box ad-range" data-testid="home-captain-range">
      <p className="ad-home-box-title" role="heading" aria-level={2}>
        <Icon name="route" /> نطاق الكباتن
      </p>
      <ul className="ad-range-list">
        {rows.map((row) => (
          <li key={row.country_code}>
            <div className="ad-range-row">
              <b className="ad-range-name">{NAME[row.country_code] ?? row.country_code}</b>
              <span className="ad-range-km">
                {n(row.search_radius_km)} ثم {n(row.expanded_radius_km)} ثم {n(row.max_radius_km)} كم
              </span>
              <span className="ad-range-stat">
                <b>{n(row.online_captains)}</b> متصل
              </span>
              {may && open !== row.country_code ? (
                <Button size="sm" variant="secondary" onClick={() => setOpen(row.country_code)} aria-label={`عدّل نطاق ${NAME[row.country_code] ?? row.country_code}`}>
                  عدّل
                </Button>
              ) : null}
            </div>
            {/* **أثرُ النطاق بجانبه** (أمرُ المالك ٣١/١٢): كم طلبَ، وكم وجد، وكم بقي، وكم كان أقربُ كابتنٍ خارجَه */}
            <p className="ad-range-today" data-testid={`range-today-${row.country_code}`}>
              طلبات اليوم <b>{n(row.requests_today)}</b> · وجدت كابتناً <b>{n(row.found_today)}</b> ·{" "}
              <span className={row.without_today > 0 ? "bad" : ""}>
                بقيت بلا كابتن <b>{n(row.without_today)}</b>
              </span>
              {row.outside_nearest_km !== null ? (
                <>
                  <br />
                  أقرب كابتن متصل كان خارج النطاق: <b>{n(row.outside_nearest_km)} كم</b> (وُجد مثله في {n(row.outside_today)} من الطلبات التي انتهى بحثها)
                </>
              ) : null}
            </p>
            {open === row.country_code ? (
              <Editor
                row={row}
                onClose={() => setOpen(null)}
                onSaved={(next) => setRows((prev) => (prev ?? []).map((item) => (item.country_code === next.country_code ? next : item)))}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
