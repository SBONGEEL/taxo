/** **المتاجر** — من ينتظر الاعتماد أوّلاً، ثمّ المعتمدةُ بأرقام يومها. وصفحةُ المتجر واحدة: مراجعةٌ قبل الاعتماد، وملفٌّ بعده. */

import { useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type { StoreDocumentType, StoreFile, StoreRow, StoreTermsPatch } from "@/api/delivery-types";
import {
  approveStore,
  getStore,
  getStoreMenu,
  listCashierDevices,
  listStoreDocumentTypes,
  listStores,
  reactivateStore,
  rejectStore,
  reviewStoreDocument,
  setStoreTerms,
  storeDocumentBlob,
  suspendStore,
} from "@/api/endpoints";
import { MediaThumb, MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import type { MediaItem } from "@/components/ui/MediaViewer";
import { useNarrow } from "@/components/ui/Sheet";
import { useCountry } from "@/lib/country";
import { refreshDeliveryAttention } from "@/lib/delivery-attention";
import { sinceNow } from "@/lib/format";
import { USERS_MANAGE, useActsAsOwner, useHolds } from "@/lib/permissions";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { AskReason, Btn, Card, Chip, Empty, Input, Kv, Line, Mo, Modal, N, Note, Opt, Page, Pills, Tbl, Wait, tell, useAct, useLoad } from "./kit";
import type { KvRow } from "./kit";
import { CATEGORY, CYCLES, agreement, cycle, date, deviceFace, orders, tail, when } from "./words";

export function StoresScreen() {
  const { country } = useCountry();
  const narrow = useNarrow();
  const go = useNavigate();
  const [show, setShow] = useState<"all" | "active" | "suspended">("all");
  const list = useLoad(() => listStores(country), [country], 60);
  const rows = list.data?.rows ?? [];
  const waiting = rows.filter((store) => store.status === "pending_review");
  const known = rows.filter((store) => store.status === "active" || store.status === "suspended");
  const refused = rows.filter((store) => store.status === "rejected");
  const shown = show === "all" ? known : known.filter((store) => store.status === show);
  const open = (store: StoreRow) => go(`/delivery/stores/${store.id}`);

  return (
    <Page title="المتاجر" sub="من ينتظر الاعتماد، ثم المتاجر المعتمدة">
      {list.data === null ? (
        <Wait error={list.error} retry={() => void list.reload()} />
      ) : (
        <>
          {waiting.length ? (
            <Card title="تنتظر الاعتماد" end={<N>{waiting.length}</N>}>
              {waiting.map((store) => (
                <div key={store.id} className="st">
                  <span className="av">
                    <Icon name="storefront" />
                  </span>
                  <span className="f1">
                    <b>{store.name}</b>
                    <small>
                      {CATEGORY[store.category] ?? store.category}، سجّل {when(store.created_at)}
                    </small>
                  </span>
                  {narrow ? null : <Papers store={store} />}
                  <Btn kind="pr" small onClick={() => open(store)}>
                    راجع
                  </Btn>
                </div>
              ))}
            </Card>
          ) : null}
          {known.length ? (
            <Pills
              value={show}
              onPick={setShow}
              options={[
                { key: "all", label: "الكل", count: known.length },
                { key: "active", label: "تعمل", count: known.filter((store) => store.status === "active").length },
                { key: "suspended", label: "موقوفة", count: known.filter((store) => store.status === "suspended").length },
              ]}
            />
          ) : null}
          {shown.length === 0 ? (
            <Empty title={known.length ? "لا متاجر هنا" : "لا متاجر معتمدة بعد"} hint={known.length ? undefined : "يسجّل المتجر بنفسه من تطبيقه، ثم تعتمده هنا"} />
          ) : narrow ? (
            shown.map((store) => (
              <button key={store.id} type="button" className="lc" onClick={() => open(store)}>
                <span className="av">
                  <Icon name={store.owned_by_taxo ? "verified" : "storefront"} />
                </span>
                <span className="f1">
                  <b>{store.name}</b>
                  <small>
                    {CATEGORY[store.category] ?? store.category}، {orders(store.today_orders)} اليوم
                  </small>
                </span>
                <span className="e">
                  <Mo v={store.today_sales_amount} c={store.currency} />
                  {store.status === "suspended" ? <Chip>موقوف</Chip> : null}
                </span>
              </button>
            ))
          ) : (
            <Tbl
              head={["المتجر", "القسم", ">طلبات اليوم", ">مبيعات اليوم", ">العمولة", "الصرف", ">له عند TAXO", "الحال"]}
              rows={shown.map((store) => ({
                key: store.id,
                onOpen: () => open(store),
                cells: [
                  <span key="n">
                    {store.name} {store.owned_by_taxo ? <Chip tone="ink">متجرنا</Chip> : null}
                  </span>,
                  CATEGORY[store.category] ?? store.category,
                  <N key="o">{store.today_orders}</N>,
                  <Mo key="s" v={store.today_sales_amount} c={store.currency} />,
                  <N key="c">{percent(store.commission_percent)}</N>,
                  cycle(store.settlement_cycle, true),
                  <Mo key="b" v={store.balance} c={store.currency} />,
                  store.status === "active" ? <Chip tone="ok">يعمل</Chip> : <Chip>موقوف</Chip>,
                ],
              }))}
            />
          )}
          {refused.length ? (
            <Card title="رُفض تسجيلها" small="تبقى هنا للرجوع إليها">
              {refused.map((store) => (
                <Line key={store.id} title={store.name} small={`${CATEGORY[store.category] ?? store.category}، سجّل ${when(store.created_at)}`}>
                  <Btn small onClick={() => open(store)}>
                    افتح
                  </Btn>
                </Line>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Page>
  );
}

/** «5.00» ⇐ «5%» — رقمٌ يُقرأ لا مالٌ يُحسب */
export const percent = (value: string): string => `${digits(value.replace(/\.?0+$/, "") || "0")}%`;

function Papers({ store }: { store: StoreRow }) {
  if (store.documents_missing) return <Chip tone="wa">ينقصه وثائق</Chip>;
  if (store.documents_pending) return <Chip icon="description">وثائق تنتظر المراجعة</Chip>;
  return (
    <Chip tone="ok" icon="check">
      الوثائق كاملة
    </Chip>
  );
}

// ------------------------------------------------------------------ المتجرُ الواحد

export function StoreScreen() {
  const { id = "" } = useParams();
  const { data: store, error, reload, setData } = useLoad(() => getStore(id), [id]);
  const types = useLoad(async () => (store ? listStoreDocumentTypes(store.country_code) : []), [store?.country_code]);
  if (!store)
    return (
      <Page title="المتجر" back={BACK}>
        <Wait error={error} retry={() => void reload()} />
      </Page>
    );
  const keep = (fresh: StoreFile, text: string) => {
    setData(fresh);
    void refreshDeliveryAttention(fresh.country_code);
    tell(text);
  };
  const props = { store, types: types.data ?? [], keep };
  return store.status === "pending_review" || store.status === "rejected" ? <Review {...props} /> : <Profile {...props} />;
}

const BACK = { to: "/delivery/stores", label: "المتاجر" };
interface StoreProps {
  store: StoreFile;
  types: StoreDocumentType[];
  keep: (fresh: StoreFile, text: string) => void;
}

/** الوثائقُ بأسمائها: ما رُفع، ثمّ ما هو مطلوبٌ ولم يُرفع، ثمّ الاختياريُّ الذي لم يُرفع */
function papers({ store, types }: Pick<StoreProps, "store" | "types">) {
  const names = new Map([...store.to_upload, ...store.not_approved, ...types].map((type) => [type.key, type]));
  const sent = store.documents.map((document) => ({ key: document.doc_type, document, type: names.get(document.doc_type) }));
  const has = new Set(sent.map((one) => one.key));
  const absent = types.filter((type) => type.is_active && !has.has(type.key)).map((type) => ({ key: type.key, document: undefined, type }));
  return [...sent, ...absent];
}

function Documents({ store, types, keep }: StoreProps) {
  const mayDecide = useHolds(USERS_MANAGE) === true;
  const cache = useMediaCache();
  const { busy, error, act } = useAct();
  const [seen, setSeen] = useState<number | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const all = papers({ store, types });
  const items: MediaItem[] = all.flatMap(({ document, type, key }) =>
    document ? [{ key: `${document.id}:${document.updated_at}`, label: type?.name ?? key, load: () => storeDocumentBlob(store.id, document.id) }] : [],
  );
  return (
    <Card title="الوثائق">
      <div className="ops c3">
        {all.map(({ key, document, type }) => {
          const name = type?.name ?? key;
          const place = document ? items.findIndex((item) => item.key.startsWith(document.id)) : -1;
          return (
            <div key={key} className="doc">
              {document ? <MediaThumb cache={cache} item={items[place]} onOpen={() => setSeen(place)} className="pht" /> : <div className="pht" />}
              <span>
                <b>{name}</b> {type?.required ? null : <small className="mu">اختياري</small>}
              </span>
              {!document ? (
                <span>
                  <Chip>لم تُرفع</Chip>
                </span>
              ) : document.review_status === "approved" ? (
                <span>
                  <Chip tone="ok" icon="check">
                    مقبولة
                  </Chip>
                </span>
              ) : document.review_status === "rejected" ? (
                <span>
                  <Chip tone="no" icon="undo">
                    أُعيدت إلى المتجر
                  </Chip>
                  {document.review_note ? <small className="mu"> {document.review_note}</small> : null}
                </span>
              ) : mayDecide ? (
                <span className="mf">
                  <Btn
                    small
                    busy={busy}
                    onClick={() => void act(async () => keep(await reviewStoreDocument(store.id, document.id, true, null), `قُبلت: ${name}`))}
                  >
                    اقبل
                  </Btn>
                  <Btn kind="dg" small busy={busy} onClick={() => setBack(document.id)}>
                    أعدها
                  </Btn>
                </span>
              ) : (
                <span>
                  <Chip>تنتظر المراجعة</Chip>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {error ? (
        <div className="gap">
          <Note tone="no" icon="error">
            {error}
          </Note>
        </div>
      ) : null}
      {seen !== null ? <MediaViewer cache={cache} items={items} index={seen} onIndex={setSeen} onClose={() => setSeen(null)} /> : null}
      {back ? (
        <AskReason
          title="أعد الوثيقة إلى المتجر"
          hint="ما العيب فيها؟ يقرؤه صاحب المتجر"
          action="أعدها"
          danger
          onClose={() => setBack(null)}
          onSend={async (reason) => {
            keep(await reviewStoreDocument(store.id, back, false, reason), "أُعيدت الوثيقة، ووصل السبب إلى المتجر");
            setBack(null);
          }}
        />
      ) : null}
    </Card>
  );
}

const DAY_NAMES: Record<string, string> = { sat: "السبت", sun: "الأحد", mon: "الاثنين", tue: "الثلاثاء", wed: "الأربعاء", thu: "الخميس", fri: "الجمعة" };

/** الدوام: «يومياً 6:00 – 22:00» إن تساوت أيّامُه، وإلا فكلُّ يومٍ بسطره */
function hours(week: Record<string, string[][]>): ReactNode {
  const days = Object.entries(week).filter(([, spans]) => spans.length);
  if (!days.length) return "لم يُكتب";
  const text = (spans: string[][]) => spans.map(([from, to]) => `${digits(from)} – ${digits(to)}`).join("، ");
  const [, first] = days[0];
  const same = days.length === 7 && days.every(([, spans]) => text(spans) === text(first));
  // يفتح ويغلق في الدقيقة نفسِها: لا يغلق
  if (same && first.length === 1 && first[0][0] === first[0][1]) return "كل يوم، طوال اليوم";
  if (same)
    return (
      <>
        كل يوم <bdi dir="ltr">{text(first)}</bdi>
      </>
    );
  return days.map(([day, spans]) => (
    <small key={day} className="s">
      {DAY_NAMES[day] ?? day} <bdi dir="ltr">{text(spans)}</bdi>{" "}
    </small>
  ));
}

function facts(store: StoreFile): KvRow[] {
  const branch = store.branches[0];
  return [
    ["القسم", `${CATEGORY[store.category] ?? store.category}${store.is_taxoeat ? "، يظهر في TaxoEat" : ""}`],
    ["صاحب المتجر", store.owner_name ?? "—"],
    ...(store.legal_name ? [["الاسم في السجل التجاري", store.legal_name] as const] : []),
    ["الهاتف ينتهي بـ", <N key="p">{tail(store.owner_phone)}</N>],
    ["العنوان", branch?.address_text ?? "—"],
    ["الدوام", branch ? hours(branch.opening_hours) : "—"],
    [
      "نطاق التوصيل",
      branch?.delivery_radius_km ? (
        <span key="r">
          <N>{branch.delivery_radius_km.replace(/\.?0+$/, "")}</N> كم
        </span>
      ) : (
        "كما في الدولة"
      ),
    ],
  ];
}

// ------------------------------------------------------------------ قبل الاعتماد

function Review(props: StoreProps) {
  const { store, keep } = props;
  const mayDecide = useHolds(USERS_MANAGE) === true;
  const [picked, setPicked] = useState<string | null>(null);
  const [refusing, setRefusing] = useState(false);
  const { busy, error, act } = useAct();
  const refused = store.status === "rejected";
  const papersLeft = store.not_approved.length > 0;
  return (
    <Page
      title={store.name}
      sub={`سجّل ${when(store.created_at)}`}
      back={BACK}
      actions={
        mayDecide && !refused ? (
          <Btn kind="dg" onClick={() => setRefusing(true)}>
            ارفض المتجر
          </Btn>
        ) : undefined
      }
    >
      {refused ? (
        <Note tone="no" icon="cancel">
          رُفض تسجيل هذا المتجر{store.review_note ? `: ${store.review_note}` : "."}
        </Note>
      ) : null}
      <div className="two">
        <div className="col">
          <Documents {...props} />
          <Card title="بيانات المتجر">
            <Kv rows={facts(store)} />
          </Card>
          <MenuCard store={store} />
        </div>
        {refused ? null : (
          <Card title="الاعتماد">
            <span className="fl">متى نصرف مستحقّاته؟</span>
            <div className="ops c2 k2">
              {CYCLES.map((one) => (
                <Opt key={one.key} on={picked === one.key} onPick={() => setPicked(one.key)} title={one.label} />
              ))}
            </div>
            <div className="gap">
              <Kv
                rows={[
                  ["العمولة", <N key="c">{percent(store.commission_percent)}</N>],
                  ["اشتراك المتجر", "لا اشتراك"],
                ]}
              />
              {papersLeft ? (
                <Note icon="description">
                  قبل الاعتماد: {store.not_approved.map((type) => type.name).join("، ")}
                </Note>
              ) : null}
              {error ? (
                <Note tone="no" icon="error">
                  {error}
                </Note>
              ) : null}
              {mayDecide ? (
                <Btn
                  kind="pr"
                  wide
                  icon={!papersLeft && picked ? "check" : undefined}
                  disabled={papersLeft || !picked}
                  busy={busy}
                  onClick={() => void act(async () => keep(await approveStore(store.id, picked ?? ""), "اعتُمد المتجر، ووصله الخبر"))}
                >
                  {papersLeft ? "راجع الوثائق المطلوبة أوّلاً" : picked ? "اعتمد المتجر" : "اختر موعد الصرف"}
                </Btn>
              ) : (
                <Note icon="lock">الاعتماد لمن يدير المستخدمين.</Note>
              )}
            </div>
          </Card>
        )}
      </div>
      {refusing ? (
        <AskReason
          title={`ارفض ${store.name}`}
          hint="لماذا؟ يقرؤه صاحب المتجر"
          action="ارفض المتجر"
          danger
          onClose={() => setRefusing(false)}
          onSend={async (reason) => {
            keep(await rejectStore(store.id, reason), "رُفض المتجر، ووصل السبب إلى صاحبه");
            setRefusing(false);
          }}
        />
      ) : null}
    </Page>
  );
}

// ------------------------------------------------------------------ بعده

function Profile(props: StoreProps) {
  const { store, keep, types } = props;
  const go = useNavigate();
  const mayDecide = useHolds(USERS_MANAGE) === true;
  const owner = useActsAsOwner();
  const [ask, setAsk] = useState<"pause" | "terms" | null>(null);
  const [papersOpen, setPapersOpen] = useState(false);
  const { busy, error, act } = useAct();
  const devices = useLoad(() => listCashierDevices(store.country_code, { merchant_id: store.id }), [store.id]);
  const device = devices.data?.[0];
  const branch = store.branches[0];
  const off = store.status === "suspended";
  const c = store.currency;
  return (
    <Page
      title={store.name}
      sub={`${CATEGORY[store.category] ?? store.category}${store.approved_at ? `، معتمد منذ ${date(store.approved_at)}` : ""}`}
      back={BACK}
      actions={
        !mayDecide ? undefined : off ? (
          <Btn kind="pr" icon="check" busy={busy} onClick={() => void act(async () => keep(await reactivateStore(store.id), "عاد المتجر إلى العمل"))}>
            أعد تشغيله
          </Btn>
        ) : (
          <Btn kind="dg" icon="pause" onClick={() => setAsk("pause")}>
            أوقف المتجر
          </Btn>
        )
      }
    >
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      {off ? (
        <Note tone="wa" icon="pause">
          المتجر موقوف ولا يراه الزبائن{store.suspended_reason ? `: ${store.suspended_reason}` : "."}
        </Note>
      ) : null}
      <div className="kpi">
        <Kpi name="طلبات اليوم">
          <N>{store.today_orders}</N>
        </Kpi>
        <Kpi name="مبيعات اليوم">
          <Mo v={store.today_sales_amount} c={c} />
        </Kpi>
        <Kpi name="استلمها نقداً">
          <Mo v={store.today_cash_amount} c={c} />
        </Kpi>
        <Kpi name="له عند TAXO">
          <Mo v={store.balance} c={c} />
        </Kpi>
      </div>
      <div className="half">
        <Card
          title="الشروط المالية"
          end={
            owner ? (
              <Btn small onClick={() => setAsk("terms")}>
                عدّل
              </Btn>
            ) : undefined
          }
        >
          <Kv
            rows={[
              [
                "العمولة",
                <span key="c">
                  <N>{percent(store.commission_percent)}</N> {store.commission_percent_override === null ? "كما في الدولة" : "خاصّة به"}
                </span>,
              ],
              ["تبدأ العمولة بعد", store.free_until ? date(store.free_until) : "لم يُحدَّد"],
              ["صرف المستحقّات", cycle(store.settlement_cycle)],
              [
                "آخر صرف",
                store.last_payout_amount && store.last_payout_at ? (
                  <span key="l">
                    <Mo v={store.last_payout_amount} c={c} />، {date(store.last_payout_at)}
                  </span>
                ) : (
                  "لم يُصرف بعد"
                ),
              ],
            ]}
          />
        </Card>
        <Card
          title="الجهاز"
          end={
            <Btn kind="gh" small onClick={() => go("/delivery/devices")}>
              الأجهزة
            </Btn>
          }
        >
          {device ? (
            <Kv
              rows={[
                ["الرقم", <N key="s">{device.serial}</N>],
                ["سلّمناه", agreement(device.terms)],
                ["الحال", <Chip key="f" {...deviceChip(device)} />],
                ["آخر اتصال", device.last_seen_at ? sinceNow(device.last_seen_at) : "لم يتّصل بعد"],
                ["الطابعة", printer(device.printer_ok)],
              ]}
            />
          ) : (
            <Note icon="smartphone">لا جهاز كاشير له. الطلبات تصله على هاتفه.</Note>
          )}
        </Card>
        <Card title="التشغيل">
          <Kv
            rows={[
              ["الآن", branch?.is_open_now ? <Chip key="o" tone="ok">مفتوح</Chip> : <Chip key="o">مغلق</Chip>],
              ["الدوام", branch ? hours(branch.opening_hours) : "—"],
              ["العنوان", branch?.address_text ?? "—"],
              ["يقبل الدفع", [store.cash_accepted ? "نقداً" : "", store.wallet_accepted ? "من المحفظة" : ""].filter(Boolean).join("، ") || "—"],
              ["أقل طلب", <Mo key="m" v={store.min_order_amount} c={c} />],
              ["بلاغات هذا الشهر", <N key="r">{store.reports_this_month}</N>],
              ["لم يقبل اليوم", <N key="x">{store.today_refused}</N>],
            ]}
          />
        </Card>
        <Card
          title="الوثائق"
          end={
            <Btn kind="gh" small onClick={() => setPapersOpen((value) => !value)}>
              {papersOpen ? "أخفِ الصور" : "اعرض الصور"}
            </Btn>
          }
        >
          <Kv
            rows={papers({ store, types }).map(({ key, document, type }) => [
              type?.name ?? key,
              !document ? (
                <Chip key={key}>لم تُرفع</Chip>
              ) : document.review_status === "approved" ? (
                <Chip key={key} tone="ok" icon="check">
                  مقبولة
                </Chip>
              ) : (
                <Chip key={key}>{document.review_status === "rejected" ? "أُعيدت إلى المتجر" : "تنتظر المراجعة"}</Chip>
              ),
            ])}
          />
        </Card>
      </div>
      {papersOpen ? <Documents {...props} /> : null}
      <MenuCard store={store} />
      {ask === "pause" ? (
        <AskReason
          title={`أوقف ${store.name}`}
          hint="لماذا؟ يقرؤه صاحب المتجر"
          action="أوقف المتجر"
          danger
          onClose={() => setAsk(null)}
          onSend={async (reason) => {
            keep(await suspendStore(store.id, reason), "أُوقف المتجر، ولا يراه الزبائن");
            setAsk(null);
          }}
        />
      ) : null}
      {ask === "terms" ? <Terms store={store} onClose={() => setAsk(null)} keep={keep} /> : null}
    </Page>
  );
}

const deviceChip = (device: Parameters<typeof deviceFace>[0]) => {
  const { label, tone, icon } = deviceFace(device);
  return { tone, icon, children: label };
};

export const printer = (ok: boolean | null): ReactNode =>
  ok === null ? (
    "غير معروفة"
  ) : ok ? (
    <Chip tone="ok" icon="check">
      سليمة
    </Chip>
  ) : (
    <Chip tone="no" icon="error">
      لا تطبع
    </Chip>
  );

function Kpi({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="cd">
      <small className="l">{name}</small>
      {children}
    </div>
  );
}

/** قائمةُ المتجر كما يراها الزبون — للمشرف قراءةً، والتعديلُ لصاحبها من تطبيقه */
function MenuCard({ store }: { store: StoreFile }) {
  const [open, setOpen] = useState(false);
  return (
    <Card
      title="قائمة المتجر"
      small="للقراءة، ويعدّلها صاحب المتجر من تطبيقه"
      end={
        <Btn kind="gh" small onClick={() => setOpen((value) => !value)}>
          {open ? "أخفها" : "اعرضها"}
        </Btn>
      }
    >
      {open ? <Menu store={store} /> : null}
    </Card>
  );
}

function Menu({ store }: { store: StoreFile }) {
  const menu = useLoad(() => getStoreMenu(store.id), [store.id]);
  if (!menu.data) return <Wait error={menu.error} retry={() => void menu.reload()} />;
  const { categories, items } = menu.data;
  if (!items.length) return <Note>لم يضف أصنافاً بعد.</Note>;
  return (
    <div className="half">
      {categories.map((category) => (
        <div key={category.id}>
          <span className="fl">{category.name}</span>
          <Kv
            rows={items
              .filter((item) => item.category_id === category.id)
              .map((item) => [
                item.is_active && !item.sold_out_until ? item.name : `${item.name} (${item.is_active ? "نفد" : "مخفيّ"})`,
                <Mo key={item.id} v={item.base_price} c={store.currency} />,
              ])}
          />
        </div>
      ))}
    </div>
  );
}

function Terms({ store, onClose, keep }: { store: StoreFile; onClose: () => void; keep: StoreProps["keep"] }) {
  const [own, setOwn] = useState(store.commission_percent_override ?? "");
  const [free, setFree] = useState(store.free_until?.slice(0, 10) ?? "");
  const [picked, setPicked] = useState(store.settlement_cycle);
  const { busy, error, act } = useAct();
  const save = () =>
    act(async () => {
      const patch: StoreTermsPatch = {};
      if (own !== (store.commission_percent_override ?? "")) patch.commission_percent_override = own || null;
      if (free !== (store.free_until?.slice(0, 10) ?? "")) patch.free_until = free ? new Date(`${free}T23:59:59`).toISOString() : null;
      if (picked && picked !== store.settlement_cycle) patch.settlement_cycle = picked;
      if (Object.keys(patch).length) keep(await setStoreTerms(store.id, patch), "حُفظت الشروط");
      onClose();
    });
  return (
    <Modal title={`شروط ${store.name}`} onClose={onClose}>
      <div className="half">
        <Input label="العمولة" value={own} onChange={setOwn} placeholder="كما في الدولة" unit="%" numeric />
        <Input label="تبدأ العمولة بعد" value={free} onChange={setFree} type="date" />
      </div>
      <div>
        <span className="fl">صرف المستحقّات</span>
        <div className="ops c4">
          {CYCLES.map((one) => (
            <Opt key={one.key} on={picked === one.key} onPick={() => setPicked(one.key)} title={one.short} />
          ))}
        </div>
      </div>
      <Note>إن تركت العمولة فارغة فهي عمولة الدولة. ويسري التغيير على الطلبات الجديدة وحدها.</Note>
      {error ? (
        <Note tone="no" icon="error">
          {error}
        </Note>
      ) : null}
      <div className="mf">
        <Btn onClick={onClose}>رجوع</Btn>
        <Btn kind="pr" busy={busy} onClick={() => void save()}>
          احفظ
        </Btn>
      </div>
    </Modal>
  );
}
