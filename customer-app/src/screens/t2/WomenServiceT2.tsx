/** الخدمةُ النسائيةُ عند الراكبة — TAXO 2.0 «R15» (بطاقتُها في «حسابي») و«RW1» (صفحتُها)، **في المظهرين والنسائيّ** (§٦٢-ج/٢٣).
 *
 * **بقول المالك**: «كبتنةٌ فقط، والراكبةُ نفسُها تختار «أي كبتن»… ولا يبدّلها التطبيقُ بنفسه». **فالتفعيلُ هو التفضيلُ الافتراضيُّ
 * القائمُ نفسُه** — `ride_gender_preference = female` بـ`PATCH /auth/me`، كما يكتبه «من يقودني افتراضياً» في «بياناتي» (R22) — **لا
 * حقلٌ جديدٌ ولا بيانٌ جديد**: يُنسخ إلى كلِّ طلبٍ لا تختار فيه غيرَه، **وتغيّره لرحلةٍ واحدةٍ من ورقة الطلب**. والإيقافُ يكتب «أي كبتن»
 * بلمستها هي. **ولا شيءَ هنا يكتب إلا بلمسة** — ولا يُبدَّل التفضيلُ في غيابها.
 *
 * **ومن تُعرض عليه — قاعدةُ `lib/women.ts` بعينها**: حيث الخدمةُ مطفأةٌ في السوق لا يظهر شيءٌ منها (لا بطاقةَ ولا صفحة — ومن بلغها
 * برابطٍ يعود إلى «حسابي»). **ومن أعلنت أنها أنثى** ترى حالَ تفضيلها وتبدّله. **ومن أعلن أنه رجل** لا تُعرض عليه البطاقة (الخدمةُ لمن
 * أُنشئت لها). **ومن لم يُعلن جنسَه تُسأل حين تضغط الخدمة** (جوابُ المالك ٢٠٢٦-١٠-٠٧، §٦٤-ج/٤-٢): ورقةٌ بسؤال التسجيل نفسِه
 * (`DeclareGenderSheetT2`) **مرّةً** — تكتب `gender` بـ`PATCH /auth/me` ثمّ تمضي إلى الخدمة إن كانت أنثى. **و«بياناتي» تعرضه ولا
 * تكتبه** (قرارُ المالك ٢٠٢٦-٠٨-١٥، `Profile.tsx`)، **ولا زرَّ يبدّل جنساً أُعلن**: الخلفيةُ تردّ التغييرَ ٤٢٢، وتغييرُه عبر الدعم.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته**:
 * - **R15 · «نطابقك مع كبتنة كلما توفرت»**: «كلما توفرت» تُقرأ وعداً بكبتنٍ حين لا تتوفّر كبتنة — **وهو ما نفاه قولُ المالك**. فالسطرُ
 *   يقول ما يقع: «نطابقك مع كبتنة فقط» (وما بعد «فقط» في RW1). **والمفتاحُ حالٌ لا زرّ**: البطاقةُ كلُّها تفتح RW1، وهناك يُفعَّل
 *   ويُوقف — مفتاحٌ يكتب تفضيلاً بلمسةٍ عابرةٍ في قائمة الحساب هو ما نزعه قرارُ المالك من «بياناتي» في الجنس.
 * - **RW1 · «تُشارَك رحلتك تلقائياً مع جهة تثقين بها»**: رابطُ التتبّع الحيّ بندٌ ينتظر إذنَ المالك (§٦٢-ج/١٩، بيانات) — **ولا يُوعَد
 *   بما لم يُبنَ**.
 * - **RW1 · «نتحقق من هويتك مرة واحدة»** — صورةُ الهوية والصورةُ الشخصية و«أعيدي التصوير» و«إرسال للتحقق» و«تُراجَع يدوياً، ونرسل لك
 *   إشعاراً بالنتيجة»: **بياناتٌ شخصيةٌ جديدة** تنتظر إذنَ المالك (§٦٢-د/١). **والزرُّ مكانَها التفعيلُ نفسُه** (التفضيلُ القائم) بالبرقوق كما رُسم.
 */

