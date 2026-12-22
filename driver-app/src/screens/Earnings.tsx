/** أرباحي — TAXO 2.0 «C19» (`design/t2-new/captain/C19-earnings.dc.html`) — SPEC القسم 9 و12/7 (`FUTURE-FEATURES` بند 17).

**والقسم 9 يفصل ما يمر بالمحفظة عمّا يُقبض باليد، وهذه الشاشة تفصلهما**: الرقمُ الكبيرُ صافي ما دخل المحفظة **ويُقال اسمُه تحته**،
والمُحصَّلُ مباشرةً سطرٌ بشرحه. فالكاش وكليك لا يزيدان الرصيد — الكبتن قبضهما فعلاً — لكنهما دخلٌ، وكشفٌ يخفي نصف دخله كشفٌ لا يُصدَّق.

**والصافي قد يكون سالباً ولا يُقصّ عند الصفر**: يومٌ كلُّه كاش ونطاقُ العمولة `all_rides` يترك عليه عمولةً بلا أرباحَ تقابلها —
وإخفاءُ ذلك يجعله يكتشف نقصان رصيده بلا سبب ظاهر.

**ولا حسابَ هنا**: الأرقام الخمسة تصل مجموعةً من `GET /drivers/me/earnings` (القسم 14) — ولا يُطرح رقمٌ من رقمٍ في هذه الشاشة.

**ولغتُها لغةُ C09 حرفاً** — الفترةُ والصافي وتفصيلُه بأصناف «الأرباح» نفسِها (`screens/t2/t2.css`)، **وبرأسٍ برجوعٍ** لأنها صفحةٌ داخلية:
وجهٌ واحدٌ لأرقامٍ واحدة في الشاشتين، **ومن بيتٍ واحد** (`useEarningsScreen`).
*/

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getEarnings } from "@/api/endpoints";
import type { Earnings } from "@/api/types";
import { Spinner } from "@/components/ui/Feedback";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { formatAmount } from "@/lib/utils";
import { useGoBack } from "@/lib/back";
import { Icon } from "@/taxo2";

import { useCountryConfig } from "@/lib/config";
import { useDriver } from "@/lib/driver";

import { countRides, workedHours } from "./t2/count";
import { EarningsDays } from "./t2/EarningsDays";
import { QualityT2 } from "./t2/QualityT2";
import { GoalsT2 } from "./t2/GoalsT2";
import { OfferDiscountsT2 } from "./t2/OfferDiscountsT2";
import { WeeklyDigestT2 } from "./t2/WeeklyDigestT2";

import "./t2/t2.css";
import "./t2/money.css"; import { tr } from "@/lib/i18n";

type Period = Earnings["period"];

export const PERIOD_LABEL: Record<Period, string> = {
  today: tr("اليوم"),
  week: tr("الأسبوع"),
  month: tr("الشهر"),
};

/** **عمّا تُقارَن النسبة** — النافذةُ السابقةُ المساويةُ لها حتى الساعة نفسِها (§٦٢-ج/٣٨). */
const COMPARED_TO: Record<Period, string> = {
  today: tr("عن أمس حتى هذه الساعة"),
  week: tr("عن الأسبوع الماضي"),
  month: tr("عن الشهر الماضي"),
};

/** «+12%» كما رُسمت، والهبوطُ بعلامة الطرح التي يكتب بها التصميمُ سالبَه. */
function changeText(percent: number): string {
  if (percent > 0) return `+${percent}%`;
  if (percent < 0) return `\u2212${Math.abs(percent)}%`;
  return "0%";
}

/** **حالُ «أرباحي» — بيتٌ واحدٌ للشاشتين** (هذه وC09 في `screens/t2`): الفترةُ وأرقامُها الخمسة
 * من `GET /drivers/me/earnings` كما تصل. */
export function useEarningsScreen() {
  const goBack = useGoBack();
  const [period, setPeriod] = useState<Period>("today");
  const [data, setData] = useState<Earnings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(null);
    setData(await getEarnings(period));
  }, [period]);

  useEffect(() => {
    load().catch((caught) =>
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر قراءة الأرباح")),
    );
  }, [load]);

  return {
    goBack,
    period,
    setPeriod,
    data,
    error,
  };
}

