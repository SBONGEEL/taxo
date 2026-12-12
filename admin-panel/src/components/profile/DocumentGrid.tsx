/** **وثائقُ الكابتن شبكةَ مصغّراتٍ مربّعة** (أمرُ المالك ٢٠٢٦-١٢-١٢، البندان ٥ و٦ — اللوحةُ المعتمدة
 *  https://claude.ai/artifact/VsfjSzGiAb6kH1akusF83w): كلُّ وثيقةٍ مربّعٌ باسمها وشارةِ حالها (مقبولة · تنتظر · مرفوضة · اختياريّة)،
 *  ثلاثةٌ في السطر على الهاتف وستّةٌ على الحاسوب، والنقرُ يفتح العارضَ بملء الشاشة.
 *
 *  **والقرارُ في العارض** (البندان ٣ و٤): «اعتماد» بحالٍ ظاهرة (يحفظ ⇐ نجاحٌ ⇐ أو خطأٌ بنصّه)، و«رفض…» يفتح ورقةَ أسبابٍ جاهزةٍ ونصٍّ حرّ،
 *  ويُعرض للمشرف ما سيقرؤه الكابتن قبل الإرسال. **والقرارُ للمنتظِرة وحدَها**: الخلفيّةُ ترفض ما بُتّ فيه بـ409 — فيُقال ذلك ويُحدَّث الحال. */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { reviewDocument } from "@/api/endpoints";
import type { DocumentType, DriverDocument, DriverDocuments } from "@/api/types";
import { MediaThumb, type MediaCache, type MediaItem } from "@/components/ui/MediaViewer";
import { Icon } from "@/taxo2";

/** **أسبابُ الرفض الجاهزة** — ما يتكرّر في المراجعة؛ ويُضاف إليها نصٌّ حرٌّ يصل الكابتنَ كما كُتب. */
export const REJECT_REASONS = [
  "الصورةُ غيرُ واضحة",
  "منتهيةُ الصلاحية",
  "مقصوصةٌ أو ناقصة",
  "الاسمُ لا يطابق الحساب",
  "وثيقةٌ غيرُ المطلوبة",
  "صورةٌ لشاشة أو نسخة",
] as const;

type Tone = "ok" | "wait" | "bad" | "opt";

function stateOf(document: DriverDocument): { tone: Tone; text: string } {
  if (document.review_status === "approved") return { tone: "ok", text: "مقبولة" };
  if (document.review_status === "rejected") return { tone: "bad", text: "مرفوضة" };
  return { tone: "wait", text: "تنتظر" };
}

export function DocumentGrid({
  docs,
  items,
  cache,
  labels,
  onOpen,
}: {
  docs: DriverDocuments;
  items: MediaItem[];
  cache: MediaCache;
  labels: Record<DocumentType, string>;
  onOpen: (index: number) => void;
}) {
  const required = new Set(docs.required ?? []);
  const counts = { ok: 0, wait: 0, bad: 0 };
  for (const document of docs.documents) {
    const tone = stateOf(document).tone;
    if (tone === "ok" || tone === "wait" || tone === "bad") counts[tone] += 1;
  }
  // **المطلوبُ الذي لم يُرفع بعد مربّعٌ فارغٌ يُسمّى** — لا يغيب فيُظنّ أن لا شيءَ ينقص
  const absent = (docs.awaiting_upload ?? []).filter(
    (type) => !docs.documents.some((document) => document.doc_type === type),
  );

  return (
    <div className="ad-dg">
      <p className="ad-dg-sum">
        <b>
          {counts.ok} مقبولة · {counts.wait} تنتظر · {counts.bad} مرفوضة
        </b>
        {absent.length > 0 ? <span> — لم تُرفع بعد: {absent.map((type) => labels[type]).join("، ")}</span> : null}
      </p>
      <ul className="ad-mini-reset ad-dg-grid">
        {docs.documents.map((document, index) => {
          const state = stateOf(document);
          // **«اختياريّة»** لمرفوعةٍ قُبلت أو تنتظر وليست من المطلوب — المرفوضةُ تبقى «مرفوضة» لأنها ما يُنتظر من الكابتن
          const optional = state.tone !== "bad" && required.size > 0 && !required.has(document.doc_type);
          const badge = optional && state.tone === "ok" ? { tone: "opt" as Tone, text: "اختياريّة" } : state;
          return (
            <li key={document.id} className="ad-dg-tile">
              <span className="ad-dg-sq">
                <MediaThumb cache={cache} item={items[index]} onOpen={() => onOpen(index)} className="ad-dg-thumb" />
                <span className={`ad-dg-badge ad-dg-${badge.tone}`}>{badge.text}</span>
              </span>
              <span className="ad-dg-name">{labels[document.doc_type]}</span>
              {optional && state.tone === "wait" ? <span className="ad-dg-meta">اختياريّة</span> : null}
              {document.review_status === "rejected" && document.review_note ? (
                <span className="ad-dg-meta ad-dg-meta-bad">{document.review_note}</span>
              ) : null}
            </li>
          );
        })}
        {absent.map((type) => (
          <li key={`absent-${type}`} className="ad-dg-tile">
            <span className="ad-dg-sq ad-dg-empty" aria-hidden="true">
              <Icon name="image" />
            </span>
            <span className="ad-dg-name">{labels[type]}</span>
            <span className="ad-dg-meta">لم تُرفع</span>
          </li>
        ))}
      </ul>
      <p className="ad-dg-hint">انقر أيَّ مصغّرةٍ لتفتحها بملء الشاشة — ومنها «اعتماد» و«رفض» و«تنزيل».</p>
    </div>
  );
}

