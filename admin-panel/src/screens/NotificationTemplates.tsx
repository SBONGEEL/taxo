/** **قوالبُ الإشعارات** (أمرُ المالك ٢٠٢٦-١٢-١٠ الثالث/ب/٥).
 *
 * لكلِّ دولةٍ مواضيعُها (الترحيب، تجنيدُ الكباتن، المؤسِّسون…)، وتحت كلِّ موضوعٍ قوالبُ للكابتن وقوالبُ للراكب: **إضافةٌ وتعديلٌ وترتيبٌ
 * وإخفاءٌ وحذف**، ومواضيعُ جديدة. **وكلُّ تغييرٍ مُدقَّقٌ في الخادم** (مَن ومتى وماذا). والقالبُ يظهر في «إرسال إشعار» بالرئيسيّة؛
 * **وما فيه موضعٌ `{…}` لا يُرسل حتى يُملأ**. والدولةُ دولةُ رأس اللوحة.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import {
  addNotificationTemplate,
  addTemplateTopic,
  editNotificationTemplate,
  editTemplateTopic,
  listNotificationTemplates,
  orderNotificationTemplates,
  orderTemplateTopics,
  removeNotificationTemplate,
  removeTemplateTopic,
} from "@/api/endpoints";
import type { NotificationTemplate, NotificationTemplateTopic, TemplateRole } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { Field, Select } from "@/components/ui/Field";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

/** **الشاشاتُ التي تفتحها النقرة** — مرآةُ `campaigns.LINKS` (والخادمُ يرفض ما ليس في تطبيق الدور) */
const LINKS: { to: string; label: string; roles: TemplateRole[] }[] = [
  { to: "/wallet", label: "المحفظة", roles: ["captain", "rider"] },
  { to: "/account/referrals", label: "ادعُ صديقاً", roles: ["captain", "rider"] },
  { to: "/offers", label: "العروض", roles: ["rider"] },
  { to: "/loyalty", label: "النقاط", roles: ["rider"] },
  { to: "/subscription", label: "الاشتراك", roles: ["captain"] },
  { to: "/register/documents", label: "الوثائق", roles: ["captain"] },
  { to: "/account/vehicle", label: "المركبة", roles: ["captain"] },
  { to: "/rate", label: "قيّم التطبيق", roles: ["captain", "rider"] },
  // **قوالبُ الركّاب** (أمرُ المالك ١٥/١٢، ٤)
  { to: "/packages", label: "الباقات", roles: ["rider"] },
  { to: "/", label: "طلبُ مشوار", roles: ["rider"] },
  { to: "/rides", label: "رحلاتي", roles: ["rider"] },
];
const ROLE_LABEL: Record<TemplateRole, string> = { captain: "للكابتن", rider: "للراكب" };

function message(caught: unknown) {
  return caught instanceof ApiError ? caught.message : "تعذّر الاتصال بالخادم";
}

/** يُبدّل عنصراً بجاره — للترتيب بسهمين بلا سحب (يعمل باللمس ولوحة المفاتيح) */
function moved<T extends { id: string }>(rows: T[], id: string, step: -1 | 1): string[] {
  const ids = rows.map((row) => row.id);
  const at = ids.indexOf(id);
  const to = at + step;
  if (at < 0 || to < 0 || to >= ids.length) return ids;
  [ids[at], ids[to]] = [ids[to], ids[at]];
  return ids;
}

export function NotificationTemplatesScreen() {
  const { country } = useCountry();
  const [topics, setTopics] = useState<NotificationTemplateTopic[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    try {
      setTopics(await listNotificationTemplates(country));
    } catch (caught) {
      setError(message(caught));
      setTopics([]);
    }
  }, [country]);
  useEffect(() => {
    setTopics(null);
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(ok);
      await load();
    } catch (caught) {
      setError(message(caught));
    } finally {
      setBusy(false);
    }
  }

  const all = topics ?? [];
  const count = all.reduce((sum, topic) => sum + topic.templates.length, 0);

  return (
    <Shell
      title="قوالب الإشعارات"
      subtitle="قوالبُ جاهزةٌ لـ«إرسال إشعار» — مواضيعُ لكلِّ دولة، وقوالبُ للكابتن وأخرى للراكب"
      help={
        <>
          تظهر القوالبُ الظاهرةُ في نموذج «إرسال إشعار» بالرئيسيّة، مرتّبةً كما هنا. <strong>الموضعُ بين قوسين</strong> مثل{" "}
          <code>{"{نسبة الخصم}"}</code> يُملأ قبل الإرسال — ولا يُرسل إشعارٌ وفيه موضعٌ فارغ. وكلُّ تغييرٍ هنا يُسجَّل في سجلّ التدقيق.
        </>
      }
    >
      <ErrorNote message={error} />
      <SuccessNote message={done} />

      <form
        className="ad-nt-add mb-12"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          void run(() => addTemplateTopic(country, name.trim()).then(() => setName("")), `أُضيف موضوع «${name.trim()}»`);
        }}
      >
        <div className="w-full max-w-[260px]">
          <Field label="موضوعٌ جديد" name="topic_name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
        </div>
        <Button type="submit" disabled={busy || name.trim().length < 2}>
          إضافة موضوع
        </Button>
      </form>

      <p className="ad-tone-muted mb-8" data-testid="templates-count">
        {topics === null ? "…" : `${digits(String(all.length))} موضوعاً · ${digits(String(count))} قالباً`}
      </p>

      <div className="ad-nt-topics">
        {all.map((topic, index) => (
          <TopicCard
            key={topic.id}
            topic={topic}
            topics={all}
            first={index === 0}
            last={index === all.length - 1}
            busy={busy}
            run={run}
            onMove={(step) => void run(() => orderTemplateTopics(country, moved(all, topic.id, step)), "رُتّبت المواضيع")}
          />
        ))}
      </div>
    </Shell>
  );
}

