/** مقبس الكبتن — `WS /ws/driver` (SPEC القسم 10/12.2).
 *
 * **فتحُ المقبس هو نفسه مفتاح Online، وإغلاقه ينزله.** الخلفية تستدعي
 * `go_online` عند القبول وتُسقط الكبتن من الفهرس الجغرافي عند الإغلاق
 * (`ws/routes.py::driver_socket`)، فلا مفتاحَ منفصل ولا حالةَ تُخزَّن في
 * التطبيق: المقبسُ مفتوح ⇔ الكبتن متصل. ومسارا REST
 * (`/drivers/me/online|offline`) موجودان لتطبيقٍ فقد مقبسه.
 *
 * وثلاثة أشياء يفعلها هذا الملف ولا يفعلها غيره:
 *
 * - **يفتح المقبس بنفس `device_id`** الذي سجّل رمز الجهاز. بغيره تصل بطاقةُ
 *   الطلب مرتين: على الشاشة ومن نظام التشغيل (القسم 10/12.8).
 * - **يبثّ الموقع بسياسة الخادم** (§٧٥-ج، كانت كلَّ ثلاث ثوانٍ): متاحٌ كلَّ ١٥–٤٥ ثانية، في الطريق كلَّ ١٠، **وفي الرحلة نقطةٌ كلَّ
 *   ثانيتين تُرسل دفعةً كلَّ ١٥** فلا تقصر مسافةُ الأجرة؛ **والساكنُ لا يرسل** حتى يبتعد ثلاثين متراً، ونبضتُه تُبقيه حاضراً.
 *   وأوّلُ بثِّ موقعٍ هو ما يُدخله الفهرس — `is_online` وحده لا يكفي.
 * - **يعيد الاتصال بتباعدٍ متزايد**، ويترك للمستدعي استرجاع الحالة عبر REST
 *   عند كل اتصالٍ ناجح.
 *
 * ولا يقرأ التوكن من التخزين بنفسه: يأخذه عند كل محاولة، فيلتقط المجدَّد بدل
 * أن يعيد المحاولة بتوكنٍ انتهى.
 */

import { WS_URL, refreshNow, tokens } from "@/api/client";
import { liveness, renewsPresence } from "@/lib/socket-liveness";
import { afterUnauthorized } from "@/lib/socket-rejection";
import { reportLocationOverRest, reportPointsOverRest } from "@/api/endpoints";
import { onlineService } from "@/lib/online-service";
import type { OfferDiscount, OfferNet, Ride } from "@/api/types";
import { deviceId } from "@/lib/device";
import { demoSubscribe } from "@/demo/engine";
import { demoActive } from "@/demo/mode";
import type { TripCommsEvent } from "@/lib/trip-comms"; import { tr } from "@/lib/i18n";

export type DriverSocketEvent =
  // **`missed_offers`**: طلباتٌ انقضت وهو منقطع ولم تُقَل له بعد (`lib/missed-offer.ts`) — وغائبٌ حين لا شيء، أو من خادمٍ أقدم
  | { type: "connected"; active_ride: Ride | null; missed_offers?: string[] }
  | {
      type: "ride_offer";
      ride: Ride;
      distance_to_pickup_km: number;
      expires_in_seconds: number;
      /** **خصمُ عرض الراكب قبل القبول** (§١١٤-د) — مقدارُه ومن يتحمّله وصافيك؛ وغائبٌ بلا عرض */
      offer_discount?: OfferDiscount;
      /** **صافيك وأسبابُ الإضافة قبل القبول** (§١٤٥/٥) — وغائبٌ حيث لا عمولةَ ولا إضافة */
      offer_net?: OfferNet;
    }
  | { type: "offer_expired"; ride_id: string; missed?: boolean }
  | {
      type:
        | "driver_assigned"
        | "driver_arrived"
        | "ride_started"
        | "ride_completed"
        | "ride_cancelled"
        // **«غيّر الراكبُ الوجهة»** (SPEC §١٠٩-أ/٥) — الرحلةُ بوجهتها وأجرتها الجديدتين؛ والبلاغُ المرئيُّ يصل `notice` من الخلفيّة
        | "ride_destination_changed";
      ride: Ride;
    }
  | {
      type: "document_approved" | "document_rejected";
      review_note: string | null;
    }
  // أدخل الراكب مرجع حوالته — الحمولة ما تحتاجه بطاقة التأكيد لا الدفعة
  // كاملة، ولا هوية راكبٍ فيها كما لا هوية في بطاقة الطلب
  | {
      type: "cliq_transfer_submitted";
      ride_id: string;
      payment_id: string;
      amount: string;
      currency: string;
      transfer_reference: string;
      expires_at: string | null;
    }
  // **بلاغٌ لما لا يُرسم من حدثٍ له** (§٦١-ل/٣) — الحمولةُ نفسُها التي يحملها إشعارُه
  | { type: "notice"; title: string; body: string; data: Record<string, string> }
  // **محادثةُ الرحلة ومكالمتُها** (§٦٦) — على المقبس نفسِه، وطبقتُها في `lib/comms.tsx`
  | TripCommsEvent
  | { type: "error"; detail: string };
