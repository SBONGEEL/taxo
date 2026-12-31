/** **دليلُ الآيفون** (أمرُ المالك ٣١/١٢/٢٠٢٦، البنود ٥–٧): كيف يصير TAXO أيقونةً على شاشته، وزرُّ الإشعارات بعد التثبيت.
 *
 * - **داخل فيسبوك أو واتساب** ⇐ «افتحه في Safari»: التثبيتُ لا يكون من هناك.
 * - **في Safari** ⇐ ثلاثُ خطواتٍ مرسومة، ويُكمل من المتصفّح إن شاء (تُغلق أسبوعاً).
 * - **من أيقونته** ⇐ لا دليل؛ وزرٌّ واحدٌ يفتح الإشعارات لأن الآيفونَ لا يقبلها إلا بلمسة.
 *
 * **ولا يُرسم شيءٌ على أندرويد ولا في الغلاف** (`lib/iphone.ts`).
 */
import { useEffect, useState, type ReactNode } from "react";

import { language } from "@/lib/i18n";
import { PUSH_ALLOWED_EVENT, isIphone, isInAppAgent, isInstalled, pushNeedsTap } from "@/lib/iphone";
import { useSession } from "@/lib/session";
import { Wordmark } from "@/taxo2";

import "./iphone-guide.css";

const CLOSED_KEY = "taxo.iphone.guide";
const PUSH_KEY = "taxo.iphone.push";
const WEEK_MS = 7 * 24 * 3600 * 1000;

const say = (ar: string, fr: string) => (language === "fr" ? fr : ar);

function recent(key: string): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(key) ?? 0) < WEEK_MS;
  } catch {
    return false;
  }
}

function remember(key: string) {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    /* تصفّحٌ خاصّ — يُعرض ثانيةً في الفتح التالي */
  }
}

/** زرُّ المشاركة كما يراه في شريط Safari */
const ShareSign = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <rect x="11" y="19" width="26" height="22" rx="4" />
    <path d="M24 30V7M16.5 14L24 6.5 31.5 14" />
  </svg>
);

/** سطرُ «إضافة إلى الشاشة الرئيسية» */
const AddSign = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <rect x="8" y="8" width="32" height="32" rx="8" />
    <path d="M24 16v16M16 24h16" />
  </svg>
);

const HomeSign = () => (
  <span className="ig-app" aria-hidden="true">
    <img src="/icons/apple-touch-icon.png" alt="" width={44} height={44} />
  </span>
);

function Step({ number, sign, children }: { number: number; sign: ReactNode; children: ReactNode }) {
  return (
    <li>
      <span className="ig-sign">{sign}</span>
      <p>
        <b>{number}</b>
        {children}
      </p>
    </li>
  );
}

function OpenInSafari() {
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      /* نافذةٌ بلا حافظة — الرابطُ مكتوبٌ أمامه */
    }
  };
  return (
    <>
      <h1>{say("افتح TAXO في Safari", "Ouvrez TAXO dans Safari")}</h1>
      <p className="ig-lead">{say("هذه الصفحة مفتوحة داخل تطبيق آخر، ولا يعمل منها كل شيء.", "Cette page est ouverte dans une autre application, et tout n’y fonctionne pas.")}</p>
      {/* آيفون بنظامٍ حديثٍ يفتح Safari من هذا العنوان مباشرةً؛ والأقدمُ ينسخ الرابط */}
      <a className="ig-main" href={`x-safari-${link}`}>
        {say("افتح في Safari", "Ouvrir dans Safari")}
      </a>
      <button type="button" className="ig-second" onClick={() => void copy()}>
        {copied ? say("نُسخ الرابط. الصقه في Safari", "Lien copié. Collez-le dans Safari") : say("انسخ الرابط", "Copier le lien")}
      </button>
      <p className="ig-link" dir="ltr">
        {link}
      </p>
    </>
  );
}

function Install({ onSkip }: { onSkip: () => void }) {
  return (
    <>
      <h1>{say("ضع TAXO على شاشتك", "Ajoutez TAXO à votre écran")}</h1>
      <p className="ig-lead">{say("يفتح بملء الشاشة، وتصلك إشعارات رحلتك.", "Il s’ouvre en plein écran et vous recevez les notifications.")}</p>
      <ol className="ig-steps">
        <Step number={1} sign={<ShareSign />}>
          {say("اضغط زر المشاركة في شريط Safari", "Touchez le bouton de partage de Safari")}
        </Step>
        <Step number={2} sign={<AddSign />}>
          {say("اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»", "Choisissez « Sur l’écran d’accueil » puis « Ajouter »")}
        </Step>
        <Step number={3} sign={<HomeSign />}>
          {say("افتح TAXO من أيقونته على شاشتك", "Ouvrez TAXO depuis son icône")}
        </Step>
      </ol>
      <button type="button" className="ig-second" onClick={onSkip}>
        {say("أكمل من المتصفح", "Continuer dans le navigateur")}
      </button>
    </>
  );
}

/** يُرسم فوق كلِّ شيءٍ قبل الدخول وبعده — وعلى غير الآيفون `null` من أوّل سطر */
export function IphoneGuide() {
  const [here] = useState(() => isIphone() && !isInstalled());
  const [inApp] = useState(() => isInAppAgent(navigator.userAgent));
  const [open, setOpen] = useState(() => here && (inApp || !recent(CLOSED_KEY)));
  if (!open) return null;
  const close = () => {
    remember(CLOSED_KEY);
    setOpen(false);
  };
  return (
    <div className="ig" role="dialog" aria-modal="true" aria-label={say("TAXO على الآيفون", "TAXO sur iPhone")}>
      <div className="ig-in">
        <Wordmark size={26} cross="#f6f3ec" />
        {inApp ? <OpenInSafari /> : <Install onSkip={close} />}
      </div>
    </div>
  );
}

/** **بعد التثبيت والدخول**: زرٌّ يفتح الإشعارات — مرّةً، ومن قال «لاحقاً» تُعاد بعد أسبوع */
export function IphonePush() {
  const { user } = useSession();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!user || !isInstalled() || !pushNeedsTap() || recent(PUSH_KEY)) return undefined;
    const timer = window.setTimeout(() => setShow(true), 2500);
    return () => window.clearTimeout(timer);
  }, [user]);
  if (!show) return null;
  const done = () => {
    remember(PUSH_KEY);
    setShow(false);
  };
  const allow = async () => {
    // **من اللمسة نفسِها** — الآيفونُ يرفض السؤالَ بعد انتظار
    const answer = await Notification.requestPermission().catch(() => "denied" as const);
    done();
    if (answer === "granted") window.dispatchEvent(new Event(PUSH_ALLOWED_EVENT));
  };
  return (
    <div className="ig-push" role="dialog" aria-label={say("الإشعارات", "Notifications")}>
      <p>{say("فعّل الإشعارات لنخبرك حين يصل الكابتن.", "Activez les notifications pour savoir quand le chauffeur arrive.")}</p>
      <div>
        <button type="button" className="ig-main" onClick={() => void allow()}>
          {say("فعّلها", "Activer")}
        </button>
        <button type="button" className="ig-second" onClick={done}>
          {say("لاحقاً", "Plus tard")}
        </button>
      </div>
    </div>
  );
}
