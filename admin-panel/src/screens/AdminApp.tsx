/** **تطبيقُ المشرف — التنزيل** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٤، SPEC §١٣٩).
 *
 * التطبيقُ لا يذهب إلى Play: **حزمتُه هنا وحدَها، لمن يدخل اللوحة** — الخادمُ لا يخدمها إلا بجلسةِ موظّف، ويكتب كلَّ تنزيلٍ في سجلّ التدقيق.
 * وتُعرض البصمةُ (SHA-256) ليطابقها من شاء قبل التثبيت. **وموقّعةٌ بمفتاحها الخاصّ** — لا بمفتاح التطبيقين العامّين.
 */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { adminAppApkBlob, getAdminApp } from "@/api/endpoints";
import type { AdminAppInfo } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { platform } from "@/lib/device";

function size(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminAppScreen() {
  const [info, setInfo] = useState<AdminAppInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inShell = platform() !== "web";

  useEffect(() => {
    getAdminApp()
      .then(setInfo)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّرت القراءة"));
  }, []);

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const url = await adminAppApkBlob();
      const link = document.createElement("a");
      link.href = url;
      link.download = "taxo-admin.apk";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر التنزيل");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="تطبيق المشرف" subtitle="حزمةُ أندرويد للمالك والطاقم — لا تُنشر في Play، وتُنزَّل من هنا وحدَه">
      <ErrorNote message={error} />
      {info === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : !info.available ? (
        <p className="ad-home-empty">لم تُنشر حزمةٌ بعد.</p>
      ) : (
        <section className="ad-home-box" data-testid="admin-app">
          <h2 className="ad-home-box-title">الإصدار {info.version_name ?? "—"}</h2>
          <dl className="ad-app-facts">
            <dt>الحجم</dt>
            <dd>{info.size ? size(info.size) : "—"}</dd>
            <dt>نُشر</dt>
            <dd>{info.published_at ? new Date(info.published_at).toLocaleString("ar-JO-u-nu-latn") : "—"}</dd>
            <dt>البصمة SHA-256</dt>
            <dd className="ad-app-hash">{info.sha256}</dd>
          </dl>
          {inShell ? (
            <p className="ad-home-empty">أنت داخل التطبيق الآن — والتحديثُ يُطلب منه حين يصدر. لتثبيته على هاتفٍ آخر افتح اللوحةَ في متصفّحه.</p>
          ) : (
            <Button onClick={() => void download()} loading={busy}>
              نزّل الحزمة
            </Button>
          )}
          <p className="ad-app-note">
            عند التثبيت يطلب أندرويد السماحَ بالتثبيت من هذا المصدر — مرّةً واحدة. وكلُّ تنزيلٍ يُكتب في سجلّ التدقيق باسمك.
          </p>
        </section>
      )}
    </Shell>
  );
}
