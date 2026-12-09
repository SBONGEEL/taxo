/** **منتقياتُ المركبة** — الصانع والطراز والسنة (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/G ١٨–٢٣، SPEC §١٥٧).
 *
 * **ملفٌّ واحدٌ لبابين** (التسجيل وتعديلُ المركبة): قائمتان تفترقان تجعلان للمركبة الواحدة اسمين — الشكلُ الثامن.
 * والحقلُ زرٌّ يفتح **صفحةً كاملةً فوق كلِّ شيء** بنمط `CityField` (لا `<select>` يرسمه النظامُ أبيضَ فارغاً، ولا `datalist` تحت الكيبورد):
 * عنوانٌ وبحثٌ أعلى وقائمةٌ كبيرةٌ سهلةُ اللمس، والأسفلُ يحترم المنطقةَ الآمنة.
 *
 * * **الصانع**: «الأكثر شيوعاً» أوّلاً (رتبةُ الخلفيّة بين كباتن الدولة — لا عدد)، ثمّ الكلُّ أبجديّاً بفهرسٍ جانبيّ؛ في كلِّ صفٍّ حرفُ العلامة
 *   والاسمُ بالعربيّة والإنجليزيّة.
 * * **الطراز**: طُرزُ الصانع المختار وحدَها، والأكثرُ استعمالاً أوّلاً.
 * * **السنة**: شبكةٌ من الأحدث إلى الأقدم، بمدى القاعدة المنشورة (`vehicle_create.year`).
 * * **لم تجد؟ اكتبه**: ما يُكتب يُرسل كما هو، والخلفيّةُ توحّده مع القائمة أو تضيفه بمصدر «كابتن» يراه المشرف (`catalog.canonical_vehicle`) —
 *   **ولا فئةَ تُستنتج منه**.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";

import type { CatalogMake, CatalogModel } from "@/api/types";
import { useBackLayer } from "@/lib/back-layers";
import { language, tr } from "@/lib/i18n";
import { Icon } from "@/taxo2";

import "../city/city-field.css";
import "./vehicle-pickers.css";

/** حرفٌ للبحث بلا تشكيلٍ ولا همزاتٍ ولا حالة — «تويوتا» و«TOYOTA» و«toyota» سواء */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[-_\s.]/g, "")
    .trim();
}

const primary = (row: CatalogModel) => (language === "fr" ? row.name_en ?? row.name_ar : row.name_ar);
const secondary = (row: CatalogModel) => {
  const other = language === "fr" ? row.name_ar : row.name_en;
  return other && fold(other) !== fold(primary(row)) ? other : null;
};
const isChosen = (row: CatalogModel, value: string) =>
  Boolean(value.trim()) && [row.name_ar, row.name_en ?? ""].some((name) => Boolean(name) && fold(name) === fold(value));
const matches = (row: CatalogModel, needle: string) =>
  !needle || [row.name_ar, row.name_en ?? ""].some((name) => fold(name).includes(needle));
const byRank = (a: CatalogModel, b: CatalogModel) => (a.popular_rank ?? 0) - (b.popular_rank ?? 0);

/** **الحقل** — زرٌّ بقيمته أو بدعوته، **والمختارُ ظاهرُ العلامة** (البند ٢٢) */
function PickerButton({
  id,
  icon,
  value,
  placeholder,
  invalid,
  disabled,
  onOpen,
}: {
  id: string;
  icon: string;
  value: string;
  placeholder: string;
  invalid?: boolean;
  disabled?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      className={`t2-city-field${invalid ? " error" : ""}`}
      aria-haspopup="dialog"
      aria-invalid={invalid || undefined}
      disabled={disabled}
      onClick={onOpen}
    >
      <Icon name={icon} />
      <span className={value.trim() ? "t2-city-value" : "t2-city-value placeholder"} dir="auto">
        {value.trim() || placeholder}
      </span>
      <Icon name="expand_more" />
    </button>
  );
}

