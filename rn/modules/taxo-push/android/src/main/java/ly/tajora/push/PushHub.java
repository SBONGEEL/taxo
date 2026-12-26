package ly.tajora.push;

import android.content.Intent;
import android.os.Bundle;

import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * <b>بين خدمة الرسائل والواجهة</b> — بأسماء أحداث الملحق نفسِها: {@code registration} · {@code pushNotificationReceived} ·
 * {@code pushNotificationActionPerformed}.
 *
 * <p><b>وما وقع قبل أن تسمع الواجهةُ يُحفظ آخرُه</b> ويُسلَّم حين تسمع (كما كان الملحقُ يحتفظ به): نقرةٌ فتحت التطبيقَ من إغلاقه تصل
 * قبل أن تُركَّب الشاشات. <b>ولا يُحفظ إلا ما قبل أوّل سامع</b>.
 *
 * <p><b>ولا رمزَ ولا حمولةَ في السجلّ</b> — الرمزُ يُمكّن حاملَه من إرسال إشعارٍ باسم TAXO.
 */
public final class PushHub {

    interface Sink {
        void emit(String event, String json);
    }

    private static final String MESSAGE_ID = "google.message_id";

    private static Sink sink;
    private static final Set<String> heard = new HashSet<>();
    private static final Map<String, String> held = new LinkedHashMap<>();
    /** نقرةٌ سُلّمت — والنيّةُ نفسُها تبقى على النشاط فتُقرأ عند كلِّ ظهور */
    private static String lastTap;

    private PushHub() {}

    static synchronized void attach(Sink next) {
        sink = next;
        heard.clear();
    }

    static synchronized void detach(Sink gone) {
        if (sink != gone) return;
        sink = null;
        heard.clear();
    }

    /** الواجهةُ بدأت تسمع هذا الحدث — يُسلَّم ما حُفظ له */
    static synchronized void listen(String event) {
        heard.add(event);
        String json = held.remove(event);
        if (json != null && sink != null) sink.emit(event, json);
    }

    private static synchronized void emit(String event, JSONObject body) {
        String json = body.toString();
        if (sink != null && heard.contains(event)) sink.emit(event, json);
        else held.put(event, json);
    }

    public static void token(String token) {
        try {
            emit("registration", new JSONObject().put("value", token));
        } catch (JSONException impossible) {
            // مفتاحٌ ثابتٌ ونصّ — لا يقع
        }
    }

    static void tokenFailed() {
        emit("registrationError", new JSONObject());
    }

    public static void received(RemoteMessage message) {
        try {
            JSONObject body = new JSONObject();
            body.put("id", message.getMessageId());
            body.put("data", new JSONObject(message.getData()));
            RemoteMessage.Notification shown = message.getNotification();
            if (shown != null) {
                body.put("title", shown.getTitle());
                body.put("body", shown.getBody());
            }
            emit("pushNotificationReceived", body);
        } catch (JSONException impossible) {
            // حمولةُ FCM نصوصٌ كلُّها
        }
    }

    /** نيّةٌ وصلت النشاط: أهي نقرةُ إشعارٍ رسمه النظام؟ — <b>مرّةً لكلِّ إشعار، ولا لما أعاده «التطبيقات الأخيرة»</b> */
    static synchronized void opened(Intent intent) {
        Bundle extras = intent == null ? null : intent.getExtras();
        String id = extras == null ? null : extras.getString(MESSAGE_ID);
        if (id == null || id.equals(lastTap)) return;
        lastTap = id;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        try {
            JSONObject data = new JSONObject();
            for (String key : extras.keySet()) {
                // ما يضيفه Google لنفسه ليس من حمولتنا
                if (key.startsWith("google.") || key.startsWith("gcm.") || key.equals("from") || key.equals("collapse_key")) continue;
                Object value = extras.get(key);
                if (value instanceof String) data.put(key, value);
            }
            JSONObject notification = new JSONObject().put("id", id).put("data", data);
            emit("pushNotificationActionPerformed", new JSONObject().put("actionId", "tap").put("notification", notification));
        } catch (JSONException impossible) {
            // نصوصٌ كلُّها
        }
    }
}
