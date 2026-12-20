package ly.tajora.admin;

import android.graphics.Color;
import android.os.Bundle;

import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // **الملحقُ قبل الجسر** — Capacitor يسجّل ملحقاتِ الحزمة عند الإنشاء، وما يُسجَّل بعده لا تراه الصفحة
        registerPlugin(AdminAlertsPlugin.class);
        // **ما يخصّ الهاتف** (تطبيقُ المشرف ٠٧/١٢، البند ٣): القفلُ والاختصاراتُ والودجة
        registerPlugin(AdminDevicePlugin.class);
        // حفظُ بطاقات المؤسِّس ومشاركتُها وفتحُها (الأمرُ الخامسَ عشر/١) — WebView لا ينفّذ رابطَ download.
        registerPlugin(MediaSavePlugin.class);
        // «افتح بأي واتساب؟» و«الاتصال من أي شريحة؟» في ملفّ المستخدم (أمرُ المالك ١٣/١٢)
        registerPlugin(ContactAppsPlugin.class);
        // **أيقوناتُ شريط النظام تتبع مظهرَ اللوحة** (أمرُ المالك ٢٠/١٢): داكنةٌ في الفاتح وفاتحةٌ في الداكن
        registerPlugin(SystemBarsPlugin.class);
        // **قنواتُ الفئات قبل أوّل إشعار** (SPEC §٨١/١١): قناةٌ لم تُنشأ تُسقط الإشعارَ إلى الاحتياطية بلا صوتها
        AdminChannels.ensure(this);
        super.onCreate(savedInstanceState);
        // **العرضُ حتى الحافّة على كلِّ إصدار** (ملاحظةُ Google على 960، CODE-HEALTH ٤-٢): أندرويد ١٥+ يفرضه أصلاً بهدف SDK 35+،
        // **فيُفعَّل لما دونه أيضاً** فيرى الجميعُ الشكلَ نفسَه — والصفحةُ تحسب حواشيها بـ`env(safe-area-inset-*)`.
        // **وبعد `super` لا قبله** (قِيس على المحاكي ٢٠٢٦-١٠-٢٩): قبله يُنشئ النافذةَ بسمة الإقلاع قبل أن يضبط الجسرُ
        // سمةَ «بلا شريط»، **فيظهر شريطُ إجراءاتٍ باسم التطبيق فوق الصفحة**
        // **والأيقوناتُ فاتحةٌ دائماً** (قِيس على المحاكي ٢٠٢٦-١٠-٢٩): التطبيقُ ليليٌّ افتراضاً، والنمطُ التلقائيُّ يتبع وضعَ الهاتف —
        // فهاتفٌ بالوضع الفاتح يرسم أيقوناتٍ داكنةً فوق خلفيةٍ داكنةٍ فلا تُرى الساعةُ ولا البطارية
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        // **قفلُ البصمة** (تطبيقُ المشرف ٠٧/١٢، البند ٣) — بعد الجسر، فغطاؤه فوق الصفحة لا تحتها
        lock = new AppLock(this);
        AdminDevicePlugin.lock = lock;
    }

    private AppLock lock;

    /** <b>التطبيقُ أمامَ صاحبه</b> — الجرسُ يعرض ما يصل ويعزف صوتَه، فلا يرسمه {@link AdminAlertService} مرّةً ثانية. */
    @Override
    public void onResume() {
        super.onResume();
        AdminAlertsPlugin.inFront = true;
        if (lock != null) lock.onResume();
        // **لونُ أيقونات الشريط كما أبلغته الصفحةُ آخرَ مرّة** — لا ضبطُ الإقلاع بعد تبدّل وضع الهاتف
        SystemBarsPlugin.reapply(getWindow());
    }

    @Override
    public void onPause() {
        super.onPause();
        AdminAlertsPlugin.inFront = false;
        if (lock != null) lock.onPause();
    }
}
