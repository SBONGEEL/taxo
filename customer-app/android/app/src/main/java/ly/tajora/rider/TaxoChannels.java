package ly.tajora.rider;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

/**
 * <b>قنواتُ إشعار الراكب بأصواتها</b> — المجموعةُ الثانية (SPEC §٦١-ل/٣–٥، ٢٠٢٦-١٠-٠٥).
 *
 * <p><b>لكلِّ حدثٍ صوتُه</b> كما اختاره المالك (§٦١-ك): «قَبِل كبتن» غيرُ «وصل» غيرُ «انتهت» —
 * <b>والتطبيقُ مغلقٌ يرسم النظامُ الإشعارَ بصوت قناته</b>، فصوتٌ واحدٌ للجميع كان يجعل أهمَّ
 * لحظات الرحلة كإشعارِ حملة.
 *
 * <p><b>تُنشأ عند الإقلاع لا عند أوّل إشعار</b>: قناةٌ لم تُنشأ بعدُ تُسقط الإشعارَ إلى
 * الاحتياطية بلا صوتها. <b>وصوتُ القناة وأهميّتُها يُضبطان مرّةً عند إنشائها</b> (أندرويد) —
 * فلا يُعاد ضبطُ قناةٍ قائمة. <b>والمعرّفاتُ هي ما في
 * {@code backend/app/services/push/channels.py} حرفاً</b>، والتطبيقُ يبلّغ الخادمَ أنها عنده
 * ({@code src/lib/push.ts → channelSet}) — <b>فلا يُرسل إليها قبل أن توجد</b>.
 */
final class TaxoChannels {

