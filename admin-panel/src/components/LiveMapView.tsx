/** **الخريطةُ الحيّة بلوحاتها** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`) — يرسمها البيتان:
 *  صفحةُ «الخريطة الحيّة» كاملةً، **وبطاقةُ الرئيسيّة الصغيرة** (`compact`) بزرِّ «ملء الشاشة».
 *
 *  فوق الخريطة ثلاث: **العدّاد** (متّصلون · رحلاتٌ جارية · طلباتٌ تنتظر — من الخادم)، **وزرُّ الحرارة** بمحدِّديه (الطبقة والمدّة) يُذكر
 *  لكلِّ مستخدم، **وبطاقةُ المختار** في أسفلها: الكبتنُ باسمه وسيّارته وحاله وزرِّ ملفّه، أو الرحلةُ بحالها وزرِّ فتحها.
 *  **ولا اسمَ ولا عنوانَ لراكب** — الرحلةُ نقطةٌ وخطٌّ وحال. */
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { getLiveHeat } from "@/api/endpoints";
import type { CountryCode, LiveDriver, LiveHeatCell, LiveHeatLayer, LiveHeatPeriod, LiveMap } from "@/api/types";
import { agoLabel, LiveCanvas, type LiveSelection } from "@/components/LiveCanvas";
import type { HeatPoint } from "@/lib/heat-layer";
import { countsOf, ridesOf, useHeatPrefs, type HeatPrefs } from "@/lib/live-map";
import { useSession } from "@/lib/session";
import { cn, digits } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { useBackLayer } from "@/lib/back-layers";

/** مركزُ البداية قبل أن يظهر أحد — العاصمة، كما في تطبيق الراكب. */
export const CENTER: Record<CountryCode, { lat: number; lng: number }> = {
  JO: { lat: 31.9539, lng: 35.9106 },
  LY: { lat: 32.8872, lng: 13.1913 },
  DZ: { lat: 36.7538, lng: 3.0588 },
};

export const STATE_LABEL: Record<LiveDriver["state"], string> = {
  available: "متاح",
  to_pickup: "في الطريق إلى الراكب",
  on_ride: "في رحلة",
  stale: "بثُّه توقّف",
  silent: "هاتفُه صامت",
};

export const CATEGORY_LABEL: Record<string, string> = {
  economy: "اقتصادية",
  comfort: "مريحة",
};

const RIDE_LABEL: Record<string, string> = {
  requested: "طلبٌ جديد ينتظر",
  searching: "يُعرض على كبتن",
  accepted: "الكبتنُ في الطريق",
  arrived: "الكبتنُ وصل",
  in_progress: "رحلةٌ جارية",
  at_stop: "وقوفٌ عند محطّة",
};

const LAYER_LABEL: Record<LiveHeatLayer, string> = {
  requests: "الطلبات",
  presence: "حضورُ الكباتن",
};
// **سطرٌ لكلِّ مفتاح** — حارسُ التغطية يقرأ الخريطةَ إلى `};` التالية، والسطرُ الواحدُ جعله يقرأ خريطةً بعدها (١٩/١٢)
const PERIOD_LABEL: Record<LiveHeatPeriod, string> = {
  hour: "آخرُ ساعة",
  today: "اليوم",
  week: "7 أيّام",
};

export interface LiveHeatState {
  prefs: HeatPrefs;
  setPrefs: (next: Partial<HeatPrefs>) => void;
  cells: LiveHeatCell[] | null;
}

/** **حالُ الحرارة كلُّها في بيتٍ واحد** — التفضيلُ لصاحب الجلسة والخلايا من الخادم؛ فالزرُّ والخريطةُ والقائمةُ يقرأون شيئاً واحداً */
export function useLiveHeatState(country: CountryCode): LiveHeatState {
  const { user } = useSession();
  const [prefs, setPrefs] = useHeatPrefs(user?.id);
  const cells = useLiveHeat(country, prefs.on, prefs.layer, prefs.period);
  return { prefs, setPrefs, cells };
}

function useLiveHeat(country: CountryCode, on: boolean, layer: LiveHeatLayer, period: LiveHeatPeriod) {
  const [cells, setCells] = useState<LiveHeatCell[] | null>(null);
  useEffect(() => {
    setCells(null);
    if (!on) return;
    let alive = true;
    const pull = () => {
      if (document.visibilityState === "hidden") return;
      getLiveHeat(country, layer, period)
        .then((rows) => alive && setCells(rows))
        .catch(() => undefined);
    };
    pull();
    // **دقيقةٌ لا ثوانٍ**: الحرارةُ صورةُ ساعاتٍ وأيّام، والخادمُ يخبئها دقيقة
    const every = window.setInterval(pull, 60_000);
    return () => {
      alive = false;
      window.clearInterval(every);
    };
  }, [country, on, layer, period]);
  return cells;
}

