/** الخريطة الحيّة — SPEC القسم 13/1، و`DESIGN.md` §1.4 (عمودٌ جانبي 340px).
 *
 * **الشاشة الوحيدة في المنصة التي تقرن اسماً بموقع**، ولذلك ثلاثة أشياء فيها
 * مقصودة:
 *
 * 1. **`admin` وحده يفتحها**، والخلفية هي من ترفض غيره (403). وإخفاؤها من
 *    القائمة عن `support` رسمٌ لا حماية — كما في بقية اللوحة.
 * 2. **يظهر في أعلاها أن فتحها مُسجَّل.** لا لأن المشرف يحتاج التذكير، بل لأن
 *    صلاحيةً بهذا الاتساع يجب أن تُعلن عن نفسها لمن يستعملها؛ ورقابةٌ صامتة
 *    تُكتشف لاحقاً تُقرأ خيانةً لا انضباطاً.
 * 3. **ولا زرَّ «تعيين سائق».** الإسنادُ اليدوي بندٌ مؤجَّل في
 *    `FUTURE-FEATURES` (27): الرحلةُ تُعرض على كبتنٍ واحدٍ في كل لحظة عبر
 *    `services/dispatch.py`، وزرٌّ يتخطاه من اللوحة يكسر العرضَ الجاري ويسند
 *    رحلةً لكبتنٍ لم يقبلها. فما هنا مراقبةٌ خالصة.
 *
 * **والتحديث بالاستعلام لا بمقبس**: مقبسُ `ws/` يبثّ لصاحب الرحلة وللكبتن
 * المسنَد، ولا قناةَ فيه تجمع دولةً كاملة — وإضافتها تعني بثَّ مواقع الجميع
 * إلى اتصالٍ مفتوح. واستعلامٌ كل خمس ثوانٍ يكفي سؤالاً عن «أين هم الآن».
 *
 * **وبلغة TAXO 2.0** (A03 — `design/t2-new/admin/A03-live-map.dc.html`): الخريطةُ بطاقةٌ بلغة «TaxoMap»، والعمودُ إلى جانبها
 * بثلاثة أعدادٍ بخطّ Unbounded ثمّ القائمتين — **والمنطقُ كما كان حرفاً**: الاستطلاعُ والاختيارُ والتوسيطُ مرّةً عند الاختيار.
 *
 * **والأمرُ الثالث** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`، SPEC §١٣٩-ج):
 * * **الصلاحيّةُ `live_map.view` لا دورُ `admin`** — «المالكُ ومن له صلاحيّةُ الخريطة الحيّة وحدَهم». فالبندُ الأوّلُ أعلاه صار:
 *   المالكُ ومن مُنحها بالاسم، والخلفيةُ هي من ترفض غيرهم (403).
 * * **الخريطةُ ولوحاتُها في `LiveMapView`** — يرسمها هذا البيتُ والرئيسيّة؛ والعمودُ إلى الجانب قوائمُ ما ترسمه نصّاً.
 */
import { useEffect, useState } from "react";

import { LIVE_MAP_VIEW, useHolds } from "@/lib/permissions";
import { getAdminHeatmap } from "@/api/endpoints";
import type { AdminHeatCell, LiveDriver, LivePendingRide } from "@/api/types";
import type { LiveSelection } from "@/components/LiveCanvas";
import { CATEGORY_LABEL, LiveMapView, STATE_LABEL, sinceLabel, useLiveHeatState } from "@/components/LiveMapView";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import type { Tone } from "@/components/ui/Badge";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { useLiveMapPoll } from "@/lib/live-map";
import { digits, cn, DISPLAY_LOCALE } from "@/lib/utils";
import { Icon } from "@/taxo2";

const REFRESH_MS = 5_000;

