/** «حسابٌ جديد» (أمرُ المالك ٢٠٢٦-١٢-٠٧ البند ٩ SPEC §١٢٦، **وبلا كلمة مرور منذ التاسع/H** SPEC §١٥٥) — راكبٌ أو كابتنٌ في الدولة المختارة.
 *  صاحبُه يدخل برقمه ورمزٍ يصله فيجد حسابَه جاهزاً؛ **والدعوةُ رسالةٌ قصيرةٌ آليّة** وزرٌّ يعيدها. **والرقمُ الموجودُ يُرفض** ويُفتح حسابُه القائم.
 *  وللكابتن: رفعُ وثائقه في الخطوة نفسِها، **والاعتمادُ من زرّه القائم** بعد المراجعة — لا يُتجاوز من هنا. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { ApiError } from "@/api/client";
import { createUserAccount, listAdminCities, resendAccountInvite } from "@/api/endpoints";
import type { AdminCity } from "@/api/types";
import { AdminDocumentUpload } from "@/components/AdminDocumentUpload";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";

type Made = { user_id: string; driver_id: string | null; invite_sent: boolean; name: string };

const INVITE_SENT = "أُرسلت إليه دعوةٌ برسالةٍ قصيرة: «حسابك جاهز، حمّل التطبيق وادخل برقمك».";
const INVITE_NOT_SENT = "لم تُرسل الدعوة — لا عقدَ رسائلَ قصيرةٍ فعّال الآن. الحسابُ قائم، ويدخل صاحبُه برقمه متى حمّل التطبيق.";

export function CreateAccountScreen() {
  const { country } = useCountry();
  const [role, setRole] = useState<"rider" | "driver">("driver");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cityId, setCityId] = useState("");
  const [cities, setCities] = useState<AdminCity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [resent, setResent] = useState<string | null>(null);

  useEffect(() => {
    listAdminCities(country)
      .then((rows) => setCities(rows.filter((c) => c.active)))
      .catch(() => setCities([]));
  }, [country]);

  async function submit() {
    setBusy(true);
    setError(null);
    setExisting(null);
    try {
      const answer = await createUserAccount({
        role,
        country_code: country,
        phone: phone.trim(),
        name: name.trim(),
        city_id: role === "driver" && cityId ? cityId : null,
        email: email.trim() || null,
      });
      setMade({ ...answer, name: name.trim() });
      setResent(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "account_exists") {
        setExisting(typeof caught.extra.existing_user_id === "string" ? caught.extra.existing_user_id : "");
      }
      setError(caught instanceof ApiError ? caught.message : "تعذّر إنشاء الحساب");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!made) return;
    setBusy(true);
    try {
      const answer = await resendAccountInvite(made.user_id);
      setResent(answer.invite_sent ? "أُعيد إرسالُ الدعوة." : INVITE_NOT_SENT);
    } catch (caught) {
      setResent(caught instanceof ApiError ? caught.message : "تعذّر إرسال الدعوة");
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setMade(null);
    setPhone("");
    setName("");
    setEmail("");
    setCityId("");
    setError(null);
    setExisting(null);
  }

  return (
    <Shell title="حسابٌ جديد" subtitle="أنشئ حساباً لراكبٍ أو كابتن — يدخل صاحبُه برقمه ورمزٍ يصله، بلا كلمة مرور">
      {made ? (
        <div className="grid gap-12">
          <div className="ad-card">
            <h3 className="text-14 font-semibold">أُنشئ حسابُ «{made.name}»</h3>
            <p className="text-13">{made.invite_sent ? INVITE_SENT : INVITE_NOT_SENT}</p>
            <p className="mt-6 flex items-center gap-8">
              <Button variant="secondary" disabled={busy} onClick={() => void resend()}>
                إعادة إرسال الدعوة
              </Button>
              {resent ? <span className="text-13">{resent}</span> : null}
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
          {existing !== null ? (
            <Link
              className="ad-link"
              to={role === "rider" && existing ? `/riders?open=${existing}` : `/drivers?q=${encodeURIComponent(phone.trim())}`}
            >
              افتح الحساب القائم
            </Link>
          ) : null}
          <Select label="النوع" value={role} onChange={(event) => setRole(event.target.value as "rider" | "driver")}>
            <option value="driver">كابتن</option>
            <option value="rider">راكب</option>
          </Select>
          <Field label="الاسم" value={name} onChange={(event) => setName(event.target.value)} />
          <Field label="رقم الهاتف" dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
          <Field
            label="البريد الإلكتروني (اختياري)"
            dir="ltr"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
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
          {role === "driver" ? (
            <p className="text-13">يُنشأ الكابتنُ «منتظِراً»؛ ويُعتمد من زرّ الاعتماد بعد قبول وثائقه.</p>
          ) : null}
          <Button disabled={busy || name.trim().length < 2 || phone.trim().length < 6} onClick={() => void submit()}>
            {busy ? "يُنشأ…" : "إنشاء الحساب"}
          </Button>
        </div>
      )}
    </Shell>
  );
}
