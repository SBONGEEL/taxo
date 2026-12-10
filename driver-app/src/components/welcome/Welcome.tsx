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
 * **وما في الشيفرة قبلها وليس في اللوحة بعدُ** (انتظارُ الشبكة بنصوصه الثلاثة، «تجربة كضيف»، «خارج أسواقنا»، «المس للتخطّي») **مرسومٌ
 * في اللوحة v53 ينتظر قرارَ المالك** — ولا يُبنى قبله (أمرُ ١٠/١٢: «كلُّ تصميمٍ إلى اللوحة وموافقتي قبل أيِّ شيفرة»).
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { language, tr } from "@/lib/i18n";
import { legalPages, openLegal } from "@/lib/legal";

import { WelcomeW1, type W1Copy } from "@/taxo2/W1";
import { openSplashDoor, splashDoorSpan, splashInfo, splashWaitMs, type SplashWelcomeTarget } from "@/taxo2/splash/door";
import "./welcome.css";

/** الذوبانُ إلى «التسجيل» أو «الدخول» — `welcome.css` (`.rw-host.is-leaving`). */
const LEAVE_MS = 350;

type Phase = "splash" | "door" | "welcome" | "leaving";
export type WelcomeNext = "/login" | "/register";

/** **وضعُ الضيف في الترحيب** (SPEC §٧٦-ن/١ و/٦) — حالتُه في W1 مرسومةٌ في اللوحة v53 تنتظر القرار (لا تُبنى قبله). */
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
  const [next, setNext] = useState<WelcomeNext | undefined>();
  const artRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<SVGSVGElement>(null);
  const opened = useRef(false);

  // **الحركةُ تكتمل قبل الباب** — ولو اكتمل الإقلاعُ قبلها
  useEffect(() => {
    if (phase !== "splash" || ready) return;
    const id = window.setTimeout(() => setReady(true), splashWaitMs());
    return () => window.clearTimeout(id);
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
  const legal = (key: "terms" | "privacy") => {
    const page = legalPages(undefined, language).find((p) => p.key === key);
    if (page) openLegal(page.url);
  };

  // تحت الافتتاحيّة لا شيء حتى يُعرف الفرع — والداخلُ لا يرى W1 أبداً
  if (phase === "splash" || (!reopened && phase === "welcome" && (!booted || signedIn))) return null;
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
      />
    </div>
  );
}

