package ly.tajora.driver;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * <b>أرقامُ ودجات الكابتن من الخادم ومعها وقتُها</b> (أمرُ الودجات، ٢٠٢٦-١٢-٣٠) — تُقرأ والتطبيقُ مغلقٌ أيضاً: كلَّ نصف ساعةٍ بنداء النظام
 * (أقلُّ ما يسمح به، فلا تستنزف البطّاريّة)، وحين يتغيّر حالٌ في التطبيق، لا أكثرَ من مرّةٍ في الدقيقة، <b>ولا شيءَ بلا ودجةٍ على الشاشة</b>.
 *
 * <p><b>وإن سقطت الشبكةُ أو انتهت الجلسة يبقى آخرُ رقمٍ بوقته</b> — ولا يُكتب صفرٌ مكان رقمٍ لم يصل. قراءةٌ وحدَها: لا يكتب في الخادم شيئاً.
 */
final class WidgetFeed {

    private WidgetFeed() {}

    private static final long GAP_MS = 60_000L;
    private static final long RETRY_MS = 4_000L;
    private static final long LIMIT_MS = 9_000L;
    private static long last = -GAP_MS;
    private static boolean waiting;

    private static Handler main() {
        return new Handler(Looper.getMainLooper());
    }

    /** ما تعرفه الودجاتُ عن صاحبها — يُمحى كلُّه حين يخرج من حسابه. */
    private static final String[] PERSONAL = {
        "today_earned", "today_rides", "today_minutes", "today_at", "sub_days", "sub_until", "sub_forever", "busy_json", "busy_at",
        "w_booking_at", "w_booking_place", "w_wait_count", "w_wait_total", "bubble_ride", "quick_json", TaxoWidgets.HIDDEN,
    };

    static void clear(SharedPreferences.Editor e) {
        for (String key : PERSONAL) e.remove(key);
    }