/** **الصفحة** — رأسٌ وبحثٌ ثابتان، والقائمةُ وحدَها تتمرّر */
function Sheet({
  title,
  searchLabel,
  query,
  onQuery,
  onClose,
  children,
  index,
}: {
  title: string;
  searchLabel?: string;
  query?: string;
  onQuery?: (text: string) => void;
  onClose: () => void;
  children: ReactNode;
  index?: ReactNode;
}) {
  useBackLayer(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="t2 t2-city-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div className="t2-city-head">
        <h2>{title}</h2>
        <button type="button" className="t2-city-close" aria-label={tr("إغلاق")} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {onQuery ? (
        <label className="t2-city-search">
          <Icon name="search" />
          <input
            type="search"
            value={query}
            placeholder={searchLabel}
            aria-label={searchLabel}
            autoComplete="off"
            onChange={(event) => onQuery(event.target.value)}
          />
        </label>
      ) : null}
      <div className="t2-vp-body">
        <div className="t2-city-rows">{children}</div>
        {index}
      </div>
    </div>
  );
}

function Row({
  row,
  value,
  mark,
  onPick,
}: {
  row: CatalogModel;
  value: string;
  mark?: boolean;
  onPick: (label: string) => void;
}) {
  const on = isChosen(row, value);
  const other = secondary(row);
  return (
    <button
      type="button"
      className={on ? "t2-city-row t2-vp-row on" : "t2-city-row t2-vp-row"}
      aria-pressed={on}
      onClick={() => onPick(primary(row))}
    >
      {mark ? (
        <span className="t2-vp-mark" aria-hidden="true">
          {(row.name_en ?? row.name_ar).trim().charAt(0).toUpperCase()}
        </span>
      ) : null}
      <span className="t2-vp-names">
        <span dir="auto">{primary(row)}</span>
        {other ? <small dir="auto">{other}</small> : null}
      </span>
      {on ? <Icon name="check" /> : null}
    </button>
  );
}

/** **«لم تجد؟ اكتبه»** — ما في البحث يُستعمل كما هو (البند ٢٢) */
function WriteIt({ query, prompt, onPick }: { query: string; prompt: string; onPick: (label: string) => void }) {
  const typed = query.trim();
  return (
    <div className="t2-vp-write">
      <p>{prompt}</p>
      {typed ? (
        <button type="button" className="t2-button secondary" onClick={() => onPick(typed)}>
          <Icon name="edit" />
          <span dir="auto">{tr("استعمل «{name}»").replace("{name}", typed)}</span>
        </button>
      ) : (
        <p className="t2-vp-hint">{tr("اكتب الاسمَ في البحث أعلاه ثمّ اختره.")}</p>
      )}
    </div>
  );
}

/** حرفُ الفهرس: أوّلُ حرفٍ من الاسم المعروض */
const initial = (row: CatalogModel) => primary(row).trim().charAt(0).toUpperCase() || "#";

function sortByName<T extends CatalogModel>(rows: T[]): T[] {
  return [...rows].sort((a, b) => primary(a).localeCompare(primary(b), language === "fr" ? "fr" : "ar"));
}

