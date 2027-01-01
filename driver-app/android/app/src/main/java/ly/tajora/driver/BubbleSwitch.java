package ly.tajora.driver;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

/**
 * <b>التشغيلُ والإيقافُ من خارج التطبيق</b> (أمرُ المالك ٢٠٢٦-١٢-٣٠، رابعاً) — من الزرّ العائم ومن إشعار «أنت متصل»، <b>بلا فتح التطبيق</b>.
 *
 * <p><b>لا بابَ ثانياً في الخادم</b>: الأبوابُ القائمةُ نفسُها ({@code /drivers/me/online}، {@code /offline}، {@code /location}،
 * {@code /presence-token}) برمز الوصول الذي يحفظه {@link OfferApi}. <b>ولا يُقال «متّصل» إلا بعد أن يأخذ الخادمُ موقعَه</b>.
 *
 * <p><b>والواجهةُ تلحق</b>: إن كانت حيّةً يصلها الفعلُ نفسُه ({@code go_online}/{@code go_offline}) فتفتح مقبسَها أو تغلقه بمسارها القائم؛
 * وإن كانت غائبةً يُحفظ ما قرّره الكابتنُ ({@link #INTENT}) فتقرؤه حين تُفتح — فلا تعيد وصلَ من أوقف بيده.
 *
 * <p><b>ولا يوقف رحلة</b>: الإيقافُ أثناءها يُحفظ ({@link #AFTER_RIDE}) ويُطبَّق حين تنتهي.
 */
final class BubbleSwitch {

    /** «on» أو «off» — ما قرّره الكابتنُ والواجهةُ غائبة؛ تأخذه الواجهةُ مرّةً عند فتحها. */
    static final String INTENT = "online_intent";
    /** أوقف أثناء رحلة — يُطبَّق بعد انتهائها. */
    static final String AFTER_RIDE = "stop_after_ride";
    /** فعلٌ يفتح صفحةَ الاشتراك في التطبيق. */
    static final String SUBSCRIBE = "subscribe";
    /** الموقعُ مغلقٌ في الهاتف — التطبيقُ يقولها وفيها زرُّ إعداداته. */
    static final String LOCATION_OFF = "location_off";

    /** بلا جوابٍ من الواجهة بعدها يُفتح التطبيق — الرمزُ منتهٍ ولا أحدَ يجدّده. */
    private static final long WAIT_APP_MS = 9_000;
    private static final long WAIT_FIX_MS = 10_000;

    private static volatile boolean busy;

