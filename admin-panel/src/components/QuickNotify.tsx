/** **«إرسال إشعار» من الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثالث/٣ — SPEC §١٤٣).
 *
 * بطاقةٌ صغيرةٌ تفتح نموذجاً قصيراً: **الجمهورُ في خياراتٍ قليلة** (الكباتن · الركّاب · الكلّ) والدولةُ والمدينة، **وأربعةُ مرشِّحاتٍ جاهزة**،
 * **والعددُ الحيُّ قبل الإرسال** (عددٌ لا أسماء — `POST /admin/campaigns/audience-count`)، والعنوانُ والنصُّ **بمعاينةٍ كما تظهر على الهاتف**،
 * ورابطُ شاشةٍ اختياريّ، والآن أو بموعد — **ثم خطوةُ تأكيد**. وما هو أعقدُ في «الحملات» بالرابط تحت.
 *
 * **والقواعدُ قواعدُ صفحة الحملات**: البابُ نفسُه (`POST /admin/campaigns`، التسويقُ أو المالك)، والتدقيقُ نفسُه، وسقفُ الأسبوع والساعاتُ الهادئة
 * عند الإرسال كما هي. **والرسمُ للهاتف أوّلاً**: الحوارُ ورقةٌ بعرضه، والحقولُ عمودٌ واحد.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import { audienceCount, createCampaign, listAdminCities, listNotificationTemplates, uploadNotificationImage } from "@/api/endpoints";
import type { AdminCity, CampaignAudience, CountryCode, NotificationTemplate, NotificationTemplateTopic, TemplateRole } from "@/api/types";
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
  { key: "missing_documents", label: "وثائقُ ناقصة", captainsOnly: true, ridersOnly: false },
  { key: "waiting_review", label: "بانتظار المراجعة", captainsOnly: true, ridersOnly: false },
  { key: "approved", label: "معتمدون", captainsOnly: true, ridersOnly: false },
  { key: "inactive_7d", label: `غائبون ${digits("7")} أيّام`, captainsOnly: false, ridersOnly: false },
  // **جاهزا الركّاب** (أمرُ المالك ١٥/١٢، ٤ — لوحةُ قوالب الركّاب): غائبون ٣٠ يوماً، ومشتركو الباقات
  { key: "inactive_30d", label: `غائبون ${digits("30")} يوماً`, captainsOnly: false, ridersOnly: false },
  { key: "package_holders", label: "مشتركو الباقات", captainsOnly: false, ridersOnly: true },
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
  { to: "/rate", label: "قيّم التطبيق", apps: ["captains", "riders"] },
  // **قوالبُ الركّاب** (١٥/١٢، ٤)
  { to: "/packages", label: "الباقات", apps: ["riders"] },
  { to: "/", label: "طلبُ مشوار", apps: ["riders"] },
  { to: "/rides", label: "رحلاتي", apps: ["riders"] },
];

const WHO_TEXT: Record<Who, string> = { captains: "كابتن", riders: "راكب", all: "مستخدم" };

/** **موضعٌ فارغٌ في قالب** (`{نسبة الخصم}`) — **لا يُرسل إشعارٌ وفيه موضعٌ لم يُملأ** (أمرُ المالك ١٠/١٢ الثالث/ب/٥)؛ مرآةُ
 *  `campaigns.PLACEHOLDER` في الخادم، وهو الحَكَم */
const holesOf = (text: string): string[] => text.match(/\{[^{}\n]{1,40}\}/g) ?? [];

/** **حدودُ الصورة قبل الرفع** (ب/٦) — والخادمُ يفحصها ثانيةً ويضغطها */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_MAX = 8 * 1024 * 1024;

type PickedImage = { id: string; preview: string; width: number; height: number; bytes: number };