import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getMyRiderOffers, registerWomenInterest, updateMe } from "@/api/endpoints";
import type { GenderPreference, User } from "@/api/types";
import { useGoBack } from "@/lib/back";
import { useSession } from "@/lib/session";
import { useWomenService } from "@/lib/women";
import { AuthChoice, Icon, Switch } from "@/taxo2";

import { DrawerT2 } from "./DrawerT2";
import { NoteT2, SubHeadT2 } from "./KitT2";
import "@/taxo2";
import "./t2.css";
import "./women.css"; import { tr } from "@/lib/i18n";

type Gender = NonNullable<User["gender"]>;

/** **إعلانُ الجنس حين تُضغط الخدمةُ النسائية** (§٦٤-ج/٤-٢) — لمن لم تُعلنه في التسجيل (`user.gender === null`).
 *
 *  **السؤالُ نفسُه الذي في التسجيل** (`Register.tsx`): «نخاطبك بصيغة» بخياريه «راكب» و«راكبة» (`AuthChoice` — البرقوقُ لـ«راكبة»)،
 *  **ولا يُكتب شيءٌ قبل «تأكيد»**: إقرارٌ لا يُبدَّل من الهاتف لا تكتبه لمسةٌ عابرةٌ على خيار. ثمّ `PATCH /auth/me {gender}` وتُحدَّث
 *  الجلسة — **فأنثى ⇒ `onFemale`** (المستدعي يمضي إلى الخدمة)، **ورجلٌ ⇒ «الخدمة النسائية للراكبات»** في الورقة نفسِها ولا شيءَ بعدها.
 *
 *  **ولا يُعرض لمن أعلن** — والخلفيةُ هي الحارس: تغييرُ جنسٍ أُعلن يُردّ ٤٢٢ بنصّه («تغييرُه عبر الدعم») ويُقال تحت الزرّ. */