    private BubbleSwitch() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE);
    }

    private static Handler main() {
        return new Handler(Looper.getMainLooper());
    }

    /** ينتظر جوابَ الخادم الآن — والزرُّ يقولها. */
    static boolean switching() {
        return busy;
    }

    /** خالصة: <b>أيُؤجَّل الإيقاف؟</b> — رحلةٌ جاريةٌ لا يوقفها الزرّ. */
    static boolean afterRide(boolean rideActive, boolean hasRide) {
        return rideActive || hasRide;
    }

    /**
     * خالصة: <b>ماذا بعد جواب الخادم على «ابدأ»؟</b> — {@code ok} يمضي، {@code app} رمزٌ منتهٍ فتجدّده الواجهة، {@code net} لا شبكة، {@code no} رفضٌ يُقال سببُه.
     */
    static String verdict(int code) {
        if (code >= 200 && code < 300) return "ok";
        if (code == 0) return "net";
        if (code == 401) return "app";
        return "no";
    }

    private static void begin(Context c) {
        busy = true;
        StatusBubble.refresh(c);
    }

    private static void end(Context c) {
        busy = false;
        StatusBubble.refresh(c);
    }

    // ───────────────────────────── الإيقاف

    static void stop(Context context) {
        Context c = context.getApplicationContext();
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("online", false) || busy) return;
        if (afterRide(p.getBoolean("ride_active", false), DriverBubbleMenu.ride(p) != null)) {
            p.edit().putBoolean(AFTER_RIDE, true).apply();
            DriverBubbleMenu.toast(c, "ستتوقّف بعد انتهاء هذه الرحلة");
            StatusBubble.refresh(c);
            return;
        }
        begin(c);
        BubbleNet.post(c, "/drivers/me/offline", null, (code, body) -> {
            String verdict = verdict(code);
            if ("app".equals(verdict) && LauncherPlugin.tell("go_offline")) {
                // الواجهةُ حيّة: تجدّد رمزَها وتوقف بمسارها — وتُطفئ `online` حين تفعل
                await(c, false);
                return;
            }
            if ("app".equals(verdict)) {
                end(c);
                DriverBubbleMenu.openApp(c, "go_offline");
                return;
            }
            // **ولا شبكةَ لا تمنع الإيقاف**: خدمتُه تكفّ عن البثّ الآن فيُخرجه الخادمُ، ولا يرنّ له طلب
            stopped(c);
            DriverBubbleMenu.toast(c, "توقّفت عن الاستقبال");
        });
    }

    /** أُوقف — العلامةُ والخدمةُ والواجهة. */
    private static void stopped(Context c) {
        prefs(c).edit().putBoolean("online", false).putBoolean(OnlineService.WANTED, false).remove(LinkState.DOWN).remove(AFTER_RIDE).apply();
        if (!LauncherPlugin.tell("go_offline")) prefs(c).edit().putString(INTENT, "off").apply();
        c.stopService(new Intent(c, OnlineService.class));
        LauncherPlugin.wake(c);
        end(c);
    }

    /** <b>انتهت الرحلة</b> — ما أُجّل يُطبَّق. */
    static void rideEnded(Context context) {
        Context c = context.getApplicationContext();
        if (!prefs(c).getBoolean(AFTER_RIDE, false)) return;
        prefs(c).edit().remove(AFTER_RIDE).apply();
        stop(c);
    }

    // ───────────────────────────── التشغيل

    static void start(Context context) {
        Context c = context.getApplicationContext();
        if (prefs(c).getBoolean("online", false) || busy) return;
        if (!located(c)) {
            blocked(c, "اسمح لتطبيق TAXO بالموقع لتستقبل الطلبات", "go_online");
            return;
        }
        if (!locationOn(c)) {
            blocked(c, "الموقع مغلق في هاتفك — شغّله لتستقبل الطلبات", LOCATION_OFF);
            return;
        }
        begin(c);
        // **الاشتراكُ يُسأل عنه الخادمُ الآن** لا نسخةٌ حُفظت: من انتهى اشتراكُه يتّصل ولا يصله شيء
        BubbleNet.get(c, "/subscriptions/me", (code, body) -> {
            if (code == 200 && body != null && !body.optBoolean("is_active", true)) {
                end(c);
                blocked(c, "انتهى اشتراكك — جدّده لتستقبل الطلبات", SUBSCRIBE);
                return;
            }
            if (!proceed(c, code, body)) return;
            online(c);
        });
    }

    private static void online(Context c) {
        BubbleNet.post(c, "/drivers/me/online", null, (code, body) -> {
            if (!proceed(c, code, body)) return;
            BubbleNet.post(c, "/drivers/me/presence-token", null, (tokenCode, answer) -> {
                String token = answer == null ? null : answer.optString("token", null);
                if (!proceed(c, tokenCode, answer)) return;
                locate(c, fix -> {
                    if (fix == null) {
                        BubbleNet.post(c, "/drivers/me/offline", null, (ignored, none) -> { });
                        end(c);
                        blocked(c, "لم نصل إلى موقعك — جرّب من التطبيق", "go_online");
                        return;
                    }
                    confirm(c, fix, token);
                });
            });
        });
    }

    /** <b>أوّلُ موقعٍ يأخذه الخادمُ هو «متّصل»</b> — لا الضغطةُ ولا جوابُ الباب قبله. */
    private static void confirm(Context c, Location fix, String token) {
        JSONObject here = new JSONObject();
        try {
            here.put("lat", fix.getLatitude()).put("lng", fix.getLongitude());
        } catch (Exception ignored) {
            // لا يقع
        }
        BubbleNet.post(c, "/drivers/me/location", here, (code, body) -> {
            if (!proceed(c, code, body)) return;
            prefs(c).edit().putBoolean("online", true).putBoolean(StatusBubble.CONFIRMED, true).remove(LinkState.DOWN).remove(AFTER_RIDE).apply();
            Intent service = new Intent(c, OnlineService.class)
                    .putExtra("endpoint", BubbleNet.url(c, "/drivers/me/location"))
                    .putExtra("token", token);
            boolean running = OnlinePlugin.dispatch(c, service);
            if (!LauncherPlugin.tell("go_online")) prefs(c).edit().putString(INTENT, "on").apply();
            LauncherPlugin.wake(c);
            end(c);
            if (running) {
                DriverBubbleMenu.toast(c, "أنت متصل — تستقبل الطلبات الآن");
                DriverBubbleMenu.buzz(c, new long[] {0, 40});
            } else {
                // النظامُ رفض الخدمةَ من الخلفيّة — بلاها يسقط الحضورُ بعد دقيقة، فيُكمل من التطبيق
                DriverBubbleMenu.openApp(c, "go_online");
            }
        });
    }

    /** يمضي، أو يقول السببَ ويعيد {@code false}. */
    private static boolean proceed(Context c, int code, JSONObject body) {
        String verdict = verdict(code);
        if ("ok".equals(verdict)) return true;
        if ("app".equals(verdict)) {
            if (LauncherPlugin.tell("go_online")) await(c, true);
            else {
                end(c);
                DriverBubbleMenu.openApp(c, "go_online");
            }
            return false;
        }
        end(c);
        if ("net".equals(verdict)) DriverBubbleMenu.toast(c, "لا اتصال بالإنترنت — لم تبدأ الاستقبال");
        else {
            String why = body == null ? "" : body.optString("message", "");
            blocked(c, why.isEmpty() ? "تعذّر بدء الاستقبال الآن" : why, "go_online");
        }
        return false;
    }

    /** السببُ بجملةٍ قصيرة، ثمّ التطبيقُ على مكان الحلّ. */
    private static void blocked(Context c, String why, String action) {
        DriverBubbleMenu.toast(c, why);
        DriverBubbleMenu.openApp(c, action);
    }

    /** الواجهةُ تعمل عليه — وإن لم يقع في مهلته يُفتح التطبيق. */
    private static void await(Context c, boolean wanted) {
        long until = System.currentTimeMillis() + WAIT_APP_MS;
        main().postDelayed(new Runnable() {
            @Override
            public void run() {
                if (prefs(c).getBoolean("online", false) == wanted) {
                    end(c);
                    DriverBubbleMenu.toast(c, wanted ? "أنت متصل — تستقبل الطلبات الآن" : "توقّفت عن الاستقبال");
                } else if (System.currentTimeMillis() > until) {
                    end(c);
                    DriverBubbleMenu.openApp(c, wanted ? "go_online" : "go_offline");
                } else {
                    main().postDelayed(this, 400);
                }
            }
        }, 400);
    }

    // ───────────────────────────── الموقع

    static boolean located(Context c) {
        return granted(c, Manifest.permission.ACCESS_FINE_LOCATION) || granted(c, Manifest.permission.ACCESS_COARSE_LOCATION);
    }

    private static boolean granted(Context c, String permission) {
        return c.checkPermission(permission, android.os.Process.myPid(), android.os.Process.myUid()) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean locationOn(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm == null) return false;
        if (Build.VERSION.SDK_INT >= 28) return lm.isLocationEnabled();
        return lm.isProviderEnabled(LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    private interface Fixed {
        void onFix(Location fix);
    }

    /** موقعٌ من آخر دقيقتين، وإلا سؤالٌ واحدٌ للهاتف بمهلة. */
    @SuppressLint("MissingPermission")
    @SuppressWarnings("deprecation")
    private static void locate(Context c, Fixed done) {
        Location known = DriverBubbleMenu.lastLocation(c);
        if (known != null) {
            done.onFix(known);
            return;
        }
        LocationManager lm = c.getSystemService(LocationManager.class);
        Handler main = main();
        boolean[] answered = {false};
        // صنفٌ كاملٌ لا lambda — أندرويد ١٠ وما قبله ينادي بقيّةَ الدوالّ (تعطّلُ ١٢/١٢)
        LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location fix) {
                if (answered[0]) return;
                answered[0] = true;
                drop(lm, this);
                done.onFix(fix);
            }

            @Override
            public void onStatusChanged(String provider, int status, Bundle extras) {
                // لا شيء
            }

            @Override
            public void onProviderEnabled(String provider) {
                // لا شيء
            }

            @Override
            public void onProviderDisabled(String provider) {
                // لا شيء
            }
        };
        try {
            for (String provider : new String[] {LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) {
                if (lm.isProviderEnabled(provider)) lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper());
            }
        } catch (RuntimeException ignored) {
            // لا إذنَ أو لا مزوّد — المهلةُ تجيب
        }
        main.postDelayed(() -> {
            if (answered[0]) return;
            answered[0] = true;
            drop(lm, listener);
            done.onFix(null);
        }, WAIT_FIX_MS);
    }

    private static void drop(LocationManager lm, LocationListener listener) {
        try {
            lm.removeUpdates(listener);
        } catch (RuntimeException ignored) {
            // أُزيلت
        }
    }
}
