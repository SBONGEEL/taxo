/** **«الدعوات» — الكباتنُ يدعون الركّاب** (أمرُ المالك ٢٠٢٦-١٢-٢٢ البندان ٢ و٣، لوحةُ Claude Design `7yu6tAsj1W5fLAuNkpsQrY` «AdminInvites»).
 *
 * لكلِّ كابتن: فتحوا الرابط · سجّلوا · كمّلوا أوّلَ مشوارٍ مدفوع · النقاطُ التي أخذها — **مرتَّبين والمجموعُ من القاعدة** (§١٤)،
 * **وبلا حسابات التجربة** إلا حين يُطلب للتحقّق. **وملصقاتُ كلِّ الكباتن المعتمدين PDF دفعةً واحدة**، أو ملصقُ كابتنٍ واحد من صفّه.
 *
 * **قراءةٌ وحدَها**: النقاطُ يكتبها كنسُ النقاط بقيمته وسقفه وحماياته كما هي — لا زرَّ هنا يمنح نقطة.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import { captainStickersPdf, getRiderInvitesBoard } from "@/api/endpoints";
import type { CaptainInvitesBoard } from "@/api/types";
import { Spinner } from "@/components/ui/Feedback";
import { HelpBox } from "@/components/ui/Help";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const n = (value: number) => digits(value.toLocaleString("en-US"));

export function CaptainInvites({ onError }: { onError: (message: string) => void }) {
  const { country } = useCountry();
  const [period, setPeriod] = useState<"month" | "all">("month");
  const [cityId, setCityId] = useState<string>("");
  const [includeTest, setIncludeTest] = useState(false);
  const [board, setBoard] = useState<CaptainInvitesBoard | null>(null);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBoard(null);
    try {
      setBoard(await getRiderInvitesBoard(country, { cityId: cityId || null, period, includeTest }));
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : "تعذّر قراءة الدعوات");
    }
  }, [country, cityId, period, includeTest, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  // **المدنُ من صفوف الدعوات نفسِها** (كلُّ الفترة) — مدينةٌ بلا دعوةٍ لا يُرشَّح بها شيء
  useEffect(() => {
    setCityId("");
    getRiderInvitesBoard(country, { period: "all" })
      .then((all) => {
        const seen = new Map<string, string>();
        for (const row of all.rows) if (row.city_id && row.city) seen.set(row.city_id, row.city);
        setCities([...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "ar")));
      })
      .catch(() => setCities([]));
  }, [country]);

  async function stickers(driverId?: string) {
    const key = driverId ?? "all";
    setBusy(key);
    try {
      const blob = await captainStickersPdf(country, { cityId: cityId || null, driverId: driverId ?? null });
      saveBlob(blob, driverId ? `taxo-sticker-${driverId.slice(0, 8)}.pdf` : `taxo-stickers-${country}.pdf`);
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : "تعذّر تنزيل الملصقات");
    } finally {
      setBusy(null);
    }
  }

  const tiles = useMemo(
    () =>
      board
        ? [
            { label: "فتحوا الرابط", value: board.totals.opens },
            { label: "سجّلوا", value: board.totals.registered },
            { label: "كمّلوا أوّل مشوار", value: board.totals.first_ride },
            { label: "النقاط", value: board.totals.points },
          ]
        : [],
    [board],
  );

  const chip = (on: boolean) =>
    on
      ? "shrink-0 rounded-full border border-accent bg-accent px-12 py-6 text-11.5 font-semibold text-accent-ink"
      : "shrink-0 rounded-full border border-line bg-surface-2 px-12 py-6 text-11.5 font-semibold text-muted";

  return (
    <section className="rounded-16 border border-line bg-surface p-18">
      <div className="ad-topic-head">
        <div className="ad-topic-text">
          <h2 className="text-14 font-bold text-ink">الدعوات — الكباتن يدعون الركّاب</h2>
          <HelpBox>
            لكلِّ كابتنٍ رابطٌ وQR في تطبيقه وملصقٌ لسيارته. <b className="text-ink">«فتحوا الرابط»</b> فتحاتُ رابطه،{" "}
            <b className="text-ink">«سجّلوا»</b> ركّابٌ سجّلوا بكوده، <b className="text-ink">«كمّلوا أوّل مشوار»</b> أوّلُ مشوارٍ مكتملٍ مدفوع،
            و<b className="text-ink">«النقاط»</b> ما وصله فعلاً بشروط نقاط الدعوة (جهازٌ غيرُ جهازه، والسقفُ الشهريّ) — فقد يكمّل مدعوٌّ بلا نقاط.
          </HelpBox>
        </div>
        <div className="ad-topic-tools">
          <select
            className="rounded-12 border border-line bg-surface-2 px-10 py-6 text-12"
            value={cityId}
            onChange={(event) => setCityId(event.target.value)}
            aria-label="المدينة"
          >
            <option value="">كلّ المدن</option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
          <button type="button" className={chip(period === "month")} onClick={() => setPeriod("month")}>
            هذا الشهر
          </button>
          <button type="button" className={chip(period === "all")} onClick={() => setPeriod("all")}>
            كلّ الفترة
          </button>
          <button type="button" className={chip(includeTest)} onClick={() => setIncludeTest((value) => !value)}>
            مع حسابات التجربة
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void stickers()}
            className="shrink-0 rounded-12 bg-accent px-14 py-8 text-12 font-bold text-accent-ink disabled:opacity-60"
          >
            {busy === "all" ? "…" : "نزّل ملصقات كلّ الكباتن (PDF)"}
          </button>
        </div>
      </div>

      {board === null ? (
        <Spinner />
      ) : (
        <>
          <div className="mt-14 grid grid-cols-2 gap-10 md:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-12 border border-line bg-surface-2 p-12">
                <p className="text-11 text-muted">{tile.label}</p>
                <p className="mt-4 text-end text-20 font-bold text-ink" dir="ltr">
                  {n(tile.value)}
                </p>
              </div>
            ))}
          </div>
          {board.rows.length === 0 ? (
            <p className="mt-14 text-12.5 leading-note text-muted">
              {period === "month" ? "لم يدعُ أحدٌ راكباً هذا الشهر بعد." : "لم يدعُ أحدٌ راكباً بعد."}
            </p>
          ) : (
            <div className="mt-14 overflow-x-auto">
              <table className="w-full min-w-[52rem] text-12.5">
                <thead>
                  <tr className="text-11 text-muted">
                    <th className="p-8 text-start font-semibold">الترتيب</th>
                    <th className="p-8 text-start font-semibold">الكابتن</th>
                    <th className="p-8 text-start font-semibold">الكود</th>
                    <th className="p-8 text-start font-semibold">فتحوا الرابط</th>
                    <th className="p-8 text-start font-semibold">سجّلوا</th>
                    <th className="p-8 text-start font-semibold">كمّلوا أوّل مشوار</th>
                    <th className="p-8 text-start font-semibold">النقاط</th>
                    <th className="p-8 text-start font-semibold">الملصق</th>
                  </tr>
                </thead>
                <tbody>
                  {board.rows.map((row) => (
                    <tr key={row.driver_id} className="border-t border-line">
                      {/* **`text-end` مع `ltr`** = اليمين: الرقمُ تحت عنوانه (قِيس بعد الرفع ٩٣ — كان يذهب إلى طرف العمود الآخر) */}
                      <td className="p-8 text-end font-bold text-ink" dir="ltr">
                        {n(row.rank)}
                      </td>
                      <td className="p-8">
                        <span className="block font-medium text-ink">{row.name || "—"}</span>
                        {row.city ? <span className="block text-11 text-muted">{row.city}</span> : null}
                      </td>
                      <td className="p-8 text-end font-bold text-ink" dir="ltr">
                        {row.code ?? "—"}
                      </td>
                      <td className="p-8 text-end" dir="ltr">{n(row.opens)}</td>
                      <td className="p-8 text-end" dir="ltr">{n(row.registered)}</td>
                      <td className="p-8 text-end font-semibold text-ink" dir="ltr">{n(row.first_ride)}</td>
                      <td className="p-8 text-end" dir="ltr">{n(row.points)}</td>
                      <td className="p-8">
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void stickers(row.driver_id)}
                          className="rounded-10 border border-line bg-surface-2 px-10 py-4 text-11.5 font-semibold text-ink disabled:opacity-60"
                        >
                          {busy === row.driver_id ? "…" : "PDF"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
