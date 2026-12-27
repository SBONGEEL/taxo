package ly.tajora.rider;

import android.app.Activity;
import android.view.View;

import androidx.core.view.ViewCompat;

/**
 * <b>زرُّ الصوت ثلاثاً للطوارئ يرى المفتاحَ</b> — مقابلُ {@code MainActivity.dispatchKeyEvent} في التطبيق الحاليّ: يُعدّ ولا يُؤكل، فالصوتُ
 * يتغيّر كما اعتاد صاحبُه. ونشاطُ React Native يولّده البناء فلا يُكتب فيه، فيُسمع المفتاحُ الذي لم تأخذه خانةٌ في الشاشة.
 */
final class KeyWatch {

    private static View watched;

    private KeyWatch() {}

    static void attach(Activity activity) {
        View root = activity.getWindow().getDecorView();
        if (root == watched) return;
        watched = root;
        ViewCompat.addOnUnhandledKeyEventListener(root, (view, event) -> {
            VolumeTriggerPlugin.onKey(event);
            return false;
        });
    }
}
