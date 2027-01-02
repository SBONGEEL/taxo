package ly.tajora.driver;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;

import androidx.core.app.NotificationCompat;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * خدمةٌ أماميةٌ تبقي العمليةَ حيّةً ما دام الكبتنُ **مستقبِلاً**.
 *
 * <p><b>العلّةُ مقيسةٌ لا مقدَّرة</b> (S21، 2026-08-21): أُرسل التطبيقُ إلى
 * الخلفية فسقط مفتاحُ الحضور في <b>أقلَّ من ٣٠ ثانية</b> وصار
 * {@code drivers.is_online = false} — إغلاقُ المقبس يشغّل {@code go_offline}،
 * <b>والتوزيعُ لا يعرض على غير الحاضر</b>. فالكبتنُ الذي غادر التطبيق خارجٌ
 * من التوزيع، <b>ولا إشعارَ يوقظه لأن لا عرضَ يُصنع له</b>.
 *
 * <p><b>وتبقى بعد أن يُزيح الكبتنُ التطبيقَ من قائمة المهامّ</b> (أمرُ المالك ٢٠٢٦-١٢-٣٠، رابعاً — وكانت توقف نفسَها): المقبسُ يموت مع
 * الشاشة، <b>والخدمةُ تبثّ موقعَه بنفسها</b> فيبقى حاضراً عند الخادم، والطلبُ يصله إشعاراً يرنّ. <b>ومخرجُه</b> زرُّ «إيقاف الاستقبال» في إشعارها.
 * <b>وما تقوله هو ما يعرفه الخادم</b>: موقعٌ رُدّ أو لم يصل ⇐ «انقطع الاتصال».
 *
 * <p><b>والإشعارُ يقول ما ينفع</b>: «متصل — تستقبل الطلبات»، وضغطُه يفتح
 * التطبيق. وأهميتُه {@code LOW} فلا صوتَ له: إشعارٌ دائمٌ يرنّ يُطفئه صاحبُه،
 * فيُطفئ معه ما يحتاجه.
 */
public class OnlineService extends Service {

    /** يُعلَن هنا لا في الواجهة: النصُّ خاصيّةُ إشعارِ النظام لا خاصيّةُ شاشة. */
    private static final String CHANNEL_ID = "taxo.online";
    private static final int NOTIFICATION_ID = 4201;

    /** «انقطع الاتصال» — يُرسله الجسرُ حين يسقط المقبسُ والكبتنُ يظنّ نفسه متصلاً. */
    public static final String ACTION_DEGRADED = "ly.tajora.driver.DEGRADED";

    /**
     * <b>مهلةُ الصمت</b>: بعدها يُقرأ سكوتُ الويب انقطاعاً لا هدوءاً.
     *
     * <p><b>ورقمُها مقيسٌ لا مقدَّر</b> (S21، 2026-08-21): مفتاحُ الحضور في
     * Redis عمرُه ٦٠ ثانية والتطبيقُ يبثّ أسرعَ منه، فصمتٌ يتجاوز ٩٠ ثانية
     * يعني أن الحضورَ <b>سقط فعلاً</b> لا أنه على وشك. وأقصرُ منها يصيح على
     * تعثّرِ شبكةٍ عابر، وأطولُ يترك الكبتنَ يظنّ نفسه مستقبِلاً دقائق.
     */
    private static final long SILENCE_MS = 90_000L;

    /** فاصلُ البثِّ من الخدمة — **أوسعُ من فاصل الويب عمداً**.
     *
     * <p>الويبُ يبثّ كلَّ ٣ ثوانٍ ليرسم سيارتَه على خريطة الراكب بسلاسة.
     * <b>والخدمةُ لا ترسم شيئاً</b>: عملُها أن يبقى مفتاحُ الحضور حيّاً،
     * وعمرُه ٦٠ ثانية. فعشرون ثانيةً تُبقيه بثلاثة أضعافِ هامشٍ
     * <b>وتوفّر بطاريةَ كبتنٍ يعمل ساعات</b> — والبطاريةُ هنا ثمنٌ يُدفع من
     * جيبه لا رقمٌ في تقرير.
     */
    private static final long BROADCAST_MS = 20_000L;

    private final Handler watchdog = new Handler(Looper.getMainLooper());
    private final Handler beacon = new Handler(Looper.getMainLooper());
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private long lastPing = 0L;
    private boolean degradedNow = false;

