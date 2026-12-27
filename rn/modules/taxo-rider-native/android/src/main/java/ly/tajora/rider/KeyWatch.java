package ly.tajora.rider;

import android.app.Activity;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;

import androidx.core.view.ViewCompat;

/**
 * <b>زرُّ الصوت ثلاثاً للطوارئ يرى المفتاحَ</b> — مقابلُ {@code MainActivity.dispatchKeyEvent} في التطبيق الحاليّ: يُعدّ ولا يُؤكل، فالصوتُ
 * يتغيّر كما اعتاد صاحبُه. ونشاطُ React Native يولّده البناء فلا يُكتب فيه، فيُسمع المفتاحُ الذي لم تأخذه خانةٌ في الشاشة.
 */
final class KeyWatch {

    /** صامتٌ إلا بطلبٍ من الحاسوب ({@code setprop log.tag.TaxoKeys DEBUG}) — به يُثبَت أن المفتاحَ يصل بلا فتح رسالة. */
    private static final String TAG = "TaxoKeys";

    private static View watched;

    private KeyWatch() {}

    static void attach(Activity activity) {
        View root = activity.getWindow().getDecorView();
        if (root == watched) return;
        watched = root;
        ViewCompat.addOnUnhandledKeyEventListener(root, (view, event) -> {
            if (event.getKeyCode() == KeyEvent.KEYCODE_VOLUME_DOWN && Log.isLoggable(TAG, Log.DEBUG)) {
                Log.d(TAG, "volume-down action=" + event.getAction());
            }
            VolumeTriggerPlugin.onKey(event);
            return false;
        });
    }
}
