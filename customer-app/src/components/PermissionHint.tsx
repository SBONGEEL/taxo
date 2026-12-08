/** **التلميحُ المرئيُّ قبل صفحة النظام، وشريطُ «جاهزية التطبيق»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج ٧–٨، SPEC §١٥٠) — **نسختان
 *  بايتاً** في تطبيقَي الكبتن والراكب (`check:storefront-card`).
 *
 *  التلميحُ **رسمٌ صغيرٌ لما سيظهر على صفحة النظام** — قائمةُ خيارات، أو مفتاح، أو حوارٌ بزرّين — **وإصبعٌ ينبض فوق ما يُلمس
 *  بالضبط**؛ ثمّ «متابعة» تفتح الصفحة. **وزرُّ الرجوع يغلقه وحدَه** (`useBackLayer`).
 */

import { useBackLayer } from "@/lib/back-layers";
import type { Hint } from "@/lib/permission-enable";
import { tr } from "@/lib/i18n";
import { Icon } from "@/taxo2";

import "@/components/permission-hint.css";

export function PermissionHint({
  hint,
  onGo,
  onClose,
}: {
  hint: Hint | null;
  onGo: () => void;
  onClose: () => void;
}) {
  useBackLayer(hint !== null, onClose);
  if (!hint) return null;
  return (
    <div className="ph-scrim" role="presentation" onClick={onClose}>
      <div
        className="ph-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={tr(hint.title)}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="ph-title">{tr(hint.title)}</h2>
        <div className={`ph-mock ph-${hint.kind}`} aria-hidden="true">
          <div className="ph-mock-bar">
            <span className="ph-app">TAXO</span>
          </div>
          {hint.kind === "options"
            ? hint.items.map((item, index) => (
                <div key={item} className={index === hint.pick ? "ph-opt on" : "ph-opt"}>
                  <span className="ph-radio" />
                  <span>{tr(item)}</span>
                  {index === hint.pick ? <span className="ph-finger" /> : null}
                </div>
              ))
            : null}
          {hint.kind === "toggle" ? (
            <div className="ph-opt on">
              <span>{tr(hint.items[0])}</span>
              <span className="ph-switch" />
              <span className="ph-finger" />
            </div>
          ) : null}
          {hint.kind === "dialog" ? (
            <div className="ph-buttons">
              {hint.items.map((item, index) => (
                <span key={item} className={index === hint.pick ? "ph-btn on" : "ph-btn"}>
                  {tr(item)}
                  {index === hint.pick ? <span className="ph-finger" /> : null}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        {hint.note ? <p className="ph-note">{tr(hint.note)}</p> : null}
        <div className="ph-actions">
          <button type="button" className="ph-go" onClick={onGo}>
            {tr("متابعة")}
          </button>
          <button type="button" className="ph-later" onClick={onClose}>
            {tr("ليس الآن")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** **«جاهزية التطبيق» — كم من كم** */
export function ReadinessBar({ done, total }: { done: number; total: number }) {
  const ready = total > 0 && done >= total;
  return (
    <section className={ready ? "ph-ready ok" : "ph-ready"} aria-label={tr("جاهزية التطبيق")}>
      <div className="ph-ready-top">
        <Icon name={ready ? "check_circle" : "verified_user"} fill />
        <span className="ph-ready-title">{tr("جاهزية التطبيق")}</span>
        <span className="ph-ready-count">
          {done}/{total}
        </span>
      </div>
      <div className="ph-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span className="ph-fill" style={{ width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
    </section>
  );
}