    /** ما تحتاجه الخدمةُ لتبثّ بنفسها — **يُسلَّم من الويب ولا يُخزَّن على قرص**.
     *
     * <p><b>ولا رمزَ تجديدٍ هنا</b>: تجديدُ الجلسة <b>مُدوَّرٌ ذو استعمالٍ
     * واحد</b> (المواصفة §23)، وحاملان له يُبطل أحدُهما الآخر فيخرج الكبتنُ
     * من حسابه. فالخدمةُ تحمل <b>رمزَ وصولٍ قصيرَ العمر</b> يجدّده الويبُ ما
     * دام حيّاً — <b>وحدُّ ذلك مكتوبٌ في المواصفة §27.11-أ</b>.
     */
    private String endpoint = null;
    private String token = null;

    /** <b>رمزٌ ميتٌ لا يُعاد إرسالُه طوالَ الليل</b> (قِيس على الإنتاج ٢٠٢٦-١١-٢٦: ٦٤١ ردّاً ٤٠١ من جهازٍ واحدٍ في خمس ساعات،
     *  نداءٌ كلَّ ~٢٧ ثانية). الرمزُ يُبطله الخادمُ حين يُصدر غيرَه أو يُنهي الاستقبال — <b>ولا يعود حيّاً بالتكرار</b>. فبعد
     *  {@link #DEAD_TOKEN_AFTER} ردودٍ ٤٠١ متتالية بالرمز نفسِه يكفّ البثّ <b>حتى يسلّم الويبُ رمزاً جديداً</b>؛ والإشعارُ «منقطع»
     *  يقع كما كان بالصمت نفسِه، فالكبتنُ يُخبَر ولا تُستنزف بطاريّتُه. والعدُّ يُصفَّر بأيِّ ٢٠٤ أو رمزٍ جديد. */
    static final int DEAD_TOKEN_AFTER = 3;
    private volatile int unauthorized = 0;

    /** خالصٌ ومختبَر: أيُبثّ بهذا الرمز؟ */
    static boolean tokenAlive(int consecutiveUnauthorized) {
        return consecutiveUnauthorized < DEAD_TOKEN_AFTER;
    }

    /** <b>فاصلُ البثّ الفعّال</b> (SPEC §١٠٣ المرحلة A/3): {@link #BROADCAST_MS} افتراضاً، <b>وفاصلُ «المتاح» من لوحة البثّ</b> حين
     *  يشتعل {@code native_location} — يصل من الويب مع كلِّ نبضة ({@code interval_ms})، فتغييرُ اللوحة أو طورُها المتكيّف يبلغ الخدمة. */
    private long intervalMs = BROADCAST_MS;
    /** <b>أدنى ما يُقبل وأعلاه</b> — حدّا حمايةٍ لا قيمتان تُضبطان: اللوحةُ تكتب ما بينهما، وخارجهما خطأُ إدخالٍ لا يُطاع. */
    static final long MIN_INTERVAL_MS = 5_000L;
    static final long MAX_INTERVAL_MS = 60_000L;
    private LocationManager tracker = null;
    private LocationListener listener = null;
    private boolean started = false;
    /** <b>القيادةُ والوقوف</b> (§١٠٣ B/15): نبضةُ اللوحة ومسافةُ الحركة — يصلان مع الفاصل، وبلاهما لا يتغيّر شيء */
    private long heartbeatMs = 0L;
    private int moveMeters = 30;
    private Location lastSent = null;
    private long lastSentAt = 0L;

    /** <b>إشعارُ الرحلة الحيّ</b> (SPEC §١٠٣ B/18): سطرُ الحال يتبدّل في الإشعار القائم نفسِه — لا إشعارٌ ثانٍ ولا قناةٌ جديدة */
    static final String RIDE_FEATURE = "ride_live_notification";
    static final String RIDE_LINE = "ride_line";
    private final SharedPreferences.OnSharedPreferenceChangeListener rideLineWatch = (prefs, key) -> {
        if (RIDE_LINE.equals(key) || RIDE_FEATURE.equals(key) || BubbleSwitch.AFTER_RIDE.equals(key)) refreshNotification();
        // **أوقف أثناء رحلة وانتهت** — يُطبَّق الآن
        if ("ride_active".equals(key) && !prefs.getBoolean("ride_active", false)) beacon.post(() -> BubbleSwitch.rideEnded(this));
    };

