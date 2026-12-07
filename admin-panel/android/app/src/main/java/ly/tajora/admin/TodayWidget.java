package ly.tajora.admin;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * <b>ودجةُ «اليوم»</b> (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٣): أرقامُ الرئيسيّة الأهمّ على الشاشة الرئيسيّة —
 * متّصلون · جارية · اكتملت · ينتظرون المراجعة · وثائقُ تنتظر.
 *
 * <p><b>لا تسأل الخادمَ بنفسها</b>: لا رمزَ دخولٍ على الهاتف خارج الصفحة، ولا سرَّ يُحفظ لأجلها. <b>تعرض آخرَ ما قرأته الرئيسيّة</b>
 * ({@code AdminDevice.setWidget}) ووقتَه، والنقرةُ تفتح الرئيسيّة فتتجدّد. <b>والخروجُ يمحوها</b> ({@code setSession(false)}).
 */
public class TodayWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, render(context));
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
        for (int id : ids) manager.updateAppWidget(id, render(context));
    }

    private static RemoteViews render(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        String raw = context.getSharedPreferences(AdminDevicePlugin.WIDGET_PREFS, Context.MODE_PRIVATE)
                .getString(AdminDevicePlugin.WIDGET_JSON, null);
        JSONObject n = null;
        try {
            n = raw == null ? null : new JSONObject(raw);
        } catch (Exception ignored) {
            n = null;
        }
        views.setTextViewText(R.id.w_online, value(n, "online"));
        views.setTextViewText(R.id.w_active, value(n, "active"));
        views.setTextViewText(R.id.w_completed, value(n, "completed"));
        views.setTextViewText(R.id.w_review, value(n, "review"));
        views.setTextViewText(R.id.w_documents, value(n, "documents"));
        String when = n == null
                ? "افتح التطبيقَ لقراءة الأرقام"
                : "آخرُ تحديث " + new SimpleDateFormat("HH:mm", Locale.ENGLISH).format(new Date(n.optLong("saved_at")));
        views.setTextViewText(R.id.w_updated, when);
        Intent open = new Intent(context, MainActivity.class)
                .setAction(AdminDevicePlugin.ACTION_OPEN_PATH)
                .putExtra(AdminDevicePlugin.EXTRA_PATH, "/overview")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(
                context, 4210, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    private static String value(JSONObject n, String key) {
        if (n == null || !n.has(key)) return "—";
        return String.valueOf(n.optLong(key));
    }
}
