/** **ملاحظاتُ المستخدمين** — ما يصل من زرِّ «أرسل ملاحظة» في التطبيقين (SPEC §٧٦/٤).
 *
 * **أربعةُ أسئلةٍ تجيبها كلُّ بطاقة**: مَن أرسل (الاسمُ والرقم) · أيُّ تطبيق · أيُّ إصدار (الغلافُ المثبَّت وحزمةُ الشاشات) · متى.
 * **والإصدارُ إصداران** لأن الشاشاتِ تُحمَّل من الخادم: ملاحظةٌ لا يُعرف من أيِّ حزمةٍ كُتبت لا يُعرف إن أُصلحت.
 *
 * **وزرٌّ واحدٌ يحمل القرار**: «عولجت» تنقلها من الجديدة، و«أعِدها جديدة» تعيدها — **وكلاهما يُدقَّق**. **والصورةُ تُجلب بالجلسة**
 * (`feedbackScreenshotBlob`) — لا عنوانَ لصورةِ شاشةِ أحدٍ يعمل بلا جلسة.
 *
 * **ومن «شاركنا ملاحظاتك»** (SPEC §١٦٢/٦): النوعُ وطرازُ الجهاز، **والحالُ كما يراها المرسلُ في «ملاحظاتي»** (وصلت · قيد المتابعة ·
 * تمّ الرد)، **و«ردّ» يكتب ردَّ الدعم** فيراه المرسلُ وحدَه — وكلاهما بقيد تدقيق لا يحفظ نصَّ الردّ.
 */

import { useCallback, useEffect, useState } from "react";
import { OPEN_MISSING, useFocusParam } from "@/lib/open-param";

import { feedbackInProgress, feedbackScreenshotBlob, listFeedback, markFeedback, replyFeedback } from "@/api/endpoints";
import type { AdminFeedback } from "@/api/types";
import { Shell } from "@/components/Shell";
import { MediaViewer, useMediaCache } from "@/components/ui/MediaViewer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { moment } from "@/lib/format";
import { Icon } from "@/taxo2";

type FeedbackStatus = "new" | "in_progress" | "replied" | "handled" | "all";
type AppFilter = "any" | "rider" | "driver";

const PAGE = 50;
const REPLY_MAX = 1000;

const KIND_LABEL: Record<string, string> = { suggestion: "اقتراح", problem: "مشكلة", thanks: "شكر" };
const STATE_LABEL: Record<string, string> = { new: "وصلت", in_progress: "قيد المتابعة", replied: "تمّ الرد" };
const STATE_TONE: Record<string, "ink" | "warn" | "ok"> = { new: "ink", in_progress: "warn", replied: "ok" };

const APP_LABEL: Record<string, string> = {
  rider: "تطبيق الراكب",
  driver: "تطبيق الكابتن",
};

function Screenshot({ feedbackId }: { feedbackId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  // **تُفتح في العارض** (البند ٠) لا في تبويبٍ يحمل رابطَ `blob:` يموت حين تُغلق الصفحة
  const media = useMediaCache();
  const [viewing, setViewing] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    let alive = true;
    (async () => {
      try {
        url = await feedbackScreenshotBlob(feedbackId);
      } catch {
        return;
      }
      if (alive) setSrc(url);
      else {
        URL.revokeObjectURL(url);
        url = null;
      }
    })();
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [feedbackId]);
  return (
    <div className="ad-report-photo">
      {src ? (
        <button type="button" className="ad-mv-plain" onClick={() => setViewing(true)} aria-label="افتح صورة الشاشة كاملة">
          <img src={src} alt="صورةُ الشاشة المرفقة" />
        </button>
      ) : (
        <Icon name="image" />
      )}
      {viewing && src ? (
        <MediaViewer
          cache={media}
          items={[{ key: feedbackId, label: "صورةُ الشاشة المرفقة", load: () => Promise.resolve({ url: src, type: "image/png" }) }]}
          index={0}
          onIndex={() => undefined}
          onClose={() => setViewing(false)}
        />
      ) : null}
    </div>
  );
}

