/** **تقاريرُ التوصيل** — كلُّ رقمٍ وطولِ شريطٍ من الخادم (`services/delivery_desk.py`)، ولا يُجمع هنا شيء. */

import { useState } from "react";

import type { DeliveryStats } from "@/api/delivery-types";
import { getDeliveryStats } from "@/api/endpoints";
import { useCountry } from "@/lib/country";
import { currencyLabel, money } from "@/lib/format";
import { DISPLAY_LOCALE, cn, digits } from "@/lib/utils";
import { Bar, Card, Empty, Kv, Mo, N, Note, Page, Seg, Tbl, Wait, useLoad } from "./kit";
import { ENDED_BY, date, orders } from "./words";

type Span = "day" | "week" | "month";
const DAY = 86_400_000;
const iso = (at: Date) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;

/** المدى — والأسبوعُ بلا تاريخين: الخادمُ يعرف «اليوم» بساعة الدولة */
function range(span: Span): [string?, string?] {
  if (span === "week") return [];
  const today = new Date();
  return [iso(new Date(today.getTime() - (span === "month" ? 29 : 0) * DAY)), iso(today)];
}

export function DeliveryStatsScreen() {
  const { country } = useCountry();
  const [span, setSpan] = useState<Span>("week");
  const { data, error, reload } = useLoad(() => getDeliveryStats(country, ...range(span)), [country, span], 120);
  return (
    <Page
      title="تقارير التوصيل"
      sub={data ? (data.first_day === data.last_day ? `اليوم ${date(data.first_day)}` : `من ${date(data.first_day)} حتى ${date(data.last_day)}`) : undefined}
    >
      <Seg<Span>
        value={span}
        onPick={setSpan}
        options={[
          { key: "day", label: "اليوم" },
          { key: "week", label: "آخر 7 أيام" },
          { key: "month", label: "آخر 30 يوماً" },
        ]}
      />
      {data ? <Report data={data} /> : <Wait error={error} retry={() => void reload()} />}
    </Page>
  );
}

function Report({ data }: { data: DeliveryStats }) {
  const c = data.currency;
  const lost = Object.entries(data.not_delivered).filter(([, count]) => count > 0);
  if (!data.totals.orders && !lost.length) return <Empty title="لا طلبات في هذا المدى" />;
  const most = Math.max(1, ...lost.map(([, count]) => count));
  return (
    <>
      <div className="kpi">
        <div className="cd">
          <small className="l">طلبات سُلّمت</small>
          <N>{data.totals.orders}</N>
        </div>
        <div className="cd">
          <small className="l">مبيعات المتاجر</small>
          <Mo v={data.totals.subtotal} c={c} />
        </div>
        <div className="cd">
          <small className="l">مبيعات TaxoEat</small>
          <Mo v={data.sections.taxoeat.subtotal} c={c} />
        </div>
        <div className="cd">
          <small className="l">بقية المتاجر</small>
          <Mo v={data.sections.stores.subtotal} c={c} />
        </div>
      </div>
      <div className="half">
        {data.days.length > 1 ? <Days data={data} /> : null}
        <Card title="لم يُسلَّم" small="من أنهاه">
          {lost.length ? (
            <>
              <div className="shr">
                {lost.map(([who, count]) => (
                  <Bar key={who} name={ENDED_BY[who] ?? who} percent={Math.round((count / most) * 100)} value={<N>{count}</N>} />
                ))}
              </div>
              {data.not_delivered_percent ? (
                <div className="gap">
                  <Kv rows={[["من كل الطلبات", <N key="p">{`${digits(data.not_delivered_percent)}%`}</N>, "tot"]]} />
                </div>
              ) : null}
            </>
          ) : (
            <Note tone="ok" icon="check">
              سُلّمت كل الطلبات.
            </Note>
          )}
        </Card>
        <Card title="المال">
          <Kv
            rows={[
              ["أجور التوصيل للكباتن", <Mo key="f" v={data.totals.delivery_fee} c={c} />],
              ["رسوم الخدمة", <Mo key="s" v={data.totals.service_fee} c={c} />],
              ["إيراد TAXO", <Mo key="t" v={data.totals.taxo_revenue} c={c} />, "tot"],
            ]}
          />
        </Card>
        <Card title="المردود إلى الزبائن">
          <Kv
            rows={[
              ["على المتاجر", <Mo key="s" v={data.refunds.store} c={c} />],
              ["على TAXO", <Mo key="t" v={data.refunds.taxo} c={c} />],
              ["المجموع", <Mo key="a" v={data.refunds.total} c={c} />, "tot"],
            ]}
          />
        </Card>
        {data.top_stores.length ? (
          <Card title="المتاجر" small="الأعلى مبيعاً">
            <div className="shr">
              {data.top_stores.map((store) => (
                <Bar key={store.id} name={store.name} percent={store.bar_percent} value={<Mo v={store.subtotal} c={c} />} />
              ))}
            </div>
          </Card>
        ) : null}
        {data.top_captains.length ? (
          <Card title="أكثر الكباتن توصيلاً">
            <Kv
              rows={data.top_captains.map((captain) => [
                captain.name,
                <span key={captain.id}>
                  {orders(captain.orders)}، <Mo v={captain.delivery_fee} c={c} />
                </span>,
              ])}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}

/** المبيعاتُ كلَّ يوم — **سلسلةٌ واحدةٌ بلونٍ واحد**، والرقمُ على الأعلى والأخير وما يُشار إليه، والجدولُ تحتها لمن يقرأ أرقاماً */
function Days({ data }: { data: DeliveryStats }) {
  const [table, setTable] = useState(false);
  const c = data.currency;
  const many = data.days.length > 10;
  const best = data.days.findIndex((day) => day.bar_percent === 100);
  const last = data.days.length - 1;
  const name = (day: string) => (many ? date(day) : new Date(`${day}T12:00:00`).toLocaleDateString(DISPLAY_LOCALE, { weekday: "long" }));
  return (
    <Card
      title="المبيعات كل يوم"
      small={currencyLabel(c)}
      end={
        <button type="button" className="btn gh sm" onClick={() => setTable((value) => !value)}>
          {table ? "الرسم" : "الأرقام"}
        </button>
      }
    >
      {table ? (
        <Tbl
          head={["اليوم", ">طلبات", ">مبيعات"]}
          rows={data.days.map((day) => ({
            key: day.day,
            cells: [`${name(day.day)}${many ? "" : ` ${date(day.day)}`}`, <N key="o">{day.orders}</N>, <Mo key="s" v={day.subtotal} c={c} />],
          }))}
        />
      ) : (
        <div className="bars">
          {data.days.map((day, index) => (
            <button key={day.day} type="button" aria-label={`${name(day.day)}: ${money(day.subtotal, c)}، ${orders(day.orders)}`}>
              <span className={cn("h", (index === best || (index === last && !many)) && "k")}>
                <N>{money(day.subtotal, c).replace(currencyLabel(c), "").trim()}</N>
              </span>
              <span className="c">
                <i style={{ height: `${day.bar_percent}%` }} />
              </span>
              <small>{!many || index % 7 === last % 7 ? name(day.day) : " "}</small>
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}
