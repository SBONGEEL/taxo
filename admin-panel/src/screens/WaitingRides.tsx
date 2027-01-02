/** **الركّابُ المنتظرون و«أرسل لهذا الكابتن»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني، البند ٢).
 *
 * القائمةُ من ينتظر الآن (ومن انتهى بحثُه للتوّ)، وضغطةٌ تعرض الكباتنَ من الأقرب مع خريطةٍ وبحث. **والإرسالُ اقتراحٌ يصل الكابتنَ بطاقةً وهو
 * يقرّر** — والنتيجةُ تظهر في مكانها: وصلته، قَبِل، رفض، انتهى الوقت. والقواعدُ كلُّها في الخادم (`services/captain_sends.py`)، وما هنا عرضُها.
 *
 * **ولا «لا يمكن» وحدَها** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦): كلُّ سببٍ معه حلُّه بضغطة (`row.way`)، ومن خارج النطاق يُرسَل بموافقة الراكب بالهاتف
 * ولو كان تطبيقُه لا يسأله.
 */
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { listRideCaptains, listWaitingRides, sendCaptain, withdrawSend } from "@/api/endpoints";
import type { CaptainCandidate, CaptainSendRow, LiveActiveRide, LiveDriver, VehicleCategory, WaitingRide } from "@/api/types";
import { LiveCanvas, type LiveSelection } from "@/components/LiveCanvas";
import { CATEGORY_LABEL } from "@/components/LiveMapView";
import { Shell } from "@/components/Shell";
import { TableSearch } from "@/components/Table";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { useNarrow } from "@/components/ui/Sheet";
import { useBackLayer } from "@/lib/back-layers";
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
      return { text: send.reason ? `أُلغي الإرسال إلى ${name}` : `انتهى الطلب قبل جواب ${name}`, tone: "muted" };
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
      {actsAsOwner && !(narrow && ride) ? (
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

const km = (row: CaptainCandidate) => (row.distance_km === null ? null : `${n(row.distance_km)} كم`);

/** **ما يُفعل بهذا الكابتن** — زرٌّ أو زرّان، ولا صفَّ بلا زرّ */
function CaptainActions({
  row,
  ride,
  locked,
  busy,
  onSend,
  onAgreed,
}: {
  row: CaptainCandidate;
  ride: WaitingRide;
  locked: boolean;
  busy: boolean;
  onSend: (extra?: { again?: boolean }) => void;
  onAgreed: () => void;
}) {
  const callCaptain = row.phone ? <Call phone={row.phone}>اتصل به</Call> : null;
  const callRider = ride.rider_phone ? <Call phone={ride.rider_phone}>اتصل بالراكب</Call> : null;
  const off = locked || busy;
  if (row.reason) {
    return (
      <>
        {row.way === "open_captain" ? (
          <Link className="ad-btn ad-btn-sm ad-btn-secondary" to={`/drivers?open=${row.driver_id}`}>
            افتح ملفه
          </Link>
        ) : null}
        {row.way === "call_rider" ? callRider : callCaptain}
        {row.way === "resend" ? (
          <Button size="sm" loading={busy} disabled={off} onClick={() => onSend({ again: true })}>
            وافق، أرسل من جديد
          </Button>
        ) : null}
      </>
    );
  }
  if (row.ask_by_phone) {
    return (
      <>
        {callRider}
        <Button size="sm" loading={busy} disabled={off} onClick={onAgreed}>
          وافق الراكب، أرسل الكابتن
        </Button>
      </>
    );
  }
  return (
    <>
      {row.online ? null : callCaptain}
      <Button size="sm" loading={busy} disabled={off} onClick={() => onSend()}>
        {row.online ? "أرسل لهذا الكابتن" : "أرسل له إشعاراً"}
      </Button>
      {row.outside ? (
        <Button size="sm" variant="secondary" disabled={off} onClick={onAgreed}>
          وافق الراكب بالهاتف
        </Button>
      ) : null}
    </>
  );
}

function Call({ phone, children }: { phone: string; children: string }) {
  return (
    <a className="ad-btn ad-btn-sm ad-btn-secondary" href={`tel:${phone.replace(/\s+/g, "")}`}>
      {children}
    </a>
  );
}

function Send({ ride, onSent }: { ride: WaitingRide; onSent: () => void }) {
  const search = useSearch();
  const { data, error, refresh } = usePoll(() => listRideCaptains(ride.id, search.term), REFRESH_MS * 2, `${ride.id}:${search.term}`);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** الكابتنُ الذي يؤكّد المشرفُ موافقةَ الراكب عليه */
  const [agreeing, setAgreeing] = useState<CaptainCandidate | null>(null);
  useEffect(() => {
    setPicked(null);
    setFailed(null);
    setAgreeing(null);
  }, [ride.id]);
  const waiting = ride.sends.find((send) => OPEN.has(send.state)) ?? null;
  const left = useTicking(ride.seconds_left, -1);

  const run = async (key: string, work: () => Promise<unknown>, captain?: CaptainCandidate) => {
    setBusy(key);
    setFailed(null);
    try {
      await work();
      setAgreeing(null);
    } catch (caught) {
      // القائمةُ أقدمُ من جواب الخادم بلحظة ⇐ يُفتح التأكيدُ نفسُه لا رسالة
      if (captain && caught instanceof ApiError && caught.code === "captain_needs_rider_ok") setAgreeing(captain);
      else {
        setAgreeing(null);
        setFailed(caught instanceof ApiError ? caught.message : "تعذّر الإرسال — أعد المحاولة");
      }
    } finally {
      setBusy(null);
      onSent();
      refresh();
    }
  };
  const send = (captain: CaptainCandidate, extra?: { rider_agreed?: boolean; again?: boolean }) =>
    void run(captain.driver_id, () => sendCaptain(ride.id, captain.driver_id, extra), captain);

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

  const captainRow = (row: CaptainCandidate) => (
    <li key={row.driver_id} id={`captain-${row.driver_id}`} className={row.driver_id === picked ? "ad-wait-cap on" : "ad-wait-cap"}>
      <span className="ad-wait-cap-main">
        <b>
          <i className={row.online ? "ad-wait-dot on" : "ad-wait-dot"} aria-hidden="true" />
          {row.name}
        </b>
        <span>
          {row.distance_km !== null ? `${km(row)} · نحو ${n(row.minutes ?? 1)} د` : "مكانه غير معروف"}
          {row.missed ? " · فاته هذا الطلب" : ""}
        </span>
        {row.reason ? (
          <span className="ad-wait-why">{row.reason}</span>
        ) : row.outside ? (
          <span className="ad-wait-why">{row.ask_by_phone ? "خارج النطاق — خذ موافقة الراكب بالهاتف" : "خارج النطاق — نسأل الراكب أولاً"}</span>
        ) : null}
        {row.vehicle ? (
          <span>
            {row.vehicle}
            {row.plate ? ` · ${row.plate}` : ""}
          </span>
        ) : null}
      </span>
      <span className="ad-wait-acts">
        <CaptainActions
          row={row}
          ride={ride}
          locked={waiting !== null || busy !== null || ride.state === "taken"}
          busy={busy === row.driver_id}
          onSend={(extra) => send(row, extra)}
          onAgreed={() => setAgreeing(row)}
        />
      </span>
    </li>
  );
  const groups = [
    { title: "متصلون الآن", rows: shown.filter((row) => row.online) },
    { title: "غير متصلين", rows: shown.filter((row) => !row.online) },
  ].filter((group) => group.rows.length > 0);

  return (
    <section className="ad-wait-send" aria-label={`كباتن طلب ${ride.rider_name}`} data-testid="waiting-send">
      <div className="ad-wait-now">
        <b>{ride.rider_name}</b>
        <span className="ad-tone-muted">
          {ride.state === "taken" ? "قُبل الطلب" : ride.state === "ended" ? `انتهى البحث — يبقى هنا ${clock(left)}` : `بقي من البحث ${clock(left)}`}
        </span>
      </div>
      {ride.state === "ended" && !waiting ? (
        <p className="ad-wait-hint">
          {ride.rider_reachable
            ? "انتهى بحثه. أرسل كابتناً فنسأل الراكب، وتبدأ الرحلة حين يطلبها من جديد."
            : "انتهى بحثه والإشعارات لا تصله. اتصل به ليطلب من جديد، وأرسل كابتناً يصله طلبه أولاً."}
        </p>
      ) : null}
      <div className="ad-wait-acts">
        {ride.rider_phone ? <Call phone={ride.rider_phone}>اتصل بالراكب</Call> : null}
        {waiting ? (
          <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void run("withdraw", () => withdrawSend(ride.id))}>
            ألغِ الإرسال واختر غيره
          </Button>
        ) : null}
      </div>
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
        <p className="ad-home-empty">
          {search.term ? "لا كابتن بهذا الاسم أو الرقم" : "لا كابتن معروف المكان قرب هذا الطلب. ابحث عن كابتن باسمه أو رقمه فوق، أو اتصل بالراكب."}
        </p>
      ) : (
        groups.map((group) => (
          <div key={group.title}>
            <p className="ad-wait-group">{group.title}</p>
            <ul className="ad-wait-caps">{group.rows.map(captainRow)}</ul>
          </div>
        ))
      )}
      {agreeing ? (
        <Modal title="وافق الراكب على هذا الكابتن؟" onClose={() => setAgreeing(null)}>
          <p className="ad-wait-hint" data-testid="rider-agreed-facts">
            {agreeing.name} يبعد {km(agreeing) ?? "مسافة غير معروفة"}
            {agreeing.minutes !== null ? ` ويصل بعد نحو ${n(agreeing.minutes)} دقيقة` : ""}. يُسجَّل اسمك ووقت التأكيد.
          </p>
          <div className="ad-modal-actions">
            <Button variant="secondary" size="md" onClick={() => setAgreeing(null)}>
              رجوع
            </Button>
            <Button size="md" loading={busy === agreeing.driver_id} onClick={() => send(agreeing, { rider_agreed: true })}>
              نعم، أرسل الكابتن
            </Button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
