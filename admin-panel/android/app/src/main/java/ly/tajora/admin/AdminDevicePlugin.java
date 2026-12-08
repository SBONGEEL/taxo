package ly.tajora.admin;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;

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

import java.io.File;
import java.io.FileOutputStream;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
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
 *   <li>{@code appVersion()} / {@code installUpdate({base64, sha256})} — <b>تنبيهُ التحديث</b> (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١): الحزمةُ تُنزَّل
 *       بجلسة الموظّف من الصفحة المحميّة، <b>ولا تُسلَّم لمثبّت أندرويد إلا وبصمتُها = المعلنة، واسمُها اسمُنا، ورقمُها أعلى، وشهادتُها شهادتُنا</b>.</li>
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
        if (path.startsWith("/drivers")) return R.drawable.ic_sc_review;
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

    /** <b>«جاهزية التطبيق»</b> (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج، SPEC §١٥٠) — الإشعاراتُ، وإذنُ «التثبيت من هذا المصدر» لتحديثات الصفحة المحميّة */
    @PluginMethod
    public void permissions(PluginCall call) {
        Context ctx = getContext();
        JSArray rows = new JSArray();
        rows.put(permissionRow("notifications", NotificationManagerCompat.from(ctx).areNotificationsEnabled()));
        if (Build.VERSION.SDK_INT >= 26) {
            rows.put(permissionRow("install_updates", ctx.getPackageManager().canRequestPackageInstalls()));
        }
        JSObject answer = new JSObject();
        answer.put("rows", rows);
        call.resolve(answer);
    }

    private static JSObject permissionRow(String key, boolean on) {
        JSObject row = new JSObject();
        row.put("key", key);
        row.put("on", on);
        return row;
    }

    /** <b>الصفحةُ بعينها</b> لا الإعداداتُ العامّة — وما لا صفحةَ له في هذا الإصدار يقع على تفاصيل التطبيق */
    @PluginMethod
    public void openPermission(PluginCall call) {
        String key = call.getString("key", "");
        String pkg = getContext().getPackageName();
        Intent intent = null;
        if ("notifications".equals(key) && Build.VERSION.SDK_INT >= 26) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
        } else if ("install_updates".equals(key) && Build.VERSION.SDK_INT >= 26) {
            intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + pkg));
        }
        if (intent == null) intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("open_failed");
        }
    }

    /** <b>الإصدارُ المثبَّت</b> — {@code versionCode} هو ما يقارن به أندرويد، والاسمُ للعرض */
    @PluginMethod
    public void appVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            JSObject answer = new JSObject();
            answer.put("code", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
            answer.put("name", info.versionName);
            call.resolve(answer);
        } catch (Exception e) {
            call.reject("version_unknown");
        }
    }

    /**
     * <b>تثبيتُ تحديثٍ نزّلته الصفحةُ المحميّة</b>. يرفض قبل المثبّت: بصمةٌ تخالف المعلنةَ ({@code sha256_mismatch})، أو حزمةٌ لغير تطبيقنا
     * ({@code foreign_package})، أو رقمٌ لا يعلو المثبَّتَ ({@code not_newer})، أو شهادةٌ غيرُ شهادتنا ({@code foreign_signer}) — أندرويد يرفض
     * الأخيرةَ أيضاً، لكن بعد أن يسأل المستخدمَ ويُسقط. <b>وإذنُ «التثبيت من هذا المصدر» يُطلب مرّةً</b> ({@code install_not_allowed}).
     */
    @PluginMethod
    public void installUpdate(PluginCall call) {
        String b64 = call.getString("base64");
        String expected = call.getString("sha256", "");
        if (b64 == null || b64.isEmpty()) {
            call.reject("empty");
            return;
        }
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            String actual = hex(MessageDigest.getInstance("SHA-256").digest(bytes));
            if (!actual.equalsIgnoreCase(expected)) {
                call.reject("sha256_mismatch");
                return;
            }
            File dir = new File(getContext().getCacheDir(), "update");
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("io");
                return;
            }
            File apk = new File(dir, "taxo-admin.apk");
            try (FileOutputStream out = new FileOutputStream(apk)) {
                out.write(bytes);
            }
            PackageManager pm = getContext().getPackageManager();
            int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo incoming = pm.getPackageArchiveInfo(apk.getPath(), flags);
            PackageInfo installed = pm.getPackageInfo(getContext().getPackageName(), flags);
            if (incoming == null || !getContext().getPackageName().equals(incoming.packageName)) {
                call.reject("foreign_package");
                return;
            }
            long inCode = Build.VERSION.SDK_INT >= 28 ? incoming.getLongVersionCode() : incoming.versionCode;
            long myCode = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
            if (inCode <= myCode) {
                call.reject("not_newer");
                return;
            }
            if (!Arrays.equals(signers(incoming), signers(installed))) {
                call.reject("foreign_signer");
                return;
            }
            if (Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
                Intent allow = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName()));
                allow.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(allow);
                call.reject("install_not_allowed");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent install = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(install);
            call.resolve();
        } catch (Exception e) {
            call.reject("io");
        }
    }

    private static String[] signers(PackageInfo info) throws Exception {
        Signature[] all;
        if (Build.VERSION.SDK_INT >= 28 && info.signingInfo != null) {
            all = info.signingInfo.hasMultipleSigners()
                    ? info.signingInfo.getApkContentsSigners()
                    : info.signingInfo.getSigningCertificateHistory();
        } else {
            all = info.signatures;
        }
        if (all == null) return new String[0];
        String[] out = new String[all.length];
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (int i = 0; i < all.length; i++) out[i] = hex(digest.digest(all[i].toByteArray()));
        Arrays.sort(out);
        return out;
    }

    private static String hex(byte[] bytes) {
        StringBuilder b = new StringBuilder(bytes.length * 2);
        for (byte x : bytes) b.append(String.format("%02x", x));
        return b.toString();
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
