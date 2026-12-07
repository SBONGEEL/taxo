/** «حسابٌ جديد» (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩، SPEC §١٢٦) — راكبٌ أو كابتنٌ في الدولة المختارة، **بكلمةٍ مؤقّتةٍ يولّدها الخادم**
 *  تُعرض هنا **مرّةً واحدة** ليسلّمها المشرفُ لصاحبها، ويغيّرها صاحبُها عند أوّل دخول. وللكابتن: رفعُ وثائقه في الخطوة نفسِها. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import { createUserAccount, listAdminCities } from "@/api/endpoints";
import type { AdminCity } from "@/api/types";
import { AdminDocumentUpload } from "@/components/AdminDocumentUpload";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";

export function CreateAccountScreen() {
  const { country } = useCountry();
  const [role, setRole] = useState<"rider" | "driver">("driver");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState("");
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ driver_id: string | null; temporary_password: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    listAdminCities(country)
      .then((rows) => setCities(rows.filter((c) => c.active)))
      .catch(() => setCities([]));
  }, [country]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const answer = await createUserAccount({
        role,
        country_code: country,
        phone: phone.trim(),
        name: name.trim(),
        city_id: role === "driver" && cityId ? cityId : null,
      });
      setMade({ ...answer, name: name.trim() });
      setCopied(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر إنشاء الحساب");
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setMade(null);
    setPhone("");
    setName("");
    setCityId("");
  }

  return (
    <Shell title="حسابٌ جديد" subtitle="أنشئ حساباً لراكبٍ أو كابتن بكلمة مرورٍ مؤقّتة — يغيّرها صاحبُها عند أوّل دخول">
      {made ? (
        <div className="grid gap-12">
          <div className="ad-card">
            <h3 className="text-14 font-semibold">أُنشئ حسابُ «{made.name}»</h3>
            <p className="text-13">كلمةُ المرور المؤقّتة — <strong>تُعرض الآن فقط</strong>، سلّمها لصاحبها:</p>
            <p className="mt-6 flex items-center gap-8">
              <code dir="ltr" className="rounded-8 border border-line px-8 py-4 text-16">
                {made.temporary_password}
              </code>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(made.temporary_password).then(() => setCopied(true));
                }}
              >
                {copied ? "نُسخت" : "نسخ"}
              </Button>
            </p>
          </div>
          {made.driver_id ? <AdminDocumentUpload driverId={made.driver_id} /> : null}
          <div className="flex gap-8">
            <Button onClick={again}>حسابٌ آخر</Button>
            {made.driver_id ? (
              <Link className="ad-link" to="/drivers">
                إلى الكباتن للمراجعة والاعتماد
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="ad-card grid gap-10">
          <ErrorNote message={error} />
          <Select label="النوع" value={role} onChange={(event) => setRole(event.target.value as "rider" | "driver")}>
            <option value="driver">كابتن</option>
            <option value="rider">راكب</option>
          </Select>
          <Field label="الاسم" value={name} onChange={(event) => setName(event.target.value)} />
          <Field label="رقم الهاتف" dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
          {role === "driver" && cities.length ? (
            <Select label="المدينة" value={cityId} onChange={(event) => setCityId(event.target.value)}>
              <option value="">— اختر —</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.governorate === c.name_ar ? c.name_ar : `${c.name_ar} — ${c.governorate}`}
                </option>
              ))}
            </Select>
          ) : null}
          <Button disabled={busy || name.trim().length < 2 || phone.trim().length < 6} onClick={() => void submit()}>
            {busy ? "يُنشأ…" : "إنشاء الحساب"}
          </Button>
        </div>
      )}
    </Shell>
  );
}
