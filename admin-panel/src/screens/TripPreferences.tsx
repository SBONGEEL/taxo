/** **تفضيلاتُ الرحلة** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦، لوحةُ التصميم 7nQtGephB7z4yH8vzYUXbv).
 *
 * قائمةُ كلِّ دولة: الاسمُ (والفرنسيّ)، والترتيبُ بالسهمين، والتشغيلُ والإطفاء، وتفضيلٌ جديدٌ بمفتاحٍ لاتينيٍّ ثابت. **لا حذف**: الإطفاءُ يُخفيه
 * من الطلبات الجديدة، ورحلةٌ قديمةٌ تحمل لقطتَها. **ولا يغيّر سعراً.** وكلُّ حفظٍ قيدُ تدقيقٍ باسم من حفظ.
 */
import { useCallback, useEffect, useState } from "react";

import { listTripPreferences, saveTripPreferences, type TripPreferenceOption } from "@/api/endpoints";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field } from "@/components/ui/Field";
import { ErrorNote, Spinner, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { FormErrors, useFormError } from "@/lib/form-errors";

type Row = Pick<TripPreferenceOption, "key" | "label" | "label_fr" | "enabled">;

const KEY_SHAPE = /^[a-z][a-z0-9_]{1,31}$/;

export function TripPreferencesScreen() {
  const { country } = useCountry();
  const form = useFormError();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newLabel, setNewLabel] = useState("");

  const load = useCallback(async () => {
    const got = await listTripPreferences(country);
    setRows(got.map(({ key, label, label_fr, enabled }) => ({ key, label, label_fr, enabled })));
  }, [country]);

  useEffect(() => {
    setRows(null);
    load().catch((caught) => form.capture(caught, "تعذّر قراءة التفضيلات"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const edit = (index: number, patch: Partial<Row>) =>
    setRows((current) => current && current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const move = (index: number, by: number) =>
    setRows((current) => {
      if (!current) return current;
      const next = [...current];
      const target = index + by;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const add = () => {
    const key = newKey.trim();
    if (!KEY_SHAPE.test(key) || !newLabel.trim() || rows?.some((row) => row.key === key)) return;
    setRows((current) => [...(current ?? []), { key, label: newLabel.trim(), label_fr: null, enabled: true }]);
    setNewKey("");
    setNewLabel("");
  };

  const save = async () => {
    if (!rows) return;
    setSaving(true);
    try {
      const got = await saveTripPreferences(country, rows);
      setRows(got.map(({ key, label, label_fr, enabled }) => ({ key, label, label_fr, enabled })));
      setDone("حُفظت التفضيلات — تظهر في الطلبات الجديدة.");
      form.clear();
    } catch (caught) {
      form.capture(caught, "تعذّر الحفظ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormErrors value={form.field}>
      <Shell
        title="تفضيلات الرحلة"
        subtitle="ما يختاره الراكبُ قبل الطلب ويراه الكابتنُ قبل القبول وأثناء الرحلة — لكلِّ دولة. لا يغيّر السعر."
        actions={
          <Button size="sm" onClick={() => void save()} disabled={!rows || saving}>
            {saving ? "يُحفظ…" : "حفظ"}
          </Button>
        }
      >
        <ErrorNote message={form.message} />
        <SuccessNote message={done} />
        {rows === null ? (
          <Spinner />
        ) : (
          <div className="flex flex-col gap-12" data-testid="trip-preferences">
            <ul className="flex flex-col divide-y divide-line rounded-16 border border-line bg-surface">
              {rows.map((row, index) => (
                <li key={row.key} className="flex flex-wrap items-end gap-12 p-12">
                  <div className="flex flex-col gap-4">
                    <button
                      type="button"
                      className="ad-round ad-round-sm"
                      aria-label={`ارفع «${row.label}»`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ad-round ad-round-sm"
                      aria-label={`أنزل «${row.label}»`}
                      disabled={index === rows.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </button>
                  </div>
                  <Field
                    label={`الاسم (${row.key})`}
                    value={row.label}
                    maxLength={30}
                    onChange={(event) => edit(index, { label: event.target.value })}
                  />
                  <Field
                    label="بالفرنسيّة"
                    dir="ltr"
                    value={row.label_fr ?? ""}
                    maxLength={40}
                    onChange={(event) => edit(index, { label_fr: event.target.value || null })}
                  />
                  <Checkbox checked={row.enabled} onChange={(next) => edit(index, { enabled: next })}>
                    {row.enabled ? "ظاهر" : "مخفيّ"}
                  </Checkbox>
                </li>
              ))}
            </ul>
            <section className="flex flex-wrap items-end gap-12 rounded-16 border border-dashed border-line p-12">
              <Field
                label="مفتاحٌ لاتينيٌّ ثابت (مثل pet)"
                dir="ltr"
                value={newKey}
                maxLength={32}
                onChange={(event) => setNewKey(event.target.value.toLowerCase())}
              />
              <Field label="الاسم" value={newLabel} maxLength={30} onChange={(event) => setNewLabel(event.target.value)} />
              <Button size="sm" variant="secondary" onClick={add} disabled={!KEY_SHAPE.test(newKey.trim()) || !newLabel.trim()}>
                أضف تفضيلاً
              </Button>
            </section>
            <p className="text-12 text-muted">
              لا يُحذف تفضيل: المخفيُّ يغيب عن الطلبات الجديدة، ورحلةٌ قديمةٌ تحمل ما اختاره راكبُها. والملاحظةُ القصيرة (120 حرفاً) تُكتب بلا أرقام
              هواتف ولا روابط. وكلُّ حفظٍ مسجَّلٌ باسمك ووقته.
            </p>
          </div>
        )}
      </Shell>
    </FormErrors>
  );
}