export function LiveMapScreen() {
  const { country } = useCountry();
  const allowed = useHolds(LIVE_MAP_VIEW);
  const { data, error, freshAt } = useLiveMapPoll(country, REFRESH_MS, allowed === true);
  const heat = useLiveHeatState(country);
  const [selected, setSelected] = useState<LiveSelection | null>(null);

  // **«مناطقُ طلبٍ بلا كبتن» — آخرُ نصف ساعة، دائماً لا مع الحرارة وحدَها** (البند ١٨ ثمّ الأمرُ الثالث): الحرارةُ صورةُ ما مضى بمدّتها،
  // وهذه القائمةُ سؤالُ «أين يُترك الناسُ الآن» — فتُقرأ كلَّ دقيقةٍ من بابها (`/admin/heatmap`)
  const [gaps, setGaps] = useState<AdminHeatCell[] | null>(null);
  useEffect(() => {
    setGaps(null);
    if (allowed !== true) return;
    let alive = true;
    const pull = () => {
      if (document.visibilityState === "hidden") return;
      getAdminHeatmap(country)
        .then((cells) => alive && setGaps(cells))
        .catch(() => undefined);
    };
    pull();
    const every = window.setInterval(pull, 60_000);
    return () => {
      alive = false;
      window.clearInterval(every);
    };
  }, [country, allowed]);

  if (allowed === null) {
    return (
      <Shell title="الخريطة الحيّة">
        <div className="ad-sec-loading">
          <Spinner />
        </div>
      </Shell>
    );
  }
  if (!allowed) {
    return (
      <Shell title="الخريطة الحيّة">
        <ErrorNote message="هذه الشاشة للمالك ومن مُنح صلاحيّة «الخريطة الحيّة» وحدَهم." />
      </Shell>
    );
  }

  const drivers = data?.drivers ?? [];
  const pending = data?.pending_rides ?? [];
  const uncovered = (gaps ?? []).filter((cell) => cell.unserved > 0).sort((a, b) => b.unserved - a.unserved).slice(0, 8);
  const pick = (driverId: string) =>
    setSelected(selected?.kind === "driver" && selected.id === driverId ? null : { kind: "driver", id: driverId });

  return (
    <Shell title="الخريطة الحيّة" subtitle="من في الشارع الآن، والطلبات والرحلات الجارية">
      {/* **فتحُها مُسجَّل — ويُقال ذلك أعلاها** (رأسُ الملفّ): صلاحيةٌ بهذا الاتساع تُعلن عن نفسها لمن يستعملها */}
      <div className="ad-live-note">
        <Icon name="visibility" />
        <span className="ad-live-note-text">
          فتحُ هذه الشاشة مُسجَّلٌ في سجل التدقيق باسمك — فهي تعرض أسماء السائقين وأرقامهم ومواقعهم الآنية.
        </span>
        <span className="ad-live-note-time">
          {freshAt
            ? `آخر تحديث ${digits(
                freshAt.toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
              )}`
            : "…"}
        </span>
      </div>

      <ErrorNote message={error} />

      {data === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : (
        <div className="ad-live">
          <div className="ad-live-map">
            <LiveMapView country={country} data={data} selected={selected} onSelect={setSelected} heat={heat} />
          </div>

          <aside className="ad-live-side" aria-label="القوائم">
            {uncovered.length > 0 ? (
              <Section title="طلبٌ بلا كبتن — آخر 30 دقيقة">
                {uncovered.map((cell) => (
                  <div key={`${cell.lat},${cell.lng}`} className="ad-live-row wait">
                    <span className="ad-live-row-top">
                      <span className="ad-live-row-name">
                        {digits(String(cell.unserved))} بلا كبتن من {digits(String(cell.requests))} طلب
                      </span>
                    </span>
                    <span className="ad-live-row-line ad-ltr" dir="ltr">
                      {digits(`${cell.lat.toFixed(2)}, ${cell.lng.toFixed(2)}`)}
                    </span>
                  </div>
                ))}
              </Section>
            ) : null}

            <Section title="طلبات بانتظار كبتن">
              {pending.length === 0 ? (
                <Empty text="لا طلب معلّق الآن." />
              ) : (
                pending.map((ride) => (
                  <PendingRow key={ride.ride_id} ride={ride} onPick={() => setSelected({ kind: "ride", id: ride.ride_id })} />
                ))
              )}
            </Section>

            {/* **يملأ العمودَ حين يحمل صفوفاً** فتُمرَّر داخله — وفارغاً بطاقةٌ بسطرها لا لوحٌ أجوف بطول الخريطة */}
            <Section title="الكباتن المتصلون" grow={drivers.length > 0}>
              {drivers.length === 0 ? (
                <Empty text="لا أحد متصلٌ في هذه الدولة الآن." />
              ) : (
                drivers.map((driver) => (
                  <DriverRow
                    key={driver.driver_id}
                    driver={driver}
                    selected={selected?.kind === "driver" && selected.id === driver.driver_id}
                    onPick={() => pick(driver.driver_id)}
                  />
                ))
              )}
            </Section>
          </aside>
        </div>
      )}
    </Shell>
  );
}

function Section({ title, children, grow = false }: { title: string; children: React.ReactNode; grow?: boolean }) {
  return (
    <section className={grow ? "ad-live-sec grow" : "ad-live-sec"}>
      <h2 className="ad-live-sec-title">{title}</h2>
      <div className="ad-live-list">{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="ad-mini-empty">{text}</p>;
}

const STATE_TONE: Record<LiveDriver["state"], Tone> = {
  on_ride: "ok",
  to_pickup: "warn",
  stale: "warn",
  available: "muted",
};

function DriverRow({ driver, selected, onPick }: { driver: LiveDriver; selected: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onPick} className={cn("ad-live-row", selected && "on")}>
      <span className="ad-live-row-top">
        <span className="ad-live-row-name">{driver.name}</span>
        <Badge tone={STATE_TONE[driver.state]}>{STATE_LABEL[driver.state]}</Badge>
        {driver.is_test ? <Badge tone="muted">تجربة</Badge> : null}
      </span>
      {/* الرقمُ كما هو: المشرف يطلبه أو يقارنه بما يقوله الكبتن — الأرقام الهندية للكميّات لا للمعرّفات */}
      <span className="ad-live-row-line ad-ltr" dir="ltr">
        {driver.phone}
      </span>
      {/* **«منذ كم» لا «متى»**: اللوحةُ تُستفتى كلَّ خمس ثوانٍ، والمشرفُ يسأل عن الطزاجة لا عن التوقيت */}
      <span className="ad-live-row-line">
        {driver.seconds_since_update === null
          ? "آخر بثّ: غير معلوم"
          : `آخر بثّ منذ ${digits(String(driver.seconds_since_update))} ثانية`}
        {" · "}
        {CATEGORY_LABEL[driver.vehicle_category] ?? driver.vehicle_category}
        {driver.plate_number ? ` · ${driver.plate_number}` : ""}
      </span>
    </button>
  );
}

function PendingRow({ ride, onPick }: { ride: LivePendingRide; onPick: () => void }) {
  return (
    <button type="button" className="ad-live-row wait" onClick={onPick}>
      <span className="ad-live-row-top">
        <span className="ad-live-row-name">{ride.status === "searching" ? "يُعرض على كبتن" : "طلبٌ جديد"}</span>
        <span className="ad-live-row-since">{sinceLabel(ride.created_at)}</span>
      </span>
      {ride.is_test ? <span className="ad-live-row-line">تجربة</span> : null}
    </button>
  );
}