    static final String ACCEPTED = "taxo.accepted";
    static final String APPROACHING = "taxo.approaching";
    static final String ARRIVED = "taxo.arrived";
    static final String STARTED = "taxo.started";
    static final String ENDED = "taxo.ended";
    /** «نجح دفعٌ أو شحن» — مالٌ وصل، لا رسمٌ خرج. */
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
        int high = NotificationManager.IMPORTANCE_HIGH;
        create(context, manager, ACCEPTED, "قبول الرحلة", high, R.raw.taxo_accepted);
        create(context, manager, APPROACHING, "اقتراب الكابتن", high, R.raw.taxo_approaching);
        create(context, manager, ARRIVED, "وصول الكابتن", high, R.raw.taxo_arrived);
        create(context, manager, STARTED, "بدء الرحلة", high, R.raw.taxo_started);
        create(context, manager, ENDED, "انتهاء الرحلة", high, R.raw.taxo_ended);
        create(context, manager, PAYMENT, "الدفع والشحن", high, R.raw.taxo_payment);
        create(context, manager, GENERAL, "إشعارات عامة",
                NotificationManager.IMPORTANCE_DEFAULT, R.raw.taxo_notify);
        int[] update = {R.raw.taxo_ride_update_1, R.raw.taxo_ride_update_2, R.raw.taxo_ride_update_3};
        int[] arrived = {R.raw.taxo_captain_arrived_1, R.raw.taxo_captain_arrived_2, R.raw.taxo_captain_arrived_3};
        // «اقتراب الكبتن» بصوت «قُبلت» في المجموعة الثانية — لا صوتَ اقترابٍ فيها
        createToned(context, manager, ACCEPTED, "قبول الرحلة", tones(new int[] {R.raw.taxo2_accepted_1, R.raw.taxo2_accepted_2, R.raw.taxo2_accepted_3, R.raw.taxo2_accepted_4, R.raw.taxo2_accepted_5}, update));
        createToned(context, manager, APPROACHING, "اقتراب الكابتن", tones(new int[] {R.raw.taxo2_accepted_1, R.raw.taxo2_accepted_2, R.raw.taxo2_accepted_3, R.raw.taxo2_accepted_4, R.raw.taxo2_accepted_5}, update));
        createToned(context, manager, ARRIVED, "وصول الكابتن", tones(new int[] {R.raw.taxo2_captain_arrived_1, R.raw.taxo2_captain_arrived_2, R.raw.taxo2_captain_arrived_3, R.raw.taxo2_captain_arrived_4, R.raw.taxo2_captain_arrived_5}, arrived));
        createToned(context, manager, STARTED, "بدء الرحلة", tones(new int[] {R.raw.taxo2_started_1, R.raw.taxo2_started_2, R.raw.taxo2_started_3, R.raw.taxo2_started_4, R.raw.taxo2_started_5}, update));
        createToned(context, manager, ENDED, "انتهاء الرحلة", tones(new int[] {R.raw.taxo2_ended_1, R.raw.taxo2_ended_2, R.raw.taxo2_ended_3, R.raw.taxo2_ended_4, R.raw.taxo2_ended_5}, update));
        createToned(context, manager, PAYMENT, "الدفع والشحن", tones(new int[] {R.raw.taxo2_payment_1, R.raw.taxo2_payment_2, R.raw.taxo2_payment_3, R.raw.taxo2_payment_4, R.raw.taxo2_payment_5}, update));
        createCall(context, manager);
        // **شاهدُ المجموعة الخامسة** (§١٠٣/12) — الغلافُ الذي يرسم إشعارَ الكبتن الغنيّ
        RideNotice.ensureChannel(context);
        // **المجموعةُ السابعة: صوتُ TAXO الرسميّ** (أمرُ المالك ١٥/١٢، ٣) — آخرَ ما يُنشأ، فوجودُ عامّتها شاهدٌ على كلِّ أخواتها
        for (String event : new String[] {ACCEPTED, APPROACHING, ARRIVED, STARTED, ENDED, PAYMENT}) {
            createBeep(context, manager, event + BEEP, high);
        }
        createBeep(context, manager, GENERAL_BEEP, NotificationManager.IMPORTANCE_DEFAULT);
        // **المجموعةُ الثامنة: النغمةُ المختارةُ بالاسم** (أمرُ المالك ١٥/١٢ الثاني، ٣) — قنواتٌ جديدةُ المعرّف لكلِّ نغمة، **والمكالمةُ قناةٌ
        // جديدة**؛ آخرُها شاهدُها ({@code TONE_WITNESS}، {@code src/lib/push.ts})
        createCall(context, manager, CALL_V2);
        createNamedToned(context, manager, ACCEPTED, "قبول الرحلة", tones(new int[] {R.raw.taxo2_accepted_1, R.raw.taxo2_accepted_2, R.raw.taxo2_accepted_3, R.raw.taxo2_accepted_4, R.raw.taxo2_accepted_5}, update));
        createNamedToned(context, manager, APPROACHING, "اقتراب الكابتن", tones(new int[] {R.raw.taxo2_accepted_1, R.raw.taxo2_accepted_2, R.raw.taxo2_accepted_3, R.raw.taxo2_accepted_4, R.raw.taxo2_accepted_5}, update));
        createNamedToned(context, manager, ARRIVED, "وصول الكابتن", tones(new int[] {R.raw.taxo2_captain_arrived_1, R.raw.taxo2_captain_arrived_2, R.raw.taxo2_captain_arrived_3, R.raw.taxo2_captain_arrived_4, R.raw.taxo2_captain_arrived_5}, arrived));
        createNamedToned(context, manager, STARTED, "بدء الرحلة", tones(new int[] {R.raw.taxo2_started_1, R.raw.taxo2_started_2, R.raw.taxo2_started_3, R.raw.taxo2_started_4, R.raw.taxo2_started_5}, update));
        createNamedToned(context, manager, ENDED, "انتهاء الرحلة", tones(new int[] {R.raw.taxo2_ended_1, R.raw.taxo2_ended_2, R.raw.taxo2_ended_3, R.raw.taxo2_ended_4, R.raw.taxo2_ended_5}, update));
        createNamedToned(context, manager, PAYMENT, "الدفع والشحن", tones(new int[] {R.raw.taxo2_payment_1, R.raw.taxo2_payment_2, R.raw.taxo2_payment_3, R.raw.taxo2_payment_4, R.raw.taxo2_payment_5}, update));
    }

    /**
     * <b>المجموعةُ الثامنة — كلُّ مستخدمٍ يسمع النغمةَ التي اختارها</b> (أمرُ المالك ١٥/١٢ الثاني، ٣). <b>العلّةُ مقيسة</b>: قنواتُ النغمات
     * ({@code taxo.ended.s1_2}) والمكالمةُ ({@code taxo.call}) أُنشئت بعنوانٍ <b>برقم المورد</b>، والأرقامُ بترتيب الأسماء — فإضافتا ١٧/١١
     * ({@code taxo2_*} قبل كلِّ {@code taxo_*}) و٢٦/١١ أزاحتاها: هاتفٌ أنشأها قبلهما يعزف اليومَ ملفّاً آخر، <b>وصوتُ قناةٍ قائمةٍ لا يُصلَح</b>
     * (أندرويد). <b>فالعلاجُ معرّفاتٌ جديدةٌ بالاسم</b>: {@code <الحدث>.tone.<النغمة>} و{@code taxo.call.v2} — والخادمُ يرسل إليها حين يبلّغ
     * الجهازُ بالثامنة ({@code push/channels.py → CHANNELS_V8}). والقديمةُ تبقى للحزم الأقدم.
     */
    static final String TONE = ".tone.";
    /** قناةُ المكالمة بالاسم — يرسم عليها {@link CallAlert} في هذه الحزمة. */
    static final String CALL_V2 = "taxo.call.v2";
    /** <b>شاهدُ المجموعة الثامنة</b> — آخرُ ما يُنشأ ({@code src/lib/push.ts → NAMED_TONE_CHANNEL}). */
    static final String TONE_WITNESS = PAYMENT + TONE + "s1_3";

    /** نغماتُ الاختيار بلا {@link #NEW_DEFAULT}: الافتراضيُّ في السابعة فما فوق {@code .beep}، فلا يُرسل إلى {@code s2_5} فيها. */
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
     * فتسكت حيث يسكت الهاتف <b>وتهتزّ حيث يهتزّ</b> (الاهتزازُ مشغَّلٌ فيها)، وما غيّره صاحبُ الهاتف في إعدادات القناة يبقى له.
     * <b>والقنواتُ القديمةُ تبقى</b> لمن اختار نغمةً أخرى بنفسه.
     */
    private static void createBeep(Context context, NotificationManager manager, String id, int importance) {
        if (manager.getNotificationChannel(id) != null) return;
        String base = id.equals(GENERAL_BEEP) ? "إشعارات عامة" : labelOf(id.substring(0, id.length() - BEEP.length()));
        NotificationChannel channel = new NotificationChannel(id, base + " · صوت TAXO", importance);
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 250, 150, 250});
        channel.setSound(sound(context, R.raw.taxo_z_beep_short), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
        manager.createNotificationChannel(channel);
    }

    private static String labelOf(String event) {
        switch (event) {
            case ACCEPTED: return "قبول الرحلة";
            case APPROACHING: return "اقتراب الكابتن";
            case ARRIVED: return "وصول الكابتن";
            case STARTED: return "بدء الرحلة";
            case ENDED: return "انتهاء الرحلة";
            case PAYMENT: return "الدفع والشحن";
            default: return "إشعارات";
        }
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

    /**
     * <b>قناةُ المكالمة — على مجرى الرنين لا الإشعار ولا المنبّه</b>: تسكت حيث يسكت رنينُ الهاتف (الصامت)
     * وتهتزّ حيث يهتزّ، <b>كمكالمةٍ حقيقيّة</b>. <b>وصوتُها رنينُ المكالمة داخل التطبيق نفسُه</b>
     * ({@code taxo_call} = {@code request.mp3} في {@code src/lib/sound.ts → callRing}) — فلا تفترق نغمتان لحدثٍ واحد.
     * <b>وتكرارُه من الإشعار</b> ({@code FLAG_INSISTENT} في {@link CallAlert}) لا من الملفّ.
     */
    private static void createCall(Context context, NotificationManager manager) {
        createCall(context, manager, CALL);
    }

    private static void createCall(Context context, NotificationManager manager, String id) {
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(
                id, "المكالمات الواردة", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("مكالمةُ الكابتن أثناء الرحلة — ترنّ والتطبيقُ مغلق.");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 350, 200, 350});
        channel.setSound(sound(context, R.raw.taxo_call), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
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
}
