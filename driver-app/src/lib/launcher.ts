/** **المُطلِق في تطبيق الكبتن** (SPEC §١٠٣ المرحلة A/4 البلاطة · 5 الأداة · 6 ما بعد الإقلاع · 10 الاختصارات).
 *
 * الطرفُ الأصليُّ (`LauncherPlugin.java`) **يحمل فعلاً ولا يفعله** — وهنا يُستلم **ويُنفَّذ بمسار الرئيسيّة القائم** (`toggleOnline`):
 * فحصُ الاشتراك، والأذونات، والموقع، كما هي. **ولا حسابَ مال**: نصُّ الأداة هو ما ترسمه الرئيسيّةُ من `/drivers/me/earnings` بحرفه.
 *
 * **كلُّ ميزةٍ بمفتاحها لدولته** (`quick_tile` · `home_widget` · `boot_resume` · `app_shortcuts`)، وتُكتب إلى الطرف الأصليّ
 * في كلِّ تغيّرٍ — مطفأةً تبقى البلاطةُ «غيرَ متاحة» والأداةُ «افتح التطبيق» ولا اختصار. **والغلافُ الأقدمُ لا ملحقَ فيه**: لا شيءَ يُنادى.
 */
import { useEffect, useRef } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

import type { CountryCode } from "@/api/types";
import { refreshNow, tokens } from "@/api/client";
import { useFeature } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { rememberOnline } from "@/lib/online-intent";

/** و`call` · `chat` · `last_ride` · `emergency` من القائمة الدائريّة والودجة (أمرُ المالك ٢٠/١١ الرابع، SPEC §١١٠) */
export type LauncherAction = "go_online" | "go_offline" | "earnings" | "home" | "call" | "chat" | "last_ride" | "emergency" | "subscribe" | "location_off" | "bookings" | "goal" | "unconfirmed";

