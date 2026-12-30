package ly.tajora.driver;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * قبولُ الطلب ورفضُه <b>من الأصليِّ مباشرةً</b> — قرارُ المالك 2026-08-30:
 * «نعم: يقبل ثم يفتح».
 *
 * <p><b>ولمَ لا يُفتح التطبيقُ أوّلاً ثم يُقبل</b>: مهلةُ القبول سبعُ ثوانٍ،
 * <b>وإقلاعُ WebView وتحميلُ الشاشات من الشبكة يلتهمها</b> — والشاشةُ مقفلةٌ
 * والتطبيقُ قد يكون مقتولاً. فمن ينتظر التطبيقَ ليقبل <b>يخسر الطلبَ الذي
 * ضغط قبولَه</b>.
 *
 * <p><b>ورمزُ الوصول لا رمزُ الحضور</b>: {@link OnlineService} تحمل رمزَ
 * حضورٍ بترويسةٍ مستقلّة (§23.4) <b>لا يُقرأ جلسةً أصلاً</b>، فلا يصلح لقبول
 * رحلة. فيُحفظ رمزُ الوصول في تفضيلاتٍ خاصّةٍ بالتطبيق — <b>وهو ما تفعله
 * الـWebView نفسُها بـ`localStorage`</b>، فلا حمايةَ نقصت.
 *
 * <p><b>ولا رمزَ تجديدٍ هنا أبداً</b>: مُدوَّرٌ ذو استعمالٍ واحد (§23)،
 * وحاملان له يُخرجان صاحبَه من حسابه.
 *
 * <p><b>وإن سقط النداءُ لأيِّ سبب — رمزٌ منتهٍ، أو شبكةٌ ساقطة — يُفتح
 * التطبيقُ على البطاقة نفسِها</b> (<code>?offer=</code>)، فلا يبقى الكبتنُ
 * أمام زرٍّ ضغطه ولم يحدث شيء. <b>وهذا هو الفرقُ بين تسليمٍ يفشل بصمتٍ
 * وتسليمٍ يعرف طريقَه الثاني.</b>
 *
 * <p><b>ورمزٌ منتهٍ يُجدَّد وتُعاد الضغطةُ مرّةً واحدة</b> (٣٠/١٢ — رفضان على الإنتاج رُدّا ٤٠١ فانتظر الراكبُ المهلةَ كاملة):
 * الشيفرةُ الحيّةُ تُسأل أن تجدّد ({@link LauncherPlugin#beat})، و«قبول» يفتح التطبيقَ فيجدّد عند إقلاعه؛ ثمّ يُنتظر الرمزُ الجديد
 * {@link #RENEW_MS}. <b>والإعادةُ لا تأخذ ما ليس له</b>: الخادمُ لا يقبل إلا ممّن العرضُ عنده الآن.
 */
public final class OfferApi {

    private static final String PREFS = "taxo.offer.session";
    private static final ExecutorService NET = Executors.newSingleThreadExecutor();

    /** كم يُنتظر رمزٌ جديد — إقلاعُ التطبيق وتجديدُه، ودون مهلة العرض. */
    private static final long RENEW_MS = 6_000L;
    private static final long RENEW_STEP_MS = 200L;

    private OfferApi() {}

    /** يحفظ ما تحتاجه هذه الأسطحُ للنداء — ويُمحى بالخروج. */
    public static void remember(Context context, String apiBase, String accessToken) {
        SharedPreferences prefs =
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (apiBase == null || accessToken == null) {
            prefs.edit().clear().apply();
            return;
        }
        prefs.edit().putString("base", apiBase).putString("token", accessToken).apply();
    }

    private static String base(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString("base", null);
    }

    private static String token(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString("token", null);
    }

    public interface Done {
        void onDone(boolean accepted);
    }

    /** <b>يقبل ثم يفتح</b> — والفتحُ يقع في الحالين، والقبولُ قد يسبقه. */
    public static void accept(Context context, String rideId, Done done) {
        final boolean[] opened = {false};
        call(context, "/rides/" + rideId + "/accept", () -> {
            opened[0] = true;
            openApp(context, rideId);
        }, ok -> {
            if (!opened[0]) openApp(context, rideId);
            done.onDone(ok);
        });
    }

    /** <b>والرفضُ لا يفتح شيئاً</b> — «الرفض يعيدك إلى ما كنت فيه فوراً». */
    public static void decline(Context context, String rideId, Done done) {
        call(context, "/rides/" + rideId + "/decline", () -> {}, done);
    }

    /** خالصة: <b>أهذا رمزٌ غيرُ الذي رُدّ؟</b> — وخروجٌ من الحساب ({@code null}) ليس رمزاً جديداً. */
    static boolean renewed(String refused, String now) {
        return now != null && !now.equals(refused);
    }

    /** {@code stale}: ردّ الخادمُ الرمزَ — يُنادى مرّةً على الخيط الرئيس قبل انتظار الجديد. */
    private static void call(Context context, String path, Runnable stale, Done done) {
        final Handler main = new Handler(Looper.getMainLooper());
        final String url = base(context);
        final String bearer = token(context);
        if (url == null || bearer == null) {
            done.onDone(false);
            return;
        }
        NET.execute(() -> {
            final int code = send(url + path, bearer);
            if (code != 401) {
                main.post(() -> done.onDone(code >= 200 && code < 300));
                return;
            }
            main.post(() -> {
                LauncherPlugin.beat();
                stale.run();
                retry(context, main, url + path, bearer, SystemClock.elapsedRealtime() + RENEW_MS, done);
            });
        });
    }

    /** ينتظر الرمزَ الجديد بلا أن يحبس خيطَ الشبكة — طلبٌ آخرُ قد يُقبل في هذه الثواني — ثمّ يعيد النداءَ مرّةً واحدة. */
    private static void retry(Context context, Handler main, String address, String refused, long until, Done done) {
        final String fresh = token(context);
        if (renewed(refused, fresh)) {
            NET.execute(() -> {
                final int code = send(address, fresh);
                main.post(() -> done.onDone(code >= 200 && code < 300));
            });
            return;
        }
        if (SystemClock.elapsedRealtime() >= until) {
            done.onDone(false);
            return;
        }
        main.postDelayed(() -> retry(context, main, address, refused, until, done), RENEW_STEP_MS);
    }

    /** جوابُ الخادم، و{@code 0} لشبكةٍ ساقطة — والفتحُ هو الطريقُ الثاني. */
    private static int send(String address, String bearer) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(8_000);
            connection.setReadTimeout(8_000);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Authorization", "Bearer " + bearer);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write("{}".getBytes("UTF-8"));
            }
            return connection.getResponseCode();
        } catch (Exception ignored) {
            return 0;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /**
     * يفتح التطبيقَ على البطاقة نفسِها.
     *
     * <p><b>و`?offer=` مسارٌ قائمٌ منذ قبل اليوم</b> (`Home.tsx` يقرأه)، فمن
     * فتح عليه يرى العرضَ المعلَّق حين يصل أولُ اتصال — <b>ولا يُبنى له بابٌ
     * ثانٍ</b>.
     */
    public static void openApp(Context context, String rideId) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.setData(Uri.parse("taxo://offer/" + rideId));
        intent.putExtra("ride_id", rideId);
        context.startActivity(intent);
    }
}
