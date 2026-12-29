package ly.tajora.driver;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import androidx.core.app.NotificationCompat;

import java.util.Map;

/**
 * <b>«طلب رحلة قريب منك الآن» لكابتنٍ غيرِ متّصل</b> (أمرُ المالك ٢٩/١٢/٢٠٢٦ ليلاً، ثانياً).
 *
 * <p><b>إشعارٌ هادئ لا طلبٌ وارد</b>: قناتُه {@link TaxoChannels#NEARBY} على مجرى الإشعارات — تسكت حيث يسكت الهاتف — بلا رنينٍ مكرَّر ولا شاشةٍ كاملةٍ ولا
 * نافذةٍ فوق التطبيقات. <b>والضغطُ يفتح بطاقةَ الطلب ولا يقبله</b>.
 *
 * <p><b>ويُمحى حين يُؤخذ الطلبُ أو يُلغى</b> ({@code nearby_gone}): رقمُه من رقم الرحلة، فمحوُه لا يمسّ إشعارَ غيرها.
 */
final class NearbyAlert {

    static final String REQUEST = "nearby_request";
    static final String GONE = "nearby_gone";
    private static final int ID = 4303;

    private NearbyAlert() {}

    static boolean handles(String type) {
        return REQUEST.equals(type) || GONE.equals(type);
    }

    static void handle(Context context, Map<String, String> data, String messageId) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        String ride = data.get("ride_id");
        if (manager == null || ride == null || ride.isEmpty()) return;
        if (GONE.equals(data.get("type"))) {
            manager.cancel(ride, ID);
            return;
        }
        // **صار متّصلاً بين الإرسال والوصول** — الطلبُ يبلغه من باب المتّصلين، فلا إشعارَ معه
        if (context.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE).getBoolean("online", false)) return;
        TaxoChannels.ensure(context);
        Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        for (Map.Entry<String, String> entry : data.entrySet()) open.putExtra(entry.getKey(), entry.getValue());
        // **كنقرة إشعارٍ من النظام** — تقرؤها الواجهةُ من الباب نفسِه (`PushHub.opened`)
        open.putExtra("google.message_id", messageId != null ? messageId : "nearby-" + ride);
        PendingIntent tap = PendingIntent.getActivity(
                context, ride.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String text = data.get("body");
        Notification notification = new NotificationCompat.Builder(context, TaxoChannels.NEARBY)
                .setSmallIcon(R.drawable.ic_stat_taxo)
                .setContentTitle(data.get("title"))
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
                .setAutoCancel(true)
                .setContentIntent(tap)
                // خمسُ دقائق سقفٌ لمن لم تصله رسالةُ المحو — البحثُ أقصرُ منها
                .setTimeoutAfter(5 * 60_000L)
                .build();
        try {
            manager.notify(ride, ID, notification);
        } catch (SecurityException ignored) {
            // إذنُ الإشعارات مسحوب
        }
    }
}
