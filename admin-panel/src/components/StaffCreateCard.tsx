/** **موظّفٌ جديد** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٠، SPEC §١٢٨) — اسمٌ واسمُ مستخدمٍ ودورٌ ودولةٌ وصلاحيّات؛ **والكلمةُ المؤقّتةُ يولّدها
 *  الخادمُ وتُعرض هنا مرّةً واحدة**، ويغيّرها الموظّفُ عند أوّل دخولٍ إلى اللوحة أو تطبيق المشرف. والإنشاءُ مدقَّقٌ بلا الكلمة. */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { createStaffAccount } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { ErrorNote } from "@/components/ui/Feedback";
import { useCountry } from "@/lib/country";

type StaffRole = "admin" | "support" | "payment_reviewer";

export function StaffCreateCard({ onDone, labels }: { onDone: (message: string) => void; labels: Record<string, string> }) {
  const { country } = useCountry();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<StaffRole>("support");
  const [market, setMarket] = useState<CountryCode>(country);
  const [granted, setGranted] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ username: string; secret: string } | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const answer = await createStaffAccount({
        name: name.trim(),
        username: username.trim(),
        role,
        country_code: market,
        permissions: [...granted],
      });
      setMade({ username: answer.username, secret: answer.temporary_password });
      setName("");
      setUsername("");
      setGranted(new Set());
      onDone(`أُنشئ حسابُ الموظّف «${answer.username}»`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر إنشاء الحساب");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="ad-card mt-12 flex items-center justify-between gap-10">
        <span className="text-14 font-semibold">حساباتُ الموظّفين — للّوحة وتطبيق المشرف</span>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          موظّفٌ جديد
        </Button>
      </div>
    );
  }

  return (
    <div className="ad-card mt-12 grid gap-10">
      <h3 className="text-14 font-semibold">موظّفٌ جديد</h3>
      <ErrorNote message={error} />
      {made ? (
        <div className="grid gap-6 rounded-12 border border-line bg-surface-2 p-12">
          <span className="text-13">
            اسمُ المستخدم: <b dir="ltr">{made.username}</b>
          </span>
          <span className="text-13">
            الكلمةُ المؤقّتة (تُعرض مرّةً واحدة — سلّمها له، ويغيّرها عند أوّل دخول): <b dir="ltr">{made.secret}</b>
          </span>
          <div>
            <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(made.secret)}>
              انسخ الكلمة
            </Button>
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
        <Field label="الاسم" value={name} onChange={(event) => setName(event.target.value)} />
        <Field label="اسم المستخدم" dir="ltr" value={username} onChange={(event) => setUsername(event.target.value)} />
        <Select label="الدور" value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>
          <option value="support">دعم</option>
          <option value="admin">مشرف</option>
          <option value="payment_reviewer">مراجعُ تحويلات</option>
        </Select>
        <Select label="الدولة" value={market} onChange={(event) => setMarket(event.target.value as CountryCode)}>
          <option value="JO">الأردن</option>
          <option value="DZ">الجزائر</option>
        </Select>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {Object.entries(labels).map(([key, label]) => (
          <Checkbox
            key={key}
            checked={granted.has(key)}
            onChange={(on) =>
              setGranted((current) => {
                const next = new Set(current);
                if (on) next.add(key);
                else next.delete(key);
                return next;
              })
            }
          >
            {label}
          </Checkbox>
        ))}
      </div>
      <div className="flex gap-8">
        <Button disabled={busy || name.trim().length < 2 || username.trim().length < 3} onClick={() => void submit()}>
          {busy ? "يُنشئ…" : "أنشئ الحساب"}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          أغلق
        </Button>
      </div>
    </div>
  );
}
