/** **«جاهزية التطبيق» في تطبيق المشرف** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج، SPEC §١٥٠) — بطاقةٌ لكلِّ إذنٍ يعلنه بيانُ التطبيق:
 *  الإشعاراتُ (التنبيهاتُ الحيّة) وتثبيتُ التحديثات من الصفحة المحميّة. **«تفعيل» يطلب حوارَ النظام أوّلاً ثمّ يفتح الصفحةَ بعينها**،
 *  **والحالُ تُقرأ ثانيةً عند العودة** بلا إعادة تشغيل. وفي المتصفّح لا يُرسم شيء — لا أذوناتِ جهازٍ هناك.
 */

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { devicePermissions, openDevicePermission, requestNotifications, type DevicePermission } from "@/lib/admin-device";

const META: Record<DevicePermission["key"], { label: string; why: string; hint?: string }> = {
  notifications: {
    label: "الإشعارات",
    why: "لتصلك التنبيهاتُ الحيّة (طلبٌ عالق، وثيقةٌ جديدة، سحبٌ) وأنت خارج التطبيق.",
  },
  install_updates: {
    label: "تثبيت التحديثات",
    why: "ليُثبَّت تحديثُ تطبيق المشرف بلمسةٍ من داخله.",
    hint: "في الصفحة التالية شغّل «السماح من هذا المصدر» ثم ارجع.",
  },
};

export function AppReadiness() {
  const [rows, setRows] = useState<DevicePermission[] | null>(null);
  const [hint, setHint] = useState<DevicePermission["key"] | null>(null);

  const read = useCallback(async () => setRows(await devicePermissions()), []);
  useEffect(() => {
    void read();
    const onShow = () => {
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [read]);

  if (!rows || rows.length === 0) return null;
  const done = rows.filter((row) => row.on).length;

  const enable = async (key: DevicePermission["key"]) => {
    if (META[key].hint && hint !== key) {
      setHint(key);
      return;
    }
    setHint(null);
    if (key === "notifications" && (await requestNotifications())) {
      await read();
      return;
    }
    await openDevicePermission(key);
  };

  return (
    <section className="mb-14 rounded-16 border border-line bg-surface p-16" aria-label="جاهزية التطبيق">
      <div className="flex items-center gap-8">
        <h2 className="flex-1 text-15 font-bold text-ink">جاهزية التطبيق</h2>
        <span className="text-13 font-bold text-ink" dir="ltr">
          {done}/{rows.length}
        </span>
      </div>
      <div className="mt-8 h-[8px] overflow-hidden rounded-full bg-line">
        <span
          className={done === rows.length ? "block h-full bg-ok" : "block h-full bg-warn"}
          style={{ width: `${Math.round((done / rows.length) * 100)}%` }}
        />
      </div>
      <div className="mt-12 flex flex-col gap-8">
        {rows.map((row) => (
          <div key={row.key} className="rounded-13 border border-line p-10">
            <div className="flex items-center gap-8">
              <span className="flex-1 text-13 font-semibold text-ink">{META[row.key].label}</span>
              <span className={row.on ? "text-12 font-bold text-ok" : "text-12 font-bold text-danger"}>
                {row.on ? "مفعّل" : "مطلوب"}
              </span>
            </div>
            <p className="mt-2 text-11.5 text-muted">{META[row.key].why}</p>
            {!row.on && hint === row.key ? <p className="mt-6 text-12 font-semibold text-ink">{META[row.key].hint}</p> : null}
            {!row.on ? (
              <Button size="sm" className="mt-8" onClick={() => void enable(row.key)}>
                {hint === row.key ? "متابعة" : "تفعيل"}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