// ولا عضوَ جامع `{ type: string }` في الاتحاد: وجودُه يجعل كل فرعٍ في
// `switch` غيرَ مُضيَّق فيصير كلُّ حقلٍ `unknown`. والأحداثُ غيرُ المعروفة
// تسقط في `default` وقتَ التشغيل — وهو ما نريده بالضبط.

interface Options {
  onEvent: (event: DriverSocketEvent) => void;
  /** بعد كل اتصالٍ **قبله الخادم** — مكانُ الاسترجاع عبر REST، ومن هنا وحدَه «متصل». */
  onOpen?: () => void;
  /** بإغلاقٍ نهائي أو مؤقت — عليه تُرسم حالة «متصل/غير متصل». */
  onClose?: (permanent: boolean) => void;
  /** رفضٌ من الخلفية (غير معتمد، بلا مركبة، بلا اشتراك) برسالته العربية. */
  onRejected?: (reason: string) => void;
}

const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 15_000;

/** **دورةُ القرار** (§٧٥-ج) — كلَّ ثانيةٍ يُسأل: أحان إرسالٌ في هذه الحال؟ والقرارُ لا الإرسال: أكثرُ الدورات لا ترسل شيئاً. */
const TICK_MS = 1_000;
/** **نبضةُ الخدمة الأمامية من الدورة** لا من الإرسال — فالإرسالُ صار متباعداً (حتى ٦٠ ثانيةً للساكن)، وفاصلُ بثِّ الخدمة الأصليّةِ
 *  ٢٠ ثانية (`OnlineService.BROADCAST_MS`) يُعاد تسليحُه بكلِّ نبضة: **فما دامت دورةُ الويب حيّةً لا تبثّ الخدمةُ شيئاً**، وإن خنق
 *  النظامُ مؤقّتاتِ الويب سكتت النبضةُ فبثّت الخدمةُ ثمّ قلبت إشعارَها كما كانت. */
const PULSE_MS = 10_000;
/** كم يُنتظر إقرارُ دفعة الرحلة الأخيرة قبل الإنهاء — ثمّ REST */
const FLUSH_ACK_MS = 3_000;

/** **سياسةُ البثّ** (§٧٥-ج) — تصل مع «connected» وحيّةً بعده (`broadcast_policy`)، **ولا تُكتب قيمُها هنا إلا افتراضاً قبل وصولها**
 *  (قيمُ ترحيلة الخادم نفسُها). */
export interface BroadcastPolicy {
  mode: string;
  available_seconds: number;
  heading_seconds: number;
  trip_send_seconds: number;
  trip_record_seconds: number;
  move_meters: number;
  heartbeat_seconds: number;
}

const DEFAULT_POLICY: BroadcastPolicy = {
  mode: "automatic",
  available_seconds: 15,
  heading_seconds: 10,
  trip_send_seconds: 15,
  trip_record_seconds: 2,
  move_meters: 30,
  heartbeat_seconds: 60,
};

/** **حالُ الكبتن كما يبثّ بها**: متاحٌ ينتظر · في الطريق إلى الراكب (قبل البدء) · في الرحلة. */
export type BroadcastMode = "available" | "heading" | "trip";

interface TripPoint {
  lat: number;
  lng: number;
  heading: number | null;
  t: number;
}

interface Batch {
  seq: number;
  points: TripPoint[];
  /** متى أُرسلت على المقبس آخرَ مرّة — **وتُعاد إن لم يُقَرّ بها في `RESEND_MS`** لا في كلِّ دورة */
  sentAt: number;
}

