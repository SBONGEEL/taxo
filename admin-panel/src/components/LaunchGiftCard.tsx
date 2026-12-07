/** **«منح هدية الحملة»** على حساب الكبتن (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، الأمرُ الثاني/٢؛ SPEC §١٣٩-ب).
 *
 * لمسةٌ واحدةٌ تمنحه هديةَ حملة الإطلاق كما يمنحها المسحُ الآليّ — اشتراكٌ مجّانيٌّ بعمولةٍ صفر **حتى نهاية حملة دولته**. **والتأكيدُ يُري
 * نهايتَه الحاليّةَ والجديدة**، والسببُ اختياريّ. **ومن يملكها أو أكثرَ منها: الزرُّ يقول ذلك ولا يفعل شيئاً.** والتراجعُ للمالك وحدَه.
 * **والحسابُ كلُّه في الخادم** (§14) — هنا عرضٌ وزرّ.
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { grantLaunchGift, readLaunchGift, undoLaunchGift } from "@/api/endpoints";
import type { CountryCode, LaunchGift } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { ErrorNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { LAUNCH_GIFT_GRANT, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";

const ZONE: Record<string, string> = { JO: "Asia/Amman", LY: "Africa/Tripoli", DZ: "Africa/Algiers" };

function when(iso: string | null, country: CountryCode | null): string {
  if (!iso) return "لا اشتراكَ ساريَ";
  // **الدقيقةُ الأخيرةُ لا منتصفُ الليل التالي** — «حتى ٣١/١ ٢٣:٥٩» كما قالها المالك
  const moment = new Date(new Date(iso).getTime() - 60_000);
  return moment.toLocaleString("ar-JO-u-nu-latn", {
    timeZone: ZONE[country ?? "JO"] ?? "Asia/Amman",
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
  });
}

export function LaunchGiftCard({ driverId, country, onDone }: { driverId: string; country: CountryCode | null; onDone: (message: string) => void }) {
  const held = useMyPermissions();
  const { user } = useSession();
  const owner = Boolean(user?.roles?.includes("owner"));
  const allowed = owner || held?.has(LAUNCH_GIFT_GRANT) === true;
  const [view, setView] = useState<LaunchGift | null>(null);
  const [confirming, setConfirming] = useState<"grant" | "undo" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!allowed) return;
    readLaunchGift(driverId)
      .then(setView)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : "تعذّرت قراءة الهدية"));
  }, [driverId, allowed]);
  useEffect(load, [load]);

  if (!allowed || view === null) return error ? <ErrorNote message={error} /> : null;

  const act = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { reason: reason.trim() || null };
      const next = confirming === "undo" ? await undoLaunchGift(driverId, body) : await grantLaunchGift(driverId, body);
      setView(next);
      onDone(confirming === "undo" ? "تراجعتَ عن هدية الحملة" : `مُنحت هديةُ الحملة — حتى ${when(next.new_end, country)}`);
      setConfirming(null);
      setReason("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذّر الإجراء");
      setConfirming(null);
      load();
    } finally {
      setBusy(false);
    }
  };

  const label =
    view.status === "grantable"
      ? "منح هدية الحملة"
      : view.status === "held"
        ? `يملك الهديةَ أو أكثر — حتى ${when(view.current_end, country)}`
        : "حملةُ الإطلاق مطفأةٌ في دولته";

  return (
    <section className="ad-gift" data-testid="launch-gift">
      <h3 className="ad-gift-title">هديةُ حملة الإطلاق</h3>
      <p className="ad-gift-note">
        اشتراكٌ مجّانيٌّ حتى نهاية الحملة، كما يُمنح آليّاً{view.zero_commission ? " — وعمولتُه صفرٌ ما دامت الهديةُ ساريةً" : ""}.
      </p>
      <ErrorNote message={error} />
      <div className="ad-gift-actions">
        <Button disabled={view.status !== "grantable"} onClick={() => setConfirming("grant")}>
          {label}
        </Button>
        {owner && view.undoable ? (
          <Button variant="secondary" onClick={() => setConfirming("undo")}>
            تراجع عن الهدية
          </Button>
        ) : null}
      </div>
      {confirming ? (
        <Modal title={confirming === "undo" ? "التراجعُ عن هدية الحملة" : "منحُ هدية الحملة"} onClose={() => (busy ? undefined : setConfirming(null))}>
          {confirming === "grant" ? (
            <dl className="ad-app-facts">
              <dt>ينتهي اشتراكُه الآن</dt>
              <dd>{when(view.current_end, country)}</dd>
              <dt>وبعد الهدية</dt>
              <dd>
                <b>{when(view.new_end, country)}</b>
                {view.zero_commission ? " — وعمولتُه صفرٌ ما دامت ساريةً" : ""}
              </dd>
            </dl>
          ) : (
            <p className="ad-device-confirm">يعود اشتراكُه ونافذةُ الإعفاء إلى ما كانا عليه قبل الهدية، ويُكتب في سجلّ التدقيق.</p>
          )}
          <label className="ad-gift-reason">
            <span>السبب (اختياريّ)</span>
            <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="ad-device-actions">
            <Button variant="secondary" onClick={() => setConfirming(null)} disabled={busy}>
              تراجع
            </Button>
            <Button onClick={() => void act()} loading={busy}>
              {confirming === "undo" ? "أعِد ما كان" : "امنح الهدية"}
            </Button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
