package ly.tajora.driver;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/**
 * <b>قنواتُ إشعار الكبتن بأصواتها</b> — المجموعةُ الثانية (SPEC §٦١-ل/٣–٥، ٢٠٢٦-١٠-٠٥).
 *
 * <p><b>تُنشأ عند الإقلاع لا عند أوّل إشعار</b>: الإشعارُ الواصلُ والتطبيقُ مغلقٌ يرسمه
 * النظامُ بقناته — <b>وقناةٌ لم تُنشأ بعدُ تُسقطه إلى الاحتياطية بلا صوتها</b>. وكانت قناةُ
 * الطلب تُنشأ كسولاً عند أوّل بطاقةٍ أو أوّل فتحٍ لشاشة الأذونات، وما عداها بلا قناةٍ أصلاً.
 *
 * <p><b>وصوتُ القناة وأهميّتُها يُضبطان مرّةً عند إنشائها</b> (أندرويد) — فلا يُعاد ضبطُ قناةٍ
 * قائمة، والصوتُ الجديدُ معرّفٌ جديد. <b>والمعرّفاتُ هي ما في
 * {@code backend/app/services/push/channels.py} حرفاً</b>، والتطبيقُ يبلّغ الخادمَ أنها عنده
 * ({@code src/lib/push.ts → channelSet}) — <b>فلا يُرسل إليها قبل أن توجد</b>.
 *
 * <p><b>والطلبُ في {@link OfferAlert}</b> — قناتُه على مجرى المنبّه، وهنا يُضمن إنشاؤها مع أخواتها.
 * <b>وما يصل الراكبَ وحدَه</b> (قَبِل، يقترب، وصل، بدأت) <b>لا قناةَ له هنا</b>: لا يصل الكبتن.
 */
final class TaxoChannels {

    /** «انتهت الرحلة» — بانتظار اختيار الراكب طريقةَ الدفع. */
    static final String ENDED = "taxo.ended";
    /** «نجح دفعٌ أو شحن» — مالٌ وصل: بقشيشٌ أو مكافأة. */
    static final String PAYMENT = "taxo.payment";
    /** <b>العامّ — وقناةُ الافتراض في البيان</b>: ما لا قناةَ له يقع فيها بصوت «الإشعار». */
    static final String GENERAL = "taxo.general";
    /**
     * <b>المكالمةُ الواردة — المجموعةُ الثالثة</b> (§٦٦-ج/١٧، الحزمةُ «2.0»). <b>يرسمها {@link CallAlert}
     * لا النظام</b>: الخادمُ يرسلها بياناتٍ وحدَها لجهازٍ بلّغ بهذه القناة ({@code src/lib/push.ts → channelSet})،
     * <b>فوجودُها شاهدٌ على الخدمة</b> — وهما في الحزمة نفسِها.
     */
    static final String CALL = "taxo.call";

    private TaxoChannels() {}

