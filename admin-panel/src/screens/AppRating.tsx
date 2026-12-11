/** **«التقييم داخل التطبيق»** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ W4M9 المعتمدة، SPEC §١٦٢/٨).
 *
 * - **التشغيلُ لكلِّ دولةٍ وتطبيق** — مفتاحا ميزةٍ عاديّان (`rate_prompt_rider` · `rate_prompt_captain`) يُكتبان من بابِ المفاتيح القائم
 *   بقيده؛ **وكلُّها مطفأةٌ افتراضاً** (غيابُ الصفّ = مطفأ).
 * - **التكرارُ حتى يقيّم** (افتراضاً ٧ أيام) **و«بعد التسجيل مباشرةً»** — `PUT /admin/app-rating/settings` بقيد تدقيق.
 * - **الإحصاءات**: عُرضت · «قيّم الآن» · «لاحقاً» · «لا تُظهرها مجدداً» · رسائلُ الملاحظات — **و«قيّم الآن» نقراتٌ لا تقييمات**:
 *   Google لا يخبر من قيّم، والتقييماتُ نفسُها في Play Console.
 * - **ملاحظاتُ المستخدمين**: آخرُها بلا رقمِ هاتفٍ ولا موقع، والردُّ والمتابعةُ من صفحتها.
 * - **القالبان** في «قوالب الإشعارات» تحت «تقييم التطبيق»، ورابطُهما `/rate` يفتح بطاقةَ Google داخل التطبيق لا المتجر.
 */

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  getAppRatingSettings,
  getAppRatingStats,
  listFeatureFlags,
  listFeedback,
  saveAppRatingSettings,
  setFeatureFlag,
} from "@/api/endpoints";
import type { AdminFeedback, AppRatingSettings, AppRatingStats, CountryCode, CountryFeatureFlags, FeatureKey } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { moment } from "@/lib/format";

const COUNTRY: Record<string, string> = { JO: "الأردن", DZ: "الجزائر", LY: "ليبيا" };
const APPS: { key: FeatureKey; label: string }[] = [
  { key: "rate_prompt_rider", label: "تطبيق الراكب" },
  { key: "rate_prompt_captain", label: "تطبيق الكابتن" },
];
const KIND: Record<string, string> = { suggestion: "اقتراح", problem: "مشكلة", thanks: "شكر" };
const STATE: Record<string, string> = { new: "وصلت", in_progress: "قيد المتابعة", replied: "تمّ الرد" };
const STATE_TONE: Record<string, "ink" | "warn" | "ok"> = { new: "ink", in_progress: "warn", replied: "ok" };

type AppPick = "all" | "rider" | "driver";
type Span = "30" | "all";

