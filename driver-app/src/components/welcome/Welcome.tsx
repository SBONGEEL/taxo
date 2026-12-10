/** **الافتتاحيّةُ ثمّ W1 «التقاطع»** — ترحيبُ الكابتن عند كلِّ فتحة (قرارُ المالك ٢٠٢٦-١٢-١٠: B4 «القطرة» ~4 ث والقصيرةُ 1.54 ث، وW1 المعتمَد).
 *
 * - **الافتتاحيّةُ شاشةُ الإقلاع نفسُها**: تُرسم من أوّل إطار في `index.html` (`taxo2/splash/plugin.ts`)، **ويبقى المكوّنُ هنا فارغاً
 *   تحتها** حتى يجوز الباب (`splashWaitMs`) ويكتمل الإقلاع (`/config` والجلسة).
 * - **داخلٌ ⇒ البابُ إلى الرئيسيّة**: يتّسع الـX في مكانه فيكشف ما تحته، ثمّ يمضي.
 * - **غيرُ داخلٍ ⇒ البابُ إلى W1**: يُركَّب W1 تحت الافتتاحيّة، ويُقاس الـX العملاقُ وعلامتُه، فيكبر الـX-البابُ إليهما وتنتقل العلامةُ
 *   إلى مكانها وتسلّمها، ويصعد النصُّ والأزرارُ بتوقيت اللوحة. ثمّ «انضمّ كابتناً» إلى التسجيل و«تسجيل الدخول» إلى الدخول.
 * - **عودةٌ بسهم الرجوع** (`reopened`) ⇒ W1 مباشرة بلا حركة.
 * - **«تقليلُ الحركة»**: العلامةُ ساكنةً ثمّ تذوب الافتتاحيّة — بلا باب.
 *
 * **وحالاتُ الإقلاع الإضافيّة** (انتظارُ الشبكة بنصوصه الثلاثة، «تجربة كضيف»، «خارج أسواقنا»، «المس للتخطّي») **كما في اللوحة v53**
 * (BootStates، أمرُ المالك ١٠/١٢ البند ٨: «ضعها في اللوحة وابنها»).
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { language, tr } from "@/lib/i18n";
import { legalPages, openLegal } from "@/lib/legal";
import { retrySplash, splashText, useSplashStatus } from "@/lib/splash";

import { WelcomeW1, type W1Copy } from "@/taxo2/W1";
import { onSplashSkip, openSplashDoor, splashDoorSpan, splashInfo, splashWaitMs, type SplashWelcomeTarget } from "@/taxo2/splash/door";
import "./welcome.css";

/** بعد انتهاء حركة الافتتاحيّة: حالُ الشبكة يظهر بعد هذا ولو لم يُبلَّغ عنه، و«إعادة المحاولة» بعد الثاني (البند ١-هـ). */
const SPLASH_GRACE_MS = 2_500;
const SPLASH_STUCK_MS = 8_000;

/** الذوبانُ إلى «التسجيل» أو «الدخول» — `welcome.css` (`.rw-host.is-leaving`). */
const LEAVE_MS = 350;

type Phase = "splash" | "door" | "welcome" | "leaving";
export type WelcomeNext = "/login" | "/register";

/** **وضعُ الضيف في الترحيب** (SPEC §٧٦-ن/١ و/٦) — «تجربة كضيف» و«خارج أسواقنا» في W1 كما في اللوحة v53 (أمرُ المالك ١٠/١٢، البند ٨). */
export interface WelcomeGuest {
  available: boolean;
  outside: boolean;
  /** يبدأ العرض — ويعيد رسالةَ خطأٍ أو `null` */
  start: () => Promise<string | null>;
}

/** نصُّ W1 — من اللوحة حرفاً (`COPY.Cap`). */
function copy(): W1Copy {
  return {
    title: tr("طريقك يبدأ هنا."),
    sub: tr("تصلك الطلباتُ القريبة منك، وتتّصل أو تتوقّف متى شئت، وأرباحُك أمامك في التطبيق."),
    facts: [tr("الاتّصالُ بيدك"), tr("أرباحُك في التطبيق")],
    create: tr("انضمّ كابتناً"),
  };
}

