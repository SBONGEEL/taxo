package ly.tajora.rnbridge;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * <b>حاملُ الملحقات المنقولة</b> — يسجّلها بأسمائها ({@code @CapacitorPlugin(name)}) وينادي أبوابَها ({@code @PluginMethod}) كما كان
 * يفعل الغلاف، فتبقى نداءاتُ الواجهة كما هي: {@code OfferAlert.show(…)}، {@code OnlineService.start(…)}، {@code Launcher.setPrefs(…)}.
 *
 * <p><b>وخيطُ النداء خيطٌ له حلقة</b> كما في الغلاف: ورقةُ الطلب وفقاعتُه نافذتان لا تُضافان إلا من خيطٍ كهذا.
 */
public final class ShellPlugins implements Plugin.Host {

    /** يوصل الحدثَ إلى الواجهة. */
    public interface Emitter {
        void emit(String plugin, String event, String json);
    }

    /** جوابُ نداءٍ واحد. */
    public interface Reply {
        void resolve(String json);

        void reject(String code, String message);
    }

    private final Context app;
    private final ActivitySource activity;
    private final Emitter emitter;
    private final Map<String, Plugin> plugins = new LinkedHashMap<>();
    private final Map<String, List<String>> retained = new HashMap<>();
    private final Set<String> listening = new HashSet<>();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Handler calls;
    private boolean loaded;

    /** النشاطُ الحاليّ — قد لا يكون. */
    public interface ActivitySource {
        Activity get();
    }

    public ShellPlugins(Context app, ActivitySource activity, Emitter emitter) {
        this.app = app.getApplicationContext();
        this.activity = activity;
        this.emitter = emitter;
        HandlerThread thread = new HandlerThread("TaxoShellPlugins");
        thread.start();
        this.calls = new Handler(thread.getLooper());
    }

    public void register(Class<? extends Plugin> type) {
        CapacitorPlugin info = type.getAnnotation(CapacitorPlugin.class);
        if (info == null || info.name().isEmpty()) {
            throw new IllegalArgumentException("ملحقٌ بلا اسم: " + type.getName());
        }
        try {
            Plugin plugin = type.getDeclaredConstructor().newInstance();
            plugin.taxoAttach(this, info.name());
            plugins.put(info.name(), plugin);
        } catch (ReflectiveOperationException broken) {
            throw new IllegalStateException("تعذّر إنشاءُ الملحق " + info.name(), broken);
        }
    }

    /** {@code load()} لكلِّ ملحقٍ مرّةً واحدة — على الخيط الرئيسيّ والنشاطُ قائم (المُطلِق يقرأ نيّتَه). */
    public void loadOnce() {
        main.post(() -> {
            if (loaded) return;
            loaded = true;
            for (Plugin plugin : plugins.values()) {
                try {
                    plugin.load();
                } catch (RuntimeException ignored) {
                    // ملحقٌ تعذّر تحميلُه لا يُسقط البقيّة
                }
            }
        });
    }

    public void newIntent(Intent intent) {
        for (Plugin plugin : plugins.values()) plugin.taxoNewIntent(intent);
    }

    public void call(String pluginName, String methodName, String argsJson, Reply reply) {
        calls.post(() -> invoke(pluginName, methodName, argsJson, reply));
    }

    /** النداءُ نفسُه بعد مهلة — <b>يعدّها الطرفُ الأصليّ</b>، فتمضي والتطبيقُ في الخلفيّة أو الشاشةُ مقفلة. */
    public void callLater(String pluginName, String methodName, String argsJson, long delayMs) {
        calls.postDelayed(() -> invoke(pluginName, methodName, argsJson, null), Math.max(0L, delayMs));
    }

    private void invoke(String pluginName, String methodName, String argsJson, Reply reply) {
        Plugin plugin = plugins.get(pluginName);
        if (plugin == null) {
            if (reply != null) reply.reject("UNKNOWN_PLUGIN", "لا ملحقَ بهذا الاسم: " + pluginName);
            return;
        }
        try {
            Method method = plugin.getClass().getMethod(methodName, PluginCall.class);
            if (!method.isAnnotationPresent(PluginMethod.class)) {
                if (reply != null) reply.reject("UNKNOWN_METHOD", pluginName + "." + methodName + " ليس باباً يُنادى");
                return;
            }
            JSObject args = argsJson == null || argsJson.isEmpty() ? new JSObject() : new JSObject(argsJson);
            method.invoke(plugin, new PluginCall(args, new PluginCall.Reply() {
                @Override
                public void resolve(JSObject data) {
                    if (reply != null) reply.resolve(data == null ? null : data.toString());
                }

                @Override
                public void reject(String message, String code, Exception cause) {
                    if (reply != null) reply.reject(code == null ? "PLUGIN_REJECTED" : code, message);
                }
            }));
        } catch (NoSuchMethodException missing) {
            if (reply != null) reply.reject("UNKNOWN_METHOD", "لا بابَ بهذا الاسم: " + pluginName + "." + methodName);
        } catch (InvocationTargetException thrown) {
            Throwable cause = thrown.getCause() == null ? thrown : thrown.getCause();
            if (reply != null) reply.reject("PLUGIN_THREW", cause.getClass().getSimpleName() + ": " + cause.getMessage());
        } catch (Exception broken) {
            if (reply != null) reply.reject("BRIDGE_ERROR", broken.getClass().getSimpleName() + ": " + broken.getMessage());
        }
    }

    /** الواجهةُ بدأت تسمع هذا الحدث — يُعاد إليها ما حُفظ له قبل أن تسمع. */
    public synchronized List<String> listen(String plugin, String event) {
        String key = plugin + "/" + event;
        listening.add(key);
        List<String> kept = retained.remove(key);
        return kept == null ? new ArrayList<>() : kept;
    }

    @Override
    public Context appContext() {
        return app;
    }

    @Override
    public Activity activity() {
        return activity.get();
    }

    @Override
    public synchronized void emit(String plugin, String event, JSObject data, boolean retainUntilConsumed) {
        String json = data == null ? "{}" : data.toString();
        String key = plugin + "/" + event;
        if (retainUntilConsumed && !listening.contains(key)) {
            List<String> kept = retained.get(key);
            if (kept == null) {
                kept = new ArrayList<>();
                retained.put(key, kept);
            }
            kept.add(json);
            return;
        }
        emitter.emit(plugin, event, json);
    }
}