/** **طبقاتُ الخريطة الواحدة** (أمرُ المالك ١٩/١٢ §٢) — ما يُطفأ لا يُرسم، والشاشةُ لا تجلب ما لا طبقةَ له */
export interface MapLayers {
  free: boolean;
  busy: boolean;
  stale: boolean;
  requests: boolean;
  rides: boolean;
}

export const ALL_LAYERS: MapLayers = { free: true, busy: true, stale: true, requests: true, rides: true };

const DRIVER_LAYER: Record<LiveDriver["state"], keyof MapLayers> = {
  available: "free",
  to_pickup: "busy",
  on_ride: "busy",
  stale: "stale",
  silent: "stale",
};

const WAITING = new Set(["requested", "searching"]);

export function LiveMapView({
  country,
  data,
  compact = false,
  selected,
  onSelect,
  heat,
  layers = ALL_LAYERS,
  overlay = null,
  late = false,
}: {
  country: CountryCode;
  data: LiveMap | null;
  /** لا جوابَ جديداً منذ دورات — ما ظهر يبقى، ويُقال «جارٍ التحديث» */
  late?: boolean;
  compact?: boolean;
  selected: LiveSelection | null;
  onSelect: (selection: LiveSelection | null) => void;
  heat: LiveHeatState;
  layers?: MapLayers;
  /** **حرارةُ الطلب من الإحصاءات** (§٤) — تُرسم بدل الحرارة الحيّة حين تُشعل */
  overlay?: HeatPoint[] | null;
}) {
  const heatCells = heat.cells;
  const heatOn = heat.prefs.on;
  const navigate = useNavigate();
  const allDrivers = data?.drivers;
  const drivers = useMemo(() => (allDrivers ?? []).filter((row) => layers[DRIVER_LAYER[row.state]]), [allDrivers, layers]);
  const rides = useMemo(
    () => ridesOf(data).filter((row) => (WAITING.has(row.status) ? layers.requests : layers.rides)),
    [data, layers],
  );
  const counts = countsOf(data);
  const real = (allDrivers ?? []).filter((row) => !row.is_test);
  // **الصامتُ يُرى ولا يُعدّ** (أمرُ المالك ١/١/٢٠٢٧) — «متّصلون الآن» من الخادم، وهو حضورٌ حيٌّ وحدَه
  const quiet = real.filter((row) => row.state === "silent").length;
  const hidden = (allDrivers?.length ?? 0) - drivers.length;
  const peak = heatCells && heatCells.length > 0 ? Math.max(...heatCells.map((cell) => cell.weight)) : 1;
  const heatPoints = useMemo(
    () =>
      overlay ??
      (heatOn && heatCells ? heatCells.map((cell) => ({ lat: cell.lat, lng: cell.lng, weight: cell.weight / peak })) : null),
    [overlay, heatOn, heatCells, peak],
  );

  const driver = selected?.kind === "driver" ? drivers.find((row) => row.driver_id === selected.id) ?? null : null;
  const ride = selected?.kind === "ride" ? rides.find((row) => row.ride_id === selected.id) ?? null : null;
  useBackLayer(Boolean(driver || ride), () => onSelect(null));

  return (
    <div className={cn("ad-lmv", compact && "compact")} data-testid={compact ? "home-live-map" : "live-map"}>
      <LiveCanvas
        center={CENTER[country]}
        country={country}
        still={compact}
        drivers={drivers}
        rides={rides}
        selected={selected}
        onSelect={onSelect}
        heat={heatPoints}
        compact={compact}
      />

      {/* **العدّادُ ثمّ الأدواتُ في عمودٍ واحد** (١٥/١٢، مقيسٌ على ٣٦٠ بخطٍّ ١٣٠٪): كانت الأدواتُ ثابتةً على ٥٢ من الأعلى، والعدّادُ يلتفّ سطرين
          بالخطّ الكبير فاختفى «تنتظر» تحت «الحرارة». في الشاشة المصغّرة تبقى الأدواتُ في الأسفل كما هي */}
      <div className="ad-lmv-top">
        {late ? (
          <span className="ad-lmv-late" role="status" data-testid="live-late">
            <i aria-hidden="true" />
            جارٍ التحديث…
          </span>
        ) : null}
        {counts ? (
          <div className="ad-lmv-counts" aria-label="العدّاد">
            <span className="ad-lmv-count">
              <b>{digits(String(counts.online_drivers))}</b> متّصلون الآن
            </span>
            {quiet > 0 ? (
              <span className="ad-lmv-count" title="هاتفُهم صامتٌ منذ أقلَّ من ساعة ولم يوقفوا بأيديهم — باهتون بوقت آخر ظهور، ولا يُحسبون متّصلين">
                <b>{digits(String(quiet))}</b> هاتفُه صامت
              </span>
            ) : null}
            <span className="ad-lmv-count">
              <b>{digits(String(counts.active_rides))}</b> رحلاتٌ جارية
            </span>
            <span className={cn("ad-lmv-count", counts.waiting_requests > 0 && "warn")}>
              <b>{digits(String(counts.waiting_requests))}</b> تنتظر
            </span>
          </div>
        ) : null}
        {hidden > 0 ? (
          <span className="ad-lmv-count warn" data-testid="live-hidden">
            <b>{digits(String(hidden))}</b> أخفتهم أزرارُ الطبقات
          </span>
        ) : null}
        {!compact ? (
          <div className="ad-lmv-tools">
            {overlay === null ? <HeatControl heat={heat} compact={compact} /> : null}
            <FullscreenButton />
          </div>
        ) : null}
      </div>

      {compact ? (
        <div className="ad-lmv-tools">
          <HeatControl heat={heat} compact={compact} />
          <Link to="/live-map" className="ad-lmv-btn" aria-label="ملء الشاشة" data-testid="live-map-fullscreen">
            <Icon name="open_in_new" />
            <span>ملء الشاشة</span>
          </Link>
        </div>
      ) : null}

      {!compact ? (
        <div className="ad-lmv-legend" aria-hidden="true">
          <span><i className="dot free" />متاح</span>
          <span><i className="dot pickup" />إلى الراكب</span>
          <span><i className="dot ride" />في رحلة</span>
          <span><i className="dot wait" />طلبٌ ينتظر</span>
          <span><i className="dot stale" />بثُّه توقّف</span>
        </div>
      ) : null}

      {driver ? (
        <div className="ad-lmv-card" role="dialog" aria-label={driver.name} data-testid="live-driver-card">
          <div className="ad-lmv-card-top">
            <span className="ad-lmv-card-name">{driver.is_test ? `تجربة — ${driver.name}` : driver.name}</span>
            <span className={cn("ad-lmv-state", driver.state)}>{STATE_LABEL[driver.state]}</span>
            <button type="button" className="ad-round ad-round-sm" aria-label="إغلاق" onClick={() => onSelect(null)}>
              <Icon name="close" />
            </button>
          </div>
          <span className="ad-lmv-card-line">
            {driver.state === "silent" && driver.seconds_since_update !== null ? `آخرُ ظهورٍ ${agoLabel(driver.seconds_since_update)} · ` : ""}
            {[driver.vehicle, CATEGORY_LABEL[driver.vehicle_category] ?? driver.vehicle_category, driver.plate_number]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <div className="ad-lmv-card-actions">
            <button
              type="button"
              className="ad-lmv-btn primary"
              onClick={() => navigate(`/drivers?q=${encodeURIComponent(driver.phone)}&open=${driver.driver_id}`)}
            >
              <Icon name="person" />
              <span>ملفُّ الكبتن</span>
            </button>
            {driver.ride_id ? (
              <button type="button" className="ad-lmv-btn" onClick={() => navigate(`/rides?open=${driver.ride_id}`)}>
                <Icon name="route" />
                <span>رحلتُه</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : ride ? (
        <div className="ad-lmv-card" role="dialog" aria-label="رحلة" data-testid="live-ride-card">
          <div className="ad-lmv-card-top">
            <span className="ad-lmv-card-name">{RIDE_LABEL[ride.status] ?? ride.status}</span>
            {ride.is_test ? <span className="ad-lmv-state stale">تجربة</span> : null}
            <button type="button" className="ad-round ad-round-sm" aria-label="إغلاق" onClick={() => onSelect(null)}>
              <Icon name="close" />
            </button>
          </div>
          <span className="ad-lmv-card-line">{sinceLabel(ride.created_at)}</span>
          <div className="ad-lmv-card-actions">
            <button type="button" className="ad-lmv-btn primary" onClick={() => navigate(`/rides?open=${ride.ride_id}`)}>
              <Icon name="route" />
              <span>فتحُ الرحلة</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** **ملءُ الشاشة والرجوعُ منه** (أمرُ المالك ١٩/١٢ §٢) — الخريطةُ في الصفحة أصغر، وهذا الزرُّ يكبّر بطاقتَها وحدَها (`.ad-live-map`) */
/** **على الهاتف: ملءُ الشاشة داخل الصفحة لا بواجهة المتصفّح** (أمرُ المالك ٢٠/١٢ §ج١). في غلاف التطبيق (Capacitor) يفتح
 *  `requestFullscreen` الخريطةَ في عرضٍ منفصلٍ لا يعرف شريطَ الحالة، فوقع العدّادُ وزرّا «الحرارة» و«رجوع» تحت الساعة والأيقونات.
 *  **فالبطاقةُ تُكبَّر بصنفٍ** (`ad-map-full`) يحسب حافّةَ الأمان كما تحسبها صفحاتُ اللوحة كلُّها (`--t2-safe-top`)،
 *  **وزرُّ الرجوع في الهاتف يخرج منه** كما يُغلق كلَّ طبقة. والحاسوبُ على ملء الشاشة الحقيقيّ كما كان. */
function inPage(): boolean {
  const native = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ?? false;
  return native || window.matchMedia?.("(pointer: coarse)").matches || !document.fullscreenEnabled;
}

const FULL_CLASS = "ad-map-full";

function FullscreenButton() {
  const [full, setFull] = useState(false);
  const [box, setBox] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const leavePage = () => {
    box?.classList.remove(FULL_CLASS);
    document.documentElement.classList.remove(`${FULL_CLASS}-open`);
    setBox(null);
    setFull(false);
    // **الخريطةُ تعيد قياسَ لوحها** — تغيّرُ حجم البطاقة بصنفٍ لا يطلق حدثَ تغيّر النافذة
    window.dispatchEvent(new Event("resize"));
  };
  useBackLayer(box !== null, leavePage);
  // **ولا تبقى الصفحةُ مقفلةً إن غادرها المشرفُ والخريطةُ مكبَّرة**
  useEffect(() => () => document.documentElement.classList.remove(`${FULL_CLASS}-open`), []);
  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (box) {
      leavePage();
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    const target = (event.currentTarget.closest(".ad-live-map") ?? event.currentTarget.closest(".ad-lmv")) as HTMLElement | null;
    if (!target) return;
    if (inPage()) {
      target.classList.add(FULL_CLASS);
      document.documentElement.classList.add(`${FULL_CLASS}-open`);
      setBox(target);
      setFull(true);
      window.dispatchEvent(new Event("resize"));
      return;
    }
    void target.requestFullscreen?.();
  };
  return (
    <button type="button" className={cn("ad-lmv-btn", full && "on")} onClick={toggle} data-testid="map-fullscreen">
      <Icon name={full ? "close" : "open_in_new"} />
      <span>{full ? "رجوع" : "ملء الشاشة"}</span>
    </button>
  );
}

/** **زرُّ الحرارة ومحدِّداه** — التشغيلُ والطبقةُ والمدّةُ تُذكر لصاحب الجلسة (`useHeatPrefs`) */
function HeatControl({ heat, compact = false }: { heat: LiveHeatState; compact?: boolean }) {
  const { prefs, setPrefs } = heat;
  return (
    <div className="ad-lmv-heat">
      <button
        type="button"
        className={cn("ad-lmv-btn", prefs.on && "on")}
        aria-pressed={prefs.on}
        onClick={() => setPrefs({ on: !prefs.on })}
        data-testid="live-heat-toggle"
      >
        <Icon name="local_fire_department" />
        <span>{prefs.on ? "الحرارة: تعمل" : "الحرارة: مطفأة"}</span>
      </button>
      {prefs.on && !compact ? (
        <div className="ad-lmv-heat-panel">
          <div className="ad-lmv-seg" role="group" aria-label="الطبقة">
            {(Object.keys(LAYER_LABEL) as LiveHeatLayer[]).map((layer) => (
              <button
                key={layer}
                type="button"
                className={cn(prefs.layer === layer && "on")}
                aria-pressed={prefs.layer === layer}
                onClick={() => setPrefs({ layer })}
              >
                {LAYER_LABEL[layer]}
              </button>
            ))}
          </div>
          <div className="ad-lmv-seg" role="group" aria-label="المدّة">
            {(Object.keys(PERIOD_LABEL) as LiveHeatPeriod[]).map((period) => (
              <button
                key={period}
                type="button"
                className={cn(prefs.period === period && "on")}
                aria-pressed={prefs.period === period}
                onClick={() => setPrefs({ period })}
              >
                {PERIOD_LABEL[period]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** «منذ كم» بالدقائق — والرقمُ من فرقٍ زمنيّ لا مالٍ، فتعريبُه عرضٌ لا حساب. */
export function sinceLabel(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return `منذ ${digits(String(Math.floor(seconds)))} ث`;
  return `منذ ${digits(String(Math.floor(seconds / 60)))} د`;
}
