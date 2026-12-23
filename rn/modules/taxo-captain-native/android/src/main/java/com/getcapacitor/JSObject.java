// **بديلٌ رفيعٌ لاسمٍ من مكتبة الغلاف** — ليُترجَم ما نُقل من `*Plugin.java` بلا تعديل (انظر `android/build.gradle`).
// ليس مكتبةَ الغلاف ولا جزءاً منها: الأسماءُ والتواقيعُ التي تستعملها ملفّاتُنا وحدَها، وسلوكُها كما تتوقّعه تلك الملفّات.
package com.getcapacitor;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Iterator;

/** كائنُ JSON لا يرمي عند الكتابة، و{@code getString} فيه يعيد {@code null} للغائب بدل أن يرمي. */
public class JSObject extends JSONObject {

    public JSObject() {
        super();
    }

    public JSObject(String json) throws JSONException {
        super(json);
    }

    public static JSObject fromJSONObject(JSONObject source) throws JSONException {
        JSObject out = new JSObject();
        Iterator<String> keys = source.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            out.put(key, source.get(key));
        }
        return out;
    }

    @Override
    public String getString(String key) {
        return getString(key, null);
    }

    public String getString(String key, String defaultValue) {
        try {
            String value = super.getString(key);
            if (!super.isNull(key)) return value;
        } catch (JSONException missing) {
            // الغائبُ يعيد الافتراض
        }
        return defaultValue;
    }

    public Integer getInteger(String key) {
        return getInteger(key, null);
    }

    public Integer getInteger(String key, Integer defaultValue) {
        try {
            return super.getInt(key);
        } catch (JSONException missing) {
            return defaultValue;
        }
    }

    public Boolean getBoolean(String key, Boolean defaultValue) {
        try {
            return super.getBoolean(key);
        } catch (JSONException missing) {
            return defaultValue;
        }
    }

    public Boolean getBool(String key) {
        return getBoolean(key, null);
    }

    public JSObject getJSObject(String name) {
        return getJSObject(name, null);
    }

    public JSObject getJSObject(String name, JSObject defaultValue) {
        try {
            Object value = get(name);
            if (value instanceof JSONObject) return fromJSONObject((JSONObject) value);
        } catch (JSONException missing) {
            // الغائبُ يعيد الافتراض
        }
        return defaultValue;
    }

    @Override
    public JSObject put(String key, boolean value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }

    @Override
    public JSObject put(String key, int value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }

    @Override
    public JSObject put(String key, long value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }

    @Override
    public JSObject put(String key, double value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }

    @Override
    public JSObject put(String key, Object value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }

    public JSObject put(String key, String value) {
        try {
            super.put(key, value);
        } catch (JSONException ignored) {
            // لا يرمي
        }
        return this;
    }
}