type Phase =
  | { kind: "idle" }
  | { kind: "busy"; approving: boolean }
  | { kind: "done"; approved: boolean }
  | { kind: "failed"; message: string };

/** **شريطُ القرار تحت الوثيقة في العارض** — للمنتظِرة وحدَها، ولمن يملك المراجعة. */
export function DocumentDecision({
  driverId,
  document,
  label,
  expiry,
  onDecided,
}: {
  driverId: string;
  document: DriverDocument;
  label: string;
  expiry: string;
  /** يُنادى بعد نجاح القرار — يعيد قراءةَ الوثائق والصفّ، وينتقل إلى المنتظِرة التالية */
  onDecided: (message: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [rejecting, setRejecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [detail, setDetail] = useState("");

  const note = [picked.join("، "), detail.trim()].filter(Boolean).join(" — ");
  const busy = phase.kind === "busy";

  async function decide(approved: boolean) {
    setPhase({ kind: "busy", approving: approved });
    try {
      await reviewDocument(driverId, document.id, approved, approved ? undefined : note, expiry || undefined);
      setPhase({ kind: "done", approved });
      setRejecting(false);
      onDecided(approved ? `اعتُمدت «${label}» ✓` : `رُفضت «${label}» — وأُبلغ الكابتن بالسبب`);
    } catch (caught) {
      setPhase({
        kind: "failed",
        message:
          caught instanceof ApiError
            ? caught.status === 409
              ? `لم يُحفظ: قرّرها مشرفٌ آخر قبل قليل — ${caught.message}. حُدّث الحال.`
              : caught.message
            : "تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة",
      });
      if (caught instanceof ApiError && caught.status === 409) onDecided("");
    }
  }

  // بُتّ فيها قبلُ (مشرفٌ آخر، أو عُدنا إليها بعد قرارنا): لا أزرارَ لقرارٍ سيرفضه الخادمُ بـ٤٠٩
  if (document.review_status !== "pending" && phase.kind !== "done") return null;

  if (phase.kind === "done") {
    return (
      <div className={`ad-dd-note ${phase.approved ? "ad-dd-ok" : "ad-dd-bad"}`} role="status">
        <Icon name={phase.approved ? "check_circle" : "cancel"} />
        {phase.approved
          ? "اعتُمدت — الشارةُ صارت «مقبولة» عندك وعند كلِّ مشرفٍ يفتح الملفّ"
          : "رُفضت — وصل الكابتنَ إشعارٌ بالسبب، ويستطيع رفعها من جديد"}
      </div>
    );
  }

  return (
    <div className="ad-dd" onClick={(event) => event.stopPropagation()}>
      {phase.kind === "failed" ? (
        <div className="ad-dd-note ad-dd-bad" role="alert">
          <Icon name="error" />
          {phase.message}
        </div>
      ) : null}
      {rejecting ? (
        <div className="ad-dd-sheet" role="group" aria-label={`رفض «${label}»`}>
          <p className="ad-dd-title">رفض «{label}» — لماذا؟</p>
          <p className="ad-dd-sub">يصل السببُ للكابتن في إشعار، ويستطيع رفعها من جديد.</p>
          <div className="ad-dd-chips">
            {REJECT_REASONS.map((reason) => {
              const on = picked.includes(reason);
              return (
                <button
                  key={reason}
                  type="button"
                  aria-pressed={on}
                  className={["ad-dd-chip", on ? "on" : null].filter(Boolean).join(" ")}
                  onClick={() => setPicked((current) => (on ? current.filter((r) => r !== reason) : [...current, reason]))}
                >
                  {reason}
                </button>
              );
            })}
          </div>
          <label className="ad-dd-field">
            تفصيلٌ إضافيّ (اختياريّ)
            <textarea value={detail} maxLength={200} onChange={(event) => setDetail(event.target.value)} rows={3} />
          </label>
          {note ? (
            <p className="ad-dd-preview">
              <b>ما يقرؤه الكابتن:</b> «رُفضت {label}: {note}. ارفعها من جديد من «وثائقي».»
            </p>
          ) : (
            <p className="ad-dd-sub">اختر سبباً أو اكتب تفصيلاً — الرفضُ بلا سببٍ يجعل الكابتن يعيد الصورةَ نفسَها.</p>
          )}
          <div className="ad-dd-row">
            <button type="button" className="ad-dd-btn ad-dd-ghost" disabled={busy} onClick={() => setRejecting(false)}>
              إلغاء
            </button>
            <button
              type="button"
              className="ad-dd-btn ad-dd-danger"
              disabled={busy || note.length < 3}
              onClick={() => void decide(false)}
            >
              {busy && phase.kind === "busy" && !phase.approving ? "يُرفض…" : "رفض وإبلاغ الكابتن"}
            </button>
          </div>
        </div>
      ) : (
        <div className="ad-dd-row">
          <button type="button" className="ad-dd-btn ad-dd-reject" disabled={busy} onClick={() => setRejecting(true)}>
            رفض…
          </button>
          <button type="button" className="ad-dd-btn ad-dd-approve" disabled={busy} onClick={() => void decide(true)}>
            {busy && phase.kind === "busy" && phase.approving ? (
              <>
                <span className="ad-dd-spin" aria-hidden="true" />
                يُعتمد…
              </>
            ) : (
              "اعتماد"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
