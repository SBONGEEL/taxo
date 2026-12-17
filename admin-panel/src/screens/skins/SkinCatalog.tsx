/** **كتالوجُ المركبات والتأثيرات** (ملاحظةُ المالك ١٧/١٢، البند ٥ — لوحةُ Claude Design https://claude.ai/artifact/XpfLAP6Ldzf71A2Y1pH3hi).
 *
 * كان جدولاً واحداً بكلِّ الصفوف (٣٨٤ مركبةً وتأثيراً) وتعديلُ سعرٍ يمرّ بنموذجٍ طويل. الآن:
 * * **ثلاثة ألسنة**: السيارات · التأثيرات · المخفيّة من المتجر — فما يُباع لا يضيع بين ما خرج.
 * * **بحثٌ بالاسم** و**دولةٌ واحدةٌ تُعدَّل أسعارُها** في كلِّ صفّ، والدولُ الأخرى تُقرأ بجانبها.
 * * **مجموعاتٌ بالفئة** — لكلٍّ «حدِّد الكلّ» و**«سعرُ المجموعة كلِّها»** بزرٍّ واحد (`POST /admin/vehicle-skins/bulk`).
 * * **تحديدٌ وشريطٌ سفليّ**: سعرٌ للمحدَّد، أو إخفاءٌ من المتجر وإظهار — **والإخفاءُ لا يمسّ من يملكها**.
 * * **تعديلٌ سريعٌ جانبيّ**: الاسمُ وأسعارُ الدول كلِّها والظهور — والرسمةُ والحذفُ من أبوابهما القائمة.
 */
import { useEffect, useMemo, useState } from "react";

import type { AdminSkin, CountryCode, SkinRarity } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { currencyOf, money, zeroAmount } from "@/lib/format";
import { digits } from "@/lib/utils";
import { carTopSrc } from "@/taxo2/cars";
import { FxSwatch } from "@/taxo2/Fx";

type CatalogTab = "cars" | "effects" | "hidden";
type Market = { country_code: string; name: string };

export type BulkPayload = {
  skin_ids: string[];
  country_code?: string;
  price?: string;
  clear_price?: boolean;
  retired_from_store?: boolean;
};

const TIER: Record<string, { label: string; color: string }> = {
  rare: { label: "نادرة", color: "#38BDF8" },
  excellent: { label: "ممتازة", color: "#A78BFA" },
  golden: { label: "ذهبية", color: "#F2C14E" },
  founder: { label: "المؤسِّس", color: "#F05A28" },
  "r:legendary": { label: "الكتالوج الأوّل — أسطوريّة", color: "#c9a45a" },
  "r:rare": { label: "الكتالوج الأوّل — نادرة", color: "#2f5fae" },
  "r:premium": { label: "الكتالوج الأوّل — مميّزة", color: "#f05a28" },
  "r:common": { label: "الكتالوج الأوّل — عاديّة", color: "#9aa0a8" },
};
const ORDER = Object.keys(TIER);
const PAGE = 60;

const groupOf = (row: AdminSkin) => row.collection_tier ?? `r:${row.rarity as SkinRarity}`;
const decimal = (value: string) => digits(value).replace(/[^0-9.]/g, "");
const priceIn = (row: AdminSkin, code: string) => row.prices.find((p) => p.country_code === code)?.price ?? "";
const sellable = (row: AdminSkin) => !row.founder_edition && !row.gift_only;

