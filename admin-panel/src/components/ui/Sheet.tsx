/** **اللوحُ السفليّ** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٢: «المرشِّحاتُ في لوحٍ سفليّ، والأفعالُ في قائمة ⋮»).
 *
 * يصعد من أسفل الشاشة فوق ظلّ، **ويُغلق بالظلّ وبـEsc وبزرّه**، وأوّلُ ما فيه يأخذ التركيز. والصفوفُ فيه ٥٢ ارتفاعاً — إبهامٌ لا مؤشّر.
 * **و`useNarrow`** بيتُ سؤال «أهذا هاتف؟» للمكوّنات التي تتبدّل به (`Pills` و`RowMenu`). */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icon } from "@/taxo2";
import { useOverlay } from "@/components/ui/useOverlay";

const NARROW = "(max-width: 639px)";

export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW).matches);
  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const on = () => setNarrow(query.matches);
    query.addEventListener("change", on);
    return () => query.removeEventListener("change", on);
  }, []);
  return narrow;
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const shade = useOverlay(true, onClose);
  const box = useRef<HTMLDivElement | null>(null);
  // **التركيزُ مرّةً عند الفتح لا مع كلِّ رسم** (٢٣/١٢): كان يُعاد كلّما تغيّر `onClose` — والأبُ يكتبها دالّةً جديدةً كلَّ رسم — فتقفز الكتابةُ
  // من الخانة إلى زرِّ الإغلاق وتُطوى لوحةُ المفاتيح
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("button, [href], input, select")?.focus();
  }, []);
  return (
    <div className="ad-sheet-wrap" {...shade}>
      {/* الظلُّ رسمٌ لا هدف — والنقرةُ لغلافه (`useOverlay`) */}
      <div className="ad-sheet-scrim" aria-hidden="true" />
      <div ref={box} className="ad-sheet safe-bottom" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ad-sheet-head">
          <span className="ad-sheet-title">{title}</span>
          <button type="button" className="ad-round ad-round-sm" onClick={onClose} aria-label="إغلاق">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** **صفٌّ في اللوح** — خيارٌ أو فعل */
export function SheetRow({
  children,
  onClick,
  on = false,
  danger = false,
}: {
  children: ReactNode;
  onClick: () => void;
  on?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={["ad-sheet-row", on ? "on" : "", danger ? "danger" : ""].filter(Boolean).join(" ")}
      aria-pressed={on || undefined}
      onClick={onClick}
    >
      <span>{children}</span>
      {on ? <Icon name="check" /> : null}
    </button>
  );
}

/** **قائمةُ «⋮» للسطر** — على الحاسوب الأزرارُ كما هي، **وعلى الهاتف زرٌّ واحدٌ يفتح لوحاً بأفعال السطر**.
 *  `actions` قائمةُ أفعالٍ بأسمائها؛ والمعطَّلُ لا يُعرض في اللوح. */
export interface RowAction {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function RowMenu({ title, actions, wide }: { title: string; actions: RowAction[]; wide: ReactNode }) {
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  const live = actions.filter((action) => !action.disabled);
  if (!narrow || live.length < 2) return <>{wide}</>;
  return (
    <>
      <button type="button" className="ad-round ad-round-sm" aria-label={`أفعال: ${title}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name="more_vert" />
      </button>
      {open ? (
        <Sheet title={title} onClose={() => setOpen(false)}>
          {live.map((action) => (
            <SheetRow
              key={action.label}
              danger={action.danger}
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
            >
              {action.label}
            </SheetRow>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}
