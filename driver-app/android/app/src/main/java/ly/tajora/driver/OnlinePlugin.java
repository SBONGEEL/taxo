package ly.tajora.driver;

import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * جسرٌ رفيعٌ بين حالة «متصل» في التطبيق و{@link OnlineService}.
 *
 * <p><b>ولا قرارَ فيه</b>: التطبيقُ وحدَه يقرّر متى يبدأ الاستقبالُ ومتى
 * ينتهي — تماماً كما لا تقرّر الواجهةُ مالاً. وهذه ثلاثةُ نداءاتٍ لا أكثر،
 * <b>ولا خدمةَ دائمةً لكبتنٍ غيرِ عامل</b>: {@code stop} يقع مع كلِّ فصلٍ.
 */
@CapacitorPlugin(name = "OnlineService")
public class OnlinePlugin extends Plugin {

    /**
     * يبدأ الاستقبال — <b>ومعه ما تحتاجه الخدمةُ لتبثّ بنفسها</b>.
     *
     * <p><b>ورمزُ الوصولِ يُمرَّر مع كلِّ نبضة</b> لا مرةً عند البدء: الويبُ
     * يجدّده وهو حيّ، فيبقى ما تحمله الخدمةُ أحدثَ ما صدر. <b>ولا يُمرَّر
     * رمزُ التجديد</b> — مُدوَّرٌ ذو استعمالٍ واحد (§23)، وحاملان له يخرجان
     * صاحبَه من حسابه.
     */
    @PluginMethod
    public void start(PluginCall call) {
        Intent intent = new Intent(getContext(), OnlineService.class);
        intent.putExtra("endpoint", call.getString("endpoint"));
        intent.putExtra("token", call.getString("token"));
        // **فاصلُ «المتاح» من لوحة البثّ** (§١٠٣ A/3) — غائبٌ من ويبٍ أقدم: الخدمةُ على فاصلها كما كانت
        Integer seconds = call.getInt("interval_seconds");
        if (seconds != null) intent.putExtra("interval_ms", seconds * 1000L);
        // **نبضةُ اللوحة ومسافةُ الحركة** (§١٠٣ B/15) — لإرسالٍ أقلّ والكبتنُ واقف، لا أقلَّ من النبضة
        Integer heartbeat = call.getInt("heartbeat_seconds");
        if (heartbeat != null) intent.putExtra("heartbeat_ms", heartbeat * 1000L);
        Integer move = call.getInt("move_meters");
        if (move != null) intent.putExtra("move_meters", (int) move);
        dispatch(getContext(), intent);
        call.resolve();
    }

    /** المقبسُ سقط والكبتنُ ما زال «متصلاً» — فيقول الإشعارُ الحقيقة. */
    @PluginMethod
    public void degraded(PluginCall call) {
        send(OnlineService.ACTION_DEGRADED);
        call.resolve();
    }

    /** <b>إشاراتُ الجهاز</b> (SPEC §١٠٣ B/17 و25) — قراءةٌ يرسلها الويبُ إلى اللوحة حين يشتعل مفتاحُها، <b>ولا تحجب شيئاً</b>. */
    @PluginMethod
    public void signals(PluginCall call) {
        JSObject out = new JSObject();
        out.put("mock_location", DeviceSignals.mockRecently(getContext()));
        out.put("rooted", DeviceSignals.rooted());
        out.put("emulator", DeviceSignals.emulator());
        call.resolve(out);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().getSharedPreferences(LauncherPlugin.PREFS, android.content.Context.MODE_PRIVATE).edit().putBoolean(OnlineService.WANTED, false).apply();
        getContext().stopService(new Intent(getContext(), OnlineService.class));
        call.resolve();
    }

    private void send(String action) {
        Intent intent = new Intent(getContext(), OnlineService.class);
        if (action != null) intent.setAction(action);
        dispatch(getContext(), intent);
    }

    /** {@code false} حين رفض النظامُ البدء. */
    static boolean dispatch(Context context, Intent intent) {
        // **لا يرمي**: أندرويد ١٢+ يرفض بدءَ خدمةٍ أماميّةٍ من الخلفية (`ForegroundServiceStartNotAllowedException`) — والويبُ يعيد الطلبَ
        // مع البثّ التالي حين يعود التطبيقُ إلى الواجهة؛ ورميةٌ هنا كانت تُسقط التطبيق
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent);
            } else {
                context.startService(intent);
            }
            return true;
        } catch (RuntimeException refused) {
            // لا شيء — تبقى الحالُ كما هي حتى النداء التالي
            return false;
        }
    }
}
