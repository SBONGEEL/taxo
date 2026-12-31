/** **التحديثاتُ المباشرة** (أمرُ المالك ٣١/١٢/٢٠٢٦ الرابع) — ما وصل إلى الهواتف بلا متجر، ومن وصله، و«أوقفه» و«ارجع للسابق».
 *
 * **النشرُ ليس من هنا بقصد**: كلُّ تحديثٍ موقَّعٌ على حاسوبنا بمفتاحٍ ليس على الخادم، فمن دخل اللوحةَ لا يستطيع أن يرسل شيئاً إلى الهواتف — ويستطيع
 * أن يوقف أو يرجع.
 */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { listAppUpdatePeople, listAppUpdates, setAppUpdateState } from "@/api/endpoints";
import type { AppUpdatePerson, AppUpdateRow, AppUpdateState, CountryCode } from "@/api/types";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { countryName } from "@/lib/founder-art";
import { moment } from "@/lib/format";
import { useActsAsOwner } from "@/lib/permissions";
import { usePoll } from "@/lib/poll";
import { digits } from "@/lib/utils";

const APP: Record<AppUpdateRow["app"], string> = { rider: "تطبيق الراكب", captain: "تطبيق الكابتن" };
const n = (value: number) => digits(String(value));

function stateOf(row: AppUpdateRow): { text: string; tone: Tone } {
  if (row.state === "stopped") return { text: "موقوف", tone: "warn" };
  if (row.state === "reverted") return { text: "أُرجع", tone: "danger" };
  return row.newest ? { text: "يصل الآن", tone: "ok" } : { text: "حلّ محلّه الأحدث", tone: "muted" };
}

const ASK: Record<AppUpdateState, { title: string; body: string; button: string }> = {
  stopped: { title: "إيقاف التحديث", body: "لا يصل هاتفاً جديداً بعد الآن. ومن وصله يبقى عليه.", button: "أوقفه" },
  reverted: { title: "الرجوع إلى السابق", body: "يعود كلُّ هاتفٍ إلى النسخة التي قبله عند فتح التطبيق التالي. ولا يُعاد هذا التحديث بعدها — الإصلاح يصل تحديثاً جديداً.", button: "ارجع للسابق" },
  live: { title: "تشغيل التحديث", body: "يعود يصل إلى الهواتف وحده.", button: "شغّله" },
};

export function LiveUpdatesCard() {
  const actsAsOwner = useActsAsOwner();
  const { data, error, refresh } = usePoll(listAppUpdates, 30_000, "app-updates");
  const [ask, setAsk] = useState<{ row: AppUpdateRow; state: AppUpdateState } | null>(null);
  const [people, setPeople] = useState<{ row: AppUpdateRow; list: AppUpdatePerson[] | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const showPeople = (row: AppUpdateRow) => {
    setPeople({ row, list: null });
    listAppUpdatePeople(row.id)
      .then((list) => setPeople((now) => (now?.row.id === row.id ? { row, list } : now)))
      .catch((caught) => {
        setPeople(null);
        setFailed(caught instanceof ApiError ? caught.message : "تعذّر الاتصال — أعد المحاولة");
      });
  };
  const apply = async () => {
    if (!ask) return;
    setBusy(true);
    setFailed(null);
    try {
      await setAppUpdateState(ask.row.id, ask.state);
      refresh();
    } catch (caught) {
      setFailed(caught instanceof ApiError ? caught.message : "تعذّر الحفظ — أعد المحاولة");
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };

  return (
    <section className="mb-18 rounded-16 border border-line bg-surface p-18" data-testid="live-updates">
      <h2 className="mb-4 text-16 font-bold text-ink">التحديثات المباشرة</h2>
      <p className="mb-12 text-11 leading-note text-muted">
        تصل إلى الهواتف وحدها بلا Google Play، وتعمل عند فتح التطبيق التالي. لا تُركَّب أثناء رحلة أو طلب أو دفع.
      </p>
      <ErrorNote message={failed ?? (data === null ? error : null)} />
      {data === null ? (
        error ? null : <Spinner />
      ) : data.length === 0 ? (
        <p className="text-12.5 text-muted">لم يُنشر تحديث مباشر بعد.</p>
      ) : (
        <div className="flex flex-col gap-8">
          {data.map((row) => {
            const state = stateOf(row);
            const places = (Object.entries(row.by_country) as [CountryCode, number][]).map(([code, count]) => `${countryName(code)} ${n(count)}`);
            return (
              <div key={row.id} className="flex flex-col gap-8 rounded-13 border border-line bg-surface-2 px-13 py-10">
                <div className="flex flex-wrap items-center gap-10">
                  <b className="text-13 font-bold text-ink">
                    {APP[row.app]} {n(row.bundle)}
                  </b>
                  <Badge tone={state.tone}>{state.text}</Badge>
                  <span className="text-11.5 text-muted">{moment(row.published_at)}</span>
                </div>
                {row.notes ? <p className="text-12.5 text-ink">{row.notes}</p> : null}
                <p className="text-12.5 text-ink">
                  يعمل على {n(row.on_it)} من {n(row.of)} هاتفاً{places.length ? ` — ${places.join("، ")}` : ""}
                </p>
                <div className="flex flex-wrap gap-8">
                  {row.on_it > 0 ? (
                    <Button size="sm" variant="ghost" onClick={() => showPeople(row)}>
                      من وصله
                    </Button>
                  ) : null}
                  {actsAsOwner && row.newest && row.state === "live" ? (
                    <Button size="sm" variant="ghost" onClick={() => setAsk({ row, state: "stopped" })}>
                      أوقفه
                    </Button>
                  ) : null}
                  {actsAsOwner && row.newest && row.state === "stopped" ? (
                    <Button size="sm" variant="ghost" onClick={() => setAsk({ row, state: "live" })}>
                      شغّله
                    </Button>
                  ) : null}
                  {actsAsOwner && row.newest && row.state !== "reverted" ? (
                    <Button size="sm" variant="danger" onClick={() => setAsk({ row, state: "reverted" })}>
                      ارجع للسابق
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {ask ? (
        <Modal title={ASK[ask.state].title} onClose={() => setAsk(null)}>
          <p className="ad-confirm-what">
            {APP[ask.row.app]} {n(ask.row.bundle)}
          </p>
          <p className="ad-confirm-note">{ASK[ask.state].body}</p>
          <div className="ad-confirm-actions">
            <Button size="md" variant={ask.state === "live" ? "primary" : "danger"} loading={busy} onClick={() => void apply()}>
              {ASK[ask.state].button}
            </Button>
            <Button size="md" variant="ghost" onClick={() => setAsk(null)}>
              تراجع
            </Button>
          </div>
        </Modal>
      ) : null}
      {people ? (
        <Modal title={`من وصله — ${APP[people.row.app]} ${n(people.row.bundle)}`} onClose={() => setPeople(null)}>
          {people.list === null ? (
            <Spinner />
          ) : (
            <ul className="flex flex-col gap-8">
              {people.list.map((person) => (
                <li key={`${person.user_id}-${person.seen_at}`} className="flex flex-wrap items-center gap-10 text-12.5 text-ink">
                  <b className="font-bold">{person.name}</b>
                  <span className="text-muted">
                    {countryName(person.country_code)} · {moment(person.seen_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      ) : null}
    </section>
  );
}
