/** **ودجاتُ الراكب** (لوحةُ المالك المعتمدة ٢٠٢٦-١٢-٣٠) — ما تعرضه يُكتب هنا **من أبوابه الحقيقيّة وحدَها**، والطرفُ الأصليُّ
 *  (`TaxoWidgets.java`) يرسم ولا يحسب.
 *
 *  **لا رقمَ مخترَع**: ما لا مصدرَ له `null` فتعرض الودجةُ فراغاً لطيفاً أو لا تُدرج في قائمة الودجات أصلاً (`kinds`). **ولا رحلةَ من
 *  الودجة**: كلُّ زرٍّ فيها يفتح التطبيقَ على ورقة الطلب أو الشاشة، والراكبُ يؤكّد. **ولا رقمَ هاتفٍ ولا اسمَ كبتن** — الرحلةُ الحيّةُ في
 *  `rider_ride` كما كانت. خلف `rider_widgets_plus` ومفاتيح البلد، **ومن خرج تُمحى بياناتُه** مع `signed_in`.
 *
 *  ويُكتب **حين يُفتح التطبيقُ ويعود إلى الواجهة** — لا مؤقّتَ في الخلفيّة (البطارية)، **و`at` وقتُه** فتقول الودجةُ «حتى ٢١:٣٠». */
import { useEffect } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";

import { getGiftStanding, getStorefront, getWallet, listBookings } from "@/api/endpoints";
import type { Booking, CountryCode, GiftStanding, PromoBanner, Wallet } from "@/api/types";
import { useFeature } from "@/lib/config";
import { currencyLabel, formatAmount } from "@/lib/utils";

interface NativePrefs {
  setPrefs(options: Record<string, boolean | string | null>): Promise<void>;
}
const native = registerPlugin<NativePrefs>("Launcher");

/** أنواعُ الودجات — **وما لا يُدرج منها لا يظهر في قائمة الودجات** (`setComponentEnabledSetting` في الطرف الأصليّ). */
export const WIDGET_KINDS = [
  "request", "on_the_way", "schedule", "points", "offers", "home", "work", "smart", "wallet",
] as const;
export type WidgetKind = (typeof WIDGET_KINDS)[number];

export interface WidgetFeed {
  /** وقتُ الكتابة (مللي) — والودجةُ تقول «حتى …» بساعة الجهاز. */
  at: number;
  wallet: { amount: string; unit: string } | null;
  /** **نقاطُ الهدايا** لا برنامجُ الولاء: ما معه، وثمنُ أقرب هديّة (`0` حيث لا هديّةَ تالية). */
  gift: { have: number; need: number } | null;
  /** أقربُ رحلةٍ مجدولة — وقتُها بالمللي فتقول الودجةُ «غداً» و«بعد 11 ساعة» بساعة الهاتف. */
  booking: { at: number; to: string } | null;
  /** لافتةُ المشرف للراكب — **العنوانُ والرقمُ الكبيرُ كما كتبهما**، لا نسبةٌ تُؤلَّف هنا. */
  offers: { title: string | null; headline: string | null };
}

/** **أوّلُ مقطعٍ من العنوان** — «جبل عمّان، شارع …» يصير «جبل عمّان»: الودجةُ سطرٌ واحد. */
function shortPlace(address: string | null | undefined): string {
  return (address ?? "").split(/[،,]/)[0]?.trim() ?? "";
}

export interface FeedInputs {
  now: number;
  wallet: Wallet | null;
  gift: GiftStanding | null;
  bookings: Booking[] | null;
  banners: PromoBanner[];
}

/** خالصٌ ومختبَر. */
export function buildWidgetFeed(input: FeedInputs): WidgetFeed {
  const upcoming = (input.bookings ?? [])
    .filter((row) => row.status === "pending" && Date.parse(row.scheduled_at) > input.now)
    .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))[0];
  // **العرضُ ما كتب له المشرفُ رقماً أو كلمةً كبيرة** («20%») — ودعوةُ «وين بدك تروح؟» ليست عرضاً
  const banner = input.banners.find((row) => row.headline);
  return {
    at: input.now,
    wallet: input.wallet ? { amount: formatAmount(input.wallet.balance, input.wallet.currency), unit: currencyLabel(input.wallet.currency) } : null,
    gift: input.gift?.enabled ? { have: input.gift.available, need: input.gift.next_gift_points ?? 0 } : null,
    booking: upcoming ? { at: Date.parse(upcoming.scheduled_at), to: shortPlace(upcoming.dropoff_address) } : null,
    offers: { title: banner?.title ?? null, headline: banner?.headline ?? null },
  };
}

/** **ما يُدرج في قائمة الودجات** — المطفأُ في البلد أو ما لا مصدرَ له لا يُعرض للاختيار. */
export function widgetKinds(feed: WidgetFeed, flags: { schedule: boolean; wallet: boolean }): WidgetKind[] {
  return WIDGET_KINDS.filter((kind) => {
    if (kind === "schedule") return flags.schedule;
    if (kind === "wallet") return flags.wallet;
    if (kind === "offers") return feed.offers.title !== null;
    if (kind === "points") return feed.gift !== null;
    return true;
  });
}

function available(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Launcher");
}

/** يُنادى من الرئيسيّة: يجمع الأبوابَ مرّةً عند الفتح وكلَّما عاد التطبيقُ إلى الواجهة، وحين تتغيّر `stamp` (انتهت رحلةٌ فتغيّر الرصيدُ والنقاط). */
export function useWidgetFeed(country: CountryCode | undefined, signedIn: boolean, women: boolean, stamp = ""): void {
  const on = useFeature(country, "rider_widgets_plus");
  const schedule = useFeature(country, "scheduled_rides_enabled");
  const walletOn = useFeature(country, "wallet_enabled");

  useEffect(() => {
    if (available()) void native.setPrefs({ w_women: women }).catch(() => undefined);
  }, [women]);

  useEffect(() => {
    if (!available()) return;
    if (!on || !signedIn) {
      void native.setPrefs({ w_feed: null, w_kinds: JSON.stringify(on && !signedIn ? WIDGET_KINDS : []) }).catch(() => undefined);
      return;
    }
    let cancelled = false;
    const collect = async () => {
      const [wallet, gift, bookings, store] = await Promise.all([
        getWallet().catch(() => null),
        getGiftStanding("rider").catch(() => null),
        schedule ? listBookings().catch(() => null) : Promise.resolve(null),
        getStorefront().catch(() => null),
      ]);
      if (cancelled) return;
      // **لا شبكة: يبقى آخرُ ما كُتب بوقته** — ولا تُمحى أرقامٌ صحيحةٌ بفراغ
      if (!wallet && !gift && !bookings && !store) return;
      const feed = buildWidgetFeed({ now: Date.now(), wallet, gift, bookings, banners: store?.banners ?? [] });
      await native.setPrefs({ w_feed: JSON.stringify(feed), w_kinds: JSON.stringify(widgetKinds(feed, { schedule, wallet: walletOn })) });
    };
    void collect().catch(() => undefined);
    const again = () => {
      if (document.visibilityState === "visible") void collect().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", again);
    };
  }, [on, signedIn, schedule, walletOn, stamp]);
}