function TopicCard({
  topic,
  topics,
  first,
  last,
  busy,
  run,
  onMove,
}: {
  topic: NotificationTemplateTopic;
  topics: NotificationTemplateTopic[];
  first: boolean;
  last: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>, ok: string) => Promise<void>;
  onMove: (step: -1 | 1) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const used = topic.templates.length;

  return (
    <section className={topic.hidden ? "ad-card ad-nt-topic is-hidden" : "ad-card ad-nt-topic"} aria-label={topic.name_ar}>
      <header className="ad-nt-topic-head">
        {renaming !== null ? (
          <form
            className="ad-nt-rename"
            onSubmit={(event) => {
              event.preventDefault();
              const next = renaming.trim();
              if (next.length < 2 || next === topic.name_ar) return setRenaming(null);
              void run(() => editTemplateTopic(topic.id, { name_ar: next }), "عُدّل الاسم").then(() => setRenaming(null));
            }}
          >
            <input className="fld" aria-label="اسمُ الموضوع" value={renaming} maxLength={60} onChange={(event) => setRenaming(event.target.value)} autoFocus />
            <Button type="submit" size="sm" disabled={busy}>
              حفظ
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(null)}>
              إلغاء
            </Button>
          </form>
        ) : (
          <h2 className="ad-nt-topic-title">
            {topic.name_ar}
            <span className="ad-tone-muted"> · {digits(String(used))}</span>
            {topic.hidden ? <span className="ad-nt-badge">مخفيّ</span> : null}
          </h2>
        )}
        <span className="ad-nt-acts">
          <Button size="sm" variant="ghost" disabled={busy || first} aria-label="أعلى" title="أعلى" onClick={() => onMove(-1)}>
            <Icon name="expand_less" />
          </Button>
          <Button size="sm" variant="ghost" disabled={busy || last} aria-label="أسفل" title="أسفل" onClick={() => onMove(1)}>
            <Icon name="expand_more" />
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRenaming(topic.name_ar)}>
            إعادة تسمية
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => editTemplateTopic(topic.id, { hidden: !topic.hidden }), topic.hidden ? "أُظهر الموضوع" : "أُخفي الموضوع")}
          >
            {topic.hidden ? "إظهار" : "إخفاء"}
          </Button>
          {confirmDelete ? (
            <>
              <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => removeTemplateTopic(topic.id), `حُذف «${topic.name_ar}»`)}>
                تأكيدُ الحذف
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                تراجع
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="danger"
              disabled={busy || used > 0}
              title={used > 0 ? "فيه قوالب — احذفها أو انقلها أوّلاً، أو أخفِ الموضوع" : undefined}
              onClick={() => setConfirmDelete(true)}
            >
              حذف
            </Button>
          )}
        </span>
      </header>

      <div className="ad-nt-rows">
        {topic.templates.map((row, index) => (
          <TemplateRow
            key={row.id}
            row={row}
            topics={topics}
            first={index === 0}
            last={index === topic.templates.length - 1}
            busy={busy}
            run={run}
            onMove={(step) => void run(() => orderNotificationTemplates(topic.id, moved(topic.templates, row.id, step)), "رُتّبت القوالب")}
          />
        ))}
      </div>

      {adding ? (
        <TemplateEditor
          topics={topics}
          initial={{ topic_id: topic.id, role: "captain", title: "", body: "", link: null }}
          busy={busy}
          submitLabel="إضافة القالب"
          onCancel={() => setAdding(false)}
          onSubmit={(value) =>
            run(
              () =>
                addNotificationTemplate({ topic_id: value.topic_id, role: value.role, title: value.title, body: value.body, link: value.link }),
              "أُضيف القالب",
            ).then(() => setAdding(false))
          }
        />
      ) : (
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAdding(true)}>
          إضافة قالب
        </Button>
      )}
    </section>
  );
}

