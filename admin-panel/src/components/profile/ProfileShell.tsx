/** **هيكلُ ملفِّ الحساب** — الكبتنُ والراكب (أمرُ المالك ٢٠٢٦-١٢-٠٩ السادسَ عشر/A، `design/OWNER-2026-12-09-SIXTEENTH-ORDER.md`).
 *
 * **بيتٌ واحدٌ للملفّين** كما كان `Drawer` بيتاً للدرجين: بطاقةُ رأس (الصورةُ أو الحرف، الاسم، الحال، شارةُ «مؤسس #N»، الدولةُ والمدينة،
 * التقييم، تاريخُ الانضمام، **والهاتفُ مقنَّعاً** بزرَّي «اتصال» و«واتساب») ⇐ **شريطُ أفعالٍ واحد** (أربعةٌ ظاهرة و«المزيد» لما بقي؛
 * **كلُّ فعلٍ يفتح لوحَه**، فالخطرُ منها يُقرأ ويؤكَّد قبل أن يقع) ⇐ **تبويبات** بدل الصفحة الطويلة (شريطٌ يُمرَّر على الهاتف) ⇐ محتوى
 * التبويب في **عمودين على الحاسوب**. وعلى الهاتف **شريطٌ لاصقٌ** بسهم الرجوع والاسم.
 *
 * **والهيكلُ لا يعرف أقسامَه ولا قراراتِه** — يرسم ما تعطيه الشاشة: الأفعالُ وصلاحيّاتُها والتبويباتُ ومحتواها من الشاشة كما كانت،
 * **فلا وظيفةَ ولا صلاحيّةَ ولا تدقيقَ يتغيّر بالشكل** (البند ٦).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

import { ContactButtons } from "@/components/profile/ContactButtons";
import { Sheet, SheetRow } from "@/components/ui/Sheet";
import { useOverlay } from "@/components/ui/useOverlay";
import { cn, digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

export interface ProfileAction {
  key: string;
  label: string;
  icon: string;
  /** خطرٌ (حظرٌ، إيقاف، إخراج): يُلوَّن، **ولوحُه هو التأكيد** — لا يقع شيءٌ قبل زرٍّ داخله. */
  danger?: boolean;
  /** عنوانُ اللوح — والتسميةُ إن غاب. */
  title?: string;
  /** ما في اللوح: الحقولُ والزرُّ الذي يفعل. `close` يُغلقه بعد الفعل. */
  sheet: (close: () => void) => ReactNode;
}

export interface ProfileTab {
  key: string;
  label: string;
  content: ReactNode;
  /** مراسٍ قديمةٌ تقصد قسماً في هذا التبويب (`#documents` · `#gift` · `#days`) — فـ«⋮» في القوائم تبقى تعمل. */
  anchors?: string[];
}

/** **الهاتفُ مقنَّعاً**: البدايةُ والنهايةُ وحدَهما — «+962 79••••123». */
export function maskPhone(phone: string): string {
  const clean = phone.replace(/\s+/g, "");
  if (clean.length <= 7) return clean;
  return `${clean.slice(0, clean.startsWith("+") ? 6 : 3)}${"•".repeat(Math.max(3, clean.length - 9))}${clean.slice(-3)}`;
}