/** هندسةُ W1 على الشاشة كما يحتاجها الباب: الـX العملاقُ (المركز ٢٨٠، ٢٠٥، الذراعُ ٢٦١×٥٩ في إطار اللوحة) والعلامة. */
function measure(art: HTMLElement, logo: SVGSVGElement): SplashWelcomeTarget {
  const a = art.getBoundingClientRect();
  const k = a.width / 390;
  const l = logo.getBoundingClientRect();
  return {
    hero: { cx: a.left + 280 * k, cy: a.top + 205 * k, a: 261 * k, w: 59 * k },
    logo: { cx: l.left + l.width / 2, cy: l.top + l.height / 2, k: l.width / 108.3 },
  };
}

export function Welcome({
  booted,
  signedIn,
  reopened = false,
  guest,
  onDone,
}: {
  /** `/config` والجلسةُ وصلا — **وقبله تبقى الافتتاحيّةُ شاشةَ الإقلاع**. */
  booted: boolean;
  /** داخلٌ بعد الإقلاع ⇒ البابُ إلى الرئيسيّة. */
  signedIn: boolean;
  /** عودةٌ من «الدخول» أو «التسجيل» بسهم الرجوع ⇒ W1 مباشرة بلا حركة. */
  reopened?: boolean;
  guest?: WelcomeGuest;
  onDone: (next?: WelcomeNext) => void;
}) {
  const [phase, setPhase] = useState<Phase>(() => (reopened || !splashInfo() ? "welcome" : "splash"));
  const [ready, setReady] = useState(() => splashWaitMs() === 0);
  // **سقفٌ صلبٌ للافتتاحيّة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ١-هـ: «لا تحجب الافتتاحيّةُ التطبيقَ أبداً»): انتهت حركتُها والإقلاعُ لم يكتمل
  // ⇒ **لا تبقى صامتةً** — حالُ الشبكة يظهر ولو لم يُبلِّغ عنه أحدٌ بعد (`late`)، و«إعادة المحاولة» بعد مهلةٍ أطول (`stuck`). قِيس على S21:
  // حزمةٌ بلا خادمٍ بقيت على الافتتاحيّة بلا كلمةٍ ولا زرٍّ دقائق.
  const [late, setLate] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [next, setNext] = useState<WelcomeNext | undefined>();
  const wait = useSplashStatus();
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<SVGSVGElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (booted) return;
    const lateId = window.setTimeout(() => setLate(true), splashWaitMs() + SPLASH_GRACE_MS);
    const stuckId = window.setTimeout(() => setStuck(true), splashWaitMs() + SPLASH_STUCK_MS);
    return () => {
      window.clearTimeout(lateId);
      window.clearTimeout(stuckId);
    };
  }, [booted]);

  // **الحركةُ تكتمل قبل الباب** — ولو اكتمل الإقلاعُ قبلها
  useEffect(() => {
    if (phase !== "splash" || ready) return;
    const id = window.setTimeout(() => setReady(true), splashWaitMs());
    // **«المس للتخطّي»** في الكاملة: الموعدُ صار الآن — فلا انتظارَ لبقيّة الحركة
    const off = onSplashSkip(() => setReady(true));
    return () => {
      window.clearTimeout(id);
      off();
    };
  }, [phase, ready]);

  // **الفرعُ بعد الإقلاع وحدَه**: داخلٌ ⇒ البابُ إلى ما تحته؛ وإلا يُركَّب W1 تحت الافتتاحيّة
  useEffect(() => {
    if (phase !== "splash" || !ready || !booted || opened.current) return;
    if (signedIn) {
      opened.current = true;
      openSplashDoor(null, () => onDone());
    } else setPhase("door");
  }, [phase, ready, booted, signedIn, onDone]);

  // **البابُ إلى W1** بعد أن يُرسم فيُقاس — مرّةً واحدة
  useLayoutEffect(() => {
    if (phase !== "door" || opened.current || !artRef.current || !logoRef.current) return;
    opened.current = true;
    openSplashDoor(measure(artRef.current, logoRef.current), () => setPhase("welcome"));
  }, [phase]);

  // **بلا افتتاحيّة** (أُزيلت قبله، أو عودةٌ): الداخلُ يمضي، وغيرُه يرى W1 ساكناً
  useEffect(() => {
    if (phase === "welcome" && !reopened && booted && signedIn && !opened.current) {
      opened.current = true;
      onDone();
    }
  }, [phase, reopened, booted, signedIn, onDone]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const id = window.setTimeout(() => onDone(next), LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [phase, onDone, next]);

  const go = useCallback(
    (to: WelcomeNext) => {
      if (phase !== "welcome") return;
      setNext(to);
      setPhase("leaving");
    },
    [phase],
  );
  const tryGuest = useCallback(async () => {
    if (!guest || guestBusy || phase !== "welcome") return;
    setGuestBusy(true);
    setGuestError(null);
    const error = await guest.start();
    // نجاحُه يعيد تحميلَ التطبيق — فلا يُرى ما بعده؛ وفشلُه يُكتب تحت الزرّ
    if (error) {
      setGuestError(error);
      setGuestBusy(false);
    }
  }, [guest, guestBusy, phase]);
  const legal = (key: "terms" | "privacy") => {
    const page = legalPages(undefined, language).find((p) => p.key === key);
    if (page) openLegal(page.url);
  };

  // تحت الافتتاحيّة لا شيء حتى يُعرف الفرع — والداخلُ لا يرى W1 أبداً. **إلا انتظارَ الشبكة** (اللوحة v53، BootStates ١–٣): انتهت
  // الحركةُ والإقلاعُ لم يكتمل ⇒ العلامةُ تبقى كاملةً في مكانها، والحالُ تحتها بنصوصها الثلاثة، والبابُ يُفتح حين يكتمل
  if (phase === "splash" || (!reopened && phase === "welcome" && (!booted || signedIn))) {
    const status = wait.status ?? (late ? "slow" : null);
    return !booted && (ready || late) && status ? (
      <BootWait status={status} code={wait.code} retry={status !== "slow" || stuck} />
    ) : null;
  }
  return (
    <div className={["rw-host", phase === "leaving" ? "is-leaving" : ""].filter(Boolean).join(" ")}>
      <WelcomeW1
        copy={copy()}
        captain={true}
        onCreate={() => go("/register")}
        onLogin={() => go("/login")}
        onTerms={() => legal("terms")}
        onPrivacy={() => legal("privacy")}
        entrance={phase === "door" ? splashDoorSpan() : null}
        artRef={artRef}
        logoRef={logoRef}
        guest={guest?.available ? { onPress: () => void tryGuest(), busy: guestBusy, error: guestError } : null}
        outside={Boolean(guest?.outside)}
      />
    </div>
  );
}