function TemplateRow({
  row,
  topics,
  first,
  last,
  busy,
  run,
  onMove,
}: {
  row: NotificationTemplate;
  topics: NotificationTemplateTopic[];
  first: boolean;
  last: boolean;
  busy: boolean;
  run: (action: () => Promise<unknown>, ok: string) => Promise<void>;
  onMove: (step: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (editing) {
    return (
      <TemplateEditor
        topics={topics}
        initial={row}
        busy={busy}
        submitLabel="حفظ التعديل"
        onCancel={() => setEditing(false)}
        onSubmit={(value) =>
          run(
            () =>
              editNotificationTemplate(row.id, { topic_id: value.topic_id, role: value.role, title: value.title, body: value.body, link: value.link }),
            "عُدّل القالب",
          ).then(() => setEditing(false))
        }
      />
    );
  }
  const linkLabel = LINKS.find((item) => item.to === row.link)?.label;
  return (
    <article className={row.hidden ? "ad-nt-row is-hidden" : "ad-nt-row"}>
      <div className="ad-nt-row-main">
        <span className="ad-nt-role">{ROLE_LABEL[row.role]}</span>
        {row.hidden ? <span className="ad-nt-badge">مخفيّ</span> : null}
        <strong>{row.title}</strong>
        <p>{row.body}</p>
        {linkLabel ? <span className="ad-tone-muted">يفتح: {linkLabel}</span> : null}
      </div>
      <span className="ad-nt-acts">
        <Button size="sm" variant="ghost" disabled={busy || first} aria-label="أعلى" title="أعلى" onClick={() => onMove(-1)}>
          <Icon name="expand_less" />
        </Button>
        <Button size="sm" variant="ghost" disabled={busy || last} aria-label="أسفل" title="أسفل" onClick={() => onMove(1)}>
          <Icon name="expand_more" />
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(true)}>
          تعديل
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => void run(() => editNotificationTemplate(row.id, { hidden: !row.hidden }), row.hidden ? "أُظهر القالب" : "أُخفي القالب")}
        >
          {row.hidden ? "إظهار" : "إخفاء"}
        </Button>
        {confirmDelete ? (
          <>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => removeNotificationTemplate(row.id), "حُذف القالب")}>
              تأكيدُ الحذف
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              تراجع
            </Button>
          </>
        ) : (
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
            حذف
          </Button>
        )}
      </span>
    </article>
  );
}

type Draft = Pick<NotificationTemplate, "topic_id" | "role" | "title" | "body" | "link">;

function TemplateEditor({
  topics,
  initial,
  busy,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  topics: NotificationTemplateTopic[];
  initial: Draft;
  busy: boolean;
  submitLabel: string;
  onSubmit: (value: Draft) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ ...initial });
  const links = LINKS.filter((item) => item.roles.includes(draft.role));
  const valid = draft.title.trim().length >= 2 && draft.body.trim().length >= 2;
  return (
    <form
      className="ad-nt-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) void onSubmit({ ...draft, title: draft.title.trim(), body: draft.body.trim(), link: draft.link || null });
      }}
    >
      <div className="ad-nt-editor-grid">
        <Select
          label="الدور"
          value={draft.role}
          onChange={(event) => {
            const role = event.target.value as TemplateRole;
            setDraft((value) => ({ ...value, role, link: LINKS.find((item) => item.to === value.link)?.roles.includes(role) ? value.link : null }));
          }}
        >
          <option value="captain">للكابتن</option>
          <option value="rider">للراكب</option>
        </Select>
        <Select label="الموضوع" value={draft.topic_id} onChange={(event) => setDraft((value) => ({ ...value, topic_id: event.target.value }))}>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name_ar}
            </option>
          ))}
        </Select>
        <Select label="يفتح شاشة (اختياريّ)" value={draft.link ?? ""} onChange={(event) => setDraft((value) => ({ ...value, link: event.target.value || null }))}>
          <option value="">الرئيسيّة</option>
          {links.map((item) => (
            <option key={item.to} value={item.to}>
              {item.label}
            </option>
          ))}
        </Select>
      </div>
      <Field label="العنوان" value={draft.title} maxLength={120} onChange={(event) => setDraft((value) => ({ ...value, title: event.target.value }))} />
      <label className="lbl" htmlFor={`nt-body-${initial.topic_id}-${initial.title.length}`}>
        النصّ — والموضعُ بين قوسين مثل {"{نسبة الخصم}"} يُملأ قبل الإرسال
      </label>
      <textarea
        id={`nt-body-${initial.topic_id}-${initial.title.length}`}
        rows={3}
        maxLength={500}
        className="fld"
        value={draft.body}
        onChange={(event) => setDraft((value) => ({ ...value, body: event.target.value }))}
      />
      <div className="ad-modal-actions">
        <Button type="button" variant="ghost" onClick={onCancel}>
          إلغاء
        </Button>
        <Button type="submit" disabled={busy || !valid}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
