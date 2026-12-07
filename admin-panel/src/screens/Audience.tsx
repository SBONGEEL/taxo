/** «الجمهور» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١، SPEC §١٢٧) — مرشِّحاتٌ كثيرة على الركّاب والكباتن، ثمّ إشعارٌ **لواحدٍ أو للمحدَّدين أو
 *  لكلِّ من يطابق**. العددُ والمطابقون من الخادم (لا يُحسب شيءٌ هنا)، والإرسالُ بمسار الرسالة الفرديّة، مدقَّقٌ بالنصّ والمرشِّح والعدد.
 *  **وحساباتُ التجربة خارجه** ما لم تُطلب. */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { listAdminCities, notifyAudience, previewAudience } from "@/api/endpoints";
import type { AdminCity, AudienceFilter, AudienceRow, DriverStatus } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { ErrorNote, SuccessNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";
import { digits } from "@/lib/utils";

const STATUS_LABEL: Record<DriverStatus, string> = {
  pending: "قيد المراجعة",
  approved: "معتمد",
  rejected: "مرفوض",
  suspended: "موقوف",
  deactivated: "أوقف حسابه",
};

const num = (value: string): number | null => (value.trim() ? Math.max(1, Number(value.replace(/\D/g, "")) || 1) : null);

export function AudienceScreen() {
  const { country } = useCountry();
  const [role, setRole] = useState<"rider" | "driver">("driver");
  const [status, setStatus] = useState("");
  const [documents, setDocuments] = useState("");
  const [subscription, setSubscription] = useState("");
  const [blocked, setBlocked] = useState("");
  const [cityId, setCityId] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [activeDays, setActiveDays] = useState("");
  const [inactiveDays, setInactiveDays] = useState("");
  const [version, setVersion] = useState("");
  const [q, setQ] = useState("");
  const [includeTest, setIncludeTest] = useState(false);
  const [cities, setCities] = useState<AdminCity[]>([]);

  const [count, setCount] = useState<number | null>(null);
  const [rows, setRows] = useState<AudienceRow[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    listAdminCities(country)
      .then(setCities)
      .catch(() => setCities([]));
  }, [country]);

  const filter = useCallback((): AudienceFilter => {
    const driver = role === "driver";
    return {
      role,
      country_code: country,
      city_ids: driver && cityId ? [cityId] : [],
      driver_status: driver && status ? [status as DriverStatus] : [],
      documents: driver && documents ? (documents as AudienceFilter["documents"]) : null,
      subscription: driver && subscription ? (subscription as AudienceFilter["subscription"]) : null,
      vehicle_category: driver && category.trim() ? category.trim() : null,
      blocked: blocked === "" ? null : blocked === "yes",
      signed_up_from: from || null,
      signed_up_to: to || null,
      active_within_days: num(activeDays),
      inactive_for_days: num(inactiveDays),
      app_version: version.trim() || null,
      q: q.trim() || null,
      include_test: includeTest,
    };
  }, [role, country, cityId, status, documents, subscription, category, blocked, from, to, activeDays, inactiveDays, version, q, includeTest]);

  async function search() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const answer = await previewAudience(filter(), 200);
      setCount(answer.count);
      setRows(answer.rows);
      setPicked(new Set());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر البحث");
    } finally {
      setBusy(false);
    }
  }

  async function send(selectedOnly: boolean) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const answer = await notifyAudience({
        filter: filter(),
        user_ids: selectedOnly ? [...picked] : [],
        title: title.trim(),
        body: body.trim(),
      });
      setDone(`أُرسل الإشعار إلى ${digits(String(answer.queued))} مستخدم — يصلهم خلال دقائق`);
      setTitle("");
      setBody("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الإرسال");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const cityName = (id: string | null) => cities.find((c) => c.id === id)?.name_ar ?? "—";
  const ready = title.trim().length >= 2 && body.trim().length >= 2 && !busy;

  return (
    <Shell title="الجمهور والإشعارات" subtitle="رشّح الركّاب أو الكباتن بما تشاء، ثمّ أرسل إشعاراً لواحدٍ أو للمحدَّدين أو لكلِّ من يطابق">
      <ErrorNote message={error} />
      <SuccessNote message={done} />
      <div className="ad-card grid gap-10">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
          <Select label="النوع" value={role} onChange={(event) => setRole(event.target.value as "rider" | "driver")}>
            <option value="driver">الكباتن</option>
            <option value="rider">الركّاب</option>
          </Select>
          {role === "driver" ? (
            <>
              <Select label="حال الاعتماد" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">الكلّ</option>
                {Object.entries(STATUS_LABEL).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select label="الوثائق" value={documents} onChange={(event) => setDocuments(event.target.value)}>
                <option value="">الكلّ</option>
                <option value="incomplete">ناقصة</option>
                <option value="pending_review">بانتظار المراجعة</option>
                <option value="complete">مكتملة</option>
              </Select>
              <Select label="الاشتراك" value={subscription} onChange={(event) => setSubscription(event.target.value)}>
                <option value="">الكلّ</option>
                <option value="active">ساري</option>
                <option value="none">لا اشتراكَ ساريَ</option>
              </Select>
              <Select label="المدينة" value={cityId} onChange={(event) => setCityId(event.target.value)}>
                <option value="">الكلّ</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_ar}
                  </option>
                ))}
              </Select>
              <Field label="فئة المركبة (مفتاحها)" dir="ltr" value={category} onChange={(event) => setCategory(event.target.value)} />
            </>
          ) : null}
          <Select label="الحساب" value={blocked} onChange={(event) => setBlocked(event.target.value)}>
            <option value="">الكلّ</option>
            <option value="no">نشِط</option>
            <option value="yes">محظور</option>
          </Select>
          <Field label="سجّل من" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <Field label="سجّل حتى" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          <Field label="نشِط خلال (أيام)" inputMode="numeric" dir="ltr" value={activeDays} onChange={(event) => setActiveDays(event.target.value)} />
          <Field label="غائب منذ (أيام)" inputMode="numeric" dir="ltr" value={inactiveDays} onChange={(event) => setInactiveDays(event.target.value)} />
          <Field label="إصدار التطبيق" dir="ltr" value={version} onChange={(event) => setVersion(event.target.value)} />
          <Field label="اسمٌ أو رقم" value={q} onChange={(event) => setQ(event.target.value)} />
        </div>
        <Checkbox checked={includeTest} onChange={setIncludeTest}>
          ضمّ حسابات التجربة
        </Checkbox>
        <div>
          <Button disabled={busy} onClick={() => void search()}>
            {busy ? "يبحث…" : "ابحث"}
          </Button>
        </div>
      </div>

      {count !== null ? (
        <>
          <div className="ad-card mt-12 grid gap-8">
            <h3 className="text-14 font-semibold">
              يطابق {digits(String(count))} — والمحدَّدون {digits(String(picked.size))}
            </h3>
            <Field label="عنوان الإشعار" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
            <Field label="نصّ الإشعار" value={body} maxLength={500} onChange={(event) => setBody(event.target.value)} />
            <div className="flex flex-wrap gap-8">
              <Button disabled={!ready || picked.size === 0} variant="secondary" onClick={() => void send(true)}>
                أرسل إلى المحدَّدين ({digits(String(picked.size))})
              </Button>
              <Button disabled={!ready || count === 0} onClick={() => void send(false)}>
                أرسل إلى كلِّ من يطابق ({digits(String(count))})
              </Button>
            </div>
          </div>
          <div className="ad-card mt-12 overflow-x-auto">
            <table className="w-full text-13">
              <thead>
                <tr>
                  <th className="px-10 py-8 text-start">
                    <Checkbox
                      checked={rows.length > 0 && picked.size === rows.length}
                      onChange={(on) => setPicked(on ? new Set(rows.map((r) => r.user_id)) : new Set())}
                    >
                      الكلّ
                    </Checkbox>
                  </th>
                  <th className="px-10 py-8 text-start">الاسم</th>
                  {role === "driver" ? <th className="px-10 py-8 text-start">الحال</th> : null}
                  {role === "driver" ? <th className="px-10 py-8 text-start">المدينة</th> : null}
                  <th className="px-10 py-8 text-start">التسجيل</th>
                  <th className="px-10 py-8 text-start">آخر نشاط</th>
                  <th className="px-10 py-8 text-start">الإصدار</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.user_id} className="border-t">
                    <td className="px-10 py-6">
                      <Checkbox checked={picked.has(row.user_id)} onChange={() => toggle(row.user_id)}>
                        {""}
                      </Checkbox>
                    </td>
                    <td className="px-10 py-6">{row.name}</td>
                    {role === "driver" ? (
                      <td className="px-10 py-6">{row.driver_status ? STATUS_LABEL[row.driver_status] : "—"}</td>
                    ) : null}
                    {role === "driver" ? <td className="px-10 py-6">{cityName(row.city_id)}</td> : null}
                    <td className="px-10 py-6" dir="ltr">
                      {digits(row.created_at.slice(0, 10))}
                    </td>
                    <td className="px-10 py-6" dir="ltr">
                      {row.last_seen_at ? digits(row.last_seen_at.slice(0, 10)) : "—"}
                    </td>
                    <td className="px-10 py-6" dir="ltr">
                      {row.app_version ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {count > rows.length ? (
              <p className="ad-tone-muted px-10 py-6 text-12">
                تُعرض أوّلُ {digits(String(rows.length))} — والإرسالُ إلى «كلِّ من يطابق» يشمل {digits(String(count))}.
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </Shell>
  );
}
