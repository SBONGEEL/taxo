/** **«إرسال إشعار» من الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/٣ — SPEC §١٤٣).
 *
 * بطاقةٌ صغيرةٌ تفتح نموذجاً قصيراً: **الجمهورُ في خياراتٍ قليلة** (الكباتن · الركّاب · الكلّ) والدولةُ والمدينة، **وأربعةُ مرشِّحاتٍ جاهزة**،
 * **والعددُ الحيُّ قبل الإرسال** (عددٌ لا أسماء — `POST /admin/campaigns/audience-count`)، والعنوانُ والنصُّ **بمعاينةٍ كما تظهر على الهاتف**،
 * ورابطُ شاشةٍ اختياريّ، والآن أو بموعد — **ثم خطوةُ تأكيد**. وما هو أعقدُ في «الحملات» بالرابط تحت.
 *
 * **والقواعدُ قواعدُ صفحة الحملات**: البابُ نفسُه (`POST /admin/campaigns`، التسويقُ أو المالك)، والتدقيقُ نفسُه، وسقفُ الأسبوع والساعاتُ الهادئة
 * عند الإرسال كما هي. **والرسمُ للهاتف أوّلاً**: الحوارُ ورقةٌ بعرضه، والحقولُ عمودٌ واحد.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import { audienceCount, createCampaign, listAdminCities } from "@/api/endpoints";
import type { AdminCity, CampaignAudience, CountryCode } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { Field, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useCountries } from "@/lib/countries";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

type Who = "captains" | "riders" | "all";

const WHO: { key: Who; label: string; audience: CampaignAudience }[] = [
  { key: "captains", label: "الكباتن", audience: "all_drivers" },
  { key: "riders", label: "الركّاب", audience: "all_riders" },
  { key: "all", label: "الكلّ", audience: "by_country" },
];

const PRESETS = [
  { key: "missing_documents", label: "وثائقُ ناقصة", captainsOnly: true },
  { key: "waiting_review", label: "بانتظار المراجعة", captainsOnly: true },
  { key: "approved", label: "معتمدون", captainsOnly: true },
  { key: "inactive_7d", label: `غائبون ${digits("7")} أيّام`, captainsOnly: false },
] as const;
type QuickPreset = (typeof PRESETS)[number]["key"];

/** **الشاشاتُ التي تفتحها النقرة** — مرآةُ `campaigns.LINKS` في الخلفية (والخادمُ يرفض ما ليس فيها) */
const LINKS: { to: string; label: string; apps: Who[] }[] = [
  { to: "/wallet", label: "المحفظة", apps: ["captains", "riders"] },
  { to: "/account/referrals", label: "ادعُ صديقاً", apps: ["captains", "riders"] },
  { to: "/offers", label: "العروض", apps: ["riders"] },
  { to: "/loyalty", label: "النقاط", apps: ["riders"] },
  { to: "/subscription", label: "الاشتراك", apps: ["captains"] },
  { to: "/register/documents", label: "الوثائق", apps: ["captains"] },
  { to: "/account/vehicle", label: "المركبة", apps: ["captains"] },
];

const WHO_TEXT: Record<Who, string> = { captains: "كابتن", riders: "راكب", all: "مستخدم" };

export function QuickNotifyCard() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  return (
    <section className="ad-home-box ad-qn-card" aria-labelledby="home-notify" data-testid="home-notify">
      <div className="ad-qn-head">
        <span className="ad-qn-icon" aria-hidden>
          <Icon name="campaign" />
        </span>
        <div className="ad-qn-copy">
          <h2 id="home-notify" className="ad-home-box-title">
            إرسال إشعار
          </h2>
          <p className="ad-qn-hint">للكباتن أو الركّاب أو الكلّ — بعددٍ حيٍّ قبل الإرسال.</p>
        </div>
        <Button size="sm" onClick={() => (setDone(null), setOpen(true))}>
          إرسال إشعار
        </Button>
      </div>
      {done ? <p className="ad-qn-done">{done}</p> : null}
      {open ? (
        <QuickNotifyForm
          onClose={() => setOpen(false)}
          onSent={(message) => {
            setOpen(false);
            setDone(message);
          }}
        />
      ) : null}
    </section>
  );
}

