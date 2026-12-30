package ly.tajora.driver;

import android.content.Context;

/**
 * <b>ما كان يفعله نشاطُ الغلاف ({@code MainActivity}) عند الإنشاء والظهور والاختفاء</b> — منقولاً سطراً سطراً من
 * {@code driver-app/android/app/src/main/java/ly/tajora/driver/MainActivity.java}، ليناديه جسرُ React Native في اللحظات نفسِها.
 *
 * <p>في هذه الحزمة لأن ما يناديه ({@code TaxoChannels.ensure}، {@code CallAlert.onApp…}) مرئيٌّ داخلها وحدَها.
 * <b>وما يخصّ صفحةَ الويب في الأصل</b> (الحواشي، لونُ الخلفيّة، الافتتاحيّة) لا مكانَ له هنا.
 */
public final class ShellLifecycle {

    private ShellLifecycle() {}

    /** {@code MainActivity.onCreate}: ماسكُ التعطّل أوّلاً، ثمّ القنواتُ قبل أوّل إشعار. */
    public static void onCreate(Context context) {
        NativeCrashPlugin.install(context);
        TaxoChannels.ensure(context);
    }

    /** {@code MainActivity.onPause}: ختمُ آخر ظهور، ثمّ الزرُّ العائم إن كان مطلوباً. */
    public static void onPause(Context context) {
        OfferAlert.markLeftApp(context);
        CallAlert.onAppHidden();
        StatusBubble.showIfWanted(context);
    }

    /** {@code MainActivity.onResume}: العودةُ تطوي ما فوق الشاشة. */
    public static void onResume(Context context) {
        OfferAlert.hide(context);
        CallAlert.onAppShown(context);
        StatusBubble.hide(context);
        // **ويعود الزرُّ الذي أُخفي** — حين يخرج من التطبيق هذه المرّة
        StatusBubble.resetDismissed(context);
    }

    /** <b>أُزيل التطبيقُ من القائمة</b> — الزرُّ يختفي حتى يُفتح التطبيق؛ والمتّصلُ يبقى متّصلاً ({@code OnlineService.onTaskRemoved}). */
    public static void onGone(Context context) {
        StatusBubble.dismiss(context);
    }

    /** {@code MainActivity.onWindowFocusChanged(true)}. */
    public static void onFocused(Context context) {
        CallAlert.onAppFocused(context);
    }
}