export function FeedbackScreen() {
  const [status, setStatus] = useState<FeedbackStatus>("new");
  const [app, setApp] = useState<AppFilter>("any");
  const [rows, setRows] = useState<AdminFeedback[] | null>(null);
  const openMissing = useFocusParam(rows !== null);
  const [total, setTotal] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const load = useCallback(
    async (offset = 0) => {
      try {
        const page = await listFeedback({
          status,
          app: app === "any" ? undefined : app,
          limit: PAGE,
          offset,
        });
        setRows((current) => (offset === 0 || !current ? page.items : [...current, ...page.items]));
        setTotal(page.total);
        setNewCount(page.new_count);
      } catch (cause) {
        setError((cause as Error).message);
      }
    },
    [status, app],
  );

  useEffect(() => {
    setRows(null);
    void load(0);
  }, [load]);

  const toggle = async (row: AdminFeedback) => {
    setBusy(row.id);
    setError(null);
    setDone(null);
    try {
      await markFeedback(row.id, row.handled_at === null);
      setDone(row.handled_at === null ? "عُلِّمت معالَجة." : "أُعيدت إلى الجديدة.");
      await load(0);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const act = async (row: AdminFeedback, run: () => Promise<unknown>, note: string) => {
    setBusy(row.id);
    setError(null);
    setDone(null);
    try {
      await run();
      setDone(note);
      setReplying(null);
      setDraft("");
      await load(0);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Shell
      title="ملاحظات المستخدمين"
      subtitle={`ما يصل من «أرسل ملاحظة» و«شاركنا ملاحظاتك» في التطبيقين — الجديدةُ ${newCount}`}
      actions={
        <div className="flex flex-wrap gap-8">
          <Segmented
            label="الحال"
            value={status}
            onPick={setStatus}
            options={[
              { key: "new", label: "جديدة" },
              { key: "in_progress", label: "قيد المتابعة" },
              { key: "replied", label: "تمّ الرد" },
              { key: "handled", label: "معالَجة" },
              { key: "all", label: "الكلّ" },
            ]}
          />
          <Segmented
            label="التطبيق"
            value={app}
            onPick={setApp}
            options={[
              { key: "any", label: "الاثنان" },
              { key: "rider", label: "الراكب" },
              { key: "driver", label: "الكابتن" },
            ]}
          />
        </div>
      }
    >
      <div className="ad-reports-page">
        <ErrorNote message={error} />
        <ErrorNote message={openMissing ? OPEN_MISSING : null} />
        <SuccessNote message={done} />
        {rows === null ? (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        ) : null}
        {rows !== null && rows.length === 0 ? (
          <div className="ad-reports-empty">
            <p className="ad-empty-title">لا ملاحظات هنا.</p>
          </div>
        ) : null}
        {rows !== null && rows.length > 0 ? (
          <div className="ad-reports">
            {rows.map((row) => (
              <article key={row.id} className="ad-report" data-feedback-id={row.id} data-open-id={row.id}>
                {row.has_screenshot ? <Screenshot feedbackId={row.id} /> : null}
                <div className="ad-report-body">
                  {/* **ملاحظةُ ضيف** (SPEC §٧٦-ن/٣) — بلا حسابٍ ولا رقم، موسومةٌ لا مخلوطةٌ بالمختبِرين */}
                  {row.is_guest ? (
                    <p className="ad-report-name" data-guest>
                      ضيف · وضعُ التجربة
                    </p>
                  ) : (
                    <>
                      <p className="ad-report-name">{row.user_name ?? "—"}</p>
                      <p dir="ltr" className="ad-report-line ad-ltr">
                        {row.user_phone ?? "—"}
                      </p>
                    </>
                  )}
                  <p className="ad-report-line">
                    {APP_LABEL[row.app] ?? row.app} · {moment(row.created_at)}
                    {row.kind ? ` · ${KIND_LABEL[row.kind] ?? row.kind}` : ""}
                  </p>
                  <p dir="ltr" className="ad-report-line ad-ltr">
                    {[row.app_version ?? "متصفّح", row.web_build, row.platform, row.device_model].filter(Boolean).join(" · ")}
                  </p>
                  {/* **الحالُ كما يراها المرسلُ في «ملاحظاتي»** (SPEC §١٦٢/٦) */}
                  <p className="ad-report-line">
                    <Badge tone={STATE_TONE[row.state] ?? "muted"}>{STATE_LABEL[row.state] ?? row.state}</Badge>
                  </p>
                  {row.route ? (
                    <p dir="ltr" className="ad-report-line ad-ltr">
                      {row.route}
                    </p>
                  ) : null}
                  <p className="mt-8 whitespace-pre-wrap text-13 leading-relaxed text-ink">{row.message}</p>
                  {row.reply ? (
                    <p className="mt-8 whitespace-pre-wrap rounded-10 border border-line p-8 text-12.5 leading-relaxed text-muted">
                      ردّ الدعم: {row.reply}
                    </p>
                  ) : null}
                  {replying === row.id ? (
                    <div className="mt-8 flex flex-col gap-6">
                      <textarea
                        className="block min-h-[90px] w-full rounded-input border border-line bg-surface p-8 text-13 text-ink"
                        maxLength={REPLY_MAX}
                        value={draft}
                        placeholder="ردُّك يصل المرسلَ في «ملاحظاتي» وحدَه"
                        aria-label="ردّ الدعم"
                        onChange={(event) => setDraft(event.target.value)}
                      />
                      <div className="flex flex-wrap gap-6">
                        <Button
                          size="sm"
                          disabled={busy === row.id || draft.trim().length === 0}
                          onClick={() => void act(row, () => replyFeedback(row.id, draft.trim()), "أُرسل الردّ.")}
                        >
                          أرسل الردّ
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setReplying(null)}>
                          إلغاء
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  <div className="ad-report-actions">
                    <Button
                      size="sm"
                      variant={row.handled_at === null ? "primary" : "secondary"}
                      disabled={busy === row.id}
                      onClick={() => void toggle(row)}
                    >
                      {row.handled_at === null ? "عولجت" : "أعِدها جديدة"}
                    </Button>
                    {/* **لا ردَّ ولا متابعةَ لملاحظة ضيف** — لا حسابَ يقرأ «ملاحظاتي» */}
                    {!row.is_guest && row.state === "new" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy === row.id}
                        onClick={() => void act(row, () => feedbackInProgress(row.id), "صارت «قيد المتابعة».")}
                      >
                        قيد المتابعة
                      </Button>
                    ) : null}
                    {!row.is_guest && replying !== row.id ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy === row.id}
                        onClick={() => {
                          setReplying(row.id);
                          setDraft(row.reply ?? "");
                        }}
                      >
                        {row.reply ? "عدّل الردّ" : "ردّ"}
                      </Button>
                    ) : null}
                    {row.handled_at ? <span className="ad-report-line">عولجت {moment(row.handled_at)}</span> : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        {rows !== null && rows.length < total ? (
          <Button size="sm" variant="secondary" onClick={() => void load(rows.length)}>
            المزيد
          </Button>
        ) : null}
      </div>
    </Shell>
  );
}