function QuickNotifyForm({ onClose, onSent }: { onClose: () => void; onSent: (message: string) => void }) {
  const { country: headerCountry } = useCountry();
  const { rows: countries } = useCountries();
  const [who, setWho] = useState<Who>("captains");
  const [country, setCountry] = useState<CountryCode | "">(headerCountry);
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [cityId, setCityId] = useState("");
  const [preset, setPreset] = useState<QuickPreset | "">("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audience = WHO.find((row) => row.key === who)!.audience;
  // **«الكلّ» يحتاج دولة** (الخادمُ يرفضه بلاها)؛ والكباتنُ والركّابُ يقبلون «كلَّ الدول»
  const countryCode = country || null;
  const presetOk = !preset || !PRESETS.find((row) => row.key === preset)?.captainsOnly || who !== "riders";
  const cityOk = who !== "riders";
  const filter = useMemo(
    () => ({
      preset: presetOk && preset ? preset : null,
      city_ids: cityOk && cityId ? [cityId] : [],
    }),
    [preset, presetOk, cityId, cityOk],
  );
  const links = LINKS.filter((row) => (who === "all" ? true : row.apps.includes(who)));

  useEffect(() => {
    setCityId("");
    if (!country) {
      setCities([]);
      return;
    }
    listAdminCities(country)
      .then((rows) => setCities(rows.filter((row) => row.active)))
      .catch(() => setCities([]));
  }, [country]);

  useEffect(() => {
    if (who === "all" && !country) setCountry(headerCountry);
    if (link && !links.some((row) => row.to === link)) setLink("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who]);

  // **العددُ الحيّ** — بعد سكونٍ قصيرٍ في الاختيار، ومن الخادم وحدَه
  useEffect(() => {
    let alive = true;
    setCount(null);
    const timer = window.setTimeout(() => {
      audienceCount({
        audience,
        country_code: countryCode,
        audience_filter: filter.preset || filter.city_ids.length ? filter : null,
      })
        .then((value) => alive && setCount(value.count))
        .catch((caught) => alive && setError(caught instanceof ApiError ? caught.message : "تعذّر العدّ"));
    }, 350);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [audience, countryCode, filter]);

  const scheduled = when === "later" && at ? new Date(at) : null;
  const valid =
    title.trim().length >= 2 &&
    body.trim().length >= 2 &&
    (when === "now" || (scheduled !== null && scheduled.getTime() > Date.now())) &&
    (who !== "all" || Boolean(countryCode)) &&
    count !== null &&
    count > 0;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await createCampaign({
        title: title.trim(),
        body: body.trim(),
        audience,
        country_code: countryCode,
        scheduled_at: (scheduled ?? new Date()).toISOString(),
        audience_filter: filter.preset || filter.city_ids.length ? filter : null,
        link: link || null,
      });
      onSent(
        scheduled
          ? `جُدول الإشعارُ لـ${digits(String(count ?? 0))} ${WHO_TEXT[who]} — تتابعه في «الحملات».`
          : `يُرسل الآن إلى ${digits(String(count ?? 0))} ${WHO_TEXT[who]} — النتائجُ في «الحملات».`,
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الإرسال");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const countryName = countries?.find((row) => row.country_code === countryCode)?.name;

  return (
    <Modal title={confirming ? "تأكيدُ الإرسال" : "إرسال إشعار"} onClose={onClose}>
      {confirming ? (
        <div className="ad-qn-confirm">
          <p>
            سيصل إلى <strong>{digits(String(count ?? 0))}</strong> {WHO_TEXT[who]}
            {countryName ? ` في ${countryName}` : " في كلِّ الدول"}
            {filter.preset ? ` (${PRESETS.find((row) => row.key === filter.preset)?.label})` : ""}
            {scheduled ? ` يومَ ${digits(scheduled.toLocaleString("ar-JO-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }))}` : " الآن"}.
          </p>
          <PhonePreview title={title} body={body} />
          <p className="ad-qn-note">سقفُ الإشعارات الأسبوعيّ والساعاتُ الهادئة يسريان كما في الحملات.</p>
          <ErrorNote message={error} />
          <div className="ad-modal-actions">
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
              رجوع
            </Button>
            <Button onClick={() => void send()} disabled={busy}>
              {scheduled ? "جدوِل" : "أرسل الآن"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="ad-qn-form">
          <div className="ad-qn-row" role="radiogroup" aria-label="الجمهور">
            {WHO.map((row) => (
              <button
                key={row.key}
                type="button"
                role="radio"
                aria-checked={who === row.key}
                className={who === row.key ? "ad-qn-chip on" : "ad-qn-chip"}
                onClick={() => setWho(row.key)}
              >
                {row.label}
              </button>
            ))}
          </div>
          <div className="ad-qn-grid">
            <Select label="الدولة" value={country} onChange={(event) => setCountry(event.target.value as CountryCode | "")}>
              {who !== "all" ? <option value="">كلُّ الدول</option> : null}
              {(countries ?? []).map((row) => (
                <option key={row.country_code} value={row.country_code}>
                  {row.name}
                </option>
              ))}
            </Select>
            <Select label="المدينة" value={cityId} disabled={!cityOk || cities.length === 0} onChange={(event) => setCityId(event.target.value)}>
              <option value="">{cityOk ? "كلُّ المدن" : "للكباتن وحدَهم"}</option>
              {cities.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name_ar}
                </option>
              ))}
            </Select>
          </div>
          <div className="ad-qn-row" role="radiogroup" aria-label="مرشِّحٌ جاهز">
            <button type="button" role="radio" aria-checked={!preset} className={!preset ? "ad-qn-chip on" : "ad-qn-chip"} onClick={() => setPreset("")}>
              الكلّ
            </button>
            {PRESETS.map((row) => {
              const off = row.captainsOnly && who === "riders";
              return (
                <button
                  key={row.key}
                  type="button"
                  role="radio"
                  aria-checked={preset === row.key}
                  disabled={off}
                  className={preset === row.key && !off ? "ad-qn-chip on" : "ad-qn-chip"}
                  onClick={() => setPreset(row.key)}
                >
                  {row.label}
                </button>
              );
            })}
          </div>
          <p className="ad-qn-count" aria-live="polite" data-testid="quick-notify-count">
            {count === null ? "يُعدّ…" : `سيصل إلى ${digits(String(count))} ${WHO_TEXT[who]}`}
          </p>

          <Field label="العنوان" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
          <label className="lbl" htmlFor="qn-body">
            النصّ
          </label>
          <textarea id="qn-body" rows={3} maxLength={300} className="fld" value={body} onChange={(event) => setBody(event.target.value)} />
          <PhonePreview title={title} body={body} />

          <Select label="يفتح شاشة (اختياريّ)" value={link} onChange={(event) => setLink(event.target.value)}>
            <option value="">الرئيسيّة</option>
            {links.map((row) => (
              <option key={row.to} value={row.to}>
                {row.label}
              </option>
            ))}
          </Select>

          <div className="ad-qn-row" role="radiogroup" aria-label="الموعد">
            <button type="button" role="radio" aria-checked={when === "now"} className={when === "now" ? "ad-qn-chip on" : "ad-qn-chip"} onClick={() => setWhen("now")}>
              أرسل الآن
            </button>
            <button type="button" role="radio" aria-checked={when === "later"} className={when === "later" ? "ad-qn-chip on" : "ad-qn-chip"} onClick={() => setWhen("later")}>
              جدوِل
            </button>
          </div>
          {when === "later" ? <Field label="الموعد" type="datetime-local" dir="ltr" value={at} onChange={(event) => setAt(event.target.value)} /> : null}

          <ErrorNote message={error} />
          <div className="ad-qn-foot">
            <Link to="/campaigns" className="ad-qn-adv" onClick={onClose}>
              خيارات متقدّمة
            </Link>
            <div className="ad-modal-actions">
              <Button variant="ghost" onClick={onClose}>
                إلغاء
              </Button>
              <Button disabled={!valid} onClick={() => setConfirming(true)}>
                متابعة
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** **كما يظهر على الهاتف** — بطاقةُ إشعار النظام: أيقونةُ التطبيق واسمُه، والعنوانُ والنصّ */
function PhonePreview({ title, body }: { title: string; body: string }) {
  return (
    <div className="ad-qn-phone" aria-label="معاينةٌ على الهاتف">
      <div className="ad-qn-push">
        <span className="ad-qn-app">
          <span className="ad-qn-appicon" aria-hidden>
            T
          </span>
          TAXO · الآن
        </span>
        <strong>{title.trim() || "العنوان"}</strong>
        <span>{body.trim() || "نصُّ الإشعار يظهر هنا."}</span>
      </div>
    </div>
  );
}
