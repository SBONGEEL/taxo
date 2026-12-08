/** **شاشةُ أذوناتٍ حالٌ لا معالج** (قرارُ المالك 2026-08-30).
 *
 * وثلاثةُ ما حسمه، مبنيّةً كما قالها:
 *
 * 1. **حالُ المنصّة حيّة**: تُقرأ من النظام في كلِّ فتحةٍ ولا تُحفظ إجابةٌ
 *    قديمة — **لأن المستخدمَ يسحب الإذنَ من إعدادات الهاتف ولا يمرّ بنا**،
 *    فذاكرةٌ عن إذنٍ مُنح أمسِ تكذب اليوم. **ومعالجُ خطواتٍ يُعرض مرّةً عند
 *    التسجيل يجعل من سحب إذناً بعد شهرٍ بلا شاشةٍ تخبره.**
 * 2. **والطلبُ في سياقه**: كلُّ سطرٍ يقول ما ينكسر بغيابه بعينه، لا «التطبيق
 *    يحتاج أذونات».
 * 3. **ومانعٌ يفترق عن ناصح**: ما بلا يقف العملُ يُعرض أحمرَ في الأعلى، وما
 *    يُضعفه دونه يُعرض تنبيهاً — **ورتبةٌ واحدةٌ للكلِّ تجعل الحرجَ يُقرأ
 *    اقتراحاً**.
 *
 * **ولا يُدَّعى أنّ إعدادات المصنّع ضُبطت**: لا API يقرأ «التشغيل التلقائيّ»
 * ولا قوائمَ سامسونغ البيضاء — والجسرُ يعلن ذلك (`manufacturerSettingsKnown`
 * دائماً `false`)، **والادّعاءُ أسوأُ من السكوت** لأنه يوقف صاحبَه عن البحث
 * حين ينقطع عمله.
 *
 * **بلغة TAXO 2.0** «C27» (`design/t2-new/captain/C27*.dc.html`): المانعُ في الأعلى **بلاغُ الرئيسية نفسُه** (`t2-callout`،
 * `PermissionNotice`)، **وأيقوناتُ الأذونات أيقوناتُ جولة أوّل فتح** (`PermissionsIntro`) في صفِّ «C12» بنبرة حاله ووسمه،
 * **وزرُّ المنح زرُّ «ارفع الوثيقة»**. والنصوصُ والتصنيفُ من `lib/permission-rows` كما هي.
 */

import { useCallback, useEffect, useState } from "react";

import {
  alertsAvailable,
  permissionStatus,
  type PermissionStatus,
} from "@/lib/offer-alert";
import { REPORT_KEY, ROWS } from "@/lib/permission-rows";
import { useFeature } from "@/lib/config";
import { useDriver } from "@/lib/driver";
import {
  PERMISSION_META,
  centerAvailable,
  openPermission,
  readBrand,
  readLocationSignals,
  readPermissions,
  type OpenedAt,
  type PermissionKey,
  type PermissionState,
} from "@/lib/permissions-center";
import { PermissionHint, ReadinessBar } from "@/components/PermissionHint";
import { enableLocationServices, enablePermission, hintFor, type Hint } from "@/lib/permission-enable";
import { BRAND_LABEL, BRAND_STEPS, brandOf, type BrandKey } from "@/lib/brand-battery";
import { useGoBack } from "@/lib/back";
import { Icon } from "@/taxo2";

import "@/screens/t2/account.css"; import { tr } from "@/lib/i18n";

/** أيقونةُ كلِّ إذن — **أيقوناتُ الجولة** (`PermissionsIntro::STEP_ICON`) وما ليس فيها بمعناه، بالمفتاح لا بالترتيب. */
const ROW_ICON: Record<string, string> = {
  location: "location_on",
  notifications: "notifications",
  offerChannel: "notifications_active",
  backgroundLocation: "my_location",
  batteryUnrestricted: "battery_charging_full",
  overlay: "layers",
  fullScreenIntent: "open_in_full",
};

