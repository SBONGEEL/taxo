package ly.tajora.rider;

import android.app.Activity;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import java.lang.ref.WeakReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * <b>WebView قبل ١٤٠ لا يعرف حواشيَ الشاشة</b> (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث/«إصداراتُ أندرويد المختلفة»): التطبيقُ يرسم حتى الحافّة
 * على كلِّ إصدار ({@code EdgeToEdge.enable})، والصفحةُ تحسب أعلاها وأسفلَها بـ{@code env(safe-area-inset-*)} — <b>وChromium لم يمرّر
 * حواشيَ أشرطة النظام إلى WebView غيرِ ملءِ الشاشة إلا من ١٤٠</b>. فما قبله يُرجع صفراً: <b>العنوانُ تحت الساعة، والشريطُ السفليُّ
 * تحت أزرار النظام</b> — وهو حالُ كلِّ هاتفٍ بأندرويد ٧–٩ (لا يبلغ WebView فيه ١٤٠) ومن لم يحدّث WebView.
 *
 * <p><b>فالأصليُّ يحجز الحواشيَ بنفسه هناك وحدَه</b>: حشوةٌ على حاوية WebView بقدر أشرطة النظام والثقب (ولوحةِ المفاتيح، فلا تُغطّي
 * حقلاً)، والصفحةُ ترى صفراً وتقع بين الشريطين كما يجب؛ <b>وخلفيّةُ الحاوية لونُ التطبيق</b> ({@code --t2-bg} في {@code taxo2/tokens.css})
 * تتبع مظهرَه من {@link SystemBarsPlugin}. <b>وما بلغ ١٤٠ لا يُمسّ</b> — حشوةٌ هناك تُضاعف ما تحسبه الصفحة. ونسخةُ الكابتن حرفاً إلا الحزمة.
 */
final class OldWebViewInsets {

    /** أوّلُ إصدارٍ يمرّر الحواشي إلى كلِّ WebView */
    static final int FIRST_REPORTING = 140;
    static final int LIGHT = 0xFFF4F1EA;
    static final int DARK = 0xFF191B20;

    private static final Pattern CHROME = Pattern.compile("Chrome/(\\d+)");
    private static WeakReference<View> holder = new WeakReference<>(null);

    private OldWebViewInsets() {}

    /** رقمُ الإصدار الأكبر من وكيل المستخدم، أو {@code -1} إن لم يُقرأ */
    static int chromeMajor(String userAgent) {
        if (userAgent == null) return -1;
        Matcher found = CHROME.matcher(userAgent);
        return found.find() ? Integer.parseInt(found.group(1)) : -1;
    }

    /** <b>ما لا يُقرأ يُترك</b> كما كان — حشوةٌ على WebView حديثٍ أسوأُ من لا شيء */
    static boolean needsNativePadding(int major) {
        return major > 0 && major < FIRST_REPORTING;
    }

    static void attach(Activity activity, WebView web, boolean dark) {
        String agent;
        try {
            agent = WebSettings.getDefaultUserAgent(activity);
        } catch (RuntimeException unreadable) {
            return;
        }
        if (!needsNativePadding(chromeMajor(agent))) return;
        if (!(web.getParent() instanceof View)) return;
        View parent = (View) web.getParent();
        holder = new WeakReference<>(parent);
        parent.setBackgroundColor(dark ? DARK : LIGHT);
        ViewCompat.setOnApplyWindowInsetsListener(parent, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            return insets;
        });
        ViewCompat.requestApplyInsets(parent);
    }

    /** لونُ ما تحت الشريطين يتبع مظهرَ التطبيق — يُنادى من خيط الواجهة */
    static void tint(boolean light) {
        View view = holder.get();
        if (view != null) view.setBackgroundColor(light ? LIGHT : DARK);
    }
}
