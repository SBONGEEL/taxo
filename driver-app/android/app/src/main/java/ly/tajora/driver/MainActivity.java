package ly.tajora.driver;

import android.graphics.Color;
import android.os.Bundle;

import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;

import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * <b>بعد قائمة الملحقات المولَّدة وقبل بناء الجسر</b> — موضعُ ما يحلّ محلَّ ملحقٍ مولَّدٍ باسمه (نسخةُ Huawei: ملحقُ الإشعارات بـHMS).
     * {@code BridgeActivity.onCreate} يضيف القائمةَ ثمّ ينادي {@code load()}، فما يُسجَّل هنا يأتي آخراً ويغلب. <b>وفي نكهات Google فارغ.</b>
     */
    @Override
    protected void load() {
        FlavorPlugins.late(this);
        super.load();
    }
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // **التسجيلُ قبل `super`**: الجسرُ يُبنى داخل `super.onCreate`، وما
        // يُسجَّل بعده لا يجده الويبُ حين ينادي — عطبٌ صامتٌ لا استثناءَ له
        registerPlugin(OnlinePlugin.class);
        registerPlugin(OfferAlertPlugin.class);
        // **رمزُ الجلسة على القرص قبل «حُفظ»** (§٢٣.٢-أ)
        registerPlugin(SecureFlushPlugin.class);
        // **تقييمُ المتجر داخل التطبيق** (البند ٦) — النافذةُ الأصليّة من Google Play
        registerPlugin(InAppReviewPlugin.class);
        // **منعُ اللقطات في المحفظة** (SPEC §١٠٣ B/26)
        registerPlugin(ScreenSecurePlugin.class);
        // **ملءُ رمز التحقّق من الرسالة** (SPEC §١٠٣ B/23)
        registerPlugin(SmsConsentPlugin.class);
        // **النصُّ الكبير** (SPEC §١٠٣ C/40)
        registerPlugin(TextZoomPlugin.class);
        // **أيقوناتُ شريط النظام بمظهر التطبيق** (قِيس على S21 ٢٠٢٦-١١-٢٠)
        registerPlugin(SystemBarsPlugin.class);
        // **مكالمةُ الرحلة يعرفها النظام** (SPEC §١٠٣ B/27) — البلوتوثُ والسيّارةُ وأزرارُ السمّاعة
        registerPlugin(CallBridgePlugin.class);
        // **تعطّلُ أندرويد الأصليّ يصل اللوحة** (SPEC §١٠٣ C/41) — الماسكُ أوّلاً، ثمّ الملحقُ الذي يسلّمه للويب
        NativeCrashPlugin.install(this);
        registerPlugin(NativeCrashPlugin.class);
        // **«يوجد تحديث» من Google Play** (SPEC §١٠٣ A/8) — الحكمُ من لوحة الإصدارات، والتنفيذُ من Play إن قدر
        registerPlugin(AppUpdatePlugin.class);
        // **مركزُ الأذونات** (SPEC §١٠٣ المرحلة A/28) — الحالُ الحيّ وصفحةُ النظام الدقيقة لكلِّ إذن
        registerPlugin(PermissionsPlugin.class);
        // **المُطلِق** (SPEC §١٠٣ المرحلة A/4–6، 10) — الاختصاراتُ والبلاطةُ والأداةُ تحمل فعلاً ينفّذه الويب
        registerPlugin(LauncherPlugin.class);
        // **مُحيلُ التثبيت** — رمزُ رابط التتبّع `/k/<الرمز>` (§١٤١)
        registerPlugin(InstallReferrerPlugin.class);
        // **«حفظ في المعرض» و«مشاركة» بالملفّ** (§١٤٩) — بطاقاتُ المؤسِّس وشهادتُه بدقّتها
        registerPlugin(MediaSavePlugin.class);
        // **القنواتُ قبل أوّل إشعار** (§٦١-ل/٣): ما يصل والتطبيقُ مغلقٌ يرسمه النظامُ
        // بقناته، **وقناةٌ لم تُنشأ تُسقطه إلى الاحتياطية بلا صوتها**
        TaxoChannels.ensure(this);
        // **إضافاتُ النكهة** (نسخةُ Huawei: رمزُ HMS Push) — فارغةٌ في نكهات Google
        FlavorPlugins.register(this);
        super.onCreate(savedInstanceState);
        // **العرضُ حتى الحافّة على كلِّ إصدار** (ملاحظةُ Google على 960، CODE-HEALTH ٤-٢): أندرويد ١٥+ يفرضه أصلاً بهدف SDK 35+،
        // **فيُفعَّل لما دونه أيضاً** فيرى الجميعُ الشكلَ نفسَه — والصفحةُ تحسب حواشيها بـ`env(safe-area-inset-*)`.
        // **وبعد `super` لا قبله** (قِيس على المحاكي ٢٠٢٦-١٠-٢٩): قبله يُنشئ النافذةَ بسمة الإقلاع قبل أن يضبط الجسرُ
        // سمةَ «بلا شريط»، **فيظهر شريطُ إجراءاتٍ باسم التطبيق فوق الصفحة**
        // **والأيقوناتُ فاتحةٌ دائماً** (قِيس على المحاكي ٢٠٢٦-١٠-٢٩): التطبيقُ ليليٌّ افتراضاً، والنمطُ التلقائيُّ يتبع وضعَ الهاتف —
        // فهاتفٌ بالوضع الفاتح يرسم أيقوناتٍ داكنةً فوق خلفيةٍ داكنةٍ فلا تُرى الساعةُ ولا البطارية
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        // **وWebView قبل ١٤٠ لا يعرف الحواشي** فيحجزها الأصليُّ هناك وحدَه (`OldWebViewInsets`) — داكنٌ حتى تُبلغ الصفحةُ مظهرَها
        OldWebViewInsets.attach(this, getBridge().getWebView(), true);
        // **لا سوادَ بين نافذة الإقلاع وأوّل رسمٍ للصفحة** (بلاغُ المالك ٢٠٢٦-١٠-٠٦، قِيس على S21):
        // نافذةُ الإقلاع تزول عند أوّل إطارٍ للنشاط، **والويبُ لم يرسم بعد** — فكان يُرى سوادُه الافتراضيّ
        // في الوضع الليليّ (أبيضُه في النهاريّ) **٠٫٨–١٫٣ ثانيةً** بين لون الإقلاع وأوّل رسمٍ لـ`index.html`.
        // **فخلفيّتُه لونُ الإقلاع نفسُه** (`launch_background`، ويتبع وضعَ النظام كما تتبعه النافذة)، **وإطارُ
        // الإقلاع في الصفحة على اللون نفسِه** — فلا يُرى انتقالٌ حتى تبدأ الحركة.
        // ولا خطّافَ في Capacitor 7 لـ«أوّل رسم» يُبقي النافذةَ إلى حينه، **فاللونُ هو ما يُملك هنا**
        getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.launch_background));
        // **وما بقي من الانتظار يملؤه افتتاحُ الافتتاحيّة نفسِها** لا لونٌ فارغ (البند ٢، ٢٠٢٦-١٢-١٠) — `SplashDots`
        SplashDots.attach(this, getBridge().getWebView());
    }

    /**
     * <b>ختمُ آخر ظهورٍ لشاشتنا</b> — وبه يفرّق {@link OfferAlert} بين «في
     * تطبيقٍ آخر» (ورقةٌ سفليّة، الشاشة ٠٢) و«خارج التطبيق تماماً» (فقاعة،
     * الشاشة ٠٤).
     *
     * <p><b>وهي إشارةٌ لا يقين</b>: أندرويد لا يقول أيُّ تطبيقٍ في المقدّمة
     * بلا {@code PACKAGE_USAGE_STATS}، <b>وقربُ العهد أقربُ ما يُتاح</b> إلى
     * ما رسمه التصميم — وحدُّها مكتوبٌ في {@link OfferAlert} وفي ملفّ التصميم.
     */
    @Override
    public void onPause() {
        super.onPause();
        OfferAlert.markLeftApp(this);
        CallAlert.onAppHidden();
        // **فقاعةُ الحال** (§١٠٣ A/1) — خارجَ التطبيق والكبتنُ متّصلٌ ومفتاحُها مشتعل
        StatusBubble.showIfWanted(this);
    }

    /**
     * <b>وعودتُه إلى الشاشة تطوي ما فوقها</b>: من فتح التطبيق يرى البطاقةَ
     * داخله (الشاشة ٠١)، <b>وورقةٌ أو فقاعةٌ باقيةٌ فوقها تُقرأ طلباً ثانياً</b>
     * — وهو نصُّ «أوّلُ طريقةٍ متاحةٍ تُستعمل والبقيّةُ تُلغى».
     *
     * <p><b>ورنينُ المكالمة كذلك</b> (§٦٦-ج/١٧): الشاشةُ ترنّ بعد الآن، فرنينان لمكالمةٍ واحدةٍ لا يُسمعان —
     * <b>إلا خلف القفل</b>: ملءُ الشاشة قد يُطلق هذا النشاطَ والهاتفُ مقفل، ورنينٌ يسكت قبل أن يُرى لا رنين.
     */
    @Override
    public void onResume() {
        super.onResume();
        OfferAlert.hide(this);
        CallAlert.onAppShown(this);
        StatusBubble.hide(this);
        StatusBubble.resetDismissed(this);
    }

    /**
     * <b>وفتحُ القفل والتطبيقُ أمامه يطوي رنينَ المكالمة أيضاً</b> ({@link CallAlert#onAppFocused}): {@code onResume} قد يقع
     * والقفلُ لم يزل بعد فيتخطّى الطيّ، <b>ولا يتكرّر حين يزول</b> — والتركيزُ لا يُنال إلا بعده. <b>وتنبيهُ الطلب لا يُمسّ هنا</b>:
     * طيُّه في {@code onResume} كما كان.
     */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) CallAlert.onAppFocused(this);
    }
}