/** **انتظارُ الشبكة تحت العلامة** (اللوحة v53، BootStates ١–٣) — «ضعيف» وحدَه بلا زرّ (يُعاد تلقائياً)، و«لا اتصال» و«متوقّفة» بـ«إعادة المحاولة»،
 *  والرمزُ الفنّيُّ القصيرُ مع «متوقّفة» وحدَها (`lib/splash.ts`). **فوق الافتتاحيّة** (`#boot` في ١٠٠) فلا يُغطّى، وبلا خلفيّة فتبقى العلامةُ ظاهرة. */
function BootWait({ status, code, retry }: { status: "slow" | "offline" | "unreachable"; code?: string; retry: boolean }) {
  // **«المس للتخطّي» لا معنى له والحركةُ انتهت** — يُخفى ما دام حالُ الشبكة ظاهراً (`#boot.sp-failed`، `plugin.ts`)
  useEffect(() => {
    const boot = document.getElementById("boot");
    boot?.classList.add("sp-failed");
    return () => boot?.classList.remove("sp-failed");
  }, []);
  return (
    <div className="t2 rw-wait" dir="rtl" role="status" aria-live="polite">
      <p className="rw-wait-text">{splashText(status)}</p>
      {code ? (
        <p className="rw-wait-code" dir="ltr">
          {code}
        </p>
      ) : null}
      {retry ? (
        <button type="button" className="rw-wait-retry" onClick={retrySplash}>
          {tr("إعادة المحاولة")}
        </button>
      ) : null}
    </div>
  );
}
