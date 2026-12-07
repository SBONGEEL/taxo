/** **كلمةُ المرور المؤقّتة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٩، SPEC §١٢٦) — حسابٌ أنشأه المشرفُ بكلمةٍ مؤقّتة
 *  (`user.temporary_login`) يغيّرها صاحبُها **قبل أيِّ شيء**: شاشةٌ فوق التطبيق، والكلمةُ المؤقّتةُ شرطٌ، والجديدةُ بقاعدة الخادم.
 *  **ونسخةٌ واحدةٌ في التطبيقين، متطابقةٌ بايتاً.** ومخرجٌ ثانٍ صادق: تسجيلُ الخروج. */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { changeMyPassword } from "@/api/endpoints";
import { tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { AuthBlock, AuthError, AuthPage, AuthSecret, AuthTitle } from "@/taxo2";

export function PasswordGate() {
  const { user, refreshUser, signOut } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user?.temporary_login) return null;
  const mismatch = again.length > 0 && again !== next;
  const ready = current.length > 0 && next.length >= 8 && next === again && !busy;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await changeMyPassword(current, next);
      await refreshUser();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : tr("تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="t2-password-gate" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 1000, overflowY: "auto" }}>
      <AuthPage>
        <AuthTitle
          title={tr("غيّر كلمة المرور")}
          sub={tr("أُنشئ حسابُك بكلمة مرورٍ مؤقّتة. اكتبها، ثم اختر كلمتك الخاصّة للمتابعة.")}
        />
        <AuthBlock label={tr("كلمة المرور المؤقّتة")} htmlFor="t2-temp-password">
          <AuthSecret id="t2-temp-password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </AuthBlock>
        <AuthBlock label={tr("كلمة المرور الجديدة")} htmlFor="t2-new-password" hint={tr("8 خاناتٍ على الأقل")}>
          <AuthSecret id="t2-new-password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </AuthBlock>
        <AuthBlock
          label={tr("أعد كتابة الكلمة الجديدة")}
          htmlFor="t2-again-password"
          error={mismatch ? tr("الكلمتان غير متطابقتين") : null}
        >
          <AuthSecret id="t2-again-password" autoComplete="new-password" invalid={mismatch} value={again} onChange={(e) => setAgain(e.target.value)} />
        </AuthBlock>
        <AuthError message={error} />
        <button type="button" className="t2-button action" disabled={!ready} onClick={() => void save()}>
          {tr("حفظ والمتابعة")}
        </button>
        <button type="button" className="t2-reconsent-out" disabled={busy} onClick={() => void signOut()}>
          {tr("تسجيل الخروج")}
        </button>
      </AuthPage>
    </div>
  );
}
