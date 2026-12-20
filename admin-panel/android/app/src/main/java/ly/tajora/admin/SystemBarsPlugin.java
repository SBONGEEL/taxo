package ly.tajora.admin;

import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * <b>أيقوناتُ شريط النظام تتبع مظهرَ اللوحة</b> (أمرُ المالك ٢٠/١٢، قِيس على S21 بالإصدار 1837): {@code MainActivity} يضبطها فاتحةً دائماً
 * ({@code SystemBarStyle.dark}) لأن اللوحةَ ليليّةٌ افتراضاً — <b>فمن اختار «فاتح» رأى الساعةَ والبطاريّةَ بيضاءَ على أرضٍ كريميّة لا تكاد تُقرأ</b>.
 * فالصفحةُ تُبلغ مظهرَها هنا عند كلِّ تبديل وعند العودة إلى التطبيق، <b>ويُعاد آخرُ ما أُبلغ عند كلِّ {@code onResume}</b> — فلا يعيده النظامُ
 * إلى ضبط الإقلاع حين يتبدّل ليلُ الهاتف ونهارُه. نسخةُ ملحق تطبيقَي الراكب والكابتن إلا حشوةَ WebView القديم (لا يحتاجها هذا الغلاف).
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    /** آخرُ مظهرٍ أبلغته الصفحة — {@code null} قبل أوّل إبلاغ (يبقى ضبطُ الإقلاع) */
    private static Boolean lastLight = null;

    @PluginMethod
    public void setLight(PluginCall call) {
        boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
        lastLight = light;
        getActivity().runOnUiThread(() -> {
            apply(getActivity().getWindow(), light);
            call.resolve();
        });
    }

    /** <b>عاد التطبيقُ أمامَ صاحبه</b> — يُعاد آخرُ مظهرٍ أبلغته الصفحة (من {@code MainActivity.onResume}) */
    static void reapply(Window window) {
        if (lastLight != null && window != null) apply(window, lastLight);
    }

    private static void apply(Window window, boolean light) {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setAppearanceLightStatusBars(light);
        bars.setAppearanceLightNavigationBars(light);
    }
}