    /**
     * يُنادى من {@link MainActivity#onCreate}، <b>ومن {@link CallAlert#show} قبل أن يرسم</b>: الرنينُ يصل والتطبيقُ مقتول
     * فلا {@code onCreate} قبله، وإشعارٌ على قناةٍ لم تُنشأ لا يُرسم — <b>ولا يكلّف شيئاً بعد أوّل مرّة</b>.
     */
    static void ensure(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        OfferAlert.ensureChannel(context);
        create(context, manager, ENDED, "انتهاء الرحلة",
                NotificationManager.IMPORTANCE_HIGH, R.raw.taxo_ended);
        create(context, manager, PAYMENT, "المدفوعات",
                NotificationManager.IMPORTANCE_HIGH, R.raw.taxo_payment);
        create(context, manager, GENERAL, "إشعارات عامة",
                NotificationManager.IMPORTANCE_DEFAULT, R.raw.taxo_notify);
        createCall(context, manager);
        int[] update = {R.raw.taxo_ride_update_1, R.raw.taxo_ride_update_2, R.raw.taxo_ride_update_3};
        createToned(context, manager, ENDED, "انتهاء الرحلة", tones(new int[] {R.raw.taxo2_ended_1, R.raw.taxo2_ended_2, R.raw.taxo2_ended_3, R.raw.taxo2_ended_4, R.raw.taxo2_ended_5}, update));
        createToned(context, manager, PAYMENT, "المدفوعات", tones(new int[] {R.raw.taxo2_payment_1, R.raw.taxo2_payment_2, R.raw.taxo2_payment_3, R.raw.taxo2_payment_4, R.raw.taxo2_payment_5}, update));
        OfferAlert.ensureToneChannels(context);
        // **المجموعةُ السابعة: صوتُ TAXO الرسميّ** (أمرُ المالك ١٥/١٢، ٣) — آخرَ ما يُنشأ، فوجودُ عامّتها شاهدٌ على أخواتها. **والطلبُ
        // كما هو**: قناتُه ({@code taxo.offer.v3}) ونغمتُه المتكرّرةُ ({@link OfferTone}) هما الملفُّ الرسميُّ الكاملُ نفسُه بصمةً
        createBeep(context, manager, ENDED + BEEP, "انتهاء الرحلة", NotificationManager.IMPORTANCE_HIGH);
        createBeep(context, manager, PAYMENT + BEEP, "المدفوعات", NotificationManager.IMPORTANCE_HIGH);
        createBeep(context, manager, GENERAL_BEEP, "إشعارات عامة", NotificationManager.IMPORTANCE_DEFAULT);
        // **المجموعةُ الثامنة: النغمةُ المختارةُ بالاسم** (أمرُ المالك ١٥/١٢ الثاني، ٣) — والمكالمةُ قناةٌ جديدة؛ آخرُها شاهدُها
        createCall(context, manager, CALL_V2);
        createNamedToned(context, manager, ENDED, "انتهاء الرحلة", tones(new int[] {R.raw.taxo2_ended_1, R.raw.taxo2_ended_2, R.raw.taxo2_ended_3, R.raw.taxo2_ended_4, R.raw.taxo2_ended_5}, update));
        createBeep(context, manager, NEARBY, "طلبات قريبة وأنت غير متصل", NotificationManager.IMPORTANCE_DEFAULT);
        createNamedToned(context, manager, PAYMENT, "المدفوعات", tones(new int[] {R.raw.taxo2_payment_1, R.raw.taxo2_payment_2, R.raw.taxo2_payment_3, R.raw.taxo2_payment_4, R.raw.taxo2_payment_5}, update));
    }

    /**
     * <b>المجموعةُ الثامنة — كلُّ مستخدمٍ يسمع النغمةَ التي اختارها</b> (أمرُ المالك ١٥/١٢ الثاني، ٣). قنواتُ النغمات والمكالمة أُنشئت
     * بعنوانٍ <b>برقم المورد</b>، والأرقامُ بترتيب الأسماء — فإضافتا ١٧/١١ ({@code taxo2_*}) و٢٦/١١ ({@code taxo_offer_beep} قبل
     * {@code taxo_payment} و{@code taxo_ride_*}) أزاحتاها، <b>وصوتُ قناةٍ قائمةٍ لا يُصلَح</b>. <b>فمعرّفاتٌ جديدةٌ بالاسم</b>:
     * {@code <الحدث>.tone.<النغمة>} و{@code taxo.call.v2}، والخادمُ يرسل إليها للثامنة ({@code push/channels.py → CHANNELS_V8}).
     * <b>والطلبُ لا يتبع النغمة</b> (السادسة فما فوق: {@link OfferTone})، وقناتُه {@code taxo.offer.v3} أُنشئت بعد آخر إزاحة.
     */
    static final String TONE = ".tone.";
    /** قناةُ المكالمة بالاسم — يرسم عليها {@link CallAlert} في هذه الحزمة. */
    static final String CALL_V2 = "taxo.call.v2";
    /** <b>شاهدُ المجموعة الثامنة</b> — آخرُ ما يُنشأ ({@code src/lib/push.ts → NAMED_TONE_CHANNEL}). */
    static final String TONE_WITNESS = PAYMENT + TONE + "s1_3";
    /** <b>المجموعةُ التاسعة: «طلب قريب» لغير المتّصل</b> ({@link NearbyAlert}، أمرُ المالك ٢٩/١٢ ليلاً) — صوتُ الإشعار العاديّ على مجراه، يحترم الصامت؛
     *  وجودُها شاهدٌ على أنّ الحزمةَ ترسمه وتمحوه وتفتح بطاقتَه ({@code push.ts → NEARBY_CHANNEL}). */
    static final String NEARBY = "taxo.nearby";

