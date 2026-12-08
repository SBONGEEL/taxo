package ly.tajora.driver;

import android.app.Activity;

import com.google.android.gms.common.api.ResolvableApiException;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.LocationSettingsRequest;
import com.google.android.gms.location.Priority;

/**
 * <b>حوارُ «شغّل الموقع» من النظام</b> (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج ٦، SPEC §١٥٠) — نافذةٌ فوق التطبيق بزرّ «تشغيل»، بدلَ صفحة
 * الإعدادات. <b>وما لا يُحلّ بالحوار</b> (لا خدماتِ Google، أو إعدادٌ لا يُغيَّر) يقع على {@code fallback}: صفحةُ «الموقع» نفسُها.
 */
final class GpsDialog {
    private static final int REQUEST = 7311;

    private GpsDialog() {}

    static boolean show(Activity activity, Runnable fallback) {
        if (activity == null) return false;
        try {
            LocationRequest request = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 10_000L).build();
            LocationSettingsRequest settings = new LocationSettingsRequest.Builder()
                .addLocationRequest(request)
                .setAlwaysShow(true)
                .build();
            LocationServices.getSettingsClient(activity)
                .checkLocationSettings(settings)
                .addOnFailureListener(activity, error -> {
                    if (error instanceof ResolvableApiException) {
                        try {
                            ((ResolvableApiException) error).startResolutionForResult(activity, REQUEST);
                            return;
                        } catch (Exception ignored) {
                            // يقع على الصفحة
                        }
                    }
                    fallback.run();
                });
            return true;
        } catch (Throwable error) {
            return false;
        }
    }
}