export function DeclareGenderSheetT2({
  open,
  onOpenChange,
  onFemale,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** أعلنت أنها أنثى — والجلسةُ حُدِّثت قبله، فـ`useWomenService().available` صادقٌ حين يُنادى. */
  onFemale: () => void;
}) {
  const { refreshUser } = useSession();
  const [choice, setChoice] = useState<Gender | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declaredMale, setDeclaredMale] = useState(false);

  function close(next: boolean) {
    if (next) return onOpenChange(true);
    onOpenChange(false);
    setChoice(null);
    setError(null);
    setDeclaredMale(false);
  }

  async function confirm() {
    if (!choice) return;
    setSaving(true);
    setError(null);
    try {
      await updateMe({ gender: choice });
      await refreshUser();
      if (choice === "female") {
        close(false);
        onFemale();
      } else {
        setDeclaredMale(true);
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر الحفظ"));
      // **أُعلن من جهازٍ آخر؟** — الجلسةُ تُقرأ من جديد فلا يبقى السؤالُ معروضاً على ما أُجيب
      await refreshUser().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DrawerT2 open={open} onOpenChange={close} title={tr("الخدمة النسائية")}>
      {declaredMale ? (
        <>
          <p className="t2-drawer-text">{tr("الخدمة النسائية للراكبات.")}</p>
          <div className="t2-drawer-actions">
            <button type="button" className="t2-button t2-quiet" onClick={() => close(false)}>
              {tr("حسناً")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="t2-drawer-text">{tr("تُعرض الخدمة على من أعلنت أنها أنثى — ولم يُعلَن جنسٌ في حسابك.")}</p>
          <p className="t2-wdecl-ask">{tr("نخاطبك بصيغة")}</p>
          <AuthChoice
            label={tr("نخاطبك بصيغة")}
            value={choice}
            options={[
              { value: "male", label: tr("راكب") },
              { value: "female", label: tr("راكبة"), women: true },
            ]}
            onChange={setChoice}
          />
          <p className="t2-wdecl-fine">
            {tr("إقرارٌ ذاتيٌّ بلا وثيقة، ولا يظهر لأحد.")}{" "}<b>{tr("يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.")}</b>
          </p>
          {error ? <NoteT2 tone="danger">{error}</NoteT2> : null}
          <div className="t2-drawer-actions">
            {/* **البرقوقُ حين اختارت «راكبة»** — زرُّ الخدمة كما في RW1 · RW3؛ وما عداه أساسيُّ الهوية */}
            <button
              type="button"
              className={choice === "female" ? "t2-wbtn" : "t2-button primary"}
              disabled={choice === null || saving}
              aria-busy={saving}
              onClick={() => void confirm()}
            >
              {saving ? tr("نحفظ…") : tr("تأكيد")}
            </button>
            <button type="button" className="t2-button t2-quiet" onClick={() => close(false)}>
              {tr("ليس الآن")}
            </button>
          </div>
        </>
      )}
    </DrawerT2>
  );
}

/** **R15 — بطاقةُ الخدمة في «حسابي»** بين الأرقام والصفوف كما رُسمت. **تعكس التفضيلَ الافتراضيَّ ولا تكتبه**: المفتاحُ مشتعلٌ حين
 *  يكون «كبتنة»، ولمستُها تفتح RW1 — **ومن لم تُعلن جنسَها تُسأل أوّلاً** (`DeclareGenderSheetT2`، §٦٤-ج/٤-٢). */
export function WomenServiceCardT2() {
  const navigate = useNavigate();
  const { user } = useSession();
  const women = useWomenService();
  const [asking, setAsking] = useState(false);
  // **مطفأةٌ في السوق ⇒ لا شيء** · **ومن أعلن أنه رجل ⇒ لا بطاقة** (`lib/women.ts`: الخدمةُ تُعرض على من أُنشئت لها) — **والورقةُ
  // في الشجرة نفسِها ما دامت البطاقة**: من أعلن الآن أنه رجلٌ يقرأ «الخدمة النسائية للراكبات» فيها، ثمّ تختفي البطاقةُ تحتها.
  // **و«قريباً»** (أمرُ المالك ١٢/١٢، البند ٣): المفتاحُ مطفأٌ والخدمةُ «قريباً» ⇒ بطاقةُ «كابتنة — قريباً» بدلها (`WomenSoonCardT2`)
  if (!women.enabled) return user?.gender === "male" ? null : <WomenSoonCardT2 />;
  const on = women.available && women.defaultPreference === "female";
  return (
    <>
      {user?.gender === "male" ? null : (
        <button
          type="button"
          className="t2-wsvc"
          onClick={() => (user?.gender ? navigate("/account/women") : setAsking(true))}
          aria-label={women.available ? tr("الخدمة النسائية — {0}", { 0: on ? tr("مفعّلة") : tr("غير مفعّلة") }) : tr("الخدمة النسائية")}
        >
          <span className="t2-wsvc-icon">
            <Icon name="woman" />
          </span>
          <span className="t2-wsvc-main">
            <span className="t2-wsvc-title">{tr("الخدمة النسائية")}</span>
            <span className="t2-wsvc-sub">
              {women.available ? tr("نطابقك مع كابتنة فقط") : tr("تُعرض على من أعلنت أنها أنثى")}
            </span>
          </span>
          {/* **حالٌ لا زرّ** (`Switch` بلا دور) — ومن لم تُعلن جنسَها لا حالَ لها: سهمٌ إلى الصفحة */}
          {women.available ? <Switch on={on} /> : <Icon name="chevron_left" className="t2-wsvc-go" />}
        </button>
      )}
      <DeclareGenderSheetT2 open={asking} onOpenChange={setAsking} onFemale={() => navigate("/account/women")} />
    </>
  );
}

/** **«كابتنة — قريباً» في «حسابي»** (أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٣ — بأسلوب لوحة العروض المعتمدة، شاشةُ خدمة الكابتنة).
 *
 *  **تظهر حين الخدمةُ «قريباً» في دولتها وحدَها** — والحالُ من `GET /rider-offers` (`women_service`) لا من تقديرٍ هنا؛ ومطفأةٌ لا يظهر شيء.
 *  البطاقةُ معطَّلةُ المظهر بحافّةٍ متقطّعة وشارة «قريباً»، ولمسُها ورقةٌ ودودة: **«سجّلي اهتمامي» حين عرضُ الاهتمام فعّال** (يكتب صفّاً واحداً
 *  مهما تكرّر — `POST /rider-offers/women-interest`)، وإلا الملاحظةُ وحدَها. **ولا طلبَ ممكن، ولا ذكرَ لخصمٍ** — عرضا الكابتنات مطفآن حتى يشعل
 *  المالكُ الخدمة. */
export function WomenSoonCardT2() {
  const [state, setState] = useState<{ open: boolean; registered: boolean } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getMyRiderOffers()
      .then((data) => {
        if (live && data.women_service === "soon")
          setState({ open: Boolean(data.women_interest_open), registered: Boolean(data.women_interest_registered) });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (state === null) return null;

  async function register() {
    setBusy(true);
    setFailed(false);
    try {
      await registerWomenInterest();
      setState((current) => (current ? { ...current, registered: true } : current));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="t2-wsoon"
        data-testid="women-soon-card"
        onClick={() => setSheet(true)}
        aria-label={tr("كابتنة — قريباً")}
      >
        <span className="t2-wsoon-icon" aria-hidden="true">
          <Icon name="woman" />
        </span>
        <span className="t2-wsvc-main">
          <span className="t2-wsvc-title">{tr("كابتنة")}</span>
          <span className="t2-wsvc-sub">
            {state.registered ? tr("سجّلنا اهتمامكِ — نُخبركِ حين تبدأ") : tr("طلبُ كابتنة… قريباً")}
          </span>
        </span>
        <span className="t2-wsoon-badge">{tr("قريباً")}</span>
      </button>
      <DrawerT2 open={sheet} onOpenChange={setSheet}>
        <div className="t2-wsoon-sheet" data-testid="women-soon-sheet">
          <span className="t2-wsoon-tile" aria-hidden="true">
            <Icon name="woman" />
          </span>
          <p className="t2-wsoon-title">{tr("طلبُ كابتنة… قريباً")}</p>
          <p className="t2-wsoon-body">
            {state.open
              ? tr("نُجهّز الخدمةَ مع أوّل الكابتنات. سجّلي اهتمامكِ ونُخبركِ حين تبدأ.")
              : tr("نُجهّز الخدمةَ مع أوّل الكابتنات، ونُخبركِ حين تبدأ.")}
          </p>
          {state.registered ? (
            <p className="t2-wsoon-ok" role="status">
              <Icon name="check_circle" fill />
              {tr("سجّلنا اهتمامكِ. سنُخبركِ أوّلاً.")}
            </p>
          ) : null}
          {failed ? <NoteT2 tone="danger">{tr("تعذّر التسجيل — أعيدي المحاولة")}</NoteT2> : null}
          <div className="t2-drawer-actions">
            {state.open && !state.registered ? (
              <>
                <button type="button" className="t2-button primary" disabled={busy} aria-busy={busy} onClick={() => void register()}>
                  {busy ? tr("نحفظ…") : tr("سجّلي اهتمامي")}
                </button>
                <button type="button" className="t2-button t2-quiet" onClick={() => setSheet(false)}>
                  {tr("ليس الآن")}
                </button>
              </>
            ) : (
              <button type="button" className="t2-button secondary" onClick={() => setSheet(false)}>
                {tr("حسناً")}
              </button>
            )}
          </div>
        </div>
      </DrawerT2>
    </>
  );
}

/** **RW1 — صفحةُ الخدمة**: ما هي، وما يصدق فيها اليوم، **والتفعيلُ بلمستها** (أو الإيقاف). */
export function WomenServiceT2Screen() {
  const goBack = useGoBack("/account");
  const { user, refreshUser } = useSession();
  const women = useWomenService();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **ورقةُ الإعلان** (§٦٤-ج/٤-٢) — لمن بلغت الصفحةَ برابطٍ ولم تُعلن جنسَها؛ والبطاقةُ في «حسابي» تسألها قبل أن تفتحها
  const [asking, setAsking] = useState(false);

  if (!user) return null;
  // **حيث الخدمةُ مطفأةٌ لا يظهر شيءٌ منها** — ولا صفحةٌ تُبلغ برابط
  if (!women.enabled) return <Navigate to="/account" replace />;

  const on = women.available && women.defaultPreference === "female";

  /** **البابُ نفسُه الذي يكتب به «من يقودني افتراضياً»** (`Profile.tsx`) — والمعروضُ بعده من الجلسة لا من حالٍ محلّية. */
  async function save(next: GenderPreference) {
    setSaving(true);
    setError(null);
    try {
      await updateMe({ ride_gender_preference: next });
      await refreshUser();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر حفظ التفضيل"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="t2 t2-page t2-account t2-wsp pb-nav">
      <SubHeadT2 title={tr("الخدمة النسائية")} onBack={goBack} />

      <section className="t2-whero">
        <span className="t2-whero-stripe" aria-hidden="true" />
        <span className="t2-whero-icon">
          <Icon name="woman" fill />
        </span>
        <h2 className="t2-whero-title">{tr("رحلات بين نساء فقط.")}</h2>
        <p className="t2-whero-body">{tr("كابتنة لراكبة، في كل رحلة تطلبينها من هذه الخدمة.")}</p>
      </section>

      {/* **ما يصدق اليوم وحدَه**: الكبتنةُ مختومةُ الجنس من هويتها بيد المشرف ووثائقُها معتمدة (`dispatch._eligible_levels`)، و«لا كبتنة»
          تُعرض عليها خياراتُها (RW3) ولا يُسنَد كبتنٌ في غيابها */}
      <ul className="t2-wpoints">
        <li>
          <Icon name="verified_user" fill />
          {tr("كل الكابتنات موثّقات الهوية والوثائق.")}
        </li>
        <li>
          <Icon name="front_hand" fill />
          {tr("إن لم تتوفر كابتنة نخبرك أولاً، ولا نرسل كابتناً دون موافقتك.")}
        </li>
      </ul>

      {women.available ? (
        <>
          {on ? (
            <p className="t2-wstate">
              <Icon name="check_circle" fill />
              {tr("الخدمة مفعّلة في حسابك")}
            </p>
          ) : null}
          {on ? (
            <button
              type="button"
              className="t2-button secondary"
              disabled={saving}
              aria-busy={saving}
              onClick={() => void save("any")}
            >
              {saving ? tr("نحفظ…") : tr("إيقاف الخدمة — أقبل أي كابتن")}
            </button>
          ) : (
            <button type="button" className="t2-wbtn" disabled={saving} aria-busy={saving} onClick={() => void save("female")}>
              {saving ? tr("نحفظ…") : tr("تفعيل الخدمة النسائية")}
            </button>
          )}
          <p className="t2-wfine">{tr("تسري على كل طلبٍ لا تختارين فيه غيرها، ولكِ تغييرها لرحلةٍ واحدة من شاشة الطلب.")}</p>
        </>
      ) : user.gender === "male" ? (
        <NoteT2 tone="plain">{tr("الخدمة النسائية للراكبات.")}</NoteT2>
      ) : (
        // **الإعلانُ من هنا مرّةً** (§٦٤-ج/٤-٢، رأسُ الملفّ) — كان «راسلي الدعم» يومَ لم يكن له باب؛ **والدعمُ لتغييره بعدها**
        <div className="t2-callout">
          <Icon name="person" />
          <div className="t2-callout-main">
            <p className="t2-callout-title">{tr("لم يُعلَن جنسٌ في حسابك")}</p>
            <p className="t2-callout-body">
              {tr("تُعرض الخدمة على من أعلنت أنها أنثى. يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.")}
            </p>
            <button type="button" className="t2-callout-open" onClick={() => setAsking(true)}>
              {tr("إعلان الجنس")}
            </button>
          </div>
        </div>
      )}
      {/* **أنثى ⇒ تبقى هنا** — الجلسةُ حُدِّثت فتصير الصفحةُ صفحةَ التفعيل نفسَها؛ ورجلٌ ⇒ «للراكبات» في الورقة ثمّ في الصفحة */}
      <DeclareGenderSheetT2 open={asking} onOpenChange={setAsking} onFemale={() => undefined} />

      {error ? <NoteT2 tone="danger">{error}</NoteT2> : null}
    </div>
  );
}
