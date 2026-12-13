/** **«الأرقام المقفلة»** (أمرُ المالك ٢٠٢٦-١٢-١٣، البند ٤) — في اللوحة وتطبيق المشرف معاً (التطبيقُ يحمل اللوحةَ نفسَها).
 *
 * المقفلةُ الآن وآخرَ ٢٤ ساعة: الدولة، ودرجةُ السلّم، والباقي **بعدٍّ حيّ**، والسبب (رموزٌ خاطئة / طلباتُ إعادةٍ كثيرة). **والأرقامُ مقنَّعةٌ دائماً**
 * — الخادمُ لا يرسل غيرَ المقنَّع. و**«فكّ القفل»** لمن يملك الصلاحيّة وحدَه (`can_unlock` من الخادم، والبابُ يفرضها)، بتأكيدٍ صريحٍ وقيدٍ في
 * سجلّ التدقيق (من ومتى). والفكُّ يمسح العدّاداتِ والدرجةَ وحدَها — لا حسابَ يُمسّ ولا صفّ.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { listOtpLocks, unlockOtpLock } from "@/api/endpoints";
import type { OtpLock, OtpLocks } from "@/api/types";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { sinceNow } from "@/lib/format";
import { Icon } from "@/taxo2";

const COUNTRY: Record<string, string> = { JO: "الأردن", LY: "ليبيا", DZ: "الجزائر" };

/** «4:59» — دقائقُ وثوانٍ، وما فوق الساعة «1:00:00» */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function minutesLabel(minutes: number): string {
  if (minutes === 1) return "دقيقة";
  if (minutes === 2) return "دقيقتان";
  if (minutes <= 10) return `${minutes} دقائق`;
  return `${minutes} دقيقة`;
}

function LockRow({
  row,
  remaining,
  canUnlock,
  onUnlock,
}: {
  row: OtpLock;
  remaining: number;
  canUnlock: boolean;
  onUnlock: (row: OtpLock) => void;
}) {
  const live = row.active && remaining > 0;
  return (
    <li className={`ad-lock${live ? " is-live" : ""}`} data-testid="otp-lock">
      <span className="ad-lock-icon" aria-hidden="true">
        <Icon name={live ? "lock" : "history"} />
      </span>
      <span className="ad-lock-text">
        <b dir="ltr" className="ad-lock-phone">
          {row.phone_masked}
        </b>
        <span>
          {row.country_code ? COUNTRY[row.country_code] ?? row.country_code : "دولةٌ غيرُ معروفة"} · الدرجة {row.level} (
          {minutesLabel(row.minutes)}) · {row.reason_label}
        </span>
        <span className="ad-lock-time">
          قُفل {sinceNow(row.locked_at)}
          {row.unlocked_at ? ` · فُكّ ${sinceNow(row.unlocked_at)}${row.unlocked_by ? ` — ${row.unlocked_by}` : ""}` : ""}
        </span>
      </span>
      <span className="ad-lock-side">
        {live ? (
          <span className="ad-lock-clock" dir="ltr" aria-label={`باقٍ ${clock(remaining)}`}>
            {clock(remaining)}
          </span>
        ) : (
          <span className="ad-lock-done">{row.unlocked_at ? "فُكّ" : "انتهى"}</span>
        )}
        {live && canUnlock ? (
          <Button size="sm" variant="secondary" className="ad-lock-unlock" onClick={() => onUnlock(row)}>
            فكّ القفل
          </Button>
        ) : null}
      </span>
    </li>
  );
}