    /** يقرأ إن كان لقراءته معنى؛ وما جاء قبل دقيقةٍ يُؤجَّل إلى تمامها فلا يضيع آخرُ تغيّر. {@code done} مرّةً واحدةً دائماً. */
    static void refresh(Context context, Runnable done) {
        Context c = context.getApplicationContext();
        SharedPreferences p = c.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE);
        if (!p.getBoolean("signed_in", false) || !p.getBoolean("driver_widgets_plus", false) || !BubbleNet.ready(c) || !TaxoWidgets.placed(c)) {
            if (done != null) done.run();
            return;
        }
        long now = SystemClock.elapsedRealtime();
        long rest = last + GAP_MS - now;
        if (rest > 0) {
            if (!waiting) {
                waiting = true;
                main().postDelayed(() -> {
                    waiting = false;
                    refresh(c, null);
                }, rest);
            }
            if (done != null) done.run();
            return;
        }
        last = now;
        read(c, p, done);
    }

    private static void read(Context c, SharedPreferences p, Runnable done) {
        boolean online = p.getBoolean("online", false);
        boolean busy = online && p.getBoolean("bubble_busy_area", false);
        boolean booking = p.getBoolean("w_has_bookings", false);
        boolean waits = p.getBoolean("w_has_unconfirmed", false);
        int[] left = {2 + (busy ? 1 : 0) + (booking ? 1 : 0) + (waits ? 1 : 0)};
        boolean[] over = {false};
        boolean[] got = {false};
        Runnable finish = () -> {
            if (over[0]) return;
            over[0] = true;
            // **لم يصل شيء** (رمزٌ انتهى والتطبيقُ لم يجدّده بعد، أو لا شبكة): لا تُحسب محاولة — يُعاد مع أوّل تغيّرٍ بعد ثوانٍ
            if (!got[0]) last = SystemClock.elapsedRealtime() - GAP_MS + RETRY_MS;
            TaxoWidgets.sync(c);
            if (done != null) done.run();
        };
        Runnable one = () -> {
            if (--left[0] <= 0) finish.run();
        };
        main().postDelayed(finish, LIMIT_MS);

        BubbleNet.get(c, "/drivers/me/earnings?period=today", (code, body) -> {
            if (ok(p, code, body) && !body.isNull("earned")) {
                got[0] = true;
                SharedPreferences.Editor e = p.edit()
                        .putString("today_earned", body.optString("earned"))
                        .putString("today_rides", String.valueOf(body.optInt("completed_rides", 0)))
                        .putString("today_at", now());
                if (body.isNull("online_minutes")) e.remove("today_minutes");
                else e.putString("today_minutes", String.valueOf(body.optInt("online_minutes")));
                e.apply();
            }
            one.run();
        });
        BubbleNet.get(c, "/subscriptions/me", (code, body) -> {
            if (ok(p, code, body) && body.has("days_remaining")) {
                p.edit().putString("sub_days", String.valueOf(body.optInt("days_remaining")))
                        .putString("sub_until", date(BubbleLogic.isoMillis(body.isNull("coverage_until") ? null : body.optString("coverage_until"))))
                        .putBoolean("sub_forever", body.optBoolean("ambassador", false)).apply();
            }
            one.run();
        });
        if (busy) BubbleNet.get(c, "/drivers/me/busy-area", (code, body) -> {
            if (ok(p, code, body)) {
                JSONObject area = body.optJSONObject("area");
                if (area == null) p.edit().remove("busy_json").remove("busy_at").apply();
                else p.edit().putString("busy_json", area.toString()).putString("busy_at", now()).apply();
            }
            one.run();
        });
        if (booking) BubbleNet.get(c, "/drivers/me/guarantees", (code, body) -> {
            if (ok(p, code, body)) {
                JSONObject next = soonest(body.optJSONArray(BubbleNet.LIST));
                if (next == null) p.edit().remove("w_booking_at").remove("w_booking_place").apply();
                else p.edit().putString("w_booking_at", String.valueOf(BubbleLogic.isoMillis(next.optString("scheduled_at"))))
                        .putString("w_booking_place", next.isNull("pickup_address") ? "" : next.optString("pickup_address")).apply();
            }
            one.run();
        });
        if (waits) BubbleNet.get(c, "/drivers/me/payments/unconfirmed", (code, body) -> {
            if (ok(p, code, body)) {
                JSONArray items = body.optJSONArray("items");
                int n = items == null ? 0 : items.length();
                SharedPreferences.Editor e = p.edit().putString("w_wait_count", String.valueOf(n));
                // المبلغُ كما أرسله الخادم حين تكون واحدة — ولا يُجمع مالٌ على الهاتف
                if (n == 1 && items.optJSONObject(0) != null) e.putString("w_wait_total", items.optJSONObject(0).optString("amount"));
                else e.remove("w_wait_total");
                e.apply();
            }
            one.run();
        });
    }

    /** <b>جوابٌ وصل بعد خروجه لا يُكتب</b> — وإلا عاد رقمُه إلى الشاشة. */
    private static boolean ok(SharedPreferences p, int code, JSONObject body) {
        return code == 200 && body != null && p.getBoolean("signed_in", false);
    }

    private static String now() {
        return String.valueOf(System.currentTimeMillis());
    }

    /** أقربُ موعدٍ — القائمةُ تصل مرتّبةً، ولا يُعتمد على ذلك. */
    static JSONObject soonest(JSONArray list) {
        JSONObject best = null;
        long when = Long.MAX_VALUE;
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject item = list.optJSONObject(i);
            long at = item == null ? 0 : BubbleLogic.isoMillis(item.optString("scheduled_at"));
            if (at > 0 && at < when) {
                when = at;
                best = item;
            }
        }
        return best;
    }

    /** خالصة: «11/1» من وقتٍ، و{@code ""} بلا وقت. */
    static String date(long at) {
        if (at <= 0) return "";
        Calendar when = Calendar.getInstance();
        when.setTimeInMillis(at);
        return when.get(Calendar.DAY_OF_MONTH) + "/" + (when.get(Calendar.MONTH) + 1);
    }

    /** خالصة: أكان هذا الوقتُ اليومَ؟ — رقمُ أمسِ ليس «أرباح اليوم». */
    static boolean today(long at, long now) {
        if (at <= 0) return false;
        Calendar a = Calendar.getInstance();
        a.setTimeInMillis(at);
        Calendar b = Calendar.getInstance();
        b.setTimeInMillis(now);
        return a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR);
    }
}
