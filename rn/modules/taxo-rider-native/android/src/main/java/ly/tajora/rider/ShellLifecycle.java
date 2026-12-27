package ly.tajora.rider;

import android.app.Activity;
import android.content.Context;

/**
 * <b>ما كان يفعله نشاطُ الغلاف ({@code MainActivity}) عند الإنشاء والظهور والاختفاء</b> — منقولاً سطراً سطراً من
 * {@code customer-app/android/app/src/main/java/ly/tajora/rider/MainActivity.java}، ليناديه جسرُ React Native في اللحظات نفسِها.
 *
 * <p>في هذه الحزمة لأن ما يناديه مرئيٌّ داخلها وحدَها. <b>وما يخصّ صفحةَ الويب في الأصل</b> لا مكانَ له هنا.
 */
public final class ShellLifecycle {

    private ShellLifecycle() {}

    /** {@code MainActivity.onCreate}: ماسكُ التعطّل أوّلاً، ثمّ القنواتُ قبل أوّل إشعار. */
    public static void onCreate(Context context) {
        NativeCrashPlugin.install(context);
        TaxoChannels.ensure(context);
    }

    /** {@code MainActivity.onPause}: مكالمةٌ ترنّ بعدها يرسمها الأصليّ، والفقاعةُ تظهر أثناء البحث والرحلة وحدَهما. */
    public static void onPause(Context context) {
        CallAlert.onAppHidden();
        RiderBubble.onAppHidden(context);
    }

    /** {@code MainActivity.onResume}: الرنينُ يُطوى، والفقاعةُ تختفي والتطبيقُ مفتوح. */
    public static void onResume(Context context) {
        CallAlert.onAppShown(context);
        RiderBubble.onAppShown(context);
        if (context instanceof Activity) KeyWatch.attach((Activity) context);
    }
}