export function SkinCatalog({
  rows,
  art,
  onNeedArt,
  isAdmin,
  markets,
  onBulk,
  onPatch,
  onReplace,
  onDelete,
  onNew,
}: {
  rows: AdminSkin[];
  art: Record<string, string>;
  onNeedArt: (ids: string[]) => void;
  isAdmin: boolean;
  markets: Market[];
  onBulk: (payload: BulkPayload, note: string) => Promise<boolean>;
  onPatch: (row: AdminSkin, payload: Record<string, unknown>, note: string) => Promise<void>;
  onReplace: (row: AdminSkin) => void;
  onDelete: (row: AdminSkin) => void;
  onNew: () => void;
}) {
  const [tab, setCatalogTab] = useState<CatalogTab>("cars");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState<string>(markets[0]?.country_code ?? "JO");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [groupPrice, setGroupPrice] = useState<Record<string, string>>({});
  const [draftPrice, setDraftPrice] = useState<Record<string, string>>({});
  const [bulkPrice, setBulkPrice] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<AdminSkin | null>(null);

  useEffect(() => {
    if (!markets.some((m) => m.country_code === country) && markets[0]) setCountry(markets[0].country_code);
  }, [markets, country]);

  const inCatalogTab = (row: AdminSkin, which: CatalogTab) =>
    which === "hidden" ? row.retired_from_store === true : !row.retired_from_store && (row.kind === "effect") === (which === "effects");
  const counts = useMemo(
    () => ({
      cars: rows.filter((r) => inCatalogTab(r, "cars")).length,
      effects: rows.filter((r) => inCatalogTab(r, "effects")).length,
      hidden: rows.filter((r) => inCatalogTab(r, "hidden")).length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows],
  );
  const needle = query.trim();
  const visible = rows.filter((r) => inCatalogTab(r, tab) && (!needle || r.name.includes(needle))).slice(0, limit);
  const total = rows.filter((r) => inCatalogTab(r, tab) && (!needle || r.name.includes(needle))).length;
  const groups = ORDER.map((key) => ({ key, rows: visible.filter((r) => groupOf(r) === key) })).filter((g) => g.rows.length > 0);
  const cur = currencyOf(country as CountryCode) ?? "";

  useEffect(() => {
    onNeedArt(visible.filter((r) => r.kind !== "effect" && r.map_image_url && !art[r.id]).map((r) => r.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, needle, limit, rows]);

  function toggle(ids: string[], on: boolean) {
    setPicked((current) => {
      const next = new Set(current);
      for (const id of ids) (on ? next.add(id) : next.delete(id));
      return next;
    });
  }

  async function setPrice(ids: string[], value: string, note: string) {
    const clean = value.trim();
    const ok = await onBulk(
      clean ? { skin_ids: ids, country_code: country, price: clean } : { skin_ids: ids, country_code: country, clear_price: true },
      note,
    );
    if (ok) setDraftPrice((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !ids.includes(k))));
    return ok;
  }

  const pickedIds = [...picked].filter((id) => rows.some((r) => r.id === id));
  const marketName = markets.find((m) => m.country_code === country)?.name ?? country;

  return (
    <section className="mb-18">
      <div className="mb-12 flex flex-wrap items-center gap-10">
        <div role="tablist" aria-label="الكتالوج" className="flex gap-4 rounded-14 bg-surface-2 p-4">
          {(
            [
              ["cars", "السيارات"],
              ["effects", "التأثيرات"],
              ["hidden", "المخفيّة من المتجر"],
            ] as [CatalogTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`min-h-40 rounded-10 px-14 text-13 ${tab === key ? "bg-surface font-bold text-ink shadow-sm" : "text-muted"}`}
              onClick={() => {
                setCatalogTab(key);
                setLimit(PAGE);
                setPicked(new Set());
              }}
            >
              {label} <span className="text-11.5 text-muted">{digits(counts[key])}</span>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        {isAdmin ? (
          <Button size="md" onClick={onNew}>
            + {tab === "effects" ? "تأثيرٌ جديد" : "مركبةٌ جديدة"}
          </Button>
        ) : null}
      </div>

      <div className="mb-14 flex flex-wrap items-center gap-10">
        <label className="flex min-h-44 min-w-[260px] flex-1 items-center gap-8 rounded-12 border border-line bg-surface px-14">
          <span className="sr-only">ابحث بالاسم</span>
          <input
            type="search"
            className="w-full bg-transparent text-14 text-ink outline-none"
            placeholder="ابحث بالاسم…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <span className="text-12.5 text-muted">أسعار</span>
        <div role="radiogroup" aria-label="الدولة" className="flex gap-2 rounded-12 border border-line bg-surface p-3">
          {markets.map((m) => (
            <button
              key={m.country_code}
              type="button"
              role="radio"
              aria-checked={country === m.country_code}
              className={`min-h-38 rounded-9 px-14 text-13 ${country === m.country_code ? "bg-ink font-bold text-surface" : "text-ink"}`}
              onClick={() => setCountry(m.country_code)}
            >
              {m.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-14 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-14">
          {groups.length === 0 ? (
            <p className="rounded-16 border border-line bg-surface py-30 text-center text-13 text-muted">لا شيءَ هنا{needle ? " بهذا الاسم" : ""}.</p>
          ) : null}
          {groups.map((group) => {
            const meta = TIER[group.key];
            const ids = group.rows.map((r) => r.id);
            const all = ids.every((id) => picked.has(id));
            const canPrice = isAdmin && group.rows.some(sellable);
            return (
              <section key={group.key} className="overflow-hidden rounded-16 border border-line bg-surface">
                <div className="flex flex-wrap items-center gap-10 border-b border-line bg-surface-2 px-14 py-10">
                  {isAdmin ? (
                    <input
                      type="checkbox"
                      className="size-18 accent-[#f05a28]"
                      aria-label={`حدِّد مجموعة ${meta.label}`}
                      checked={all}
                      onChange={(e) => toggle(ids, e.target.checked)}
                    />
                  ) : null}
                  <span aria-hidden="true" className="size-10 rounded-full" style={{ background: meta.color }} />
                  <b className="text-15 text-ink">{meta.label}</b>
                  <span className="text-12.5 text-muted">{digits(group.rows.length)}</span>
                  <span className="flex-1" />
                  {canPrice ? (
                    <>
                      <label className="flex items-center gap-8 text-12.5 text-muted">
                        سعرُ المجموعة كلِّها في {marketName}
                        <input
                          dir="ltr"
                          inputMode="decimal"
                          className="min-h-36 w-[90px] rounded-9 border border-line bg-surface px-10 text-center text-13 font-bold text-ink"
                          value={groupPrice[group.key] ?? ""}
                          placeholder={zeroAmount(cur)}
                          onChange={(e) => setGroupPrice({ ...groupPrice, [group.key]: decimal(e.target.value) })}
                        />
                        {cur}
                      </label>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!groupPrice[group.key]}
                        onClick={() =>
                          void setPrice(
                            group.rows.filter(sellable).map((r) => r.id),
                            groupPrice[group.key] ?? "",
                            `سعرُ «${meta.label}» في ${marketName} صار ${groupPrice[group.key]} ${cur}`,
                          ).then((ok) => ok && setGroupPrice({ ...groupPrice, [group.key]: "" }))
                        }
                      >
                        تطبيق
                      </Button>
                    </>
                  ) : group.key === "founder" ? (
                    <span className="text-12.5 text-muted">لا تُباع — تُهدى للمؤسِّسين برقمهم</span>
                  ) : null}
                </div>
                <ul>
                  {group.rows.map((row) => {
                    const current = priceIn(row, country);
                    const draft = draftPrice[row.id];
                    const changed = draft !== undefined && draft !== current;
                    return (
                      <li
                        key={row.id}
                        className={`flex flex-wrap items-center gap-12 border-b border-line px-14 py-8 last:border-b-0 ${picked.has(row.id) ? "bg-[color-mix(in_srgb,#f05a28_7%,transparent)]" : ""}`}
                      >
                        {isAdmin ? (
                          <input
                            type="checkbox"
                            className="size-18 accent-[#f05a28]"
                            aria-label={`حدِّد ${row.name}`}
                            checked={picked.has(row.id)}
                            onChange={(e) => toggle([row.id], e.target.checked)}
                          />
                        ) : null}
                        <span className="grid h-44 w-[72px] shrink-0 place-items-center rounded-10 bg-surface-2">
                          {row.kind === "effect" && row.map_effect ? (
                            <FxSwatch effect={row.map_effect} carSrc={carTopSrc()} size={40} />
                          ) : art[row.id] ? (
                            <img
                              src={art[row.id]}
                              alt=""
                              className="size-38 object-contain"
                              style={{ transform: row.map_rotates ? "rotate(90deg)" : undefined }}
                            />
                          ) : (
                            <span className="text-10.5 text-warn">{row.map_image_url ? "…" : "بلا رسمة"}</span>
                          )}
                        </span>
                        <span className="flex min-w-[150px] flex-1 flex-col">
                          <b className="text-14 text-ink">{row.name}</b>
                          <span className="flex flex-wrap gap-6 text-11.5 text-muted">
                            {row.perk ? <span className="line-clamp-1">{row.perk}</span> : null}
                            {row.gift_only ? <Badge tone="ok">للهدايا</Badge> : null}
                            {!row.is_active ? <Badge tone="muted">مُطفأة</Badge> : null}
                          </span>
                        </span>
                        <span className="flex min-w-[170px] items-center gap-6">
                          {!sellable(row) ? (
                            <span className="text-12.5 text-muted">{row.gift_only ? "هديّةٌ فقط" : "لا تُباع"}</span>
                          ) : isAdmin ? (
                            <>
                              <input
                                dir="ltr"
                                inputMode="decimal"
                                aria-label={`سعر ${row.name} في ${marketName}`}
                                className="min-h-36 w-[92px] rounded-9 border border-line bg-surface px-10 text-center text-13 font-bold text-ink"
                                placeholder="قريباً"
                                value={draft ?? current}
                                onChange={(e) => setDraftPrice({ ...draftPrice, [row.id]: decimal(e.target.value) })}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && changed)
                                    void setPrice([row.id], draft ?? "", `سعرُ «${row.name}» في ${marketName} حُفظ`);
                                }}
                              />
                              <span className="text-12 text-muted">{cur}</span>
                              {changed ? (
                                <Button size="sm" onClick={() => void setPrice([row.id], draft ?? "", `سعرُ «${row.name}» في ${marketName} حُفظ`)}>
                                  حفظ
                                </Button>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-13">{current ? money(current, cur) : "قريباً"}</span>
                          )}
                        </span>
                        <span className="min-w-[140px] text-12 text-muted">
                          {markets
                            .filter((m) => m.country_code !== country)
                            .map((m) => `${m.name} ${priceIn(row, m.country_code) ? digits(priceIn(row, m.country_code)) : "—"}`)
                            .join(" · ")}
                        </span>
                        <span className="w-[70px] text-12.5">
                          {digits(row.owners_count)} <span className="text-muted">مالك</span>
                        </span>
                        <Badge tone={row.retired_from_store ? "muted" : "ok"}>{row.retired_from_store ? "مخفيّة" : "في المتجر"}</Badge>
                        {isAdmin ? (
                          <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>
                            تعديل
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {total > visible.length ? (
            <Button variant="secondary" size="md" onClick={() => setLimit(limit + PAGE)}>
              عرض المزيد ({digits(total - visible.length)})
            </Button>
          ) : null}
        </div>

        {editing ? (
          <QuickEdit
            key={editing.id}
            row={rows.find((r) => r.id === editing.id) ?? editing}
            art={art[editing.id]}
            markets={markets}
            onClose={() => setEditing(null)}
            onPatch={onPatch}
            onReplace={onReplace}
            onDelete={onDelete}
          />
        ) : null}
      </div>

      {isAdmin && pickedIds.length > 0 ? (
        <div className="sticky bottom-12 z-10 mt-14 flex flex-wrap items-center gap-12 rounded-16 bg-[#14161a] px-16 py-12 text-[#f4f1ea]">
          <b className="text-14">{digits(pickedIds.length)} محدَّدة</b>
          <label className="flex items-center gap-8 text-13 text-[#c9ccd2]">
            سعر {marketName} للمحدَّد
            <input
              dir="ltr"
              inputMode="decimal"
              className="min-h-38 w-[92px] rounded-9 border border-[#4a4e57] bg-[#22252b] px-10 text-center text-13 font-bold text-[#f4f1ea]"
              value={bulkPrice}
              placeholder={zeroAmount(cur)}
              onChange={(e) => setBulkPrice(decimal(e.target.value))}
            />
            {cur}
          </label>
          <button
            type="button"
            disabled={!bulkPrice}
            className="min-h-40 rounded-10 bg-[#f05a28] px-16 text-13.5 font-bold text-[#14161a] disabled:opacity-50"
            onClick={() => {
              const ids = pickedIds.filter((id) => sellable(rows.find((r) => r.id === id)!));
              void setPrice(ids, bulkPrice, `سعرُ ${digits(ids.length)} في ${marketName} صار ${bulkPrice} ${cur}`).then((ok) => {
                if (ok) {
                  setBulkPrice("");
                  setPicked(new Set());
                }
              });
            }}
          >
            تطبيق على المحدَّد
          </button>
          <span className="flex-1" />
          <button
            type="button"
            className="min-h-40 rounded-10 border border-[#4a4e57] px-14 text-13"
            onClick={() =>
              void onBulk({ skin_ids: pickedIds, retired_from_store: true }, `أُخفيت ${digits(pickedIds.length)} من المتجر — ومن يملكها احتفظ بها`).then(
                (ok) => ok && setPicked(new Set()),
              )
            }
          >
            إخفاء من المتجر
          </button>
          <button
            type="button"
            className="min-h-40 rounded-10 border border-[#4a4e57] px-14 text-13"
            onClick={() =>
              void onBulk({ skin_ids: pickedIds, retired_from_store: false }, `ظهرت ${digits(pickedIds.length)} في المتجر`).then(
                (ok) => ok && setPicked(new Set()),
              )
            }
          >
            إظهار
          </button>
          <button type="button" className="min-h-40 px-10 text-13 text-[#c9ccd2] underline" onClick={() => setPicked(new Set())}>
            إلغاء التحديد
          </button>
        </div>
      ) : null}
    </section>
  );
}

function QuickEdit({
  row,
  art,
  markets,
  onClose,
  onPatch,
  onReplace,
  onDelete,
}: {
  row: AdminSkin;
  art?: string;
  markets: Market[];
  onClose: () => void;
  onPatch: (row: AdminSkin, payload: Record<string, unknown>, note: string) => Promise<void>;
  onReplace: (row: AdminSkin) => void;
  onDelete: (row: AdminSkin) => void;
}) {
  const [name, setName] = useState(row.name);
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(markets.map((m) => [m.country_code, priceIn(row, m.country_code)])),
  );
  const [inStore, setInStore] = useState(!row.retired_from_store);
  const [active, setActive] = useState(row.is_active);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const payload: Record<string, unknown> = { name: name.trim(), retired_from_store: !inStore, is_active: active };
    if (sellable(row)) {
      // **كلُّ دولةٍ في اللوحة تُرسل** — فالقائمةُ المرسَلةُ هي الأسعارُ كلُّها (`_write_prices` تستبدل ولا تُلحق)
      payload.prices = Object.entries(prices)
        .filter(([, value]) => value.trim() !== "")
        .map(([country_code, price]) => ({ country_code, price }));
    }
    await onPatch(row, payload, `حُفظت «${name.trim()}»`);
    setBusy(false);
  }

  return (
    <aside className="flex w-full shrink-0 flex-col gap-12 rounded-16 border border-line bg-surface p-16 lg:sticky lg:top-12 lg:w-[340px]">
      <div className="flex items-center gap-10">
        <b className="flex-1 text-16 text-ink">تعديلٌ سريع</b>
        <button type="button" aria-label="إغلاق" className="grid size-36 place-items-center rounded-full border border-line text-ink" onClick={onClose}>
          ✕
        </button>
      </div>
      <span className="grid h-[120px] place-items-center rounded-12 bg-surface-2">
        {row.kind === "effect" && row.map_effect ? (
          <FxSwatch effect={row.map_effect} carSrc={carTopSrc()} size={96} />
        ) : art ? (
          <img src={art} alt="" className="max-h-[100px] object-contain" />
        ) : (
          <span className="text-12 text-muted">بلا رسمة</span>
        )}
      </span>
      <label className="flex flex-col gap-5 text-12 text-muted">
        الاسم
        <input className="min-h-42 rounded-10 border border-line bg-surface px-12 text-14 text-ink" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {sellable(row) ? (
        <div className="grid grid-cols-3 gap-8">
          {markets.map((m) => (
            <label key={m.country_code} className="flex flex-col gap-5 text-12 text-muted">
              {m.name} {currencyOf(m.country_code as CountryCode) ?? ""}
              <input
                dir="ltr"
                inputMode="decimal"
                placeholder="قريباً"
                className="min-h-42 rounded-10 border border-line bg-surface px-8 text-center text-13 font-bold text-ink"
                value={prices[m.country_code] ?? ""}
                onChange={(e) => setPrices({ ...prices, [m.country_code]: decimal(e.target.value) })}
              />
            </label>
          ))}
        </div>
      ) : (
        <p className="text-12.5 text-muted">{row.gift_only ? "هديّةٌ فقط — لا سعرَ لها." : "لا تُباع — تُهدى للمؤسِّسين."}</p>
      )}
      <p className="text-11.5 leading-note text-muted">السعرُ الفارغ يُعرض «قريباً للبيع». والإخفاءُ من المتجر لا يمسّ من يملكها.</p>
      <label className="flex min-h-40 items-center gap-10 text-13.5 text-ink">
        <input type="checkbox" className="size-18 accent-[#f05a28]" checked={inStore} onChange={(e) => setInStore(e.target.checked)} />
        ظاهرةٌ في المتجر
      </label>
      <label className="flex min-h-40 items-center gap-10 text-13.5 text-ink">
        <input type="checkbox" className="size-18 accent-[#f05a28]" checked={active} onChange={(e) => setActive(e.target.checked)} />
        تعمل (المطفأةُ تبقى عند مالكيها)
      </label>
      <Button size="md" loading={busy} disabled={name.trim().length < 2} onClick={() => void save()}>
        حفظ
      </Button>
      <div className="flex flex-wrap gap-8">
        <Button size="sm" variant="secondary" onClick={() => onReplace(row)}>
          بدّل الرسمة
        </Button>
        <Button size="sm" variant="danger" onClick={() => onDelete(row)}>
          احذف
        </Button>
      </div>
    </aside>
  );
}
