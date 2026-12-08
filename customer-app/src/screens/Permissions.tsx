/** **«الأذونات» في تطبيق الراكب** (SPEC §١٠٣ المرحلة A/28، أمرُ المالك ٢٠٢٦-١١-١٦) — صفٌّ لكلِّ إذنٍ يستعمله التطبيق بحاله الحيّ وسببه
 * وزرٍّ لصفحة النظام الدقيقة. **وأختُ شاشة الكبتن** (`driver-app/src/screens/Permissions.tsx`) بالمنطق نفسِه من `lib/permissions-center`.
 *
 * **الحالُ تُقرأ في كلِّ فتحةٍ وعند كلِّ عودة** — المستخدمُ يغيّر الإذنَ من إعدادات الهاتف ولا يمرّ بنا. **ولا مانعَ هنا**: الراكبُ يطلب
 * رحلتَه بلا أيٍّ منها (يختار الانطلاقَ بالدبوس)، فالصفوفُ «مستحسن» لا «مطلوب». وخلف `permissions_center`، **وفي غلافٍ يحمل الملحق**.
 * **والشرحُ قبل الحسّاس** (الخطوة c): الميكروفونُ ومِلءُ الشاشة يُشرحان في الصفّ نفسِه قبل الزرّ — لا طلبَ نظامٍ بلا جملةٍ تسبقه.
 */
import { useCallback, useEffect, useState } from "react";

import { useGoBack } from "@/lib/back";
import {
  PERMISSION_META,
  centerAvailable,
  ordered,
  readBrand,
  readLocationSignals,
  readPermissions,
  type OpenedAt,
  type PermissionKey,
  type PermissionRow,
  type PermissionState,
} from "@/lib/permissions-center";
import { PermissionHint, ReadinessBar } from "@/components/PermissionHint";
import { enableLocationServices, enablePermission, hintFor, type Hint } from "@/lib/permission-enable";
import { Icon } from "@/taxo2";
import { SubHeadT2 } from "@/screens/t2/KitT2";

import "@/screens/t2/t2.css";
import "@/screens/t2/account.css"; import { tr } from "@/lib/i18n";

/** **أيقوناتُ ما يعلنه بيانُ الراكب وحدَه** — وما سواه (الفقاعةُ والبطاريةُ والتشغيلُ التلقائيّ) لا صفَّ له هنا، فلا تُحمَّل أيقونتُه في المقتطَع */
const ROW_ICON: Partial<Record<PermissionKey, string>> = {
  location: "location_on",
  location_background: "my_location",
  notifications: "notifications",
  full_screen: "open_in_full",
  microphone: "mic",
};

export function PermissionsScreen() {
  const goBack = useGoBack("/account");
  const [rows, setRows] = useState<PermissionRow[] | null>(null);
  const [openedAt, setOpenedAt] = useState<Partial<Record<PermissionKey, OpenedAt | null>>>({});

  const [gps, setGps] = useState<PermissionState>("unknown");
  const [brandRaw, setBrandRaw] = useState("");
  const [pending, setPending] = useState<{ hint: Hint; key: PermissionKey } | null>(null);
  useEffect(() => {
    void readBrand().then(setBrandRaw);
  }, []);

  const read = useCallback(async () => {
    setRows(ordered(await readPermissions(), "rider"));
    setGps((await readLocationSignals()).services);
  }, []);

  useEffect(() => {
    void read();
    const onShow = () => {
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [read]);

  /** **«تفعيل»** (§١٥٠): حوارُ النظام أوّلاً، والرفضُ النهائيُّ يفتح صفحةَ التطبيق؛ وما يحتاج اختياراً على صفحة النظام يسبقه تلميح */
  async function grant(key: PermissionKey, skipHint = false) {
    const hint = skipHint ? null : hintFor(key, brandRaw);
    if (hint) {
      setPending({ hint, key });
      return;
    }
    const where = await enablePermission(key);
    const opened: OpenedAt | null = where === "granted" || where === "denied" || where === "dialog" ? null : where;
    setOpenedAt((current) => ({ ...current, [key]: opened }));
    void read();
  }

  const list = rows ?? [];
  const done = list.filter((row) => row.state === "on").length + (gps === "on" ? 1 : 0);
  const total = list.length + (gps === "unknown" ? 0 : 1);

  return (
    <div className="t2 t2-page pb-nav">
      <SubHeadT2 title={tr("الأذونات")} onBack={goBack} />

      {!centerAvailable() ? (
        <p className="t2-srow-hint" role="status">
          {tr("هذه الصفحة تقرأ أذونات الهاتف من التطبيق المثبَّت بإصداره الأحدث — حدّث التطبيق من المتجر ثم افتحها.")}
        </p>
      ) : null}

      {centerAvailable() && rows ? <ReadinessBar done={done} total={total} /> : null}

      {gps === "off" ? (
        <div className="t2-list t2-sgroup">
          <div className="t2-srow">
            <Icon name="location_on" className="t2-srow-icon" />
            <span className="t2-srow-main">
              <span className="t2-srow-title">{tr("الموقع في الهاتف مطفأ")}</span>
              <span className="t2-srow-hint">{tr("زرّ الموقع (GPS) في الهاتف مطفأ، فلا نعرف نقطة انطلاقك ولو مُنح الإذن.")}</span>
            </span>
            <button type="button" className="t2-chip danger" onClick={() => void enableLocationServices().then(() => read())}>
              {tr("تفعيل")}
            </button>
          </div>
        </div>
      ) : null}

      <div className="t2-list t2-sgroup">
        {(rows ?? []).map((row) => {
          const meta = PERMISSION_META[row.key];
          const on = row.state === "on";
          const where = openedAt[row.key];
          return (
            <div key={row.key} className="t2-srow">
              <Icon name={ROW_ICON[row.key] ?? "verified_user"} className="t2-srow-icon" />
              <span className="t2-srow-main">
                <span className="t2-srow-title">{tr(meta.label)}</span>
                <span className="t2-srow-hint">{tr(meta.why.rider)}</span>
                {!on && (where === "details" || where === "none") ? (
                  <ol className="t2-srow-hint">
                    {meta.steps.map((step) => (
                      <li key={step}>{tr(step)}</li>
                    ))}
                  </ol>
                ) : null}
              </span>
              {on ? (
                <span className="t2-chip ok">{tr("مفعّل")}</span>
              ) : (
                <button type="button" className="t2-chip danger" onClick={() => void grant(row.key)}>
                  {row.state === "unknown" ? tr("تحقّق") : tr("تفعيل")}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <PermissionHint
        hint={pending?.hint ?? null}
        onGo={() => {
          const target = pending;
          setPending(null);
          if (target) void grant(target.key, true);
        }}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