export function VehicleMakeField({
  id,
  makes,
  value,
  invalid,
  disabled,
  onChange,
}: {
  id: string;
  makes: CatalogMake[];
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (make: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = fold(query);
  const popular = useMemo(
    () => makes.filter((m) => m.popular_rank && matches(m, needle)).sort(byRank),
    [makes, needle],
  );
  const groups = useMemo(() => {
    const map = new Map<string, CatalogMake[]>();
    for (const row of sortByName(makes.filter((m) => matches(m, needle)))) {
      const key = initial(row);
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return [...map.entries()];
  }, [makes, needle]);
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (label: string) => {
    close();
    onChange(label);
  };
  const jump = (letter: string) =>
    document.getElementById(`${id}-letter-${letter}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  return (
    <>
      <PickerButton
        id={id}
        icon="directions_car"
        value={value}
        placeholder={tr("اختر الشركة")}
        invalid={invalid}
        disabled={disabled}
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <Sheet
          title={tr("الشركة")}
          searchLabel={tr("ابحث عن الشركة")}
          query={query}
          onQuery={setQuery}
          onClose={close}
          index={
            !needle && groups.length > 6 ? (
              <nav className="t2-vp-index" aria-label={tr("الفهرس")}>
                {groups.map(([letter]) => (
                  <button key={letter} type="button" onClick={() => jump(letter)}>
                    {letter}
                  </button>
                ))}
              </nav>
            ) : null
          }
        >
          {popular.length > 0 ? (
            <section>
              <h3>{tr("الأكثر شيوعاً")}</h3>
              {popular.map((row) => (
                <Row key={`p-${row.id}`} row={row} value={value} mark onPick={pick} />
              ))}
            </section>
          ) : null}
          {groups.map(([letter, list]) => (
            <section key={letter} id={`${id}-letter-${letter}`}>
              <h3>{letter}</h3>
              {list.map((row) => (
                <Row key={row.id} row={row} value={value} mark onPick={pick} />
              ))}
            </section>
          ))}
          {groups.length === 0 ? <p className="t2-city-none">{tr("لا شركةَ بهذا الاسم")}</p> : null}
          <WriteIt query={query} prompt={tr("لم تجد شركتك؟ اكتبها")} onPick={pick} />
        </Sheet>
      ) : null}
    </>
  );
}

export function VehicleModelField({
  id,
  makes,
  make,
  value,
  invalid,
  disabled,
  onChange,
}: {
  id: string;
  makes: CatalogMake[];
  make: string;
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (model: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = fold(query);
  const models = useMemo(() => makes.find((row) => isChosen(row, make))?.models ?? [], [makes, make]);
  const popular = useMemo(
    () => models.filter((m) => m.popular_rank && matches(m, needle)).sort(byRank),
    [models, needle],
  );
  const rest = useMemo(() => sortByName(models.filter((m) => matches(m, needle))), [models, needle]);
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (label: string) => {
    close();
    onChange(label);
  };
  return (
    <>
      <PickerButton
        id={id}
        icon="directions_car"
        value={value}
        placeholder={make.trim() ? tr("اختر الطراز") : tr("اختر الشركة أوّلاً")}
        invalid={invalid}
        disabled={disabled || !make.trim()}
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <Sheet title={tr("الطراز")} searchLabel={tr("ابحث عن الطراز")} query={query} onQuery={setQuery} onClose={close}>
          {popular.length > 0 ? (
            <section>
              <h3>{tr("الأكثر استخداماً")}</h3>
              {popular.map((row) => (
                <Row key={`p-${row.id}`} row={row} value={value} onPick={pick} />
              ))}
            </section>
          ) : null}
          {rest.length > 0 ? (
            <section>
              <h3>{tr("كلُّ الطُّرز")}</h3>
              {rest.map((row) => (
                <Row key={row.id} row={row} value={value} onPick={pick} />
              ))}
            </section>
          ) : (
            <p className="t2-city-none">{tr("لا طرازَ بهذا الاسم")}</p>
          )}
          <WriteIt query={query} prompt={tr("لم تجد طرازك؟ اكتبه")} onPick={pick} />
        </Sheet>
      ) : null}
    </>
  );
}

export function VehicleYearField({
  id,
  years,
  value,
  invalid,
  disabled,
  onChange,
}: {
  id: string;
  years: readonly string[];
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (year: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <PickerButton
        id={id}
        icon="event"
        value={value}
        placeholder={tr("اختر سنة الصنع")}
        invalid={invalid}
        disabled={disabled}
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <Sheet title={tr("سنة الصنع")} onClose={close}>
          <div className="t2-vp-years" dir="ltr">
            {years.map((year) => (
              <button
                key={year}
                type="button"
                className={year === value ? "on" : undefined}
                aria-pressed={year === value}
                onClick={() => {
                  close();
                  onChange(year);
                }}
              >
                {year}
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
