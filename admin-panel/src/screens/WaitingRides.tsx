/** **الركّابُ المنتظرون و«أرسل لهذا الكابتن»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢).
 *
 * القائمةُ من ينتظر الآن (ومن انتهى بحثُه للتوّ)، وضغطةٌ تعرض الكباتنَ من الأقرب مع خريطةٍ وبحث. **والإرسالُ اقتراحٌ يصل الكابتنَ بطاقةً وهو
 * يقرّر** — والنتيجةُ تظهر في مكانها: وصلته، قَبِل، رفض، انتهى الوقت. والقواعدُ كلُّها في الخادم (`services/captain_sends.py`)، وما هنا عرضُها.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { listRideCaptains, listWaitingRides, sendCaptain } from "@/api/endpoints";
import type { CaptainCandidate, CaptainSendRow, LiveActiveRide, LiveDriver, VehicleCategory, WaitingRide } from "@/api/types";
import { LiveCanvas, type LiveSelection } from "@/components/LiveCanvas";
import { CATEGORY_LABEL } from "@/components/LiveMapView";
import { Shell } from "@/components/Shell";
import { TableSearch } from "@/components/Table";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useNarrow } from "@/components/ui/Sheet";
import { useBackLayer } from "@/lib/back-layers";
import { useConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { money } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { usePoll } from "@/lib/poll";
import { useSearch } from "@/lib/search";
import { digits } from "@/lib/utils";

const REFRESH_MS = 4_000;
/** ما زال يُنتظر جوابُه — فلا يُرسل إلى غيره */
const OPEN = new Set(["waiting_rider", "sent", "notified", "on_screen"]);

const n = (value: number | string) => digits(String(value));
const clock = (seconds: number) => `${n(Math.floor(seconds / 60))}:${n(String(seconds % 60).padStart(2, "0"))}`;

export function sendLine(send: CaptainSendRow): { text: string; tone: Tone } {
  const name = send.driver_name;
  switch (send.state) {
    case "waiting_rider":
      return { text: `سألنا الراكب — وحين يطلب من جديد يصل طلبه ${name} أولاً`, tone: "warn" };
    case "sent":
      return { text: `يُرسل إلى ${name}…`, tone: "warn" };
    case "notified":
      return { text: `وصل ${name} إشعار ولم يفتحه بعد`, tone: "warn" };
    case "on_screen":
      return { text: send.reached ? `وصلت البطاقة ${name} — ننتظر جوابه` : `أُرسلت البطاقة إلى ${name}`, tone: "warn" };
    case "accepted":
      return { text: `قَبِل ${name} الرحلة`, tone: "ok" };
    case "declined":
      return { text: `رفض ${name}`, tone: "danger" };
    case "expired":
      return { text: `انتهى الوقت ولم يردّ ${name}`, tone: "danger" };
    case "unfit":
      return { text: `لم تصل ${name}: ${send.reason ?? ""}`, tone: "danger" };
    default:
      return { text: `انتهى الطلب قبل جواب ${name}`, tone: "muted" };
  }
}

const categoryName = (key: string) => (CATEGORY_LABEL as Record<string, string>)[key] ?? key;

export function WaitingRidesScreen() {
  const { country } = useCountry();
  const actsAsOwner = useActsAsOwner();
  const [tests, setTests] = useState(false);
  const { data: rides, error, refresh } = usePoll(() => listWaitingRides(country, tests || undefined), REFRESH_MS, `${country}:${tests}`);
  const [params, setParams] = useSearchParams();
  const narrow = useNarrow();
  const openId = params.get("ride");
  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("ride", id);
    else next.delete("ride");
    setParams(next, { replace: true });
  };
  const ride = rides?.find((row) => row.id === openId) ?? null;
  // **زرُّ الرجوع في الهاتف يعود إلى القائمة** لا إلى الرئيسيّة
  useBackLayer(narrow && ride !== null, () => open(null));

  const list = (
    <div className="ad-wait-list" data-testid="waiting-list">
      {rides === null ? (
        error ? null : <Spinner />
      ) : rides.length === 0 ? (
        <p className="ad-home-empty">لا أحد ينتظر كابتناً الآن. تتحدّث القائمة وحدها.</p>
      ) : (
        rides.map((row) => <RideCard key={row.id} ride={row} on={row.id === openId} onOpen={() => open(row.id)} />)
      )}
    </div>
  );

  return (
    <Shell title="ركّاب ينتظرون كابتناً" subtitle="اختر طلباً ثم أرسله إلى كابتن قريب — والكابتن يقبل أو يرفض">
      <ErrorNote message={error} />
      {actsAsOwner ? (
        <label className="ad-wait-tests">
          <input type="checkbox" checked={tests} onChange={(event) => setTests(event.target.checked)} /> حسابات التجربة وحدها
        </label>
      ) : null}
      {openId && rides && !ride ? <SuccessNote message="هذا الطلب لم يعد ينتظر" /> : null}
      {narrow ? (
        ride ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => open(null)}>
              كلُّ المنتظرين
            </Button>
            <Send ride={ride} onSent={refresh} />
          </>
        ) : (
          list
        )
      ) : (
        <div className="ad-wait-split">
          {list}
          {ride ? <Send ride={ride} onSent={refresh} /> : <p className="ad-home-empty">اختر طلباً لعرض الكباتن الأقرب إليه.</p>}
        </div>
      )}
    </Shell>
  );
}

