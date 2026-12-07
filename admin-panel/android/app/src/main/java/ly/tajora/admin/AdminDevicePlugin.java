package ly.tajora.admin;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * <b>جسرُ ما يخصّ الهاتف</b> (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٣) — بجانب {@link AdminAlertsPlugin} لا داخله:
 *
 * <ul>
 *   <li>{@code lock()} / {@code setLock({enabled, minutes})} / {@code lockNow()} — قفلُ البصمة ومهلتُه ({@link AppLock}).</li>
 *   <li>{@code setSession({active})} — <b>الجلسةُ فُتحت أو أُغلقت</b>: تُسلِّح القفل، <b>وعند الخروج تمحو</b> الاختصاراتِ والودجة.</li>
 *   <li>{@code setShortcuts({items})} — <b>اختصاراتُ الضغط المطوّل</b> من القائمة التي تملكها الجلسة: الموظّفُ لا يرى إلا ما يُسمح له.</li>
 *   <li>{@code setWidget(numbers)} — <b>أرقامُ اليوم للودجة</b> ({@link TodayWidget})، أعدادٌ جامعةٌ لا أسماءَ ولا مال.</li>
 *   <li>حدثُ {@code openPath} — اختصارٌ أو ودجةٌ تفتح صفحتَها.</li>
 * </ul>
 */
@CapacitorPlugin(name = "AdminDevice")
public class AdminDevicePlugin extends Plugin {

    static final String ACTION_OPEN_PATH = "ly.tajora.admin.OPEN_PATH";
    static final String EXTRA_PATH = "path";
    static final String WIDGET_PREFS = "taxo_admin_widget";
    static final String WIDGET_JSON = "numbers";
    static volatile AppLock lock;

    @PluginMethod
    public void lock(PluginCall call) {
        SharedPreferences p = AppLock.prefs(getContext());
        JSObject answer = new JSObject();
        answer.put("available", AppLock.available(getContext()));
        answer.put("enabled", p.getBoolean(AppLock.ENABLED, true));
        answer.put("minutes", p.getInt(AppLock.MINUTES, AppLock.DEFAULT_MINUTES));
        call.resolve(answer);
    }

    @PluginMethod
    public void setLock(PluginCall call) {
        SharedPreferences.Editor e = AppLock.prefs(getContext()).edit();
        Boolean enabled = call.getBoolean("enabled");
        Integer minutes = call.getInt("minutes");
        if (enabled != null) e.putBoolean(AppLock.ENABLED, enabled);
        if (minutes != null && minutes >= 1 && minutes <= 60) e.putInt(AppLock.MINUTES, minutes);
        e.apply();
        lock(call);
    }

    @PluginMethod
    public void lockNow(PluginCall call) {
        AppLock current = lock;
        if (current != null) getActivity().runOnUiThread(current::lockNow);
        call.resolve();
    }

    @PluginMethod
    public void setSession(PluginCall call) {
        boolean active = Boolean.TRUE.equals(call.getBoolean("active"));
        AppLock.prefs(getContext()).edit().putBoolean(AppLock.ARMED, active).apply();
        if (!active) {
            ShortcutManagerCompat.removeAllDynamicShortcuts(getContext());
            getContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE).edit().clear().apply();
            TodayWidget.refreshAll(getContext());
        }
        call.resolve();
    }

    @PluginMethod
    public void setShortcuts(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        List<ShortcutInfoCompat> shortcuts = new ArrayList<>();
        int max = Math.min(4, ShortcutManagerCompat.getMaxShortcutCountPerActivity(getContext()));
        for (int i = 0; i < items.length() && shortcuts.size() < max; i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String path = item.optString("path", "");
            String label = item.optString("label", "");
            if (!path.startsWith("/") || label.isEmpty()) continue;
            Intent open = new Intent(getContext(), MainActivity.class)
                    .setAction(ACTION_OPEN_PATH)
                    .putExtra(EXTRA_PATH, path)
                    .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            shortcuts.add(new ShortcutInfoCompat.Builder(getContext(), "path:" + path)
                    .setShortLabel(label)
                    .setLongLabel(label)
                    .setIcon(IconCompat.createWithResource(getContext(), iconFor(path)))
                    .setIntent(open)
                    .build());
        }
        ShortcutManagerCompat.setDynamicShortcuts(getContext(), shortcuts);
        call.resolve();
    }

    private static int iconFor(String path) {
        if (path.startsWith("/drivers/review")) return R.drawable.ic_sc_review;
        if (path.startsWith("/alerts")) return R.drawable.ic_sc_alerts;
        if (path.startsWith("/support")) return R.drawable.ic_sc_support;
        if (path.startsWith("/live-map")) return R.drawable.ic_sc_map;
        return R.drawable.ic_sc_home;
    }

    @PluginMethod
    public void setWidget(PluginCall call) {
        JSObject data = call.getData();
        data.put("saved_at", System.currentTimeMillis());
        getContext().getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE).edit()
                .putString(WIDGET_JSON, data.toString()).apply();
        TodayWidget.refreshAll(getContext());
        call.resolve();
    }

    @Override
    public void load() {
        deliver(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        deliver(intent);
    }

    private void deliver(Intent intent) {
        if (intent == null || !ACTION_OPEN_PATH.equals(intent.getAction())) return;
        String path = intent.getStringExtra(EXTRA_PATH);
        if (path == null || !path.startsWith("/")) return;
        JSObject data = new JSObject();
        data.put("path", path);
        notifyListeners("openPath", data, true);
        intent.setAction(null);
    }

}
