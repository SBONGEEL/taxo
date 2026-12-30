package ly.tajora.rider;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.Map;

/**
 * <b>بياناتُ ودجات الراكب على الهاتف</b> (أمرُ الودجات، ٢٠٢٦-١٢-٣٠). ما تعرضه يكتبه التطبيقُ حين يُفتح ويعود ({@code lib/widget-feed.ts}) ومعه
 * وقتُه؛ <b>ورحلتُه الآن تتبع إشعاراتِ الخادم والتطبيقُ مغلق</b>. ورمزُ جلسة الراكب لا يُحفظ هنا، فلا نداءَ للخادم من الودجة.
 */
final class WidgetFeed {

    private WidgetFeed() {}

    private static final String[] PERSONAL = {"w_feed", "rider_ride", "rider_ride_at", "rider_ride_route", "rider_ride_photo", "rider_places", "rider_recent", "w_women"};

    /** من خرج من حسابه لا يبقى له شيءٌ على الشاشة. */
    static void clear(SharedPreferences.Editor e) {
        for (String key : PERSONAL) e.remove(key);
    }

    /** نداءُ النظام كلَّ نصف ساعة: لا قراءةَ من الخادم هنا — تُعاد الرسمةُ فيتبع الموعدُ والذكيُّ ساعةَ الهاتف. */
    static void refresh(Context context, Runnable done) {
        if (done != null) done.run();
    }

    /** خالصة: طورُ الرحلة من نوع الإشعار — و{@code ""} انتهت، و{@code null} لا يخصّها. */
    static String phase(String type) {
        if (type == null) return null;
        switch (type) {
            case "driver_assigned":
            case "driver_approaching": return "assigned";
            case "driver_arrived": return "arrived";
            case "ride_started": return "in_progress";
            case "ride_completed":
            case "ride_cancelled": return "";
            default: return null;
        }
    }

    static void fromPush(Context c, Map<String, String> data) {
        String id = data.get("ride_id");
        String phase = phase(data.get("type"));
        if (phase == null || id == null || id.isEmpty()) return;
        SharedPreferences p = c.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("signed_in", false) || !p.getBoolean("rider_widgets_plus", false)) return;
        JSONObject ride = TaxoWidgets.json(p, "rider_ride");
        boolean same = ride != null && id.equals(ride.optString("id"));
        SharedPreferences.Editor e = p.edit();
        if (phase.isEmpty()) {
            if (!same) return;
            e.remove("rider_ride").remove("rider_ride_at");
        } else {
            try {
                JSONObject next = same ? ride : new JSONObject().put("id", id);
                next.put("phase", phase).put("eta_min", -1);
                put(next, "driver", first(data.get("driver_name")));
                put(next, "car", data.get("vehicle"));
                // مركبةُ الإشعار تحمل لونَها — وإلا قيل «أبيض أبيض»
                if (data.get("vehicle") != null && !data.get("vehicle").isEmpty()) next.put("color", "");
                put(next, "plate", data.get("plate"));
                e.putString("rider_ride", next.toString()).putString("rider_ride_at", String.valueOf(System.currentTimeMillis()));
            } catch (org.json.JSONException impossible) {
                return;
            }
        }
        e.apply();
        LauncherPlugin.wake(c);
    }

    private static void put(JSONObject to, String key, String value) throws org.json.JSONException {
        if (value != null && !value.isEmpty()) to.put(key, value);
    }

    /** الاسمُ الأوّلُ وحدَه */
    static String first(String name) {
        return name == null ? "" : name.trim().split("\\s+")[0];
    }
}
