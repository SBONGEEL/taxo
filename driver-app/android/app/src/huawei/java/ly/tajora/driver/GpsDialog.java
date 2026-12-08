package ly.tajora.driver;

import android.app.Activity;

/** **نسخةُ Huawei بلا خدمات Google** (§١٥٠): لا حوار — فيُفتح زرُّ الموقع بصفحته في {@code PermissionsPlugin}. */
final class GpsDialog {
    private GpsDialog() {}

    static boolean show(Activity activity, Runnable fallback) {
        return false;
    }
}
