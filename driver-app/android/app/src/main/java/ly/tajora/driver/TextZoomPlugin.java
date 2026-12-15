package ly.tajora.driver;

import android.webkit.WebView;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * <b>النصُّ الكبير</b> (SPEC §١٠٣ C/40) — تكبيرُ نصِّ الواجهة كلِّها بنسبةٍ واحدة ({@code WebSettings.setTextZoom})، فيكبر ما كُتب بالبكسل
 * أيضاً ولا تُمسّ الصور ولا الخريطة. النسبةُ محصورةٌ بين ١٠٠ و١٦٠. نسخةُ التطبيق الآخر حرفاً إلا الحزمة.
 */
@CapacitorPlugin(name = "TextZoom")
public class TextZoomPlugin extends Plugin {

    /** <b>خطُّ الهاتف يُحترم حتى ١٣٠٪</b> (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث — «الخط الكبير والأكبر من إعدادات الهاتف»): كان {@code set(100)} يطغى على
     * تكبير النظام فلا يكبر نصُّ TAXO مهما اختار المستخدم. والسقفُ ١٣٠ — نسبةُ «النصّ الكبير» في التطبيق نفسُها، وبها قيست الشاشاتُ كلُّها؛
     * وما فوقها في النظام (أندرويد ١٤ حتى ٢٠٠٪) يُقرأ ١٣٠. خالصةٌ ومختبَرة. */
    static int withSystem(int percent, float fontScale) {
        int system = Math.round(fontScale * 100f);
        return clamp(Math.max(percent, Math.min(SYSTEM_CAP, system)));
    }

    static final int SYSTEM_CAP = 130;

    /** خالصةٌ ومختبَرة: النسبةُ بحدّيها. */
    static int clamp(Integer percent) {
        if (percent == null) return 100;
        return Math.max(100, Math.min(160, percent));
    }

    @PluginMethod
    public void set(PluginCall call) {
        int percent = clamp(call.getInt("percent"));
        getActivity().runOnUiThread(() -> {
            WebView view = getBridge().getWebView();
            float fontScale = getContext().getResources().getConfiguration().fontScale;
            if (view != null) view.getSettings().setTextZoom(withSystem(percent, fontScale));
            call.resolve();
        });
    }
}
