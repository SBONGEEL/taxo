/** **قنواتُ رمز التحقّق** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البنود ١ و٢-ب و٣ و٥-ب و٦، SPEC §١٣٧).
 *
 * ثلاثةُ أسئلةٍ في صفحةٍ واحدة: **أيُّ مكتبات واتساب تعمل الآن وكيف أربطها** (عامّةٌ للبوّابة)، **وبأيِّ ترتيبٍ يذهب الرمزُ في هذه
 * الدولة** (واتساب ١ ← ٢ ← … ← رسالة نصّيّة ← بريد)، **وكم أُرسل وكم فشل لكلِّ قناة**. والدولةُ هي دولةُ المبدّل أعلى اللوحة.
 *
 * **والرمزُ يُرسم في المتصفح** كرمز العامل الثاني — خدمةُ QR خارجيّةٌ تعني إرسالَ مفتاحِ ربطِ حسابنا إلى طرفٍ ثالث.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/api/client";
import {
  getOtpChannels,
  getWhatsAppEngineQr,
  logoutWhatsAppEngine,
  restartWhatsAppEngine,
  saveOtpChannels,
  toggleWhatsAppEngine,
} from "@/api/endpoints";
import type { OtpChannelRow, OtpChannels, WhatsAppEngineRow } from "@/api/types";
import { QrCode } from "@/components/QrCode";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Field";
import { useCountry } from "@/lib/country";
import { moment } from "@/lib/format";

const STATE_LABEL: Record<string, string> = {
  linked: "مرتبطة",
  awaiting_qr: "بانتظار مسح الرمز",
  disconnected: "منقطعة — تحاول العودة",
  unreachable: "لا تُجيب",
  stopped: "متوقّفة",
  off: "مطفأة",
};
const STATE_TONE: Record<string, "ok" | "warn" | "danger" | "muted"> = {
  linked: "ok",
  awaiting_qr: "warn",
  disconnected: "warn",
  unreachable: "danger",
  stopped: "muted",
  off: "muted",
};

function message(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

/** مكتبةٌ واحدة: حالُها، وتشغيلُها، ورمزُ ربطها حين تنتظره. */
function EngineCard({
  row,
  busy,
  onToggle,
  onRestart,
  onLogout,
  onError,
}: {
  row: WhatsAppEngineRow;
  busy: boolean;
  onToggle: (next: boolean) => void;
  onRestart: () => void;
  onLogout: () => void;
  onError: (m: string) => void;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"restart" | "logout" | null>(null);
  const waiting = row.enabled && row.state === "awaiting_qr";

  // **خمسُ ثوانٍ ما دام ينتظر رمزاً** — من يقف أمام هاتفه يحتاج الرمزَ الحيَّ لا رمزاً انتهى
  useEffect(() => {
    if (!waiting) {
      setQr(null);
      return;
    }
    let alive = true;
    const load = () =>
      getWhatsAppEngineQr(row.id)
        .then((r) => alive && setQr(r.qr))
        .catch((caught) => alive && onError(message(caught, "تعذّر جلبُ رمز الربط")));
    load();
    const timer = window.setInterval(load, 5_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [waiting, row.id, onError]);

  return (
    <article className="min-w-0 rounded-16 border border-line bg-surface p-16">
      <div className="flex flex-wrap items-start gap-10">
        <div className="min-w-0 flex-1 basis-[10rem]">
          <h3 className="text-13 font-bold text-ink">{row.label}</h3>
          <p className="mt-3 text-11 text-muted">
            {row.phone ? (
              <>
                الرقم <span dir="ltr">{row.phone}</span>
                {row.since ? ` · منذ ${moment(row.since)}` : ""}
              </>
            ) : row.enabled ? (
              "غيرُ مربوطةٍ برقمٍ بعد"
            ) : (
              "لا تعمل الآن — شغّلها لتربطها"
            )}
          </p>
        </div>
        {row.enabled && row.stalled ? (
          <Badge tone="danger">متوقّفة — لا رمز</Badge>
        ) : (
          <Badge tone={STATE_TONE[row.state] ?? "muted"}>{STATE_LABEL[row.state] ?? row.state}</Badge>
        )}
        <Switch checked={row.enabled} onChange={onToggle} label={`تشغيل ${row.label}`} disabled={busy} />
      </div>

      {row.last_error && row.state !== "linked" ? (
        // **نصُّ الخطأ يُلفّ داخل البطاقة ولا يخرج** (أمرُ المالك ١٠/١٢، البند ٢): سطرُ Chromium الطويلُ بلا مسافاتٍ كان يدفع البطاقةَ يساراً
        <p dir="auto" className="mt-8 max-h-[9rem] overflow-y-auto whitespace-pre-wrap text-11 text-danger [overflow-wrap:anywhere]">
          {row.last_error}
        </p>
      ) : null}
      {row.enabled && row.stalled ? (
        <p className="mt-6 text-11 text-danger">
          المكتبةُ لا تولّد رمزاً منذ دقائق. اضغط «رمزٌ جديد»؛ وإن بقيت هكذا فالبوّابةُ تنقل جلستَها العالقةَ جانباً وتبدأ نظيفةً وحدَها.
        </p>
      ) : null}

      {row.enabled && row.state === "linked" ? (
        <p role="status" className="mt-10 rounded-12 border border-line px-14 py-9 text-13 font-bold text-ok" data-testid={`linked-${row.id}`}>
          ✓ تمّ الربط — الرموز تُرسل من هنا
        </p>
      ) : null}
      {waiting ? (
        <div className="mt-12 flex flex-col items-center gap-8">
          <p className="text-13 font-bold text-ink">امسح رمز: {row.label}</p>
          {qr ? <QrCode payload={qr} size={200} className="h-auto max-w-full" /> : <p className="text-11 text-muted">يُجهَّز رمزُ الربط…</p>}
          <p className="text-center text-11 leading-note text-muted">
            من هاتف الرقم المخصّص: واتساب › الإعدادات › الأجهزة المرتبطة › ربط جهاز، ثمّ امسح الرمز. يتجدّد من نفسه؛
            وإن توقّف فاضغط «رمزٌ جديد».
          </p>
        </div>
      ) : null}

      {row.enabled && confirming === null ? (
        <div className="mt-10 flex flex-wrap gap-6">
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setConfirming("restart")}>
            رمزٌ جديد / إعادة اتصال
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setConfirming("logout")}>
            افصِل هذه المكتبة لربط رقمٍ آخر
          </Button>
        </div>
      ) : null}
      {row.enabled && confirming !== null ? (
        // **تأكيدٌ قبل الإعادة والفصل** (أمرُ المالك ١٢/١٢ بعد حادثة رموز ليبيا): إعادةٌ ضُغطت 17:23Z أخرجت جلسةَ wwebjs فاحتاجت رمزَ ربطٍ من الهاتف
        <div data-testid="engine-confirm" className="mt-10 rounded-12 border border-danger p-12">
          <p className="text-11.5 leading-note text-danger">
            {confirming === "restart"
              ? `إعادةُ ${row.label} قد تُخرج جلسةَ واتساب، فتحتاج مسحَ رمز الربط من الهاتف المخصّص — وحتى يُمسح لا ترسل هذه المكتبةُ رموزاً. أتعيدها الآن؟`
              : `فصلُ ${row.label} يمحو ربطَها، ولا ترسل رموزاً حتى يُمسح رمزُ ربطٍ جديد من الهاتف. أتفصلها؟`}
          </p>
          <div className="mt-8 flex flex-wrap gap-6">
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={busy}
              onClick={() => {
                const action = confirming === "restart" ? onRestart : onLogout;
                setConfirming(null);
                action();
              }}
            >
              {confirming === "restart" ? "نعم، أعِدها" : "نعم، افصِلها"}
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setConfirming(null)}>
              إلغاء
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function OtpChannelsScreen() {
  const { country } = useCountry();
  const [data, setData] = useState<OtpChannels | null>(null);
  const [draft, setDraft] = useState<OtpChannelRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    getOtpChannels(country)
      .then((row) => {
        setData(row);
        setDraft(row.channels);
      })
      .catch((caught) => setError(message(caught, "تعذّر قراءة القنوات")));
  }, [country]);

  useEffect(load, [load]);
  // **ثلاثون ثانيةً للحال، وأربعٌ ما دام رمزٌ ينتظر المسح** — من مسح يرى «تمّ الربط» وهو واقف (أمرُ المالك ١/١/٢٠٢٧)
  const waiting = data?.engines.some((row) => row.enabled && row.state !== "linked") ?? false;
  useEffect(() => {
    const timer = window.setInterval(() => {
      getOtpChannels(country).then((row) => setData(row)).catch(() => undefined);
    }, waiting ? 4_000 : 30_000);
    return () => window.clearInterval(timer);
  }, [country, waiting]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(data?.channels ?? []), [draft, data]);

  const engineAction = (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    run()
      .then(() => {
        setNotice(done);
        load();
      })
      .catch((caught) => setError(message(caught, "تعذّر التنفيذ")))
      .finally(() => setBusy(false));
  };

  const save = () => {
    setBusy(true);
    setError(null);
    saveOtpChannels(
      country,
      draft.map(({ id, enabled, daily_limit, per_minute_limit, gateway_phone }) => ({
        id,
        enabled,
        daily_limit,
        per_minute_limit,
        gateway_phone,
      })),
    )
      .then((row) => {
        setData(row);
        setDraft(row.channels);
        setNotice("حُفظ الترتيب — وهو ما يُقرأ الآن من الخادم");
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  const stats = data?.stats ?? {};
  const statRow = (id: string, span: "today" | "week" | "month") => stats[span]?.[id] ?? { sent: 0, failed: 0 };

  return (
    <Shell title="قنوات رمز التحقّق" subtitle={`إن تعذّرت قناةٌ ذهب الرمزُ آليّاً إلى التي بعدها في ترتيب الدولة، ويصلك إشعارٌ في تطبيق المشرف وبريد. الدولة: ${country} (من المبدّل أعلى اللوحة).`}>
      <div className="flex flex-col gap-16">
      {/* **داخل إطار اللوحة** (أمرُ المالك ١٠/١٢، البند ٢): كانت الشاشةُ تُرسم بلا `Shell` — بلا هوامشَ ولا قائمة، فالتصقت بالحوافّ وقُصّ ما فاض يساراً */}

      {error ? <p role="alert" className="rounded-12 border border-danger p-10 text-12 text-danger">{error}</p> : null}
      {notice ? <p className="rounded-12 border border-ok p-10 text-12 text-ok">{notice}</p> : null}

      <section className="flex flex-col gap-10">
        <h2 className="text-15 font-bold text-ink">مكتبات واتساب (البوّابة كلُّها)</h2>
        <p className="text-11.5 leading-note text-muted">
          تعمل معاً؛ لكلٍّ ربطُها، والإطفاءُ لا يفصلها — من أعاد تشغيلها وجدها مربوطة. ورقمٌ واحدٌ على مكتبتين جهازان مرتبطان بالحساب نفسِه.
        </p>
        {data && data.engines.length === 0 ? (
          <p className="text-12 text-muted">عقدُ واتساب ليس على البوّابة الذاتية — لا مكتبات تُدار هنا.</p>
        ) : null}
        <div className="grid gap-10 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
          {(data?.engines ?? []).map((row) => (
            <EngineCard
              key={row.id}
              row={row}
              busy={busy}
              onError={setError}
              onToggle={(next) =>
                engineAction(() => toggleWhatsAppEngine(row.id, next), next ? `شُغّلت ${row.label}` : `أُطفئت ${row.label}`)
              }
              onRestart={() => engineAction(() => restartWhatsAppEngine(row.id), `${row.label}: رمزٌ جديد`)}
              onLogout={() => engineAction(() => logoutWhatsAppEngine(row.id), `فُصلت ${row.label}`)}
            />
          ))}
        </div>
      </section>

      <section className="rounded-16 border border-line bg-surface p-16">
        <div className="mb-10 flex items-center gap-10">
          <h2 className="flex-1 text-15 font-bold text-ink">ترتيبُ القنوات في {country}</h2>
          {data && !data.saved ? <Badge tone="muted">السلوكُ الحاليّ — لم يُحفظ ترتيبٌ بعد</Badge> : null}
        </div>
        <ol className="flex flex-col gap-8">
          {draft.map((row, index) => (
            <li key={row.id} className="rounded-12 border border-line p-10">
              <div className="flex items-center gap-8">
                <span className="w-24 text-center text-13 font-bold text-muted">{index + 1}</span>
                <span className="min-w-0 flex-1 text-13 text-ink [overflow-wrap:anywhere]">{row.label ?? row.id}</span>
                <Button type="button" size="sm" variant="secondary" aria-label="أعلى" disabled={index === 0}
                  onClick={() => setDraft((d) => move(d, index, index - 1))}>
                  ▲
                </Button>
                <Button type="button" size="sm" variant="secondary" aria-label="أسفل" disabled={index === draft.length - 1}
                  onClick={() => setDraft((d) => move(d, index, index + 1))}>
                  ▼
                </Button>
                <Switch
                  checked={row.enabled}
                  label={`تشغيل ${row.label ?? row.id} في ${country}`}
                  onChange={(next) => setDraft((d) => d.map((r) => (r.id === row.id ? { ...r, enabled: next } : r)))}
                />
              </div>
              {row.id === "sms" ? (
                <div className="mt-8 grid gap-8 md:grid-cols-3">
                  {(
                    [
                      ["gateway_phone", "رقم هاتف البوّابة", "text"],
                      ["daily_limit", "الحدّ اليوميّ", "number"],
                      ["per_minute_limit", "الحدّ في الدقيقة", "number"],
                    ] as const
                  ).map(([key, title, type]) => (
                    <label key={key} className="flex flex-col gap-4 text-11.5 text-muted">
                      {title}
                      <input
                        className="rounded-10 border border-line bg-surface px-10 py-6 text-13 text-ink"
                        type={type}
                        dir="ltr"
                        value={String(row[key] ?? "")}
                        onChange={(event) => {
                          const raw = event.target.value;
                          setDraft((d) =>
                            d.map((r) =>
                              r.id === "sms" ? { ...r, [key]: type === "number" ? (raw === "" ? null : Number(raw)) : raw } : r,
                            ),
                          );
                        }}
                      />
                    </label>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        <div className="mt-12 flex gap-8">
          <Button type="button" loading={busy} disabled={!dirty && data?.saved} onClick={save}>
            احفظ الترتيب
          </Button>
          <Button type="button" variant="secondary" disabled={!dirty} onClick={() => setDraft(data?.channels ?? [])}>
            تراجع
          </Button>
        </div>
      </section>

      <section className="rounded-16 border border-line bg-surface p-16">
        <h2 className="mb-10 text-15 font-bold text-ink">المُرسَل والفاشل لكلِّ قناة</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-12">
            <thead className="text-muted">
              <tr>
                <th className="p-6 text-start">القناة</th>
                <th className="p-6">اليوم</th>
                <th className="p-6">7 أيام</th>
                <th className="p-6">30 يوماً</th>
              </tr>
            </thead>
            <tbody>
              {[...new Set([...draft.map((r) => r.id), ...Object.keys(stats.month ?? {})])].map((id) => (
                <tr key={id} className="border-t border-line">
                  <td className="p-6 text-ink">{draft.find((r) => r.id === id)?.label ?? id}</td>
                  {(["today", "week", "month"] as const).map((span) => {
                    const cell = statRow(id, span);
                    return (
                      <td key={span} className="p-6 text-center" dir="ltr">
                        <span className="text-ok">{cell.sent}</span> / <span className="text-danger">{cell.failed}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-6 text-11 text-muted">أرقامٌ مجمَّعة: المُرسَل / الفاشل — لا أرقامَ هواتف ولا رموز.</p>
      </section>

      <section className="rounded-16 border border-line bg-surface p-16">
        <h2 className="mb-6 text-15 font-bold text-ink">هاتف الرسائل القصيرة (بوابة أندرويد)</h2>
        {data?.sms ? (
          <p className="text-12 text-ink">
            {data.sms.online === null ? "العقدُ على مزوّد رسائل آخر" : data.sms.online ? "متّصل" : "غيرُ متّصل"}
            {data.sms.last_seen ? ` · آخرُ ظهور ${moment(data.sms.last_seen)}` : ""}
            {data.sms.battery != null ? ` · البطارية ${data.sms.battery}٪` : ""}
            {data.sms.error ? ` · ${data.sms.error}` : ""}
          </p>
        ) : (
          <p className="text-12 text-muted">لا عقدَ رسائلَ قصيرةٍ بعد.</p>
        )}
        <details className="mt-10 text-12 leading-note text-ink">
          <summary className="cursor-pointer font-bold">خطواتُ تركيب الهاتف وإقرانه (مرّةً واحدة)</summary>
          <ol className="mt-8 list-decimal ps-18">
            <li>هاتفُ أندرويد بشريحةٍ مخصّصةٍ للرموز، موصولٌ بالشاحن وبالإنترنت دائماً.</li>
            <li>ثبّت تطبيق «SMS Gateway for Android» من متجر Google Play أو من صفحته على GitHub (capcom6/android-sms-gateway).</li>
            <li>افتحه وامنحه إذنَ الرسائل، واختر «Cloud server» ثمّ «Online»؛ يظهر لك اسمُ مستخدمٍ وكلمةُ مرور.</li>
            <li>من إعدادات الهاتف: البطارية › التطبيق › «غير مقيّد» (أوقف تحسينَ البطارية) ليبقى يعمل في الخلفية.</li>
            <li>
              في اللوحة: «عقود مزوّدي API» › «مزود الرسائل القصيرة»: اسم المزود <code dir="ltr">android_gateway</code>، عنوان الإرسال{" "}
              <code dir="ltr">https://api.sms-gate.app/3rdparty/v1</code>، المفتاح <code dir="ltr">اسم المستخدم:كلمة المرور</code>، ثمّ فعّل العقد.
            </li>
            <li>هنا: شغّل «رسالة نصّيّة» في ترتيب الدولة، واكتب رقمَ الهاتف والحدّين، ثمّ «احفظ الترتيب».</li>
          </ol>
          <p className="mt-6 text-11 text-muted">
            الرسالةُ تخرج من شريحة هاتفك نفسِه؛ وفي الوضع السحابيّ يمرّ طلبُ الإرسال بخادم التطبيق، وفي وضع «Private server» لا يمرّ بأحد.
          </p>
        </details>
      </section>
      </div>
    </Shell>
  );
}