    private static void createNamedToned(Context context, NotificationManager manager, String base, String name, int[] raws) {
        for (int i = 0; i < TONES.length; i++) {
            if (TONES[i].equals(NEW_DEFAULT)) continue;
            create(context, manager, base + TONE + TONES[i], name + " · " + toneLabel(i),
                    NotificationManager.IMPORTANCE_HIGH, raws[i]);
        }
    }

    /** لاحقةُ قنوات «بيب بيب… TAXO» القصير — النغمةُ الافتراضيّةُ الجديدةُ لكلِّ حدث (الخادم: {@code push/channels.py → BEEP}). */
    static final String BEEP = ".beep";
    /** <b>العامُّ بالصوت الرسميّ — وقناةُ الافتراض في البيان من هذه الحزمة</b>، وشاهدُ المجموعة السابعة ({@code src/lib/push.ts}). */
    static final String GENERAL_BEEP = "taxo.general.beep";

    /**
     * <b>قناةُ «بيب بيب… TAXO» القصير</b> ({@code taxo_z_beep_short}، ١٫١ ث قُصّ من الملفّ الرسميّ بلا تغيير) — <b>على مجرى الإشعارات</b>
     * فتسكت حيث يسكت الهاتف <b>وتهتزّ حيث يهتزّ</b>، وما غيّره صاحبُ الهاتف في إعدادات القناة يبقى له.
     */
    private static void createBeep(Context context, NotificationManager manager, String id, String name, int importance) {
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(id, name + " · صوت TAXO", importance);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 250, 150, 250});
        channel.setSound(sound(context, R.raw.taxo_z_beep_short), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        manager.createNotificationChannel(channel);
    }

    /**
     * <b>«نغمة الإشعارات» — المجموعةُ الرابعة</b> (أمرُ المالك ٢٠٢٦-١١-١٧، ج/١): <b>قناةٌ لكلِّ نغمة</b> لأن صوتَ القناة لا يتغيّر بعد
     * إنشائها. معرّفُها معرّفُ الحدث ولاحقةُ النغمة ({@code taxo.ended.s1_2})، <b>والقنواتُ القديمةُ تبقى كما هي</b> لمن بقي على
     * الافتراضيّ. والخادمُ يختار القناةَ بنغمة صاحب الجهاز (`push/channels.py → toned`) <b>ولا يرسل إليها قبل أن يبلّغ بها الجهاز</b>.
     */
    static final String[] TONES = {"s2_1", "s2_2", "s2_3", "s2_4", "s2_5", "s1_1", "s1_2", "s1_3"};
    /** <b>الافتراضيُّ الجديد</b> (قرارُ المالك ١٧/١١/٢٠٢٦): الخيارُ ٥ من المجموعة الثانية — قناتُه {@code <الحدث>.s2_5} كأخواتها. */
    static final String NEW_DEFAULT = "s2_5";

    /** اسمُ النغمة في إعدادات أندرويد: «الافتراضيّة» للخامسة من الثانية، وما عداها بترتيب الإعداد في التطبيق (١–٧). */
    static String toneLabel(int i) {
        return TONES[i].equals(NEW_DEFAULT) ? "الافتراضيّة" : String.valueOf(i < 4 ? i + 1 : i);
    }

    private static int[] tones(int[] second, int[] first) {
        int[] all = new int[second.length + first.length];
        System.arraycopy(second, 0, all, 0, second.length);
        System.arraycopy(first, 0, all, second.length, first.length);
        return all;
    }

    static void createToned(Context context, NotificationManager manager, String base, String name, int[] raws) {
        for (int i = 0; i < TONES.length; i++) {
            create(context, manager, base + "." + TONES[i], name + " · " + toneLabel(i),
                    NotificationManager.IMPORTANCE_HIGH, raws[i]);
        }
        String vibrate = base + ".vibrate";
        if (manager.getNotificationChannel(vibrate) != null) return;
        NotificationChannel channel = new NotificationChannel(vibrate, name + " · اهتزاز", NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(null, null);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 350, 200, 350});
        manager.createNotificationChannel(channel);
    }

    /**
     * <b>قناةُ المكالمة — على مجرى الرنين لا الإشعار ولا المنبّه</b>: تسكت حيث يسكت رنينُ الهاتف (الصامت)
     * وتهتزّ حيث يهتزّ، <b>كمكالمةٍ حقيقيّة</b> — <b>بخلاف الطلب</b> الذي يصيح على مجرى المنبّه ولو كان صامتاً.
     * <b>وصوتُها رنينُ المكالمة داخل التطبيق نفسُه</b> ({@code taxo_call} = {@code request.mp3} في
     * {@code src/lib/sound.ts → callRing}) — فلا تفترق نغمتان لحدثٍ واحد. <b>وتكرارُه من الإشعار</b>
     * ({@code FLAG_INSISTENT} في {@link CallAlert}) لا من الملفّ.
     */
    private static void createCall(Context context, NotificationManager manager) {
        createCall(context, manager, CALL);
    }

    private static void createCall(Context context, NotificationManager manager, String id) {
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(
                id, "المكالمات الواردة", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("مكالمةُ الراكب أثناء الرحلة — ترنّ والتطبيقُ مغلق.");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 350, 200, 350});
        channel.setSound(sound(context, R.raw.taxo_call), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        manager.createNotificationChannel(channel);
    }

    /**
     * عنوانُ صوتٍ من {@code res/raw} — <b>باسم الحزمة المثبَّتة</b> (حزمةُ التجربة {@code .test}) <b>وباسم الملفّ لا رقمه</b>.
     *
     * <p><b>⚠ لمَ الاسم</b> (قِيس على S21 في ١٥/١٢): القناةُ تحفظ العنوانَ يومَ تُنشأ ولا يتغيّر بعدها، <b>والرقمُ يُعطى للملفّات بترتيبها
     * الأبجديّ</b> — فملفٌّ جديدٌ في الوسط يزيح أرقامَ ما بعده، فترنّ قناةٌ قديمةٌ على هاتفٍ محدَّثٍ بملفٍّ آخر (رنّت قناةُ المكالمات بالبيب
     * القصير). <b>فالقنواتُ الجديدةُ بالاسم</b>، <b>والقديمةُ المحفوظةُ بالرقم تبقى صحيحةً ما دام كلُّ ملفٍّ جديدٍ في {@code res/raw}
     * يُسمّى ليقع آخرَ الترتيب</b> ({@code taxo_z_…}) — ولا يُعاد تسميةُ ملفٍّ قائمٍ ولا يُحذف.
     */
    static Uri sound(Context context, int raw) {
        return Uri.parse("android.resource://" + context.getPackageName() + "/raw/" + context.getResources().getResourceEntryName(raw));
    }

    private static void create(Context context, NotificationManager manager,
                               String id, String name, int importance, int raw) {
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setSound(sound(context, raw), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        manager.createNotificationChannel(channel);
    }
}