    /** <b>عنوانُ الإشعار أثناء الرحلة</b> — خالصٌ ومختبَر: مطفأً أو بلا سطرٍ أو والاتصالُ منقطع ⇐ {@code null} فيبقى ما كان حرفاً. */
    static String rideTitle(boolean feature, String line, boolean degraded) {
        if (!feature || degraded || line == null || line.trim().isEmpty()) return null;
        return line.trim();
    }

    /**
     * <b>أيُرسَل هذا الموقع؟</b> (SPEC §١٠٣ B/15) — خالصٌ ومختبَر. <b>واقفٌ لا يُرسل إلا نبضةَ اللوحة</b>: لم يتحرّك مسافةَ اللوحة منذ آخر
     * إرسال، ولم تمضِ نبضتُها ⇐ لا يُرسل. <b>ولا أقلَّ ممّا تسمح به اللوحة</b> — النبضةُ حدٌّ لا يُتجاوز، فمهلةُ الحضور لا تسقطه من
     * التوزيع؛ <b>ولا تقليلَ أثناء رحلة</b> ولا والمفتاحُ مطفأ ولا بلا نبضةٍ معروفة.
     */
    static boolean shouldSend(boolean motionAware, boolean rideActive, float movedMeters, long sinceLastMs,
                              long heartbeatMs, int moveMeters) {
        if (!motionAware || rideActive || heartbeatMs <= 0) return true;
        if (movedMeters < 0) return true;
        if (movedMeters >= moveMeters) return true;
        return sinceLastMs >= heartbeatMs;
    }

    /** <b>الفاصلُ من اللوحة</b> — مطفأً أو بلا قيمةٍ صالحة: الافتراضيّ كما كان حرفاً. خالصٌ ومختبَر. */
    static long effectiveInterval(boolean nativeLocation, long fromPanelMs) {
        if (!nativeLocation || fromPanelMs <= 0) return BROADCAST_MS;
        return Math.max(MIN_INTERVAL_MS, Math.min(MAX_INTERVAL_MS, fromPanelMs));
    }

