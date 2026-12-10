/** **المظهرُ الموسميّ — وضعُ الثلج في الافتتاحيّة** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً، لوحةُ «مفتاحُ الثلج في اللوحة» على الكانفس).
 *
 * مفتاحٌ واحدٌ **مطفأٌ افتراضاً** بتاريخَي بدءٍ وانتهاءٍ اختياريّين: الثلجُ يظهر فوق افتتاحيّة التطبيقات الثلاثة حين يكون مشتعلاً **واليومُ
 * بين التاريخين** (شاملاً الطرفين)، ويُطفأ وحدَه بعد يوم الانتهاء. **ويصل المستخدمين في فتحتهم التالية بلا تحديثٍ من المتجر** — التطبيقُ
 * يقرؤه من `/config` ويحفظه، والافتتاحيّةُ التالية ترسمه. **و«تقليلُ الحركة» بلا ثلجٍ دائماً.** وكلُّ حفظٍ في سجلّ التدقيق.
 */

import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { getSnow, saveSnow } from "@/api/endpoints";
import type { SnowSetting } from "@/api/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Switch } from "@/components/ui/Field";
import { Shell } from "@/components/Shell";
import { moment } from "@/lib/format";
import { DISPLAY_LOCALE } from "@/lib/utils";

function message(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

/** `YYYY-MM-DD` ⇐ «١٥ ديسمبر» بالعربيّة وأرقامٍ لاتينيّة كسائر اللوحة */
function day(value: string): string {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long", year: "numeric" });
}

function status(enabled: boolean, starts: string, ends: string): string {
  if (!enabled) return "مطفأ — لا ثلجَ في الافتتاحيّة";
  if (starts && ends) return `يعمل من ${day(starts)} حتى ${day(ends)} — ثمّ يُطفأ وحدَه`;
  if (starts) return `يعمل من ${day(starts)} حتى تطفئه`;
  if (ends) return `يعمل الآن حتى ${day(ends)} — ثمّ يُطفأ وحدَه`;
  return "يعمل الآن حتى تطفئه";
}

function describe(state: { enabled?: boolean; starts_on?: string | null; ends_on?: string | null }): string {
  return status(Boolean(state.enabled), state.starts_on ?? "", state.ends_on ?? "");
}

export function SeasonalScreen() {
  const [data, setData] = useState<SnowSetting | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const adopt = (next: SnowSetting) => {
    setData(next);
    setEnabled(next.enabled);
    setStarts(next.starts_on ?? "");
    setEnds(next.ends_on ?? "");
  };

  const load = useCallback(() => {
    setError(null);
    getSnow()
      .then(adopt)
      .catch((caught) => setError(message(caught, "تعذّر جلبُ وضع الثلج")));
  }, []);
  useEffect(load, [load]);

  const order = Boolean(starts && ends && ends < starts);
  const dirty = data !== null && (enabled !== data.enabled || starts !== (data.starts_on ?? "") || ends !== (data.ends_on ?? ""));

  const save = () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    saveSnow({ enabled, starts_on: starts || null, ends_on: ends || null })
      .then((next) => {
        adopt(next);
        setNotice(`حُفظ — ${status(next.enabled, next.starts_on ?? "", next.ends_on ?? "")}. يصل المستخدمين في فتحتهم التالية.`);
      })
      .catch((caught) => setError(message(caught, "تعذّر الحفظ")))
      .finally(() => setBusy(false));
  };

  return (
    <Shell
      title="المظهر الموسميّ"
      subtitle="ثلجٌ هادئٌ فوق افتتاحيّة التطبيقات الثلاثة (الراكب · الكابتن · المشرف). يصل المستخدمين في فتحتهم التالية، بلا تحديثٍ من المتجر."
    >
      <div className="flex flex-col gap-16">
        {error ? <p role="alert" className="rounded-12 border border-danger p-10 text-12 text-danger">{error}</p> : null}
        {notice ? <p className="rounded-12 border border-ok p-10 text-12 text-ok">{notice}</p> : null}

        <section className="rounded-16 border border-line bg-surface p-16">
          <div className="flex flex-wrap items-center gap-12">
            <div className="min-w-[200px] flex-1">
              <h2 className="text-15 font-bold text-ink">وضعُ الثلج في الافتتاحيّة</h2>
              <p className="mt-4 text-12 text-muted">مطفأٌ افتراضاً. و«تقليلُ الحركة» على الجهاز يُظهر الافتتاحيّةَ بلا ثلجٍ دائماً.</p>
            </div>
            <Switch label="وضعُ الثلج" checked={enabled} disabled={!data} onChange={(next) => { setNotice(null); setEnabled(next); }} />
          </div>

          <div className="mt-12 grid gap-12 sm:grid-cols-2">
            <Field label="يبدأ (اختياريّ)" type="date" value={starts} onChange={(event) => { setNotice(null); setStarts(event.target.value); }} />
            <Field
              label="ينتهي (اختياريّ)"
              type="date"
              value={ends}
              error={order ? "تاريخُ الانتهاء قبلَ تاريخ البدء" : undefined}
              onChange={(event) => { setNotice(null); setEnds(event.target.value); }}
            />
          </div>

          <p className="mt-12 flex items-center gap-8 text-13 text-ink" role="status">
            <span aria-hidden="true" className={enabled ? "inline-block h-8 w-8 rounded-full bg-ok" : "inline-block h-8 w-8 rounded-full bg-muted"} />
            {status(enabled, starts, ends)}
            {data?.updated_at && !dirty ? <Badge tone="muted">آخرُ حفظ {moment(data.updated_at)}</Badge> : null}
          </p>
          <p className="mt-4 text-11.5 text-muted">كلُّ تغييرٍ يُسجَّل: من غيّره ومتى وماذا.</p>

          <div className="mt-12 flex flex-wrap gap-8">
            <Button type="button" loading={busy} disabled={!dirty || order} onClick={save}>
              احفظ
            </Button>
            <Button type="button" variant="secondary" disabled={!dirty} onClick={() => data && adopt(data)}>
              تراجع
            </Button>
          </div>
        </section>

        <section className="rounded-16 border border-line bg-surface p-16">
          <h2 className="mb-10 text-15 font-bold text-ink">سجلُّ التغييرات</h2>
          {data && data.history.length === 0 ? <p className="text-12 text-muted">لم يُغيَّر وضعُ الثلج بعد.</p> : null}
          <ul className="flex flex-col gap-6">
            {(data?.history ?? []).map((change, index) => (
              <li key={`${change.at}-${index}`} className="rounded-10 border border-line p-8 text-12 text-ink">
                {moment(change.at)} · {change.by ?? "—"}
                <div className="mt-4 text-11.5 text-muted">
                  {describe(change.before)} ← {describe(change.after)}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Shell>
  );
}
