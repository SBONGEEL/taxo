/**
 * **«أرسل هديّة» — إهداءُ التأثيرات والسيارات** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً») — في اللوحة وتطبيق المشرف.
 *
 * - **لكابتنٍ واحدٍ أو مجموعة**: كلُّ المؤسِّسين، دولة، مدينة، أفضلُ الكباتن (الأكثرُ رحلاتٍ في ٣٠ يوماً) — **والمجموعاتُ تستثني
 *   حساباتِ التجربة وغيرَ المعتمدين في الخلفية** (`services/cosmetic_gifts.resolve`)، فلا يُرسل هنا شيءٌ لم يُعدّ.
 * - **المدّة**: دائمةٌ أو أسبوعٌ أو شهر — وتنتهي تلقائيّاً (`tasks/cosmetic_gifts.sweep_expired`) وتعود السيارةُ إلى ما كانت عليه.
 * - **رسالةٌ اختياريّة** حتى ١٦٠ حرفاً، تظهر على «بطاقة الهديّة» عند فتح التطبيق.
 * - **بصلاحيّةٍ مستقلّة** `cosmetic_gifts.grant` (حسّاسةٌ، بالاسم)، **وكلُّ هديّةٍ قيدٌ في التدقيق**. **ولا مالَ ولا رصيدَ يُمسّ**.
 *
 * والعددُ يُعرض قبل الضغط (`/preview`) — **فلا يُرسل أحدٌ هديّةً إلى ألف كابتنٍ وهو يحسبها لواحد**.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { createCosmeticGift, listAdminCities, listCosmeticGifts, previewCosmeticGift } from "@/api/endpoints";
import type {
  AdminCity,
  AdminSkin,
  CosmeticGift,
  CosmeticGiftAudience,
  CosmeticGiftAudienceKind,
  CosmeticGiftPreview,
  CountryCode,
} from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { Field, Select } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import { useCountries } from "@/lib/countries";
import { moment } from "@/lib/format";
import { useFormError } from "@/lib/form-errors";
import { digits } from "@/lib/utils";

const AUDIENCES: { key: CosmeticGiftAudienceKind; label: string }[] = [
  { key: "driver", label: "كبتن واحد" },
  { key: "founders", label: "كلُّ المؤسِّسين" },
  { key: "country", label: "دولة" },
  { key: "city", label: "مدينة" },
  { key: "top", label: "أفضل الكباتن" },
];
const AUDIENCE_LABEL = Object.fromEntries(AUDIENCES.map((a) => [a.key, a.label])) as Record<CosmeticGiftAudienceKind, string>;

type DurationKey = "forever" | "week" | "month";
const DURATIONS: { key: DurationKey; label: string; days: number | null }[] = [
  { key: "forever", label: "دائمة", days: null },
  { key: "week", label: "أسبوع", days: 7 },
  { key: "month", label: "شهر", days: 30 },
];

const MESSAGE_MAX = 160;

function durationLabel(days: number | null): string {
  if (days === null) return "دائمة";
  if (days === 7) return "أسبوع";
  if (days === 30) return "شهر";
  return `${digits(days)} يوماً`;
}

export function CosmeticGiftsCard({ skins }: { skins: AdminSkin[] }) {
  const { rows: markets } = useCountries();
  const form = useFormError();
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // **ما يُهدى**: كلُّ مركبةٍ وتأثيرٍ نشطٍ — والمتقاعدُ من المتجر لا يُهدى (أُخفيت مجموعتُه بأمر المالك)
  const giftable = useMemo(
    () => skins.filter((row) => row.is_active && !row.retired_from_store).sort((a, b) => (a.kind ?? "car").localeCompare(b.kind ?? "car") || a.name.localeCompare(b.name, "ar")),
    [skins],
  );
  const [skinId, setSkinId] = useState("");
  const [audience, setAudience] = useState<CosmeticGiftAudienceKind>("driver");
  const [country, setCountry] = useState<CountryCode>("JO");
  const [phone, setPhone] = useState("");
  const [cityId, setCityId] = useState("");
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [topN, setTopN] = useState("50");
  const [foundersAll, setFoundersAll] = useState(true);
  const [message, setMessage] = useState("");
  const [duration, setDuration] = useState<DurationKey>("forever");
  const [preview, setPreview] = useState<CosmeticGiftPreview | null>(null);
  const [history, setHistory] = useState<CosmeticGift[] | null>(null);

  const loadHistory = useCallback(async () => {
    setHistory((await listCosmeticGifts()).items);
  }, []);

  useEffect(() => {
    loadHistory().catch((caught) => form.capture(caught, "تعذّر قراءة سجلّ الهدايا"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadHistory]);

  useEffect(() => {
    if (audience !== "city") return;
    listAdminCities(country)
      .then((rows) => setCities(rows.filter((row) => row.active)))
      .catch(() => setCities([]));
  }, [audience, country]);

  const target: CosmeticGiftAudience = useMemo(() => {
    switch (audience) {
      case "driver":
        return { audience, phone: phone.trim(), country_code: country };
      case "founders":
        // **«كلُّ المؤسِّسين»** (نصُّ الأمر): بلا دولةٍ = مؤسِّسو الدول كلِّها
        return { audience, country_code: foundersAll ? null : country };
      case "country":
        return { audience, country_code: country };
      case "city":
        return { audience, country_code: country, city_id: cityId || null };
      case "top":
        return { audience, country_code: country, top_n: Number(topN) || null };
    }
  }, [audience, phone, country, cityId, topN, foundersAll]);

  const targetReady =
    (audience === "driver" && phone.trim().length >= 6) ||
    audience === "founders" ||
    audience === "country" ||
    (audience === "city" && cityId !== "") ||
    (audience === "top" && Number(topN) >= 1 && Number(topN) <= 500);

  // **العددُ يتبع الاختيار** — يُسأل عنه بعد توقّف الكتابة لا مع كلِّ حرف
  useEffect(() => {
    setPreview(null);
    if (!targetReady) return;
    const timer = window.setTimeout(() => {
      previewCosmeticGift(target, skinId || undefined)
        .then(setPreview)
        .catch(() => setPreview(null));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [target, targetReady, skinId]);

  const chosen = giftable.find((row) => row.id === skinId) ?? null;
  const ready = Boolean(chosen) && targetReady && preview !== null && preview.count > 0 && message.length <= MESSAGE_MAX;

  async function send() {
    if (!chosen) return;
    setBusy(true);
    setDone(null);
    form.clear();
    try {
      const gift = await createCosmeticGift({
        ...target,
        skin_id: chosen.id,
        message: message.trim() || null,
        duration_days: DURATIONS.find((d) => d.key === duration)?.days ?? null,
      });
      setDone(`أُرسلت «${gift.skin_name}» إلى ${digits(gift.recipients_count)} — تظهر لهم بطاقةُ الهديّة عند فتح التطبيق`);
      setMessage("");
      setPhone("");
      await loadHistory();
    } catch (caught) {
      form.capture(caught, "تعذّر إرسال الهديّة");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-18 rounded-16 border border-line bg-surface p-16" data-testid="cosmetic-gifts">
      <div className="mb-12 flex flex-wrap items-center justify-between gap-8">
        <h2 className="text-17 font-bold text-ink">أرسل هديّة — تأثيرٌ أو سيارة</h2>
        <span className="rounded-full bg-sunken px-10 py-2 text-11.5 text-muted">بلا مالٍ ولا رصيد · كلُّ هديّةٍ في سجلّ التدقيق</span>
      </div>
      <ErrorNote message={form.message} />
      <SuccessNote message={done} />

      <div className="grid gap-12 md:grid-cols-2">
        <Select name="gift_skin" label="ما الذي يُهدى" value={skinId} onChange={(e) => setSkinId(e.target.value)}>
          <option value="">— اختر —</option>
          {giftable.map((row) => (
            <option key={row.id} value={row.id}>
              {row.kind === "effect" ? "تأثير" : "سيارة"} · {row.name}
              {row.gift_only ? " (للهدايا وحدَها)" : ""}
              {row.founder_edition ? " (للمؤسِّسين)" : ""}
            </option>
          ))}
        </Select>
        <Select name="gift_country" label="الدولة" value={country} onChange={(e) => setCountry(e.target.value as CountryCode)}>
          {(markets ?? []).map((row) => (
            <option key={row.country_code} value={row.country_code}>
              {row.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-12">
        <Segmented label="إلى من" value={audience} options={AUDIENCES} onPick={setAudience} />
      </div>

      <div className="mt-12 grid gap-12 md:grid-cols-2">
        {audience === "founders" ? (
          <Segmented
            label="أيُّ المؤسِّسين"
            value={foundersAll ? "all" : "country"}
            options={[
              { key: "all", label: "كلُّ الدول" },
              { key: "country", label: "الدولةُ المختارة وحدَها" },
            ]}
            onPick={(key) => setFoundersAll(key === "all")}
          />
        ) : null}
        {audience === "driver" ? (
          <Field name="gift_phone" label="رقم هاتف الكبتن" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^0-9+]/g, ""))} />
        ) : null}
        {audience === "city" ? (
          <Select name="gift_city" label="المدينة" value={cityId} onChange={(e) => setCityId(e.target.value)}>
            <option value="">— اختر —</option>
            {cities.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name_ar}
              </option>
            ))}
          </Select>
        ) : null}
        {audience === "top" ? (
          <Field name="gift_top" label={`كم كابتناً (الأكثرُ رحلاتٍ في ${digits(30)} يوماً، حتى ${digits(500)})`} dir="ltr" inputMode="numeric" value={topN} onChange={(e) => setTopN(e.target.value.replace(/\D/g, ""))} />
        ) : null}
        <Field
          name="gift_message"
          label={`رسالة مع الهديّة (اختياريّة · ${digits(message.length)}/${digits(MESSAGE_MAX)})`}
          value={message}
          maxLength={MESSAGE_MAX}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>

      <div className="mt-12">
        <Segmented label="المدّة" value={duration} options={DURATIONS.map(({ key, label }) => ({ key, label }))} onPick={setDuration} />
      </div>

      <div className="mt-12 rounded-12 bg-sunken p-12 text-13 text-ink" aria-live="polite">
        {!targetReady
          ? "اختر لمن تُرسل الهديّة."
          : preview === null
            ? "يُحسب العدد…"
            : preview.count === 0
              ? "لا أحدَ يطابق هذا الاختيار."
              : audience === "driver"
                ? `ستصل إلى ${preview.name ?? "الكبتن"}${preview.already_owned ? " — ويملكها دائمةً، فلن يتغيّر شيء" : ""}.`
                : `ستصل إلى ${digits(preview.count)} كبتناً — حساباتُ التجربة مستثناة${preview.already_owned ? `، و${digits(preview.already_owned)} منهم يملكونها دائمةً` : ""}.`}
      </div>

      <div className="mt-12">
        <Button loading={busy} disabled={!ready} onClick={send}>
          أرسل الهديّة
        </Button>
      </div>

      <h3 className="mb-8 mt-18 text-14 font-bold text-ink">سجلّ الهدايا</h3>
      {history === null ? null : history.length === 0 ? (
        <p className="text-13 text-muted">لم تُرسل هديّةٌ بعد.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-13">
            <thead>
              <tr className="text-start text-muted">
                <th className="p-8 text-start font-semibold">الوقت</th>
                <th className="p-8 text-start font-semibold">الهديّة</th>
                <th className="p-8 text-start font-semibold">إلى</th>
                <th className="p-8 text-start font-semibold">المستلمون</th>
                <th className="p-8 text-start font-semibold">المدّة</th>
                <th className="p-8 text-start font-semibold">من أرسل</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="p-8">{moment(row.created_at)}</td>
                  <td className="p-8">
                    {row.skin_kind === "effect" ? "تأثير" : "سيارة"} · {row.skin_name}
                  </td>
                  <td className="p-8">
                    {AUDIENCE_LABEL[row.audience]}
                    {row.country_code ? ` · ${row.country_code}` : ""}
                    {row.top_n ? ` · ${digits(row.top_n)}` : ""}
                  </td>
                  <td className="p-8">
                    {digits(row.claimed_count)} من {digits(row.recipients_count)} استلموا
                  </td>
                  <td className="p-8">{durationLabel(row.duration_days)}</td>
                  <td className="p-8">{row.granted_by_name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