    private boolean nativeLocation() {
        return getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).getBoolean("native_location", false);
    }

    /** <b>موقعٌ حيٌّ والشاشةُ مطفأة</b>: بلا طلبِ تحديثاتٍ يبقى «آخرُ موقعٍ معروف» ما تركه الويبُ قبل أن يُخنق — قديماً.
     *  فحين يشتعل المفتاحُ تطلب الخدمةُ نفسُها تحديثاتِ GPS والشبكة بالفاصل الفعّال، <b>وتحت إذن «الموقع في الخلفية» الممنوح</b> لا غيره. */
    private void startTracking() {
        stopTracking();
        if (!nativeLocation()) return;
        LocationManager manager = getSystemService(LocationManager.class);
        if (manager == null) return;
        // **الموقعُ المزيَّف يُرصد ولا يُرفض** (§١٠٣ B/17) — بلاغٌ للمشرف لا حجب
        // **صنفٌ كاملٌ لا lambda** (تعطّلٌ أصليٌّ ١٢/١٢: `AbstractMethodError` في `LocationManager$ListenerTransport._handleMessage`):
        // في أندرويد ١٠ وما قبله `onStatusChanged` و`onProviderEnabled/Disabled` مجرّدةٌ لا افتراضيّة، فيناديها النظامُ على lambda لم يكتبها فيسقط التطبيق
        LocationListener l = new LocationListener() {
            @Override
            public void onLocationChanged(Location fix) {
                DeviceSignals.noteFix(OnlineService.this, fix);
            }

            @Override
            public void onStatusChanged(String provider, int status, android.os.Bundle extras) {
                // لا شيء — يُنادى في أندرويد ١٠ وما قبله وحدَه
            }

            @Override
            public void onProviderEnabled(String provider) {
                // لا شيء
            }

            @Override
            public void onProviderDisabled(String provider) {
                // لا شيء — يبقى «آخرُ موقعٍ معروف» كما كان
            }
        };
        try {
            for (String provider : new String[] {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (manager.isProviderEnabled(provider)) {
                    manager.requestLocationUpdates(provider, intervalMs, 0f, l, Looper.getMainLooper());
                }
            }
            tracker = manager;
            listener = l;
        } catch (SecurityException | IllegalArgumentException ignored) {
            // لا إذنَ أو لا مزوّد — يبقى «آخرُ موقعٍ معروف» كما كان
        }
    }

    /** آخرُ نداءٍ كاملٍ من الواجهة — به تعود الخدمةُ إن سقط التطبيق */
    private static volatile Intent lastStart;
    private static boolean crashWatched;
    private static final String RETURNED_AT = "crash_returned_at";
    private static final long RETURN_AFTER_MS = 4_000L;
    /** سقوطٌ ثانٍ بعد العودة بقليلٍ لا يُعاد بعده — لا حلقةَ سقوطٍ وعودة */
    private static final long RETURN_AGAIN_MS = 5 * 60_000L;

    /**
     * <b>سقط التطبيقُ والكابتنُ متّصل ⇐ تعود الخدمةُ وحدَها</b> (أمرُ المالك ١/١/٢٠٢٧: «إن أُغلق التطبيق، يعود الكابتن متصلاً وحده») — قِيس على S21:
     * {@code START_REDELIVER_INTENT} يعيدها إن قتلها النظامُ لا إن سقطت، فكان الكابتنُ يختفي حتى يفتح التطبيقَ بيده. والخدمةُ وحدَها تكفي: تبثّ موقعَه
     * فيعيده الخادمُ متّصلاً ({@code return_if_held}، §١٧١) والطلبُ يصله إشعاراً. <b>ومن أوقف بيده لا يعود.</b>
     */
    private static synchronized void watchCrash(Context app) {
        if (crashWatched) return;
        crashWatched = true;
        final Thread.UncaughtExceptionHandler before = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try {
                comeBack(app);
            } catch (Throwable ignored) {
                // العودةُ نفسُها لا تمنع ما كان سيقع
            }
            if (before != null) before.uncaughtException(thread, error);
        });
    }

    /** نوعُ رسالة الإيقاظ كما يرسلها الخادم ({@code push.channels.WAKE_KIND}) */
    static final String WAKE = "presence_wake";
    private static final String NOW = "send_now";
    /** <b>لم يوقف بيده</b> — غيرُ {@code online} التي تموت مع الخدمة: النظامُ قد يوقفها بهدوءٍ والكابتنُ يظنّ أنه متّصل */
    static final String WANTED = "online_wanted";

    /** خالصٌ ومختبَر: أيُرسم ما يصله من طلب؟ — متّصلٌ كما تقول الواجهة، أو لم يوقف بيده والخادمُ يعرض عليه. */
    static boolean receives(boolean online, boolean wanted) {
        return online || wanted;
    }

    private static final String START_URL = "online_start_url";
    private static final String START_BEARER = "online_start_bearer";
    private static final String START_INTERVAL = "online_start_interval";
    private static final String START_HEARTBEAT = "online_start_heartbeat";
    private static final String START_MOVE = "online_start_move";

    /** آخرُ نداءٍ كاملٍ يبقى بعد موت العمليّة — في تخزين التطبيق الخاصّ كرمز القبول ({@code OfferApi}) */
    private void keepStart(Intent from) {
        SharedPreferences prefs = getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        String url = from.getStringExtra("endpoint");
        String bearer = from.getStringExtra("token");
        if (!prefs.getBoolean(WANTED, false)) prefs.edit().putBoolean(WANTED, true).apply();
        if (url == null || bearer == null || (url.equals(prefs.getString(START_URL, null)) && bearer.equals(prefs.getString(START_BEARER, null)))) return;
        prefs.edit().putString(START_URL, url).putString(START_BEARER, bearer)
                .putLong(START_INTERVAL, from.getLongExtra("interval_ms", 0L))
                .putLong(START_HEARTBEAT, from.getLongExtra("heartbeat_ms", 0L))
                .putInt(START_MOVE, from.getIntExtra("move_meters", 30)).apply();
    }

    /**
     * <b>إيقاظٌ برسالةٍ صامتة</b> (أمرُ المالك ١/١/٢٠٢٧: «أيقظ هاتفه بإشعارٍ صامتٍ ليعود متصلاً إن أمكن») — تعود الخدمةُ بآخر ندائها وتبثّ الآن.
     * <b>ومن أوقف بيده لا يعود</b>: {@link #WANTED} تُطفأ بيده وحدَها. وإن رفض النظامُ بدءَها من الخلفيّة فلا شيء — ولا يسقط التطبيق.
     */
    static void wake(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        String url = prefs.getString(START_URL, null);
        String bearer = prefs.getString(START_BEARER, null);
        if (!prefs.getBoolean(WANTED, false) || url == null || bearer == null) return;
        Intent start = new Intent(context, OnlineService.class).putExtra("endpoint", url).putExtra("token", bearer).putExtra(NOW, true);
        if (prefs.getLong(START_INTERVAL, 0L) > 0) start.putExtra("interval_ms", prefs.getLong(START_INTERVAL, 0L));
        if (prefs.getLong(START_HEARTBEAT, 0L) > 0) start.putExtra("heartbeat_ms", prefs.getLong(START_HEARTBEAT, 0L));
        start.putExtra("move_meters", prefs.getInt(START_MOVE, 30));
        try {
            androidx.core.content.ContextCompat.startForegroundService(context, start);
        } catch (RuntimeException refused) {
            // أندرويد يمنع البدءَ من الخلفيّة أحياناً — يعود حين يفتح التطبيق
        }
    }

    private static void comeBack(Context app) {
        SharedPreferences prefs = app.getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (Build.VERSION.SDK_INT < 26 || lastStart == null || !prefs.getBoolean("online", false)) return;
        if (now - prefs.getLong(RETURNED_AT, 0L) < RETURN_AGAIN_MS) return;
        prefs.edit().putLong(RETURNED_AT, now).commit();
        android.app.AlarmManager alarms = app.getSystemService(android.app.AlarmManager.class);
        PendingIntent start = PendingIntent.getForegroundService(app, 4203, lastStart,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (alarms != null) alarms.setAndAllowWhileIdle(android.app.AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + RETURN_AFTER_MS, start);
    }

    private void stopTracking() {
        if (tracker != null && listener != null) {
            try {
                tracker.removeUpdates(listener);
            } catch (Exception ignored) {
                // أُزيلت من قبل
            }
        }
        tracker = null;
        listener = null;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        boolean degraded = intent != null && ACTION_DEGRADED.equals(intent.getAction());
        // **كلُّ نداءٍ سليمٍ نبضة**: الويبُ ينادي `start` مع كلِّ بثِّ موقعٍ
        // ناجح، فسكوتُه يُقرأ انقطاعاً بلا أن يحتاج رمزاً ولا شبكة
        if (!degraded) lastPing = SystemClock.elapsedRealtime();
        degradedNow = degraded;
        markLink(degraded);
        // **الأماميّةُ أوّلَ شيء** (تعطّلان أصليّان ٨ و٩/١٢: `ForegroundServiceDidNotStartInTimeException` و`RuntimeException` في
        // `handleServiceArgs`): `startForegroundService` يُلزم بـ`startForeground` في ثوانٍ، فلا عملَ قبله؛ وإن رفضه النظامُ (لا إذنَ موقع،
        // أو بدءٌ من الخلفية في أندرويد ١٤) **تتوقّف الخدمةُ بهدوءٍ ولا يسقط التطبيق** — والويبُ يعيد طلبَها مع البثّ التالي
        if (!startForegroundCompat(buildNotification(degraded || degradedNow))) {
            return START_NOT_STICKY;
        }
        // **«أُعيد تشغيلُ هاتفك وأنت متّصل» و«تحدّث تطبيق TAXO…» يُطويان وقد عاد متّصلاً** — كان الإشعارُ يبقى يدعوه إلى ما فعله (S21 ٢٨/١٢)
        androidx.core.app.NotificationManagerCompat.from(this).cancel(BootReceiver.NOTICE_ID);
        if (intent != null) {
            if (intent.hasExtra("endpoint")) {
                lastStart = new Intent(intent).setClass(this, OnlineService.class);
                lastStart.removeExtra(NOW);
                keepStart(intent);
                // **وعادت الخدمةُ فهو متّصل** — الموتُ كتب «غيرُ متّصل» ({@link #onDestroy})، والعائدةُ بإيقاظٍ أو من النظام لا واجهةَ تكتب بعدها
                if (!degraded) getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).edit().putBoolean("online", true).apply();
                watchCrash(getApplicationContext());
            }
            if (intent.getBooleanExtra(NOW, false)) beacon.postDelayed(this::sendNow, 800L);
            String url = intent.getStringExtra("endpoint");
            String bearer = intent.getStringExtra("token");
            if (url != null) endpoint = url;
            if (bearer != null) {
                // **رمزٌ جديدٌ يُحيي البثّ** — والرمزُ نفسُه يعود مع كلِّ نبضةٍ من الويب فلا يصفّر عدَّ الميت
                if (!bearer.equals(token)) unauthorized = 0;
                token = bearer;
            }
            if (intent.hasExtra("heartbeat_ms")) heartbeatMs = intent.getLongExtra("heartbeat_ms", 0L);
            if (intent.hasExtra("move_meters")) moveMeters = intent.getIntExtra("move_meters", 30);
            if (intent.hasExtra("interval_ms")) {
                long next = effectiveInterval(nativeLocation(), intent.getLongExtra("interval_ms", 0L));
                if (next != intervalMs || tracker == null) {
                    intervalMs = next;
                    startTracking();
                }
            }
        }
        if (!started) {
            started = true;
            getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).registerOnSharedPreferenceChangeListener(rideLineWatch);
        }
        // الإشعارُ بعد قراءة النداء — نصُّه قد يتبع ما تغيّر فيه
        refreshNotification();
        armWatchdog();
        armBeacon();
        // **`START_REDELIVER_INTENT`**: إن قتل النظامُ الخدمةَ لضغطِ ذاكرةٍ أعادها **ومعها آخرُ نداء** — ففيه العنوانُ والرمزُ اللذان تبثّ
        // بهما ولا واجهةَ تعطيها إيّاهما من جديد (وكان `START_STICKY` يعيدها فارغةً لا تبثّ)
        return START_REDELIVER_INTENT;
    }

    /**
     * أُزيل التطبيقُ من قائمة المهامّ — <b>الزرُّ العائمُ يختفي، والكبتنُ يبقى متّصلاً</b> (أمرُ المالك ٣٠/١٢).
     *
     * <p>المقبسُ يُغلق مع الشاشة فيُخرجه الخادمُ «بالانقطاع»، <b>وأوّلُ بثٍّ من هنا يعيده</b> ({@code return_if_held}، §١٧١) — فيُبثّ ثلاثاً في
     * الثواني الأولى ولو كان واقفاً، ولا يُنتظر الفاصل.
     */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        StatusBubble.dismiss(this);
        if (getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).getBoolean("online", false)) {
            for (long wait : new long[] {2_000L, 6_000L, 14_000L}) watchdog.postDelayed(this::sendNow, wait);
        } else {
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    /** بثٌّ الآن ولو لم يتحرّك. */
    private void sendNow() {
        lastSent = null;
        broadcast();
    }

    @Override
    public void onDestroy() {
        // **«متّصل» يموت مع الخدمة** (SPEC §١٠٣/4–6): البلاطةُ والأداةُ تقرآنه — ولا تقولان ما ليس قائماً
        getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).edit().putBoolean("online", false).remove(LinkState.DOWN).apply();
        LauncherPlugin.wake(this);
        getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(rideLineWatch);
        stopTracking();
        // **الزرُّ يبقى ويقول «متوقف»** — منه يبدأ ثانيةً
        StatusBubble.refresh(this);
        watchdog.removeCallbacksAndMessages(null);
        beacon.removeCallbacksAndMessages(null);
        network.shutdownNow();
        super.onDestroy();
    }

    /**
     * <b>البثُّ من الخدمة نفسِها</b> — وهو ما يجعل «يستقبل والشاشةُ مطفأة»
     * يقع بدل أن يُوعَد به.
     *
     * <p><b>والعلّةُ مقيسةٌ</b> (S21، 2026-08-21): الخدمةُ وحدَها رفعت بقاءَ
     * الحضور من أقلَّ من ٣٠ ثانية إلى ≈١٢٠ <b>ثم سقط</b> — النظامُ يخنق
     * مؤقتاتِ الـWebView، فيقف بثُّه وتبقى العمليةُ حيّة. <b>وأخطرُ ما في
     * ذلك أن `is_online` بقي `true` بلا حضور.</b>
     *
     * <p><b>ولا عقدَ جديداً</b>: تنادي <b>البابَ نفسَه</b> الذي ينادي الويبُ
     * حين يسقط مقبسُه (`POST /drivers/me/location`) — فليست كاتباً ثانياً
     * لحقيقةٍ لها كاتب.
     */
    private boolean wantsToSend(Location fix) {
        if (DrawnOffers.unsaid()) return true;
        android.content.SharedPreferences prefs = getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        float moved = lastSent == null ? -1f : fix.distanceTo(lastSent);
        return shouldSend(prefs.getBoolean("motion_aware_location", false), prefs.getBoolean("ride_active", false),
                moved, SystemClock.elapsedRealtime() - lastSentAt, heartbeatMs, moveMeters);
    }

    private void armBeacon() {
        beacon.removeCallbacksAndMessages(null);
        beacon.postDelayed(this::broadcast, intervalMs);
    }

    /** كلَّ عشر دقائق نبضةٌ للشيفرة الحيّة — تُجدّد الجلسةَ فلا يسقط «اقبل» برمزٍ منتهٍ والتطبيقُ غائب. */
    private static final long BEAT_MS = 600_000L;
    private long lastBeat = SystemClock.elapsedRealtime();

    private void broadcast() {
        if (SystemClock.elapsedRealtime() - lastBeat >= BEAT_MS) {
            lastBeat = SystemClock.elapsedRealtime();
            LauncherPlugin.beat();
        }
        try {
            if (endpoint != null && token != null && tokenAlive(unauthorized)) {
                Location fix = lastKnownFix();
                DeviceSignals.noteFix(this, fix);
                if (fix != null && wantsToSend(fix)) {
                    lastSent = fix;
                    lastSentAt = SystemClock.elapsedRealtime();
                    post(fix);
                }
            }
        } catch (SecurityException ignored) {
            // إذنُ الموقع سُحب من الإعدادات أثناء العمل — والشاشةُ تقولها،
            // ولا يُسقط ذلك الخدمةَ ولا يُكتب في سجلٍّ كلَّ عشرين ثانية
        } finally {
            armBeacon();
        }
    }

    /**
     * <b>آخرُ تثبيتٍ معروفٍ لا اشتراكٌ في التدفق</b>، والفرقُ بطارية:
     * الاشتراكُ يوقظ الـGPS باستمرار، وهذا يقرأ ما قرأه النظامُ لغيرنا.
     * ونطلب تحديثاً واحداً بجانبه ليبقى المخزونُ حديثاً.
     */
    private Location lastKnownFix() {
        LocationManager manager = getSystemService(LocationManager.class);
        if (manager == null) return null;
        Location best = null;
        for (String provider : new String[] {
            LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER
        }) {
            try {
                Location fix = manager.getLastKnownLocation(provider);
                if (fix == null) continue;
                if (best == null || fix.getTime() > best.getTime()) best = fix;
            } catch (SecurityException | IllegalArgumentException ignored) {
                // مزوّدٌ غيرُ موجودٍ على هذا الجهاز، أو إذنٌ سُحب
            }
        }
        return best;
    }

    private void post(Location fix) {
        final String drawn = DrawnOffers.json(SystemClock.elapsedRealtime());
        final String body =
            "{\"lat\":" + fix.getLatitude()
            + ",\"lng\":" + fix.getLongitude()
            + ",\"heading\":" + (fix.hasBearing() ? String.valueOf(fix.getBearing()) : "null")
            + ",\"shown_offers\":" + drawn
            + "}";
        final String url = endpoint;
        final String bearer = token;
        network.execute(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setRequestMethod("POST");
                connection.setConnectTimeout(10_000);
                connection.setReadTimeout(10_000);
                connection.setRequestProperty("Content-Type", "application/json");
                // **ترويسةٌ مستقلّةٌ لا `Authorization`** (§23.4): بهذا لا
                // يمرّ رمزُ الحضور بحارس الجلسة أصلاً، فلا يُقرأ جلسةً يوماً
                connection.setRequestProperty("X-Presence-Token", bearer);
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.getBytes("UTF-8"));
                }
                int code = connection.getResponseCode();
                // **٢٠٤ وحدَها نبضة**: رمزٌ منتهٍ يردّ ٤٠١، وعدُّه نبضةً
                // يجعل الإشعارَ يقول «متصل» بينما لا حضورَ في Redis — وهو
                // الشكلُ السادس: معيارُ نجاحٍ يقيس غيرَ ما يدّعي
                if (code >= 200 && code < 300) {
                    lastPing = SystemClock.elapsedRealtime();
                    unauthorized = 0;
                    DrawnOffers.said(drawn, lastPing);
                    // **الخادمُ أخذ موقعَه** ⇐ الوصلةُ حيّة، ولو كانت صفحةُ التطبيق موقوفة (§١٧١)
                    beacon.post(() -> linkChanged(false));
                } else if (code == HttpURLConnection.HTTP_UNAUTHORIZED && bearer.equals(token)) {
                    unauthorized++;
                    beacon.post(() -> linkChanged(true));
                }
            } catch (Exception failed) {
                // **شبكةٌ ساقطة تُقال الآن** لا بعد تسعين ثانية، والموقعُ يُعاد في الدورة التالية لا بعد نبضة الساكن —
                // فيعود الكابتنُ خلال فاصلٍ واحدٍ من عودة الشبكة
                beacon.post(() -> {
                    lastSent = null;
                    linkChanged(true);
                });
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    /**
     * <b>الحارسُ الذي يمنع أخطرَ الحالين</b>: كبتنٌ يقرأ «تستقبل الطلبات»
     * وهو خارجُ التوزيع.
     *
     * <p>قِيس على S21 أن الخدمةَ تُبقي العمليةَ حيّةً بينما <b>يخنق النظامُ
     * مؤقتاتِ الـWebView</b> بعد دقيقتين تقريباً، فيقف البثُّ ويسقط الحضورُ
     * <b>ويبقى الإشعارُ يقول «متصل»</b>. فصار الصمتُ نفسُه هو الإشارة.
     */
    private void armWatchdog() {
        watchdog.removeCallbacksAndMessages(null);
        watchdog.postDelayed(this::checkSilence, 30_000L);
    }

    private void checkSilence() {
        boolean silent =
            lastPing > 0 && SystemClock.elapsedRealtime() - lastPing > SILENCE_MS;
        if (silent) linkChanged(true);
        armWatchdog();
    }

    /** <b>تبدّلت الوصلة</b> — الإشعارُ والعلامةُ معاً، ولا شيءَ حين لم يتبدّل شيء. على الخيط الرئيسيّ. */
    private void linkChanged(boolean down) {
        if (!started || degradedNow == down) return;
        degradedNow = down;
        markLink(down);
        refreshNotification();
    }

    /** يكتبها لمن يقرؤها ({@link LinkState}) ويوقظ البلاطةَ والودجات — حين تتبدّل وحدَها. */
    private void markLink(boolean down) {
        SharedPreferences prefs = getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        if (LinkState.down(prefs) == down) return;
        prefs.edit().putBoolean(LinkState.DOWN, down).apply();
        LauncherPlugin.wake(this);
    }

    /** <b>تصير الخدمةُ أماميّةً أو تتوقّف</b> — ولا ترمي أبداً: رميةٌ هنا تُسقط التطبيقَ كلَّه (`handleServiceArgs`). */
    private boolean startForegroundCompat(Notification notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                // أندرويد 14 يشترط **نوعاً** للخدمة الأمامية، ونوعُنا الموقع:
                // ما تبقيه الخدمةُ حيّاً هو بثُّ موقع الكبتن
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            return true;
        } catch (RuntimeException refused) {
            // `SecurityException` (لا إذنَ موقع) أو `ForegroundServiceStartNotAllowedException` (بدءٌ من الخلفية) —
            // لا خدمةَ أماميّةَ ممكنةٌ الآن: تتوقّف ولا يسقط شيء
            stopTracking();
            stopSelf();
            return false;
        }
    }

    private void refreshNotification() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null && started) manager.notify(NOTIFICATION_ID, buildNotification(degradedNow));
    }

    private Notification buildNotification(boolean degraded) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "حالة الاستقبال",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("يظهر ما دمتَ تستقبل الطلبات");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }

        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(
            this,
            0,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        SharedPreferences prefs = getSharedPreferences(LauncherPlugin.PREFS, MODE_PRIVATE);
        String ride = rideTitle(prefs.getBoolean(RIDE_FEATURE, false), prefs.getString(RIDE_LINE, null), degraded);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(ride != null ? ride : degraded ? "انقطع الاتصال" : "أنت متصل")
            .setContentText(
                prefs.getBoolean(BubbleSwitch.AFTER_RIDE, false)
                    ? "تتوقّف بعد انتهاء هذه الرحلة"
                    : ride != null
                    ? "اضغط للعودة إلى الرحلة"
                    : degraded
                    ? "افتح التطبيق لإعادة الاستقبال"
                    : "تستقبل الطلبات — اضغط لفتح التطبيق"
            )
            .setSmallIcon(R.drawable.ic_stat_taxo)
            .setColor(android.graphics.Color.parseColor("#F05A28"))
            // **الإيقافُ من الإشعار بلا فتح التطبيق** (أمرُ المالك ٣٠/١٢) — مخرجُ من مسح التطبيقَ والزرَّ
            .addAction(0, "إيقاف الاستقبال", PendingIntent.getBroadcast(
                this, 0, new Intent(this, OnlineStopReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setContentIntent(tap)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
    }
}