export function PermissionsScreen() {
  const goBack = useGoBack("/account");
  const [state, setState] = useState<PermissionStatus | null>(null);
  // **صانعُ الهاتف** (البند ٢٠) — ومنه خطواتُ البطارية، ويختار صاحبُه غيرَه إن أخطأ الجسر
  const [brand, setBrand] = useState<BrandKey>("other");
  const [brandRaw, setBrandRaw] = useState("");
  useEffect(() => {
    void readBrand().then((raw) => {
      setBrandRaw(raw);
      setBrand(brandOf(raw));
    });
  }, []);
  // **زرُّ الموقع في الهاتف** (GPS) — ليس إذناً، فصفُّه يظهر حين يُعرف أنه مطفأ وحدَه (§١٥٠)
  const [gps, setGps] = useState<PermissionState>("unknown");
  const [pending, setPending] = useState<{ hint: Hint; key: PermissionKey } | null>(null);
  const [checked, setChecked] = useState(false);

  const read = useCallback(async () => {
    setState(await permissionStatus());
    setGps((await readLocationSignals()).services);
    setChecked(true);
  }, []);

  useEffect(() => {
    void read();
    // **تُقرأ ثانيةً عند العودة من إعدادات النظام**: المستخدم يمنح الإذن
    // هناك ولا يمرّ بنا — وشاشةٌ تعرض ما قرأته قبل خروجه تكذب عليه.
    const onShow = () => {
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [read]);

  // **التشغيلُ التلقائيُّ في صفحة المصنّع** (SPEC §١٠٣/٢٨) — خلف `permissions_center`، ولا يظهر إلا حيث يعرف الملحقُ صفحةَ مصنّعه.
  // **ولا يُدّعى ضبطُه**: حالُه «لا يُعرف» كما كان، والزرُّ يفتح الصفحةَ ويقول أين وقع الفتح.
  const { profile } = useDriver();
  const centerOn = useFeature(profile?.user.country_code, "permissions_center");
  const [autostart, setAutostart] = useState(false);
  const [openedAt, setOpenedAt] = useState<OpenedAt | null>(null);
  useEffect(() => {
    if (!centerOn) return;
    void readPermissions().then((rows) => setAutostart(rows.some((row) => row.key === "autostart")));
  }, [centerOn]);

  /** **«تفعيل»** (§١٥٠): تلميحٌ مرئيٌّ إن احتاجت صفحةُ النظام اختياراً، ثمّ حوارُ النظام أو الصفحةُ بعينها؛ والغلافُ الأقدمُ كما كان */
  async function activate(rowKey: string, fallback?: () => Promise<void>) {
    const key = REPORT_KEY[rowKey];
    if (!key || !centerAvailable()) {
      await fallback?.();
      return;
    }
    const hint = hintFor(key, brandRaw);
    if (hint) {
      setPending({ hint, key });
      return;
    }
    await enablePermission(key);
    void read();
  }

  function go() {
    const target = pending;
    setPending(null);
    if (!target) return;
    if (target.key === "autostart") void openPermission("autostart").then(setOpenedAt);
    else void enablePermission(target.key).then(() => read());
  }

  const missing = state
    ? ROWS.filter((row) => !row.read(state) && row.severity === "blocking")
    : [];

  return (
    <div className="t2 t2-ax t2-perm">
      <div className="t2-ax-scroll">
        <div className="t2-head">
          <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={() => goBack()}>
            <Icon name="arrow_forward" />
          </button>
          <h1 className="t2-title">{tr("جاهزية التطبيق")}</h1>
        </div>

        {!alertsAvailable() ? (
          <section className="t2-callout">
            <Icon name="info" fill className="muted" />
            <p className="t2-perm-msg">
              {tr("هذه الشاشة تقرأ أذونات الهاتف، وأنت تفتح التطبيق من المتصفّح — فلا شيء هنا يُقرأ. افتحها من تطبيق الكابتن المثبَّت.")}

            </p>
          </section>
        ) : null}

        {alertsAvailable() && checked && state === null ? (
          <section className="t2-callout warn">
            <Icon name="info" fill />
            <p className="t2-perm-msg warn">
              {tr("تعذّرت قراءة حال الأذونات من النظام. لا يعني ذلك أنّها ممنوحة ولا أنّها ممنوعة — أعد فتح الشاشة، وإن تكرّر فافتح إعدادات التطبيق.")}

            </p>
          </section>
        ) : null}

        {state ? (
          <>
            {/* **المانعُ في الأعلى ومنفصلٌ** — ورتبةٌ واحدةٌ للكلِّ تجعل الحرجَ
                يُقرأ اقتراحاً */}
            <ReadinessBar
              done={ROWS.filter((row) => row.read(state)).length + (gps === "on" ? 1 : 0)}
              total={ROWS.length + (gps === "unknown" ? 0 : 1)}
            />
            {gps === "off" ? (
              <div className="t2-perm-row blocking">
                <div className="t2-perm-top">
                  <span className="t2-ax-tile danger" aria-hidden="true">
                    <Icon name="location_on" />
                  </span>
                  <span className="t2-perm-label">{tr("الموقع في الهاتف مطفأ")}</span>
                  <span className="t2-chip danger">{tr("مطلوب")}</span>
                </div>
                <p className="t2-perm-why">{tr("زرّ الموقع (GPS) في الهاتف مطفأ، فلا يُعرف مكانك ولو مُنح الإذن.")}</p>
                <button type="button" className="t2-perm-open" onClick={() => void enableLocationServices().then(() => read())}>
                  {tr("تفعيل")}
                </button>
              </div>
            ) : null}
            {missing.length > 0 ? (
              <section className="t2-callout danger" role="alert">
                <Icon name="error" fill />
                <div className="t2-callout-main">
                  <h2 className="t2-callout-title">{tr("لا تصلك طلبات الآن")}</h2>
                  <p className="t2-callout-body">
                    {missing.map((row) => row.label).join(" · ")}{" "}{tr("— امنح ما ينقص أدناه ثم عد.")}

                  </p>
                </div>
              </section>
            ) : (
              <section className="t2-callout ok">
                <Icon name="check_circle" fill />
                <div className="t2-callout-main">
                  <h2 className="t2-callout-title t2-perm-ok-title">{tr("كل ما يلزم ممنوح")}</h2>
                  <p className="t2-callout-body">
                    {tr("لا شيء يمنع وصول الطلبات إليك من جهة الأذونات.")}
                  </p>
                </div>
              </section>
            )}

            <div className="t2-perm-list">
              {ROWS.map((row) => {
                const on = row.read(state);
                const tone = on ? "ok" : row.severity === "blocking" ? "danger" : "warn";
                return (
                  <div
                    key={row.key}
                    className={!on && row.severity === "blocking" ? "t2-perm-row blocking" : "t2-perm-row"}
                  >
                    <div className="t2-perm-top">
                      <span className={`t2-ax-tile ${tone}`} aria-hidden="true">
                        <Icon name={ROW_ICON[row.key] ?? "verified_user"} />
                      </span>
                      <span className="t2-perm-label">{row.label}</span>
                      <span className={`t2-chip ${tone}`}>
                        {on
                          ? tr("ممنوح")
                          : row.severity === "blocking"
                            ? tr("مطلوب")
                            : tr("مستحسن")}
                      </span>
                    </div>
                    <p className="t2-perm-why">{row.why}</p>
                    {!on && row.open ? (
                      <button
                        type="button"
                        onClick={() => void activate(row.key, row.open)}
                        className="t2-perm-open"
                      >
                        {tr("تفعيل")}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* **ما لا نعرفه يُقال «لا نعرف»** — ولا يُدَّعى ضبطُه.
                **والسطرُ مشروطٌ بالحقل لا مكتوبٌ دائماً**: يومَ يفتح أندرويد
                باباً يقرأ إعداداتِ المصنّع يصير الحقلُ `true` **فيختفي السطرُ
                من نفسه** — ونصٌّ ثابتٌ كان سيبقى يعتذر عن شيءٍ صار معروفاً. */}
            {centerOn && autostart ? (
              <div className="t2-perm-row">
                <div className="t2-perm-top">
                  <span className="t2-ax-tile warn" aria-hidden="true">
                    <Icon name="battery_charging_full" />
                  </span>
                  <span className="t2-perm-label">{tr(PERMISSION_META.autostart.label)}</span>
                  <span className="t2-chip warn">{tr("تحقّق منه")}</span>
                </div>
                <p className="t2-perm-why">{tr(PERMISSION_META.autostart.why.driver)}</p>
                <button
                  type="button"
                  className="t2-perm-open"
                  onClick={() => {
                    const hint = hintFor("autostart", brandRaw);
                    if (hint) setPending({ hint, key: "autostart" });
                    else void openPermission("autostart").then(setOpenedAt);
                  }}
                >
                  {tr("افتح صفحة التشغيل التلقائي")}
                </button>
                {openedAt === "details" || openedAt === "none" ? (
                  <ol className="t2-perm-why">
                    {PERMISSION_META.autostart.steps.map((step) => (
                      <li key={step}>{tr(step)}</li>
                    ))}
                  </ol>
                ) : null}
              </div>
            ) : null}

            <div className="t2-perm-maker">
              <p className="t2-ax-fine">{tr("حتى لا تصير «غير متّصل» والتطبيق في الخلفية — خطوات البطارية لهاتفك:")}</p>
              <select
                aria-label={tr("نوع الهاتف")}
                value={brand}
                onChange={(event) => setBrand(event.target.value as BrandKey)}
              >
                {(Object.keys(BRAND_LABEL) as BrandKey[]).map((key) => (
                  <option key={key} value={key}>
                    {tr(BRAND_LABEL[key])}
                  </option>
                ))}
              </select>
              <ol className="t2-perm-why">
                {BRAND_STEPS[brand].map((step) => (
                  <li key={step}>{tr(step)}</li>
                ))}
              </ol>
            </div>

            {!state.manufacturerSettingsKnown ? (
              <p className="t2-ax-fine t2-perm-maker">
                <Icon name="info" />
                <span>
                  {tr("وإعدادات المصنّع لا يقرؤها التطبيق ولا يعرف حالها: «التشغيل التلقائيّ» و«توفير الطاقة الخاص» في هواتف سامسونغ وشاومي وهواوي تُوقف الخدمة بلا أن يظهر لنا شيء. فإن انقطع عملك ولا شيء هنا أحمر، فابحث عنها في إعدادات هاتفك.")}



                </span>
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      <PermissionHint hint={pending?.hint ?? null} onGo={go} onClose={() => setPending(null)} />
    </div>
  );
}
