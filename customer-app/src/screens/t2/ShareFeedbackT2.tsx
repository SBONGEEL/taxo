/** **«شاركنا ملاحظاتك» و«ملاحظاتي»** (لوحةُ W4M9 المعتمدة، SPEC §١٦٢/٦) — نموذجٌ قصيرٌ يصل الدعمَ في اللوحة **بخصوصيّة**:
 * النوعُ (اقتراح · مشكلة · شكر) والنصُّ (١٠٠٠ حرف)، **ومعه نسخةُ التطبيق وطرازُ الجهاز وحدَهما** — لا موقعَ ولا مسارَ ولا شيءَ آخر.
 * ثمّ «ملاحظاتي» بحالها: وصلت · قيد المتابعة · تمّ الرد (مع ردِّ الدعم).
 *
 * **خلف مفتاح التقييم** (`rate_prompt_*`): مطفأً تبقى «أرسل ملاحظة» القديمةُ كما هي حرفاً (`FeedbackT2`).
 * **والشاشتان واحدةٌ في التطبيقين** (`FEEDBACK_APP` وحدَه يختلف) — ونسختاهما تُحرَّران معاً.
 */

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { listMyFeedback, sendFeedback, type FeedbackKind, type FeedbackState, type MyFeedback } from "@/api/endpoints";
import { useGoBack } from "@/lib/back";
import { clientInfo } from "@/lib/client-info";
import { useFeature } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { RATE_FLAG } from "@/lib/rate-prompt";
import { useSession } from "@/lib/session";

import "@/taxo2";
import "./t2.css";
import { Icon } from "@/taxo2";
import "./share-feedback.css";
import { FeedbackT2Screen } from "./FeedbackT2";

const FEEDBACK_APP = "rider" as const;
const MAX_CHARS = 1000;

const KINDS: { key: FeedbackKind; label: string }[] = [
  { key: "suggestion", label: tr("اقتراح") },
  { key: "problem", label: tr("مشكلة") },
  { key: "thanks", label: tr("شكر") },
];

const KIND_LABEL: Record<FeedbackKind, string> = {
  suggestion: tr("اقتراح"),
  problem: tr("مشكلة"),
  thanks: tr("شكر"),
};
const STATE_LABEL: Record<FeedbackState, string> = {
  new: tr("وصلت"),
  in_progress: tr("قيد المتابعة"),
  replied: tr("تمّ الرد"),
};

/** **طرازُ الجهاز من سطر المتصفّح** (`SM-G991B`) — لا معرّفَ جهازٍ ولا شيءَ يعرّف صاحبه. */
function deviceModel(): string | undefined {
  const match = /Android [^;)]*; ([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(navigator.userAgent);
  const model = match?.[1]?.trim();
  return model && model !== "K" ? model.slice(0, 60) : undefined;
}

/** **`/account/feedback`** — النموذجُ الجديدُ إن كان المفتاحُ مشتعلاً، وإلا «أرسل ملاحظة» القديمة. */
export function FeedbackRouteT2() {
  const { user } = useSession();
  const on = useFeature(user?.country_code, RATE_FLAG);
  return on ? <ShareFeedbackT2Screen /> : <FeedbackT2Screen />;
}

export function ShareFeedbackT2Screen() {
  const goBack = useGoBack("/account");
  const navigate = useNavigate();
  const [kind, setKind] = useState<FeedbackKind>("suggestion");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = message.trim().length > 0 && !busy;

  const send = async () => {
    if (!ready) return;
    setError(null);
    setBusy(true);
    try {
      const info = await clientInfo();
      await sendFeedback(
        {
          app: FEEDBACK_APP,
          message: message.trim(),
          kind,
          app_version: info.app_version,
          web_build: info.web_build,
          platform: info.platform,
          device_model: deviceModel(),
        },
        null,
      );
      navigate("/account/feedback/mine", { replace: true, state: { sent: true } });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسالُ الملاحظة — أعد المحاولة"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="t2 t2-page t2-share-fb pb-nav">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("شاركنا ملاحظاتك")}</h1>
      </div>

      <p className="t2-sfb-lede">{tr("ملاحظتك بتوصل لفريق الدعم مباشرة، وما حدا غيرهم بشوفها.")}</p>

      <div className="t2-sfb-kinds" role="radiogroup" aria-label={tr("نوع الملاحظة")}>
        {KINDS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={kind === item.key}
            className={kind === item.key ? "t2-sfb-chip on" : "t2-sfb-chip"}
            disabled={busy}
            onClick={() => setKind(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <label className="t2-sfb-label">
        {tr("ملاحظتك")}
        <textarea
          className="t2-input t2-sfb-text"
          rows={6}
          maxLength={MAX_CHARS}
          value={message}
          disabled={busy}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={tr("احكيلنا شو صار أو شو بتقترح…")}
        />
      </label>
      <p className="t2-sfb-count" dir="ltr">
        {message.length} / {MAX_CHARS}
      </p>

      <div className="t2-sfb-note">
        <Icon name="info" />
        <span>{tr("بنرفق معها نسخة التطبيق ونوع الجهاز بس، عشان نفهم المشكلة أسرع — بدون موقعك ولا أي بيانات ثانية.")}</span>
      </div>

      {error ? (
        <p className="t2-note danger" role="alert">
          <Icon name="error" />
          {error}
        </p>
      ) : null}

      <button type="button" className="t2-button primary t2-sfb-send" disabled={!ready} onClick={() => void send()}>
        {busy ? tr("يُرسل…") : tr("أرسل")}
      </button>
      <button type="button" className="t2-sfb-mine" onClick={() => navigate("/account/feedback/mine")}>
        {tr("ملاحظاتي")}
      </button>
    </div>
  );
}

export function MyFeedbackT2Screen() {
  const goBack = useGoBack("/account/feedback");
  const location = useLocation();
  const sent = Boolean((location.state as { sent?: boolean } | null)?.sent);
  const [rows, setRows] = useState<MyFeedback[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    listMyFeedback(FEEDBACK_APP)
      .then((value) => {
        if (live) setRows(value);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="t2 t2-page t2-share-fb pb-nav">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("ملاحظاتي")}</h1>
      </div>

      {sent ? (
        <div className="t2-sfb-sent" role="status">
          <Icon name="check_circle" />
          {tr("وصلت ملاحظتك، شكراً إلك!")}
        </div>
      ) : null}

      {failed ? <p className="t2-sfb-empty">{tr("تعذّر تحميلُ ملاحظاتك — أعد المحاولة")}</p> : null}
      {rows && rows.length === 0 ? <p className="t2-sfb-empty">{tr("ما في ملاحظات لسّا.")}</p> : null}

      {(rows ?? []).map((row) => (
        <article key={row.id} className="t2-sfb-item">
          <div className="t2-sfb-item-head">
            <span className="t2-sfb-kind">{row.kind ? KIND_LABEL[row.kind] : tr("ملاحظة")}</span>
            <span className={`t2-sfb-state ${row.state}`}>{STATE_LABEL[row.state]}</span>
          </div>
          <p className="t2-sfb-msg">{row.message}</p>
          {row.reply ? (
            <p className="t2-sfb-reply">
              {tr("ردّ الدعم:")} {row.reply}
            </p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