/** قراءةُ موقعٍ أقدمُ من هذا تُرسل بعمرها */
const OLD_FIX_SECONDS = 15 * 60;

/** إعادةُ دفعةٍ لم يُقَرّ بها — والإقرارُ يصل في أجزاءٍ من الثانية عادةً */
const RESEND_MS = 5_000;

function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

// رموز الإغلاق من الخلفية (`ws/routes.py`): **4403 صلاحيةٌ لا تزول بإعادة الاتصال**، و**4401 جلسة** — وهي في الغالب
// رمزُ وصولٍ انتهى عمرُه لا جلسةٌ انتهت، **فتُجدَّد مرّةً قبل الحكم** (`lib/socket-rejection.ts`)
const WS_UNAUTHORIZED = 4401;
const WS_FORBIDDEN = 4403;

export class DriverSocket {
  private socket: WebSocket | null = null;
  private retries = 0;
  private timer: number | null = null;
  private ticker: number | null = null;
  private closed = false;
  /** **جُدّدت الجلسةُ لرفضٍ بـ4401 ولم يقبلنا الخادمُ بعدها** — رفضٌ ثانٍ بعدها حكمٌ لا رمزٌ منتهٍ (`socket-rejection.ts`) */
  private renewed = false;
  /** **قال الخادمُ `connected` على هذا المقبس** — وفتحُه وحدَه ليس قبولاً: الخادمُ يفتحه ثمّ يفحص الجلسةَ والاعتماد (`ws/routes.py`) */
  private accepted = false;
  // ── أحيٌّ المقبس؟ (`socket-liveness.ts`)
  private openedAt = 0;
  private heardAt = 0;
  private askedAt: number | null = null;
  private unanswered = 0;
  private answers = false;
  private lastTickAt = 0;
  private last: GeolocationPosition | null = null;
  private watch: number | null = null;
  /** طلبُ REST قائم — فلا يُتبَع بآخرَ فوقه على شبكةٍ ضعيفة */
  private restInFlight = false;
  /** **مقبسُ العرض** (SPEC §٧٦-ن/٢) — طلباتٌ محاكاة، **ولا موقعَ يُبثّ** */
  private demo: (() => void) | null = null;

  // ── البثُّ المتكيّف (§٧٥-ج)
  private policy: BroadcastPolicy = DEFAULT_POLICY;
  private mode: BroadcastMode = "available";
  /** آخرُ موقعٍ أُرسل ومتى — عليه تُقاس قاعدةُ الثلاثين متراً والفاصل */
  private sent: { lat: number; lng: number; at: number } | null = null;
  /** آخرُ إطارٍ أُرسل من أيِّ نوع — عليه تُقاس النبضة */
  private lastFrameAt = 0;
  /** **ساكنٌ ينتظر الحركة**: دورةٌ حان فيها الإرسالُ ولم يتحرّك — فأوّلُ ثلاثين متراً تُرسل فوراً */
  private holding = false;
  private lastPulseAt = 0;
  // ── نقاطُ الرحلة: تُسجَّل كلَّ `trip_record_seconds` وتُرسل دفعةً كلَّ `trip_send_seconds`، **ولا تُمحى إلا بإقرار**
  private buffer: TripPoint[] = [];
  private pending: Batch[] = [];
  private lastRecordAt = 0;
  private lastBatchAt = 0;
  private lastSeq = 0;

  constructor(private readonly options: Options) {}

  /** **ظهورُ التطبيق لصاحبه يُبلَّغ به المقبس** (§٦١-ل/٣): المقبسُ يبقى حيّاً
   *  والتطبيقُ في الخلفية — والخدمةُ الأماميةُ تُبقيه عمداً — **فكانت الخلفيةُ
   *  تحجب الإشعارَ عن هاتفٍ في الجيب**. فيُبلَّغ عند كلِّ تبدّلٍ وعند كلِّ اتصال. */
  private readonly reportVisibility = () => {
    this.send({ type: "visibility", visible: !document.hidden });
    // **عاد صاحبُه إلى الشاشة** — والهاتفُ قد نام والشبكةُ قد تبدّلت: يُسأل الخادمُ الآن لا بعد ربع دقيقة
    if (!document.hidden) this.wake();
  };

