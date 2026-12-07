/** **أجهزةُ الموظّفين** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٥: «جلساتٌ بصلاحيّات، وإلغاءُ جهازٍ من اللوحة، وكلُّ فعلٍ في
 * سجلّ التدقيق»).
 *
 * كلُّ جلسةٍ حيّةٍ لحسابٍ من الطاقم بجهازها (تطبيقُ المشرف · متصفّح) واسمِه وآخرِ استعمال. **والإلغاءُ يُخرج الجهازَ في لحظته** (ركلٌ لا
 * انتظارُ تجديد) ويُكتب قيداً في سجلّ التدقيق — والخادمُ يحرس الصفحةَ بـ«الأمان» (`security.manage`). **وجلستُك أنت لا تُلغى من هنا**:
 * الخروجُ زرُّه في الحساب.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { listStaffDevices, revokeStaffDevice } from "@/api/endpoints";
import type { StaffDevice } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { sinceNow } from "@/lib/format";
import { Icon } from "@/taxo2";

const ROLE: Record<string, string> = {
  admin: "مشرف",
  owner: "المالك",
  support: "دعم",
  payment_reviewer: "مراجع دفعات",
  card_seller: "بائع بطاقات",
};

function appLabel(app: string | null): string {
  if (app === "admin-app") return "تطبيقُ المشرف";
  if (app === "admin-web") return "متصفّح";
  return "جهازٌ غيرُ معروف";
}

export function StaffDevicesScreen() {
  const [rows, setRows] = useState<StaffDevice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<StaffDevice | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    listStaffDevices()
      .then(setRows)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة الأجهزة"));
  }, []);
  useEffect(load, [load]);

  const revoke = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await revokeStaffDevice(target.id);
      setTarget(null);
      load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الإلغاء");
      setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="أجهزة الموظّفين" subtitle="كلُّ جلسةٍ مفتوحةٍ لحسابٍ من الطاقم — وما لا تعرفه يُلغى فيخرج في لحظته">
      <ErrorNote message={error} />
      {rows === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : rows.length === 0 ? (
        <p className="ad-home-empty">لا جلساتٍ مفتوحة.</p>
      ) : (
        <ul className="ad-devices" data-testid="staff-devices">
          {rows.map((row) => (
            <li key={row.id} className="ad-device">
              <span className="ad-device-icon" aria-hidden="true">
                <Icon name="smartphone" />
              </span>
              <span className="ad-device-text">
                <b>
                  {row.user_name}
                  {row.is_current ? <span className="ad-device-me"> · هذا الجهاز</span> : null}
                </b>
                <span>{row.roles.map((role) => ROLE[role] ?? role).join(" · ")}</span>
                <span>
                  {appLabel(row.client_app)}
                  {row.device_label ? ` — ${row.device_label}` : ""}
                </span>
                <span className="ad-device-time">آخرُ استعمال {sinceNow(row.last_used_at)}</span>
              </span>
              {row.is_current ? null : (
                <Button size="sm" variant="secondary" className="ad-device-revoke" onClick={() => setTarget(row)}>
                  إلغاء
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {target ? (
        <Modal title="إلغاءُ الجهاز" onClose={() => (busy ? undefined : setTarget(null))}>
          <p className="ad-device-confirm">
            يخرج <b>{target.user_name}</b> من {appLabel(target.client_app)}
            {target.device_label ? ` (${target.device_label})` : ""} الآن، ويحتاج دخولاً جديداً بكلمته وعامله الثاني. ويُكتب في سجلّ التدقيق.
          </p>
          <div className="ad-device-actions">
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
              تراجع
            </Button>
            <Button onClick={revoke} loading={busy}>
              ألغِ الجهاز
            </Button>
          </div>
        </Modal>
      ) : null}
    </Shell>
  );
}