export function QuickNotifyCard() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  return (
    <section className="ad-home-box ad-qn-card" aria-labelledby="home-notify" data-testid="home-notify" data-topic-icon="campaign">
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
  const [image, setImage] = useState<PickedImage | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const titleRef = useRef<HTMLDivElement>(null);

  // **معاينةُ الصورة من الملفِّ نفسِه** — تُحرَّر حين تُستبدل أو يُغلق النموذج
  useEffect(() => () => void (image && URL.revokeObjectURL(image.preview)), [image]);

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!IMAGE_TYPES.includes(file.type)) return setError("الصورةُ JPEG أو PNG أو WebP");
    if (file.size > IMAGE_MAX) return setError(`الصورةُ أكبرُ من ${digits("8")} م.ب`);
    setUploading(0);
    try {
      const stored = await uploadNotificationImage(file, { onProgress: (percent) => setUploading(percent) });
      setImage({ id: stored.id, preview: URL.createObjectURL(file), width: stored.width, height: stored.height, bytes: stored.bytes });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر رفعُ الصورة");
    } finally {
      setUploading(null);
    }
  };

  const audience = WHO.find((row) => row.key === who)!.audience;
  // **«الكلّ» يحتاج دولة** (الخادمُ يرفضه بلاها)؛ والكباتنُ والركّابُ يقبلون «كلَّ الدول»
  const countryCode = country || null;
  const presetRow = PRESETS.find((row) => row.key === preset);
  const presetOk = !preset || !((presetRow?.captainsOnly && who === "riders") || (presetRow?.ridersOnly && who === "captains"));
  // **المدينةُ للجمهورين** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-د): مدينةُ الكابتن في صفّه ومدينةُ الراكب في حسابه
  const cityOk = true;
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
  const holes = [...holesOf(title), ...holesOf(body)];
  const valid =
    title.trim().length >= 2 &&
    body.trim().length >= 2 &&
    holes.length === 0 &&
    uploading === null &&
    (when === "now" || (scheduled !== null && scheduled.getTime() > Date.now())) &&
    (who !== "all" || Boolean(countryCode)) &&
    count !== null &&
    count > 0;

  /** **من القالب** (ب/٥): «عدّل» يملأ النموذجَ للتعديل، و«أرسل» يملؤه ويذهب إلى خطوة التأكيد — **إلا إن بقي فيه موضعٌ فارغ** */
  const applyTemplate = (row: NotificationTemplate, direct: boolean) => {
    setTitle(row.title);
    setBody(row.body);
    setLink(row.link && links.some((item) => item.to === row.link) ? row.link : "");
    setError(null);
    const empty = [...holesOf(row.title), ...holesOf(row.body)];
    if (direct && empty.length === 0 && count !== null && count > 0 && (who !== "all" || Boolean(countryCode))) {
      setConfirming(true);
      return;
    }
    titleRef.current?.querySelector("input")?.focus();
  };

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
        image_id: image?.id ?? null,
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
            {filter.city_ids.length ? ` — ${cities.find((row) => row.id === filter.city_ids[0])?.name_ar ?? ""}` : ""}
            {filter.preset ? ` (${PRESETS.find((row) => row.key === filter.preset)?.label})` : ""}
            {scheduled ? ` يومَ ${digits(scheduled.toLocaleString("ar-JO-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }))}` : " الآن"}.
          </p>
          <PhonePreview title={title} body={body} image={image?.preview ?? null} />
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
              <option value="">كلُّ المدن</option>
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
              const off = (row.captainsOnly && who === "riders") || (row.ridersOnly && who === "captains");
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

          <TemplatePicker
            country={countryCode ?? headerCountry}
            roles={who === "all" ? ["captain", "rider"] : [who === "captains" ? "captain" : "rider"]}
            onUse={applyTemplate}
            onManage={onClose}
          />

          <div ref={titleRef}>
            <Field label="العنوان" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <label className="lbl" htmlFor="qn-body">
            النصّ
          </label>
          <textarea id="qn-body" rows={3} maxLength={300} className="fld" value={body} onChange={(event) => setBody(event.target.value)} />
          {holes.length ? (
            <p className="ad-qn-holes" role="status" data-testid="quick-notify-holes">
              املأ قبل الإرسال: {holes.map((hole) => <code key={hole}>{hole}</code>)}
            </p>
          ) : null}

          <div className="ad-qn-image">
            <span className="lbl">صورة (اختياريّة)</span>
            {image ? (
              <div className="ad-qn-image-row">
                <img src={image.preview} alt="" />
                <span className="ad-qn-image-meta">
                  {digits(`${image.width}×${image.height}`)} · {digits(String(Math.max(1, Math.round(image.bytes / 1024))))} ك.ب بعد الضغط
                </span>
                <Button variant="ghost" size="sm" onClick={() => setImage(null)}>
                  إزالة
                </Button>
              </div>
            ) : (
              <label className="ad-qn-image-pick">
                <input
                  type="file"
                  accept={IMAGE_TYPES.join(",")}
                  disabled={uploading !== null}
                  onChange={(event) => {
                    void pickImage(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Icon name="image" />
                <span>
                  {uploading !== null
                    ? `يُرفع… ${digits(String(uploading))}%`
                    : `اختر صورة — JPEG أو PNG أو WebP حتى ${digits("8")} م.ب، وتُضغط تلقائيّاً. الأنسبُ عرضٌ ضعفُ الارتفاع.`}
                </span>
              </label>
            )}
          </div>
          <PhonePreview title={title} body={body} image={image?.preview ?? null} />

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

/** **كما يظهر على الهاتف** — بطاقةُ إشعار النظام: أيقونةُ التطبيق واسمُه، والعنوانُ والنصّ، **والصورةُ الكبيرةُ بنسبة ٢:١** كما يقصّها أندرويد */
function PhonePreview({ title, body, image }: { title: string; body: string; image: string | null }) {
  return (
    <div className="ad-qn-phone" aria-label="معاينةٌ على الهاتف" data-testid="quick-notify-preview">
      <div className="ad-qn-push">
        <span className="ad-qn-app">
          <span className="ad-qn-appicon" aria-hidden>
            T
          </span>
          TAXO · الآن
        </span>
        <strong>{title.trim() || "العنوان"}</strong>
        <span>{body.trim() || "نصُّ الإشعار يظهر هنا."}</span>
        {image ? <img className="ad-qn-push-img" src={image} alt="" /> : null}
      </div>
    </div>
  );
}

/** **قوالبُ جاهزة** (أمرُ المالك ١٠/١٢ الثالث/ب/٥) — المواضيعُ شريطٌ أفقيٌّ يُسحب، وتحته قوالبُ الموضوع المختار لدور الجمهور:
 *  «عدّل ثمّ أرسل» يملأ النموذج، و«أرسل» يذهب إلى التأكيد مباشرةً. **والمخفيُّ لا يظهر هنا**؛ والإدارةُ في «قوالب الإشعارات». */
function TemplatePicker({
  country,
  roles,
  onUse,
  onManage,
}: {
  country: CountryCode;
  roles: TemplateRole[];
  onUse: (row: NotificationTemplate, direct: boolean) => void;
  onManage: () => void;
}) {
  const [topics, setTopics] = useState<NotificationTemplateTopic[] | null>(null);
  const [topicId, setTopicId] = useState("");
  useEffect(() => {
    let alive = true;
    setTopics(null);
    listNotificationTemplates(country)
      .then((rows) => alive && setTopics(rows))
      .catch(() => alive && setTopics([]));
    return () => {
      alive = false;
    };
  }, [country]);

  const visible = (topics ?? [])
    .filter((topic) => !topic.hidden)
    .map((topic) => ({ ...topic, templates: topic.templates.filter((row) => !row.hidden && roles.includes(row.role)) }))
    .filter((topic) => topic.templates.length > 0);
  const current = visible.find((topic) => topic.id === topicId) ?? visible[0];

  if (topics !== null && visible.length === 0) {
    return (
      <p className="ad-qn-tpl-empty">
        لا قوالبَ لهذه الدولة بعد —{" "}
        <Link to="/notification-templates" onClick={onManage}>
          أضِف قوالب
        </Link>
      </p>
    );
  }
  return (
    <section className="ad-qn-tpls" aria-label="قوالب جاهزة" data-testid="quick-notify-templates">
      <div className="ad-qn-tpls-head">
        <span className="lbl">قوالب جاهزة</span>
        <Link to="/notification-templates" className="ad-qn-adv" onClick={onManage}>
          إدارة القوالب
        </Link>
      </div>
      {topics === null ? (
        <p className="ad-qn-tpl-empty">يُحمَّل…</p>
      ) : (
        <>
          <div className="ad-qn-topics" role="tablist" aria-label="المواضيع">
            {visible.map((topic) => (
              <button
                key={topic.id}
                type="button"
                role="tab"
                aria-selected={current?.id === topic.id}
                className={current?.id === topic.id ? "ad-qn-chip on" : "ad-qn-chip"}
                onClick={() => setTopicId(topic.id)}
              >
                {topic.name_ar}
              </button>
            ))}
          </div>
          <div className="ad-qn-tpl-list">
            {(current?.templates ?? []).map((row) => (
              <article key={row.id} className="ad-qn-tpl">
                {roles.length > 1 ? <span className="ad-qn-tpl-role">{row.role === "captain" ? "للكابتن" : "للراكب"}</span> : null}
                <strong>{row.title}</strong>
                <p>{row.body}</p>
                <div className="ad-qn-tpl-acts">
                  <Button variant="ghost" size="sm" onClick={() => onUse(row, false)}>
                    عدّل ثمّ أرسل
                  </Button>
                  <Button size="sm" onClick={() => onUse(row, true)}>
                    {holesOf(row.title + row.body).length ? "املأ وأرسل" : "أرسل"}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