  /** **النظامُ قال إن لا شبكة** — فالمقبسُ ميتٌ الآن ولو ظنّه المتصفّحُ مفتوحاً */
  private readonly networkGone = () => {
    if (this.socket) this.lost();
  };

  /** **عادت الشبكةُ أو تبدّلت أو عاد صاحبُه**: منتظرٌ محاولتَه يحاول الآن، وقائمٌ يُسأل أحيٌّ هو. **ولا يُمسّ تجديدُ جلسةٍ جارٍ** —
   *  لا مؤقّتَ حينها، ومحاولةٌ بالرمز القديم تُرفض ثانيةً. */
  private readonly wake = () => {
    if (this.closed) return;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
      this.retries = 0;
      this.connect();
    } else if (this.accepted && this.askedAt === null) {
      this.ask();
    }
  };

  /** **وصل الطلبُ إشعاراً والمقبسُ لم يحمله** (SPEC §١٩٨) — فهو ميتٌ ولو بدا مفتوحاً: يُعاد وصلُه الآن، والخادمُ يعيد البطاقةَ مع قبوله */
  renew() {
    if (this.closed) return;
    if (this.socket) this.lost();
    this.wake();
  }

  open() {
    this.closed = false;
    if (demoActive()) {
      this.demo = demoSubscribe((event) => this.options.onEvent(event as unknown as DriverSocketEvent));
      // **والموقعُ يُراقَب في العرض أيضاً** — وهو موضعُ المحرّك لا GPS (`demo/geolocation.ts` يُركَّب قبل أن يُرسم شيء، والدخولُ
      // إلى العرض يعيد التحميل). بغيره بقي `position()` فارغاً فبقي الضيفُ على «متصل — بانتظار إشارة الموقع» أبداً ولا يرى
      // «بانتظار الطلبات» (لقطاتُ 44217012385 على iPhone وأندرويد). **ولا بثَّ**: الدورةُ (`tick`) لا تعمل في العرض فلا شيءَ يُرسل.
      this.startWatching();
      window.setTimeout(() => this.options.onOpen?.(), 0);
      return;
    }
    document.addEventListener("visibilitychange", this.reportVisibility);
    window.addEventListener("offline", this.networkGone);
    window.addEventListener("online", this.wake);
    this.startWatching();
    this.lastTickAt = Date.now();
    this.connect();
    // **الدورةُ تعمل والمقبسُ ساقط** — فالقرارُ واحدٌ والناقلُ يُختار عند الإرسال (المقبس أو REST)
    if (this.ticker === null) this.ticker = window.setInterval(() => this.tick(), TICK_MS);
  }

  close() {
    this.closed = true;
    this.demo?.();
    this.demo = null;
    this.unlisten();
    if (this.timer !== null) window.clearTimeout(this.timer);
    if (this.ticker !== null) window.clearInterval(this.ticker);
    if (this.watch !== null) navigator.geolocation?.clearWatch(this.watch);
    this.timer = this.ticker = this.watch = null;
    // **يُفصل عن مستمعيه ثمّ يُغلق**: من أوقف ثمّ بدأ سريعاً كان بلاغُ إغلاق القديم يصل بعد فتح الجديد فيُخرجه (`ride.tsx`)
    if (this.socket) {
      this.socket.onmessage = this.socket.onclose = this.socket.onerror = null;
      this.socket.close();
    }
    this.socket = null;
    this.accepted = false;
  }

  private unlisten() {
    document.removeEventListener("visibilitychange", this.reportVisibility);
    window.removeEventListener("offline", this.networkGone);
    window.removeEventListener("online", this.wake);
  }

  /** آخر موقعٍ معروف — ترسمه الخريطة قبل أول بثّ. */
  position(): GeolocationPosition | null {
    return this.last;
  }

  /** **حالُ الكبتن** — من الرحلة النشطة (`lib/ride.tsx`). الخروجُ من الرحلة يرسل ما بقي من نقاطها. */
  setMode(mode: BroadcastMode) {
    if (mode === this.mode) return;
    if (this.mode === "trip") this.cutBatch();
    this.mode = mode;
    this.holding = false;
    this.lastRecordAt = this.lastBatchAt = 0;
    // حالٌ جديدةٌ موقعُها يُرسل الآن — الراكبُ ينتظر أن يرى سيارةً تتحرّك نحوه
    this.sendLocation();
  }

  /** **قبل إنهاء الرحلة**: آخرُ النقاط تُرسل ويُنتظر إقرارُها — **فلا تقصر مسافةُ الأجرة بآخر خمسَ عشرةَ ثانية**. */
  async flushTrip(): Promise<void> {
    if (this.mode !== "trip") return;
    this.record(true);
    this.cutBatch();
    this.flushPending();
    const deadline = Date.now() + FLUSH_ACK_MS;
    while (this.pending.length && Date.now() < deadline) {
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
    // **وما لم يُقَرّ به على المقبس يُرسل بـREST وينتظر** — والفشلُ لا يمنع الإنهاء: الخادمُ يقيس بما وصله
    for (const batch of [...this.pending]) {
      try {
        await reportPointsOverRest(batch);
        this.acknowledge(batch.seq);
      } catch {
        break;
      }
    }
  }

  private startWatching() {
    if (this.watch !== null || !navigator.geolocation) return;
    this.watch = navigator.geolocation.watchPosition(
      (position) => {
        this.last = position;
      },
      // رفضُ إذن الموقع ليس عطلاً يُسقط المقبس: الكبتن يبقى متصلاً ولا
      // يدخل الفهرس الجغرافي، وهو ما ستقوله له الشاشة
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 2_000, timeout: 10_000 },
    );
    // **وأوّلُ بثٍّ لا ينتظر التقاطاً جديداً** (قِيس على S21 ٢٩/١٢/٢٠٢٦ داخل مبنى): الشاشةُ تعرف موضعَه من قراءةٍ قبل الاتّصال فتقول
    // «تستقبل الطلبات الآن»، والخادمُ لا موضعَ عنده فلا يصله طلب. فتُبذر بآخر ما يعرفه الهاتف (دقيقتان) والمراقبةُ تصحّحه
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.last ??= position;
      },
      () => undefined,
      { timeout: 10_000, maximumAge: 120_000 },
    );
  }

  private open_(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  private send(payload: { type: string } & Record<string, unknown>): boolean {
    if (!this.open_()) return false;
    this.socket!.send(JSON.stringify(payload));
    // **ما يجدّد الحضورَ في الخادم وحدَه يؤخّر النبضة** — «أأنت هناك؟» كلَّ ربع دقيقةٍ لا أثرَ لها فيه، فلو عُدّت إطاراً لما أُرسلت
    // نبضةٌ أبداً وسقط الكابتنُ الواقفُ من التوزيع بعد ثوانٍ وشاشتُه تقول «متصل» (قِيس على S21 ٢٠٢٦-١٢-٢٧)
    if (renewsPresence(payload.type)) this.lastFrameAt = Date.now();
    return true;
  }

  private fix(): { lat: number; lng: number; heading: number | null } | null {
    const position = this.last;
    if (!position) return null;
    return {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      // `heading` غائبٌ على أجهزةٍ ثابتة، و`null` أصدقُ من صفرٍ يعني «شمالاً»
      heading: Number.isFinite(position.coords.heading) ? position.coords.heading : null,
    };
  }

  /** **الدورة** (§٧٥-ج): الرحلةُ تسجّل وترسل دفعات، وما سواها يرسل بفاصله وقاعدةِ الثلاثين متراً، **والنبضةُ لكلِّ ساكن**. */
  private tick() {
    if (this.closed) return;
    const now = Date.now();
    this.checkAlive(now);
    // **والخدمةُ الأماميّةُ تقول «متصل» بهذه النبضة** — فلا تُرسل إلا على مقبسٍ قبله الخادم
    if (now - this.lastPulseAt >= PULSE_MS && this.accepted && this.open_()) {
      this.lastPulseAt = now;
      onlineService.start(this.policy.available_seconds, this.policy.heartbeat_seconds, this.policy.move_meters);
    }
    if (this.mode === "trip") {
      this.record(false);
      if (now - this.lastBatchAt >= this.policy.trip_send_seconds * 1000) this.cutBatch();
      this.flushPending();
      // **وبلا نقاطٍ** (لا إشارةَ موقعٍ في نفق) **تبقى النبضة** — فلا يسقط الحضورُ في منتصف رحلة
      if (now - this.lastFrameAt >= this.policy.heartbeat_seconds * 1000) this.heartbeat();
      return;
    }
    const fix = this.fix();
    const interval = (this.mode === "heading" ? this.policy.heading_seconds : this.policy.available_seconds) * 1000;
    if (fix) {
      if (!this.sent) {
        this.sendLocation();
        return;
      }
      const moved = meters(this.sent, fix) >= this.policy.move_meters;
      if (moved && (this.holding || now - this.sent.at >= interval)) {
        this.sendLocation();
        return;
      }
      // حان الإرسالُ ولم يتحرّك — **لا يرسل**، وأوّلُ ثلاثين متراً بعدها تُرسل فوراً
      if (!moved && now - this.sent.at >= interval) this.holding = true;
    }
    if (now - this.lastFrameAt >= this.policy.heartbeat_seconds * 1000) this.heartbeat();
  }

  /** **أحيٌّ المقبس؟** (`socket-liveness.ts`) — يُسأل الخادمُ حين يطول صمتُه، **ومن لا يجيب يُسقَط ويُعاد الوصل** فلا يبقى «متصل» كذباً */
  private checkAlive(now: number) {
    const lastTickAt = this.lastTickAt;
    this.lastTickAt = now;
    if (!this.socket) return;
    const verdict = liveness({
      now,
      lastTickAt,
      openedAt: this.openedAt,
      accepted: this.accepted,
      heardAt: this.heardAt,
      askedAt: this.askedAt,
      unanswered: this.unanswered,
      answers: this.answers,
      hidden: document.hidden,
    });
    if (verdict === "ping") this.ask();
    else if (verdict === "drop") this.lost();
  }

  private ask() {
    this.askedAt = Date.now();
    this.unanswered += 1;
    this.send({ type: "ping" });
  }

  /** **مقبسٌ مات بلا إغلاق** — يُفصل عن مستمعيه قبل أن يُغلق: إغلاقُه على شبكةٍ ميتةٍ لا يُبلَّغ إلا بعد دقائق، ثمّ يصل بلاغُه فوق
   *  المقبس الجديد فيُسقطه */
  private lost() {
    const socket = this.socket;
    if (socket) {
      socket.onmessage = socket.onclose = socket.onerror = null;
      socket.close();
    }
    this.dropped();
  }

  /** ما يُفعل بعد كلِّ انقطاعٍ عابر — أغلقه الطرفُ الآخر أو أسقطناه */
  private dropped() {
    this.socket = null;
    this.accepted = false;
    this.options.onClose?.(this.closed);
    if (this.closed) return;

    // **سقط المقبس ⇒ REST فوراً** (SPEC §10) — والدورةُ نفسُها تختاره ناقلاً حين لا مقبس (`sendLocation` · `flushPending`):
    // كبتنٌ غيرُ مرئيٍّ لا تصله رحلة، **ونقاطُ رحلةٍ لا تنتظر عودةَ المقبس**
    this.sendLocation();
    this.retryLater();
  }

  /** **قاله له التطبيق** («فاتك طلب») — فيمحوه الخادمُ ولا يعيده */
  acknowledgeMissed(rideIds: string[]) {
    this.send({ type: "missed_shown", ride_ids: rideIds });
  }

  /** موقعٌ واحدٌ الآن — **بالمقبس، وإلا بـREST** */
  private sendLocation() {
    const fix = this.fix();
    if (!fix) return;
    this.holding = false;
    // **وعمرُ القراءة معها** (أمرُ المالك ١/١/٢٠٢٧) — من توقّف GPS عنده لا يُقرأ «هنا الآن»: فوق ربع ساعةٍ يعرفه الخادمُ قديماً
    const age = Math.floor((Date.now() - (this.last?.timestamp ?? Date.now())) / 1000);
    const sentOverSocket = this.send({ type: "location", ...fix, ...(age >= OLD_FIX_SECONDS ? { age: Math.min(age, 86_400) } : {}) });
    if (!sentOverSocket) {
      if (this.restInFlight) return;
      this.restInFlight = true;
      void reportLocationOverRest(fix)
        .catch(() => undefined)
        .finally(() => {
          this.restInFlight = false;
        });
      this.lastFrameAt = Date.now();
    }
    this.sent = { lat: fix.lat, lng: fix.lng, at: Date.now() };
  }

  /** **نبضةُ «ما زلتُ متّصلاً»** — بلا موقع على المقبس؛ وبلا مقبسٍ يُرسل الموقعُ بـREST (لا بابَ نبضةٍ هناك) */
  private heartbeat() {
    if (!this.send({ type: "heartbeat" })) this.sendLocation();
  }

  /** نقطةُ رحلةٍ كلَّ `trip_record_seconds` — أو الآن (`force`) قبل الإنهاء */
  private record(force: boolean) {
    const fix = this.fix();
    const now = Date.now();
    if (!fix || (!force && now - this.lastRecordAt < this.policy.trip_record_seconds * 1000)) return;
    this.lastRecordAt = now;
    this.buffer.push({ ...fix, t: now });
  }

  /** يقطع ما سُجّل دفعةً تنتظر الإرسالَ والإقرار — **ورقمُها الوقتُ** فلا يتكرّر بعد إعادة تشغيل التطبيق */
  private cutBatch() {
    this.lastBatchAt = Date.now();
    if (!this.buffer.length) return;
    let seq = Math.max(Date.now(), this.lastSeq + 1);
    // سقفُ الخادم ١٢٠ نقطةً للدفعة — وما تراكم في انقطاعٍ أطولَ يُقسَم
    while (this.buffer.length) {
      this.pending.push({ seq, points: this.buffer.splice(0, 120), sentAt: 0 });
      this.lastSeq = seq;
      seq += 1;
    }
  }

  /** كلُّ دفعةٍ لم يُقَرّ بها تُرسل بترتيبها — على المقبس؛ **وبلا مقبسٍ أقدمُها بـREST** */
  private flushPending() {
    if (!this.pending.length) return;
    if (this.open_()) {
      const now = Date.now();
      for (const batch of this.pending) {
        if (batch.sentAt && now - batch.sentAt < RESEND_MS) continue;
        if (this.send({ type: "locations", seq: batch.seq, points: batch.points })) batch.sentAt = now;
      }
      return;
    }
    if (this.restInFlight) return;
    const batch = this.pending[0];
    this.restInFlight = true;
    void reportPointsOverRest(batch)
      .then(() => this.acknowledge(batch.seq))
      .catch(() => undefined)
      .finally(() => {
        this.restInFlight = false;
      });
  }

  private acknowledge(seq: number | null) {
    this.pending = this.pending.filter((batch) => batch.seq !== seq);
  }

  private connect() {
    const token = tokens.access();
    if (!token || this.closed) return;

    const url = new URL(`${WS_URL}/driver`);
    url.searchParams.set("token", token);
    url.searchParams.set("device_id", deviceId());

    const socket = new WebSocket(url.toString());
    this.socket = socket;
    this.accepted = this.answers = false;
    this.askedAt = null;
    this.unanswered = 0;
    this.openedAt = this.heardAt = Date.now();

    // **ولا `onopen` هنا بقصد** (قِيس ٢٠٢٦-١٢-٢٦): الخادمُ يفتح المقبسَ ثمّ يفحص الجلسةَ والاعتماد، فكان الفتحُ يقول «متصل» لحظةً لمن
    // سيُرفض، **ويصفّر حارسَ التجديد قبل كلِّ رفض**. القبولُ إطارُ `connected` وحدَه
    socket.onmessage = (message) => {
      // **كلُّ ما يصل دليلُ حياة** — ولو كان تالفاً
      this.heardAt = Date.now();
      this.askedAt = null;
      this.unanswered = 0;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(message.data) as Record<string, unknown>;
      } catch {
        // رسالةٌ تالفة لا تُسقط اتصالاً — الكبتن على الطريق
        return;
      }
      // **إطاراتُ البثّ تُستهلك هنا** ولا تصل الشاشة (§٧٥-ج)
      if (event.type === "connected") {
        if (event.broadcast) this.applyPolicy(event.broadcast as BroadcastPolicy);
        this.welcomed();
      }
      if (event.type === "pong") {
        this.answers = true;
        return;
      }
      // **«وصلتني البطاقة»** — يُقال قبل أن تُرسم: ما لم يُقَرّ به ينقضي عند الخادم «فائتاً» (`services/missed_offers.py`)
      if (event.type === "ride_offer") {
        this.send({ type: "offer_seen", ride_id: (event.ride as Ride | undefined)?.id });
      }
      if (event.type === "broadcast_policy") {
        this.applyPolicy(event as unknown as BroadcastPolicy);
        return;
      }
      if (event.type === "location_request") {
        this.sendLocation();
        return;
      }
      if (event.type === "points_ack") {
        this.acknowledge((event.seq as number | null) ?? null);
        return;
      }
      this.options.onEvent(event as unknown as DriverSocketEvent);
    };

    socket.onclose = (event) => {
      this.socket = null;
      this.accepted = false;

      // رفضٌ لسببٍ لا يزول بالمحاولة: يُبلَّغ ولا يُعاد
      if (event.code === WS_FORBIDDEN) {
        this.reject(event.reason);
        return;
      }

      // **4401 ليست نهايةً حتى تُجدَّد الجلسةُ مرّة** (أمرُ المالك ٢٠٢٦-١٢-٢٦ السابع): رمزُ الوصول ينتهي بعد نصف ساعة،
      // والمقبسُ يعيد الوصلَ بما في الذاكرة — **فكان انقطاعٌ بعد نصف ساعةٍ من آخر تجديدٍ يُخرج الكابتنَ من الاستقبال بصمت**.
      // وهو في هذه الأثناء منقطعٌ يُعاد وصلُه (`onClose(false)`): الشاشةُ والإشعارُ لا يقولان «متصل»
      if (event.code === WS_UNAUTHORIZED && !this.closed) {
        const reason = event.reason;
        this.options.onClose?.(false);
        void afterUnauthorized(this.renewed, refreshNow).then((verdict) => {
          // أوقف الاستقبالَ بيده أثناء التجديد — فلا يُعاد وصلُه
          if (this.closed) return;
          if (verdict === "permanent") {
            this.reject(reason);
          } else if (verdict === "reconnect") {
            this.renewed = true;
            this.connect();
          } else {
            this.retryLater();
          }
        });
        return;
      }

      this.dropped();
    };

    socket.onerror = () => socket.close();
  }

  /** **قبلنا الخادم** (`connected`) — ومن هنا وحدَه يُقال «متصل» */
  private welcomed() {
    this.accepted = true;
    this.retries = 0;
    this.renewed = false;
    // **والمقبسُ الجديدُ يبدأ «أمامَ صاحبه»** عند الخلفية — فيُقال له الحالُ فوراً. **ومعه أوّلُ سؤال**: جوابُه يقول إن هذا الخادمَ
    // يجيب، فيُحكم على صمته بعدها
    this.reportVisibility();
    if (this.askedAt === null) this.ask();
    // **وموقعُه الآن**: مقبسٌ جديدٌ لا حضورَ له حتى أوّلِ موقع — **وكلُّ دفعةٍ لم يُقَرّ بها تُعاد عليه**
    this.sent = null;
    this.sendLocation();
    for (const batch of this.pending) batch.sentAt = 0;
    onlineService.start(this.policy.available_seconds, this.policy.heartbeat_seconds, this.policy.move_meters);
    this.lastPulseAt = Date.now();
    this.options.onOpen?.();
  }

  /** إعادةُ الوصل بمهلةٍ تتضاعف حتى سقفها — لكلِّ انقطاعٍ عابر */
  private retryLater() {
    const delay = Math.min(RETRY_BASE_MS * 2 ** this.retries, RETRY_MAX_MS);
    this.retries += 1;
    this.timer = window.setTimeout(() => {
      // **يُمحى قبل المحاولة** — فوجودُه يعني «ينتظر»، وعليه يحكم `wake`
      this.timer = null;
      this.connect();
    }, delay);
  }

  /** **رفضٌ لا يزول بالمحاولة**: تقف الدورةُ ويُبلَّغ السببُ، ولا يُعاد الوصل */
  private reject(reason: string) {
    this.closed = true;
    this.unlisten();
    if (this.ticker !== null) window.clearInterval(this.ticker);
    this.ticker = null;
    this.options.onRejected?.(reason || tr("تعذّر بدء الاستقبال"));
    this.options.onClose?.(true);
  }

  private applyPolicy(policy: BroadcastPolicy) {
    this.policy = { ...DEFAULT_POLICY, ...policy };
  }
}