/** ساعةٌ تعدّ بين سؤالين — والخادمُ يصحّحها */
function useTicking(seconds: number, step: 1 | -1): number {
  const [state, setState] = useState({ base: seconds, at: Date.now(), now: Date.now() });
  useEffect(() => setState({ base: seconds, at: Date.now(), now: Date.now() }), [seconds]);
  useEffect(() => {
    const timer = window.setInterval(() => setState((current) => ({ ...current, now: Date.now() })), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, state.base + step * Math.floor((state.now - state.at) / 1000));
}

function RideCard({ ride, on, onOpen }: { ride: WaitingRide; on: boolean; onOpen: () => void }) {
  const waited = useTicking(ride.waiting_seconds, 1);
  const last = ride.sends[0] ? sendLine(ride.sends[0]) : null;
  return (
    <button type="button" className={on ? "ad-wait-ride on" : "ad-wait-ride"} aria-pressed={on} onClick={onOpen} data-testid="waiting-ride">
      <span className="ad-wait-head">
        <b>{ride.rider_name}</b>
        <span className="ad-wait-clock">{clock(waited)}</span>
      </span>
      <span className="ad-wait-route">من {ride.pickup.address ?? "نقطة على الخريطة"}</span>
      <span className="ad-wait-route">إلى {ride.dropoff.address ?? "نقطة على الخريطة"}</span>
      <span className="ad-chips">
        <Badge>{categoryName(ride.vehicle_category)}</Badge>
        <Badge>{money(ride.fare, ride.currency)}</Badge>
        <Badge>{ride.offered === 0 ? "لم يُعرض على أحد بعد" : `عُرض على ${n(ride.offered)}`}</Badge>
        {ride.refused ? <Badge tone="warn">رفضه {n(ride.refused)}</Badge> : null}
        {ride.gendered ? <Badge tone="ink">طلب نسائي</Badge> : null}
        {ride.state === "ended" ? (
          <Badge tone="danger">انتهى البحث بلا كابتن</Badge>
        ) : ride.state === "taken" ? (
          <Badge tone="ok">قُبل</Badge>
        ) : null}
      </span>
      {last ? <Badge tone={last.tone}>{last.text}</Badge> : null}
    </button>
  );
}

function Send({ ride, onSent }: { ride: WaitingRide; onSent: () => void }) {
  const search = useSearch();
  const { data, error, refresh } = usePoll(() => listRideCaptains(ride.id, search.term), REFRESH_MS * 2, `${ride.id}:${search.term}`);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    setPicked(null);
    setFailed(null);
  }, [ride.id]);
  const waiting = ride.sends.find((send) => OPEN.has(send.state)) ?? null;
  const left = useTicking(ride.seconds_left, -1);
  const { config } = useConfig();
  const token = config?.providers.mapbox?.public_token ?? null;

  const send = async (captain: CaptainCandidate) => {
    setBusy(captain.driver_id);
    setFailed(null);
    try {
      await sendCaptain(ride.id, captain.driver_id);
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "تعذّر الإرسال — أعد المحاولة");
    } finally {
      setBusy(null);
      onSent();
      refresh();
    }
  };

  const shown = data ?? [];
  const onMap: LiveDriver[] = shown
    .filter((row) => row.lat !== null && row.lng !== null)
    .map((row) => ({
      driver_id: row.driver_id,
      name: row.name,
      phone: row.phone ?? "",
      lat: row.lat as number,
      lng: row.lng as number,
      heading: null,
      vehicle_category: (row.category ?? "economy") as VehicleCategory,
      plate_number: row.plate,
      on_ride: false,
      ride_id: null,
      // المتّصلُ الصالحُ بلونه، وغيرُه خافت — والسببُ في صفّه
      state: row.online && row.reason === null ? "available" : "stale",
      seconds_since_update: null,
      is_test: false,
      vehicle: row.vehicle,
    }));
  const spot: LiveActiveRide[] = [
    {
      ride_id: ride.id,
      status: "searching",
      pickup_lat: ride.pickup.lat,
      pickup_lng: ride.pickup.lng,
      dropoff_lat: ride.dropoff.lat,
      dropoff_lng: ride.dropoff.lng,
      driver_id: null,
      created_at: ride.created_at,
      is_test: false,
    },
  ];
  const choose = (selection: LiveSelection | null) => {
    if (selection?.kind !== "driver") return;
    setPicked(selection.id);
    document.getElementById(`captain-${selection.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  return (
    <section className="ad-wait-send" aria-label={`كباتن طلب ${ride.rider_name}`} data-testid="waiting-send">
      <div className="ad-wait-now">
        <b>{ride.rider_name}</b>
        {ride.rider_phone ? (
          <a className="ad-ltr" dir="ltr" href={`tel:${ride.rider_phone}`}>
            {ride.rider_phone}
          </a>
        ) : null}
        <span className="ad-tone-muted">
          {ride.state === "taken" ? "قُبل الطلب" : ride.state === "ended" ? `انتهى البحث — يبقى هنا ${clock(left)}` : `بقي من البحث ${clock(left)}`}
        </span>
      </div>
      {ride.state === "ended" && !waiting ? (
        <p className="ad-wait-hint">انتهى بحثه. إن أرسلت كابتناً نسأل الراكب أولاً، ولا تبدأ رحلة إلا إذا طلبها من جديد.</p>
      ) : null}
      <div aria-live="polite" className="ad-wait-results">
        {ride.sends.map((row) => {
          const line = sendLine(row);
          return (
            <Badge key={row.id} tone={line.tone}>
              {line.text}
            </Badge>
          );
        })}
      </div>
      <ErrorNote message={failed ?? error} />
      <div className="ad-wait-map">
        <LiveCanvas
          token={token}
          center={{ lat: ride.pickup.lat, lng: ride.pickup.lng }}
          drivers={onMap}
          rides={spot}
          selected={picked ? { kind: "driver", id: picked } : null}
          onSelect={choose}
        />
      </div>
      <TableSearch value={search.text} onChange={search.setText} placeholder="ابحث باسم الكابتن أو رقمه…" />
      {data === null ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <p className="ad-home-empty">{search.term ? "لا كابتن بهذا الاسم أو الرقم" : "لا كابتن معروف المكان قرب هذا الطلب"}</p>
      ) : (
        <ul className="ad-wait-caps">
          {shown.map((row) => (
            <li key={row.driver_id} id={`captain-${row.driver_id}`} className={row.driver_id === picked ? "ad-wait-cap on" : "ad-wait-cap"}>
              <span className="ad-wait-cap-main">
                <b>
                  <i className={row.online ? "ad-wait-dot on" : "ad-wait-dot"} aria-hidden="true" />
                  {row.name}
                </b>
                <span>
                  {row.online ? "متصل" : "غير متصل"}
                  {row.distance_km !== null ? ` · ${n(row.distance_km)} كم · نحو ${n(row.minutes ?? 1)} د` : " · مكانه غير معروف"}
                  {row.missed ? " · فاته هذا الطلب" : ""}
                </span>
                {row.vehicle ? (
                  <span>
                    {row.vehicle}
                    {row.plate ? ` · ${row.plate}` : ""}
                  </span>
                ) : null}
              </span>
              {row.reason ? (
                <Badge tone="warn">{row.reason}</Badge>
              ) : (
                <Button
                  size="sm"
                  loading={busy === row.driver_id}
                  disabled={waiting !== null || busy !== null || ride.state === "taken"}
                  onClick={() => void send(row)}
                >
                  أرسل لهذا الكابتن
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
