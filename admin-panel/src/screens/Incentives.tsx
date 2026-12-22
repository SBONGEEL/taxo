/** **صفحاتُ التحفيز — صفحةٌ لكلِّ موضوع** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً، البند ٣-ب).
 *
 * كانت «الإشعارات الجماعية» تحمل الحملاتِ **ومعها** الكوبوناتِ (TAXO20) والإحالاتِ والمستوياتِ وأهدافَ الكباتن وتقريرَ النقاط والولاء — ستّةُ
 * مواضيعَ في صفحةٍ واحدة، بنصِّ المالك «لا يتكرّر موضوعٌ في مكانين، ولكلِّ صفحةٍ موضوعٌ واحد». **فصار لكلٍّ صفحتُه بمكوّنه نفسِه** —
 * لا نسخةٌ ثانية ولا منطقٌ جديد: ما يُحفظ ويُقرأ هو هو، والذي تغيّر الإطارُ وحده.
 *
 * **والصلاحيّةُ كما كانت**: الحملاتُ للمشرف العامّ (`adminOnly`)، فهذه الصفحاتُ مثلها في القائمة، والخادمُ يحرس أبوابها كما يحرسها.
 */
import { useState, type ReactNode } from "react";

import { CaptainInvites } from "@/components/CaptainInvites";
import { DriverGoals } from "@/components/DriverGoals";
import { FirstRideAdmin } from "@/components/FirstRideAdmin";
import { GiftPointsAdmin } from "@/components/GiftPointsAdmin";
import { LoyaltyRules } from "@/components/LoyaltyRules";
import { MissionsLevels } from "@/components/MissionsLevels";
import { CommitmentSection, LaunchSection, RiderOffersSection } from "@/components/PointsLaunchAdmin";
import { PromoCodes } from "@/components/PromoCodes";
import { Referrals } from "@/components/Referrals";
import { Shell } from "@/components/Shell";
import { ErrorNote } from "@/components/ui/Feedback";
import { useSession } from "@/lib/session";

function Page({ title, subtitle, children }: { title: string; subtitle: string; children: (onError: (message: string) => void, isAdmin: boolean) => ReactNode }) {
  const { isAdmin } = useSession();
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell title={title} subtitle={subtitle}>
      <ErrorNote message={error} />
      <div className="ad-topic">{children(setError, isAdmin)}</div>
    </Shell>
  );
}

export function PromoCodesScreen() {
  return (
    <Page title="الكوبونات والعروض" subtitle="رموزُ الخصم كـ«TAXO20»، وعروضُ الركّاب وكوبوناتُ المحالّ الشريكة">
      {(onError, isAdmin) => (
        <>
          <PromoCodes onError={onError} />
          {/* **عروضُ الركّاب** — كانت داخل «نقاط الالتزام» في مكوّنٍ واحد، وموضوعُها الخصمُ لا النقاط */}
          <RiderOffersSection onError={onError} isAdmin={isAdmin} />
        </>
      )}
    </Page>
  );
}

export function ReferralsScreen() {
  return (
    <Page title="الإحالات" subtitle="«ادعُ صديقك» — المكافأةُ وشروطُها ومن دعا من">
      {(onError) => <Referrals onError={onError} />}
    </Page>
  );
}

/** **«الدعوات»** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — الكباتنُ يدعون الركّاب: الترتيبُ والعدّاداتُ وملصقاتُ السيارات */
export function CaptainInvitesScreen() {
  return (
    <Page title="الدعوات" subtitle="الكباتنُ يدعون الركّاب — من فتح الرابط ومن سجّل ومن كمّل أوّل مشوار، وملصقاتُ السيارات">
      {(onError) => <CaptainInvites onError={onError} />}
    </Page>
  );
}

/** **«عرض الراكب الجديد»** (أمرُ المالك ٢٠٢٦-١٢-٢٢/٢٣) — أوّلُ رحلةٍ على TAXO: القيمُ والأرقامُ والسجلُّ والتراجع */
export function FirstRideScreen() {
  return (
    <Page title="عرض الراكب الجديد" subtitle="أوّل رحلةٍ على TAXO — القيم لكلِّ دولة، ومن نفّذها وكم كلّفت">
      {(onError, isAdmin) => <FirstRideAdmin onError={onError} isAdmin={isAdmin} />}
    </Page>
  );
}

export function LevelsScreen() {
  return (
    <Page title="المهامّ والمستويات" subtitle="مستوياتُ الكباتن ومهامُّها — ثمنُها أولويّةٌ في التوزيع لا مال">
      {(onError, isAdmin) => <MissionsLevels onError={onError} isAdmin={isAdmin} />}
    </Page>
  );
}

export function GoalsScreen() {
  return (
    <Page title="أهداف الكباتن" subtitle="أهدافٌ بمكافأةٍ من TAXO بسقف — عددُ الرحلات والمدّة والمكافأة">
      {(onError, isAdmin) => <DriverGoals onError={onError} isAdmin={isAdmin} />}
    </Page>
  );
}

export function PointsScreen() {
  return (
    <Page title="النقاط والولاء" subtitle="نقاطُ التزام الكباتن وتقريرُها، وحملةُ الإطلاق، وقواعدُ نقاط الولاء">
      {(onError, isAdmin) => (
        <>
          <CommitmentSection onError={onError} isAdmin={isAdmin} />
          <LaunchSection onError={onError} isAdmin={isAdmin} />
          <LoyaltyRules onError={onError} isAdmin={isAdmin} />
        </>
      )}
    </Page>
  );
}

/** **نقاطُ الهدايا ومتجرُ الهدايا** (أمرُ المالك ١٦/١٢ السادس) — صفحتُها وحدَها: موضوعٌ واحد */
export function GiftPointsScreen() {
  return (
    <Page title="نقاط الهدايا" subtitle="صندوقُ الهدايا، والإعدادات، والأقسامُ والهدايا، والطلباتُ والتسليم، والتنبيهات — لكلِّ دولة">
      {(onError, isAdmin) => <GiftPointsAdmin onError={onError} isAdmin={isAdmin} />}
    </Page>
  );
}