export function OtpLocksScreen() {
  const [data, setData] = useState<OtpLocks | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<OtpLock | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    listOtpLocks()
      .then((result) => {
        setData(result);
        setLoadedAt(Date.now());
        setError(null);
      })
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة الأقفال"));
  }, []);

  useEffect(() => {
    load();
    // **تُعاد القراءةُ كلَّ ثلاثين ثانية** — قفلٌ جديدٌ يظهر بلا تحديثٍ يدويّ، والعدُّ الحيُّ بين القراءتين من الساعة
    const refresh = window.setInterval(load, 30_000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [load]);

  const elapsed = (now - loadedAt) / 1000;
  const remainingOf = (row: OtpLock) => row.remaining_seconds - elapsed;

  const unlock = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await unlockOtpLock(target.id);
      setNote(`فُكّ قفلُ ${target.phone_masked} — ويستطيع طلبَ رمزٍ الآن. وكُتب في سجلّ التدقيق.`);
      setTarget(null);
      load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر فكُّ القفل");
      setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const active = (data?.active ?? []).filter((row) => remainingOf(row) > 0);
  const past = (data?.recent ?? []).filter((row) => !active.some((a) => a.id === row.id));

  return (
    <Shell title="الأرقام المقفلة" subtitle="أرقامٌ أُقفلت عن طلب الرمز — الآن وآخرَ 24 ساعة، والأرقامُ مقنَّعة">
      <ErrorNote message={error} />
      {note ? (
        <p className="ad-lock-note" role="status">
          {note}
        </p>
      ) : null}
      {data === null ? (
        error ? null : (
          <div className="ad-sec-loading">
            <Spinner />
          </div>
        )
      ) : (
        <>
          <h2 className="ad-lock-head">
            مقفلةٌ الآن <span className="ad-lock-count">{active.length}</span>
          </h2>
          {active.length === 0 ? (
            <p className="ad-home-empty">لا رقمَ مقفلاً الآن.</p>
          ) : (
            <ul className="ad-locks" data-testid="otp-locks-active">
              {active.map((row) => (
                <LockRow
                  key={row.id}
                  row={row}
                  remaining={remainingOf(row)}
                  canUnlock={data.can_unlock}
                  onUnlock={setTarget}
                />
              ))}
            </ul>
          )}
          <h2 className="ad-lock-head">
            آخرَ 24 ساعة <span className="ad-lock-count">{past.length}</span>
          </h2>
          {past.length === 0 ? (
            <p className="ad-home-empty">لا أقفالَ في آخر 24 ساعة.</p>
          ) : (
            <ul className="ad-locks" data-testid="otp-locks-recent">
              {past.map((row) => (
                <LockRow key={row.id} row={row} remaining={0} canUnlock={false} onUnlock={setTarget} />
              ))}
            </ul>
          )}
          <p className="ad-app-note">
            كلُّ سقفٍ يُبلَغ (رموزٌ خاطئة أو طلباتُ إعادةٍ كثيرة) يقفل الرقمَ الدرجةَ التالية من سلّم دولته، ويُصفَّر السلّمُ بدخولٍ ناجحٍ أو بعد 24
            ساعةً بلا قفل. والإرسالُ الذي يفشل من جهتنا لا يُحسب على أحد. ودرجاتُ السلّم تُضبط في «الإعدادات العامّة» ⇐ رموزُ التحقّق.
            {data.can_unlock ? "" : " وفكُّ القفل لمن يملك صلاحيّةَ «المستخدمين» أو «الأمان»."}
          </p>
        </>
      )}
      {target ? (
        <Modal title="فكُّ القفل" onClose={() => (busy ? undefined : setTarget(null))}>
          <p className="ad-device-confirm">
            يُفكّ قفلُ <b dir="ltr">{target.phone_masked}</b> الآن، وتُصفَّر درجتُه وعدّاداتُه فيستطيع طلبَ رمزٍ في الحال. ولا يُمسّ حسابُه. ويُكتب
            في سجلّ التدقيق باسمك ووقته.
          </p>
          <div className="ad-device-actions">
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
              تراجع
            </Button>
            <Button onClick={unlock} loading={busy}>
              نعم، فكّ القفل
            </Button>
          </div>
        </Modal>
      ) : null}
    </Shell>
  );
}