export function ProfileShell({
  name,
  photo,
  badges,
  chips,
  facts,
  phone,
  actions,
  tabs,
  page = false,
  onClose,
  notice,
  overlay,
}: {
  name: string;
  /** عنوانُ الصورة إن وُجدت — وإلا أوّلُ حرفٍ من الاسم. */
  photo?: string | null;
  badges?: ReactNode;
  /** شاراتٌ بارزة (مؤسس #N). */
  chips?: ReactNode;
  /** سطرُ الحقائق القصيرة: الدولةُ والمدينة · التقييم · الانضمام. */
  facts: { icon: string; text: ReactNode; label: string }[];
  phone?: string | null;
  actions: ProfileAction[];
  tabs: ProfileTab[];
  page?: boolean;
  onClose: () => void;
  /** ما يُقرأ فوق كلِّ تبويب: نتيجةُ آخرِ فعلٍ أو خطؤه. */
  notice?: ReactNode;
  /** طبقاتٌ فوق الملفّ (عارضُ الوثائق). */
  overlay?: ReactNode;
}) {
  const shade = useOverlay(!page, onClose);
  const { hash } = useLocation();
  const anchored = useMemo(() => tabs.find((tab) => hash && tab.anchors?.includes(hash.slice(1)))?.key, [tabs, hash]);
  const [active, setActive] = useState<string>(anchored ?? tabs[0]?.key ?? "");
  // **مفتاحُ الفعل لا نسختُه** (٢٣/١٢): نسخةُ لحظةِ الفتح تحمل حقولَها القديمة — فكان «سبب الحظر» لا يظهر فيه ما يُكتب ويبقى زرُّه مطفأ
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const sheet = actions.find((action) => action.key === sheetKey) ?? null;
  const closeSheet = () => setSheetKey(null);
  const [more, setMore] = useState(false);
  const panel = useRef<HTMLElement>(null);

  // **الإزاحةُ اللاصقةُ مقيسةٌ لا مقدَّرة**: ترويسةُ اللوحة على الهاتف (الشعارُ والدولُ والبحث) أطولُ منها على الحاسوب، وشريطُ الاسم
  // يتغيّر بالمنطقة الآمنة — فرقمٌ مكتوبٌ يُخفي الشريطَ تحت الترويسة (قِيس في لقطة ٣٦٠). فيُقاسان ويُكتبان متغيّرَين على الملفّ.
  useLayoutEffect(() => {
    const root = panel.current;
    if (!root) return;
    const head = page ? document.querySelector<HTMLElement>(".ad-head") : null;
    const bar = root.querySelector<HTMLElement>(".ad-pf-bar");
    const measure = () => {
      root.style.setProperty("--ad-head-h", `${head ? head.offsetHeight : 0}px`);
      root.style.setProperty("--ad-pf-bar-h", `${bar && bar.offsetParent !== null ? bar.offsetHeight : 0}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (head) watch.observe(head);
    if (bar) watch.observe(bar);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [page]);

  useEffect(() => {
    if (anchored) setActive(anchored);
  }, [anchored]);
  // **نتيجةُ الفعل تُرى حين تُغلق نافذتُه** («أُرسلت…») — والمشرفُ قد يكون نازلاً في الملفّ
  const noticeBox = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && sheetKey === null && noticeBox.current?.childElementCount) {
      noticeBox.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    wasOpen.current = sheetKey !== null;
  }, [sheetKey]);
  // تبويبٌ اختفى (بطاقاتُ المؤسس لمن لا يملك صلاحيّتَها) ⇐ الأوّل
  const current = tabs.find((tab) => tab.key === active) ?? tabs[0];

  const shown = actions.slice(0, actions.length > 5 ? 4 : 5);
  const rest = actions.slice(shown.length);

  return (
    <div className={page ? "ad-drawer ad-drawer-page ad-pf-page" : "ad-drawer ad-pf-wrap"} {...(page ? {} : shade)}>
      <aside ref={panel} className="ad-drawer-panel ad-pf" role="dialog" aria-modal={!page} aria-label={name}>
        <div className="ad-pf-scroll">
          {/* **الشريطُ اللاصق** — سهمُ الرجوع والاسم، يبقى ظاهراً مهما نزل المشرف */}
          <div className="ad-pf-bar">
            <button type="button" className="ad-round ad-round-sm" onClick={onClose} aria-label={page ? "رجوع" : "إغلاق"}>
              <Icon name={page ? "arrow_forward" : "close"} />
            </button>
            <span className="ad-pf-bar-name">{name}</span>
          </div>

          <section className="ad-pf-hero">
            <span className="ad-pf-avatar" aria-hidden="true">
              {photo ? <img src={photo} alt="" /> : name.trim().slice(0, 1)}
            </span>
            <div className="ad-pf-who">
              <h2 className="ad-pf-name">{name}</h2>
              <div className="ad-pf-badges">
                {chips}
                {badges}
              </div>
              <ul className="ad-pf-facts">
                {facts.map((fact) => (
                  <li key={fact.label} aria-label={fact.label}>
                    <Icon name={fact.icon} />
                    <span>{fact.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            {phone ? (
              <div className="ad-pf-phone">
                <span className="ad-pf-phone-num" dir="ltr">
                  {digits(maskPhone(phone))}
                </span>
                {/* «افتح بأي واتساب؟» و«الاتصال من أي شريحة؟» في تطبيق المشرف (أمرُ المالك ١٣/١٢)، والرابطان كما كانا في المتصفّح */}
                <ContactButtons phone={phone} />
              </div>
            ) : null}
          </section>

          {actions.length > 0 ? (
            <nav className="ad-pf-actions" aria-label="أفعال الحساب">
              {shown.map((action) => (
                <button key={action.key} type="button" className={cn("ad-pf-act", action.danger && "danger")} onClick={() => setSheetKey(action.key)}>
                  <Icon name={action.icon} />
                  <span>{action.label}</span>
                </button>
              ))}
              {rest.length > 0 ? (
                <button type="button" className="ad-pf-act" aria-haspopup="dialog" onClick={() => setMore(true)}>
                  <Icon name="more_vert" />
                  <span>المزيد</span>
                </button>
              ) : null}
            </nav>
          ) : null}

          <div className="ad-pf-tabs" role="tablist" aria-label="أقسام الملف">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={tab.key === current?.key}
                className={cn("ad-pf-tab", tab.key === current?.key && "on")}
                onClick={() => setActive(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ad-pf-body" role="tabpanel" aria-label={current?.label}>
            <div ref={noticeBox} role="status">{notice}</div>
            {current?.content}
          </div>
        </div>
      </aside>

      {overlay}
      {more ? (
        <Sheet title="المزيد" onClose={() => setMore(false)}>
          {rest.map((action) => (
            <SheetRow
              key={action.key}
              danger={action.danger}
              onClick={() => {
                setMore(false);
                setSheetKey(action.key);
              }}
            >
              {action.label}
            </SheetRow>
          ))}
        </Sheet>
      ) : null}
      {sheet ? (
        <Sheet title={sheet.title ?? sheet.label} onClose={closeSheet}>
          <div className="ad-pf-sheet">{sheet.sheet(closeSheet)}</div>
        </Sheet>
      ) : null}
    </div>
  );
}

/** **مربّعاتُ الأرقام** في «نظرة عامة» — رقمٌ كما وصل من الخادم، لا حسابٌ هنا (§14). */
export function StatTiles({ tiles }: { tiles: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <div className="ad-pf-stats">
      {tiles.map((tile) => (
        <div key={tile.label} className="ad-pf-stat">
          <span className="ad-pf-stat-value">{tile.value}</span>
          <span className="ad-pf-stat-label">{tile.label}</span>
          {tile.hint ? <span className="ad-pf-stat-hint">{tile.hint}</span> : null}
        </div>
      ))}
    </div>
  );
}

/** **عمودان على الحاسوب** — والبطاقةُ العريضة (`ad-pf-span`) تأخذ السطرَ كلَّه. */
export function TabColumns({ children }: { children: ReactNode }) {
  return <div className="ad-pf-cols">{children}</div>;
}