interface NativeLauncher {
  /** و`intent` ما قرّره من الزرّ العائم أو الإشعار والتطبيقُ مغلق (`BubbleSwitch.java`): «on» أو «off» */
  consume(): Promise<{ action?: string | null; intent?: string | null }>;
  setShortcuts(options: { items: { id: string; label: string; action: LauncherAction }[] }): Promise<void>;
  setPrefs(options: Record<string, boolean | string | null>): Promise<void>;
  addListener(event: "action", handler: (data: { action: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: "beat", handler: () => void): Promise<PluginListenerHandle>;
}

const native = registerPlugin<NativeLauncher>("Launcher");

/** **«انطق الطلب»** (§١٠٣ B/14) — اختيارُ الكبتن على جهازه؛ والنطقُ يحتاجه ومفتاحَ السوق معاً (`OfferSpeech.java`). */
const SPEECH_KEY = "taxo.offer.speech";

export function offerSpeechChosen(): boolean {
  try {
    return localStorage.getItem(SPEECH_KEY) === "1";
  } catch {
    return false;
  }
}

export function setOfferSpeech(on: boolean): void {
  try {
    localStorage.setItem(SPEECH_KEY, on ? "1" : "0");
  } catch {
    // تخزينٌ محجوب — يُكتب للطرف الأصليّ وحدَه
  }
  if (launcherAvailable()) void native.setPrefs({ offer_tts_user: on }).catch(() => undefined);
}

/** **«في رحلة»** (§١٠٣ B/15) — يقرؤه `OnlineService`: لا تقليلَ للإرسال أثناء رحلة. */
export function setRideActive(on: boolean): void {
  if (launcherAvailable()) void native.setPrefs({ ride_active: on }).catch(() => undefined);
}

/** **حرارةُ الطلب في الفقاعة** (§١٠٣ C/29) — `null` حين يُطفأ المفتاح فتعود الفقاعةُ كما كانت. */
export function setBubbleDemand(high: boolean | null): void {
  if (launcherAvailable()) void native.setPrefs({ bubble_demand: high }).catch(() => undefined);
}

/** **سطرُ الرحلة في إشعار «متّصل»** (§١٠٣ B/18) — `null` يمحوه فيعود الإشعارُ كما كان. */
export function setRideLine(line: string | null): void {
  if (launcherAvailable()) void native.setPrefs({ ride_line: line }).catch(() => undefined);
}

/** **أكّده الخادم؟** (أمرُ المالك ٣٠/١٢: «لا يظهر متصل إلا بعد تأكيد الخادم») — قبله يقول الزرُّ العائم «جارٍ الاتصال» */
export function setOnlineConfirmed(on: boolean): void {
  if (launcherAvailable()) void native.setPrefs({ online_confirmed: on }).catch(() => undefined);
}

/** ما بقي من عمر رمز الوصول بالثواني — و`0` لما لا يُقرأ. خالصٌ */
export function secondsLeft(token: string | null, now: number): number {
  try {
    const part = (token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const exp = (JSON.parse(atob(part)) as { exp?: number }).exp ?? 0;
    return Math.max(0, exp - now / 1000);
  } catch {
    return 0;
  }
}

/** **الجلسةُ تبقى طازجةً والتطبيقُ غائب** (أمرُ المالك ٣٠/١٢، رابعاً): الطلبُ يُقبل من الأصليّ برمز الوصول وعمرُه نصفُ ساعة، ومن مسح
 *  التطبيقَ وبقي متّصلاً لا شاشةَ تجدّده — فالخدمةُ تنبض كلَّ عشر دقائق ويُجدَّد هنا بالباب القائم. يُنادى مرّةً عند الإقلاع. */
export function keepSessionFresh(): void {
  if (!launcherAvailable()) return;
  void native
    .addListener("beat", () => {
      if (tokens.access() && secondsLeft(tokens.access(), Date.now()) < 15 * 60) void refreshNow().catch(() => undefined);
    })
    .catch(() => undefined);
}

export function launcherAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Launcher");
}

const ACTIONS: ReadonlySet<string> = new Set(["go_online", "go_offline", "earnings", "home", "call", "chat", "last_ride", "emergency", "subscribe", "location_off", "bookings", "goal", "unconfirmed"]);

/** **فعلٌ يُنفَّذ أو لا** — ما يطلب الحالَ القائمةَ يُتجاهل (`go_online` وهو متّصل)، والمجهولُ يُتجاهل. خالصٌ ومختبَر. */
export function resolveAction(raw: string | null | undefined, online: boolean): LauncherAction | null {
  if (!raw || !ACTIONS.has(raw)) return null;
  if (raw === "go_online" && online) return null;
  if (raw === "go_offline" && !online) return null;
  // **«آخر رحلة» لمن هو متّصل** — وغيرُه لا رحلةَ تالية ليجعلها الأخيرة
  if (raw === "last_ride" && !online) return null;
  return raw as LauncherAction;
}

interface Options {
  country: CountryCode | undefined;
  online: boolean;
  /** نصُّ «أرباح اليوم» كما يُرسم في الرئيسيّة، و`null` حتى يصل */
  earningsText: string | null;
  ridesToday: number | null;
  onAction: (action: LauncherAction) => void;
}

export function useDriverLauncher({ country, online, earningsText, ridesToday, onAction }: Options): void {
  const tile = useFeature(country, "quick_tile");
  const widget = useFeature(country, "home_widget");
  const boot = useFeature(country, "boot_resume");
  const shortcuts = useFeature(country, "app_shortcuts");
  // **فقاعةُ الحال والموقعُ الأصليّ** (§١٠٣ A/1 وA/3) — مفتاحان يقرؤهما الطرفُ الأصليُّ وحدَه
  const bubble = useFeature(country, "status_bubble");
  const nativeLocation = useFeature(country, "native_location");
  const offerCard = useFeature(country, "bubble_offer_card");
  const offerSpeech = useFeature(country, "offer_tts");
  const motionAware = useFeature(country, "motion_aware_location");
  const rideLive = useFeature(country, "ride_live_notification");
  const latest = useRef({ online, onAction });
  latest.current = { online, onAction };

  // **الفعلُ القادم** — من إقلاعٍ بارد (`consume`) أو والتطبيقُ حيّ (حدثُ `action`)
  useEffect(() => {
    if (!launcherAvailable()) return;
    const run = (raw: string | null | undefined) => {
      const action = resolveAction(raw, latest.current.online);
      if (action) latest.current.onAction(action);
    };
    // **شاشةٌ تسمع** — فما يقع في الزرّ العائم يصلها، وحين تُزال يُحفظ لها (`LauncherPlugin.tell`)
    void native.setPrefs({ ui_alive: true }).catch(() => undefined);
    void native
      .consume()
      .then((answer) => {
        if (answer.intent) rememberOnline(answer.intent === "on");
        run(answer.action ?? (answer.intent === "on" ? "go_online" : answer.intent === "off" ? "go_offline" : null));
      })
      .catch(() => undefined);
    let handle: PluginListenerHandle | null = null;
    void native.addListener("action", (data) => run(data.action)).then((h) => (handle = h))
      .catch(() => undefined);
    return () => {
      void native.setPrefs({ ui_alive: false }).catch(() => undefined);
      void handle?.remove();
    };
  }, []);

  // **ما يقرؤه الطرفُ الأصليّ** — المفاتيحُ والحالُ ونصُّ الأداة
  useEffect(() => {
    if (!launcherAvailable()) return;
    void native
      .setPrefs({
        tile,
        widget,
        boot,
        status_bubble: bubble,
        native_location: nativeLocation,
        bubble_offer_card: offerCard,
        offer_tts: offerSpeech,
        offer_tts_user: offerSpeechChosen(),
        motion_aware_location: motionAware,
        ride_live_notification: rideLive,
        online,
        widget_earnings: widget ? earningsText : null,
        widget_rides: widget && ridesToday !== null ? tr("رحلات اليوم: {0}", { 0: ridesToday }) : null,
      })
      .catch(() => undefined);
  }, [tile, widget, boot, bubble, nativeLocation, offerCard, offerSpeech, motionAware, rideLive, online, earningsText, ridesToday]);

  useEffect(() => {
    if (!launcherAvailable()) return;
    const items = shortcuts
      ? [
          { id: "go_online", label: tr("اتصل الآن"), action: "go_online" as const },
          { id: "earnings", label: tr("أرباحي"), action: "earnings" as const },
        ]
      : [];
    void native.setShortcuts({ items }).catch(() => undefined);
  }, [shortcuts]);
}