export function EarningsScreen() {
  const { goBack, period, setPeriod, data, error } = useEarningsScreen();
  // **كليك أردنيٌّ لا يُذكر حيث لا يعمل** (أمرُ المالك ٢٠٢٦-١١-١٧) — مفتاحُ السوق نفسُه الذي يُظهر قناتَه
  const { profile } = useDriver();
  const cliqMarket = useCountryConfig(profile?.user?.country_code)?.features.cliq_enabled === true;

  // **الإشارةُ من النصّ** — لا طرحَ ولا مقارنةَ بصفر
  const negative = data ? data.net.trimStart().startsWith("-") : false;

  return (
    <div className="t2 t2-ern scr">
      <div className="t2-head">
        <button
          type="button"
          className="t2-back"
          aria-label={tr("رجوع")}
          onClick={() => goBack()}
        >
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("أرباحي")}</h1>
        <div className="t2-wal-period" role="tablist" aria-label={tr("الفترة")}>
          {(Object.keys(PERIOD_LABEL) as Period[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={key === period}
              className={
                key === period ? "t2-wal-period-opt on" : "t2-wal-period-opt"
              }
              onClick={() => setPeriod(key)}
            >
              {PERIOD_LABEL[key]}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="t2-note danger" role="alert">
          <Icon name="error" fill />
          {error}
        </p>
      ) : null}

      {data === null ? (
        error ? null : (
          <div className="t2-wal-wait">
            <Spinner />
          </div>
        )
      ) : (
        <>
          <div className={negative ? "t2-wal-net negative" : "t2-wal-net"}>
            <span className="t2-wal-net-num" dir="ltr">
              {formatAmount(data.net, data.currency)}
            </span>
            <span className="t2-wal-net-cur">
              {CURRENCY_LABEL[data.currency]}
            </span>
          </div>
          <div className="t2-wal-sub">
            {data.change_percent === null ? null : (
              <span className={data.change_percent > 0 ? "t2-wal-change up" : "t2-wal-change"}>
                <span dir="ltr">{changeText(data.change_percent)}</span> {COMPARED_TO[data.period]}
              </span>
            )}
            <span>{tr("صافي ما دخل محفظتك")}</span>
            <span>{countRides(data.completed_rides)}</span>
            {/* **«31 ساعة»** (§٦٢-ج/٣٧، C09) — حيث المفتاحُ مشتعلٌ وحدَه: `null` «لم يُقَس» فلا يُرسم */}
            {data.online_minutes == null ? null : <span>{workedHours(data.online_minutes)}</span>}
          </div>

          {/* **أيّامُ النافذة كما رُسمت في C09** — انتقلت من المحفظة حين صارت «البطاقة» (٢٣/١٢)؛ و«اليوم» يومٌ واحدٌ هو الرقمُ فوقه */}
          {(data.days ?? []).length > 1 ? (
            <EarningsDays days={data.days} currency={CURRENCY_LABEL[data.currency]} code={data.currency} />
          ) : null}

          <div className="t2-wal-break">
            <div className="t2-wal-line">
              <span>{tr("أرباح الرحلات")}</span>
              <span dir="ltr">{formatAmount(data.wallet_earnings, data.currency)}</span>
            </div>
            <div className="t2-wal-line">
              <span>{tr("عمولة")}</span>
              <span dir="ltr">{formatAmount(data.commission, data.currency)}</span>
            </div>
            {/* **سطرٌ مستقل** (12-و): البقشيشُ دخلَ المحفظة **بلا عمولةٍ عليه** وهو الوحيد كذلك — فبغير سطرِه لا يتّسق «أرباح
                الرحلات» مع «عمولة» لمن يجمعهما بيده. ويظهر حين يوجد فقط */}
            {Number(data.tips) > 0 ? (
              <div className="t2-wal-line ok">
                <span>{tr("بقشيش — كاملاً بلا عمولة")}</span>
                <span dir="ltr">{formatAmount(data.tips, data.currency)}</span>
              </div>
            ) : null}
            {/* **ما اقتُطع سداداً للسلفة** (البند ١٥) — رقمٌ ينقص من الأرباح بلا سببٍ مكتوبٍ يُقرأ عطباً. ولا يظهر لمن لا سلفةَ له */}
            {Number(data.advance_repaid) > 0 ? (
              <div className="t2-wal-line">
                <span>{tr("سدادُ سلفة")}</span>
                <span dir="ltr">{formatAmount(data.advance_repaid, data.currency)}</span>
              </div>
            ) : null}
            <div className="t2-wal-line">
              <span>{tr("مُحصَّل مباشرة")}</span>
              <span>
                <span dir="ltr">{formatAmount(data.directly_collected, data.currency)}</span>{" "}
                {CURRENCY_LABEL[data.currency]}
              </span>
            </div>
            <p className="t2-wal-hint">
              {cliqMarket
                ? tr("كاش وكليك قبضتَهما من الركّاب مباشرةً — لا تدخل رصيد محفظتك، وتظهر هنا لأنها من دخلك.")
                : tr("كاشٌ قبضتَه من الركّاب مباشرةً — لا يدخل رصيد محفظتك، ويظهر هنا لأنه من دخلك.")}

            </p>
            {negative ? (
              <p className="t2-wal-hint warn">
                {tr("العمولة تجاوزت أرباح المحفظة في هذه الفترة — عمولةُ الرحلات النقدية تُخصم من رصيدك ولو لم يمرّ مالُها به.")}

              </p>
            ) : null}
          </div>
          {/* **ملخّصُ الأسبوع الماضي** (البند ١٧) — مستقلٌّ عن الفترة أعلاه، وإليه يفتح إشعارُ السبت */}
          <WeeklyDigestT2 />
          {/* **«درجتي»** (البند ٣) — حيث مفتاحُها مشتعلٌ وحدَه */}
          <QualityT2 />
          {/* **«أهدافي»** (البند ١٦) — حيث مفتاحُها مشتعلٌ وهدفٌ قائم */}
          <GoalsT2 />
          <OfferDiscountsT2 />
        </>
      )}
    </div>
  );
}
