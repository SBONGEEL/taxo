// **بديلٌ رفيعٌ لاسمٍ من مكتبة الغلاف** — انظر `JSObject.java`.
package com.getcapacitor;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** نداءٌ واحدٌ من الواجهة: ما حمله، وجوابُه (مرّةً واحدة). */
public class PluginCall {

    /** من يستلم الجواب — جسرُ React Native. */
    public interface Reply {
        void resolve(JSObject data);

        void reject(String message, String code, Exception cause);
    }

    private final JSObject data;
    private final Reply reply;
    private boolean answered;

    public PluginCall(JSObject data, Reply reply) {
        this.data = data == null ? new JSObject() : data;
        this.reply = reply;
    }

    public JSObject getData() {
        return data;
    }

    public String getString(String name) {
        return getString(name, null);
    }

    public String getString(String name, String defaultValue) {
        Object value = data.opt(name);
        return value instanceof String ? (String) value : defaultValue;
    }

    public Integer getInt(String name) {
        return getInt(name, null);
    }

    public Integer getInt(String name, Integer defaultValue) {
        Object value = data.opt(name);
        if (value instanceof Integer) return (Integer) value;
        // رقمٌ صحيحٌ وصل بنوعٍ أوسع (JSON يقرأ الكبيرَ Long، والواجهةُ قد ترسل 7.0) — يُقبل ما لا كسرَ فيه
        if (value instanceof Number) {
            double number = ((Number) value).doubleValue();
            if (number == Math.rint(number) && Math.abs(number) <= Integer.MAX_VALUE) return (int) number;
        }
        return defaultValue;
    }

    public Boolean getBoolean(String name) {
        return getBoolean(name, null);
    }

    public Boolean getBoolean(String name, Boolean defaultValue) {
        Object value = data.opt(name);
        return value instanceof Boolean ? (Boolean) value : defaultValue;
    }

    public JSObject getObject(String name) {
        return getObject(name, null);
    }

    public JSObject getObject(String name, JSObject defaultValue) {
        Object value = data.opt(name);
        if (value instanceof JSONObject) {
            try {
                return JSObject.fromJSONObject((JSONObject) value);
            } catch (JSONException broken) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    public JSArray getArray(String name) {
        return getArray(name, null);
    }

    public JSArray getArray(String name, JSArray defaultValue) {
        Object value = data.opt(name);
        if (value instanceof JSONArray) {
            try {
                return JSArray.from((JSONArray) value);
            } catch (JSONException broken) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    public void resolve() {
        resolve(null);
    }

    public synchronized void resolve(JSObject out) {
        if (answered) return;
        answered = true;
        reply.resolve(out);
    }

    public void reject(String message) {
        reject(message, null, null);
    }

    public void reject(String message, Exception cause) {
        reject(message, null, cause);
    }

    public void reject(String message, String code) {
        reject(message, code, null);
    }

    public synchronized void reject(String message, String code, Exception cause) {
        if (answered) return;
        answered = true;
        reply.reject(message, code, cause);
    }
}