function message(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

function Stat({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  return (
    <div className="rounded-12 border border-line bg-surface p-12">
      <p className="text-12 text-muted">{label}</p>
      <p dir="ltr" className="mt-4 text-right text-22 font-bold text-ink">
        {value ?? "—"}
      </p>
      {hint ? <p className="mt-2 text-11 text-muted">{hint}</p> : null}
    </div>
  );
}

export function AppRatingScreen() {
  const [flags, setFlags] = useState<CountryFeatureFlags[] | null>(null);
  const [settings, setSettings] = useState<AppRatingSettings | null>(null);
  const [interval, setIntervalDays] = useState(7);
  const [afterSignup, setAfterSignup] = useState(true);
  const [stats, setStats] = useState<AppRatingStats | null>(null);
  const [app, setApp] = useState<AppPick>("all");
  const [span, setSpan] = useState<Span>("30");
  const [feedback, setFeedback] = useState<AdminFeedback[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const adopt = (next: AppRatingSettings) => {
    setSettings(next);
    setIntervalDays(next.interval_days);
    setAfterSignup(next.after_signup);
  };

  useEffect(() => {
    listFeatureFlags()
      .then(setFlags)
      .catch((caught) => setError(message(caught, "تعذّر جلبُ المفاتيح")));
    getAppRatingSettings()
      .then(adopt)
      .catch((caught) => setError(message(caught, "تعذّر جلبُ الإعدادات")));
    listFeedback({ status: "all", limit: 8 })
      .then((page) => setFeedback(page.items))
      .catch(() => setFeedback([]));
  }, []);

  const loadStats = useCallback(() => {
    setStats(null);
    getAppRatingStats({ app: app === "all" ? undefined : app, days: span === "30" ? 30 : 3650 })
      .then(setStats)
      .catch((caught) => setError(message(caught, "تعذّر جلبُ الإحصاءات")));
  }, [app, span]);
  useEffect(loadStats, [loadStats]);

  const toggle = async (country: CountryCode, key: FeatureKey, enabled: boolean) => {
    const id = `${country}:${key}`;
    setBusy(id);
    setError(null);
    setNotice(null);
    try {
      const next = await setFeatureFlag({ country_code: country, feature_key: key, enabled });
      setFlags((current) => (current ?? []).map((entry) => (entry.country_code === country ? next : entry)));
      setNotice(`${enabled ? "شُغّلت" : "أُطفئت"} في ${COUNTRY[country] ?? country} — ${APPS.find((item) => item.key === key)?.label}.`);
    } catch (caught) {
      setError(message(caught, "تعذّر الحفظ"));
    } finally {
      setBusy(null);
    }
  };

  const dirty = settings !== null && (interval !== settings.interval_days || afterSignup !== settings.after_signup);
  const save = () => {
    setBusy("settings");
    setError(null);
    setNotice(null);
    saveAppRatingSettings({ interval_days: interval, after_signup: afterSignup })
      .then((next) => {
        adopt(next);
        setNotice("حُفظت قواعدُ الظهور.");
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(null));
  };

  return (
    <Shell
      title="التقييم داخل التطبيق"
      subtitle="بطاقة «تقييمك يهمّنا» وبطاقة Google الرسميّة داخل التطبيق — لا صفحة متجر. كلُّها مطفأةٌ حتى تشغّلها."
    >
      <div className="flex flex-col gap-16">
        <ErrorNote message={error} />
        <SuccessNote message={notice} />

        <section className="rounded-16 border border-line bg-surface p-16">
          <h2 className="text-15 font-bold text-ink">التشغيل لكلّ دولة وتطبيق</h2>
          <p className="mt-4 text-12 text-muted">مطفأٌ افتراضاً. ومطفأً لا بطاقةَ ولا «قيّم التطبيق» في «حسابي» ولا يعمل رابطُ الإشعار.</p>
          {flags === null ? (
            <div className="mt-12">
              <Spinner />
            </div>
          ) : (
            <div className="mt-12 overflow-x-auto">
              <table className="w-full text-13">
                <thead>
                  <tr className="text-12 text-muted">
                    <th className="p-8 text-start font-medium">الدولة</th>
                    {APPS.map((item) => (
                      <th key={item.key} className="p-8 text-start font-medium">
                        {item.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {flags.map((entry) => (
                    <tr key={entry.country_code} className="border-t border-line">
                      <td className="p-8 text-ink">{COUNTRY[entry.country_code] ?? entry.country_code}</td>
                      {APPS.map((item) => (
                        <td key={item.key} className="p-8">
                          <Switch
                            label={`${item.label} — ${COUNTRY[entry.country_code] ?? entry.country_code}`}
                            checked={entry.flags[item.key] === true}
                            disabled={busy !== null}
                            onChange={(next) => void toggle(entry.country_code, item.key, next)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-16 border border-line bg-surface p-16">
          <h2 className="text-15 font-bold text-ink">قواعد الظهور</h2>
          <ul className="mt-6 list-disc ps-18 text-12 leading-relaxed text-muted">
            <li>تظهر في لحظةٍ هادئة: الرئيسيّة بلا رحلةٍ ولا طلب، ولا تظهر أثناء رحلةٍ أو عرض.</li>
            <li>تتوقّف نهائيّاً بعد «قيّم الآن» (من أيِّ باب).</li>
            <li>«لا تُظهرها مجدداً» تظهر بعد «لاحقاً» مرّتين، وتوقفها نهائيّاً.</li>
          </ul>
          <div className="mt-12 flex flex-wrap items-center gap-12">
            <span className="text-13 text-ink">تكرارُ البطاقة حتى يقيّم: كلّ</span>
            <div className="flex items-center gap-6">
              <Button size="sm" variant="secondary" disabled={!settings || interval <= 1} onClick={() => setIntervalDays((value) => value - 1)} aria-label="أقلّ">
                −
              </Button>
              <span dir="ltr" className="min-w-[32px] text-center text-15 font-bold text-ink">
                {interval}
              </span>
              <Button size="sm" variant="secondary" disabled={!settings || interval >= 90} onClick={() => setIntervalDays((value) => value + 1)} aria-label="أكثر">
                +
              </Button>
            </div>
            <span className="text-13 text-ink">أيام</span>
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-12">
            <div className="min-w-[200px] flex-1">
              <p className="text-13 text-ink">بعد التسجيل مباشرةً</p>
              <p className="text-11.5 text-muted">مطفأً تنتظر أوّلَ مدّةٍ بعد إنشاء الحساب.</p>
            </div>
            <Switch label="بعد التسجيل مباشرةً" checked={afterSignup} disabled={!settings} onChange={setAfterSignup} />
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-8">
            <Button type="button" loading={busy === "settings"} disabled={!dirty} onClick={save}>
              احفظ
            </Button>
            <Button type="button" variant="secondary" disabled={!dirty} onClick={() => settings && adopt(settings)}>
              تراجع
            </Button>
            {settings?.updated_at && !dirty ? <Badge tone="muted">آخرُ حفظ {moment(settings.updated_at)}</Badge> : null}
          </div>
          <p className="mt-6 text-11.5 text-muted">كلُّ تغييرٍ يُسجَّل: من غيّره ومتى وماذا.</p>
        </section>

        <section className="rounded-16 border border-line bg-surface p-16">
          <div className="flex flex-wrap items-center justify-between gap-8">
            <h2 className="text-15 font-bold text-ink">الإحصاءات</h2>
            <div className="flex flex-wrap gap-8">
              <Segmented
                label="التطبيق"
                value={app}
                onPick={setApp}
                options={[
                  { key: "all", label: "الكلّ" },
                  { key: "rider", label: "الراكب" },
                  { key: "driver", label: "الكابتن" },
                ]}
              />
              <Segmented
                label="المدّة"
                value={span}
                onPick={setSpan}
                options={[
                  { key: "30", label: "آخر 30 يوماً" },
                  { key: "all", label: "منذ البداية" },
                ]}
              />
            </div>
          </div>
          <div className="mt-12 grid gap-10 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="عُرضت البطاقة" value={stats?.shown ?? null} />
            <Stat label="«قيّم الآن»" value={stats?.rate_now ?? null} hint="نقرات" />
            <Stat label="«لاحقاً»" value={stats?.later ?? null} />
            <Stat label="«لا تُظهرها مجدداً»" value={stats?.never ?? null} />
            <Stat label="رسائل الملاحظات" value={stats?.feedback ?? null} />
          </div>
          <p className="mt-8 text-11.5 text-muted">
            «قيّم الآن» يعدّ النقرات لا التقييمات: Google لا يخبرنا من قيّم ولا بكم نجمة — التقييماتُ نفسُها في Play Console.
          </p>
        </section>

        <section className="rounded-16 border border-line bg-surface p-16">
          <div className="flex flex-wrap items-center justify-between gap-8">
            <h2 className="text-15 font-bold text-ink">ملاحظات المستخدمين</h2>
            <Link to="/feedback" className="text-13 font-medium text-accent">
              كلُّها والردّ عليها
            </Link>
          </div>
          {feedback === null ? <Spinner /> : null}
          {feedback !== null && feedback.length === 0 ? <p className="mt-8 text-12 text-muted">لا ملاحظات بعد.</p> : null}
          {feedback !== null && feedback.length > 0 ? (
            <div className="mt-10 overflow-x-auto">
              <table className="w-full text-12.5">
                <thead>
                  <tr className="text-12 text-muted">
                    <th className="p-8 text-start font-medium">التاريخ</th>
                    <th className="p-8 text-start font-medium">التطبيق</th>
                    <th className="p-8 text-start font-medium">النوع</th>
                    <th className="p-8 text-start font-medium">الملاحظة</th>
                    <th className="p-8 text-start font-medium">النسخة والجهاز</th>
                    <th className="p-8 text-start font-medium">الحال</th>
                  </tr>
                </thead>
                <tbody>
                  {feedback.map((row) => (
                    <tr key={row.id} className="border-t border-line align-top">
                      <td className="whitespace-nowrap p-8 text-muted">{moment(row.created_at)}</td>
                      <td className="whitespace-nowrap p-8 text-ink">{row.app === "driver" ? "الكابتن" : "الراكب"}</td>
                      <td className="whitespace-nowrap p-8 text-ink">{row.kind ? KIND[row.kind] : "—"}</td>
                      <td className="max-w-[360px] p-8 text-ink">
                        <span className="line-clamp-2 whitespace-pre-wrap">{row.message}</span>
                      </td>
                      <td dir="ltr" className="whitespace-nowrap p-8 text-right text-muted">
                        {[row.app_version, row.device_model].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="whitespace-nowrap p-8">
                        <Badge tone={STATE_TONE[row.state]}>{STATE[row.state]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="mt-8 text-11.5 text-muted">بلا رقم هاتفٍ ولا موقع — والملاحظةُ لا يراها إلا فريقُ الدعم.</p>
        </section>

        <section className="rounded-16 border border-line bg-surface p-16">
          <div className="flex flex-wrap items-center justify-between gap-8">
            <h2 className="text-15 font-bold text-ink">قالبا الإشعار</h2>
            <Link to="/notification-templates" className="text-13 font-medium text-accent">
              افتح القوالب
            </Link>
          </div>
          <p className="mt-6 text-12 text-muted">
            تحت موضوع «تقييم التطبيق» في «قوالب الإشعارات» — «رأيك بهمّنا» و«دقيقة من وقتك؟» للراكب والكابتن. ورابطُهما يفتح بطاقةَ Google داخل
            التطبيق، لا صفحةَ المتجر، ولا يعمل والمفتاحُ مطفأ.
          </p>
        </section>
      </div>
    </Shell>
  );
}
