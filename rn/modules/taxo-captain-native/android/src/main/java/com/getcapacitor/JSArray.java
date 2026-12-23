// **بديلٌ رفيعٌ لاسمٍ من مكتبة الغلاف** — انظر `JSObject.java`.
package com.getcapacitor;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.ArrayList;
import java.util.List;

public class JSArray extends JSONArray {

    public JSArray() {
        super();
    }

    public JSArray(String json) throws JSONException {
        super(json);
    }

    public static JSArray from(JSONArray source) throws JSONException {
        JSArray out = new JSArray();
        for (int i = 0; i < source.length(); i++) out.put(source.get(i));
        return out;
    }

    @SuppressWarnings("unchecked")
    public <E> List<E> toList() throws JSONException {
        List<E> items = new ArrayList<>();
        for (int i = 0; i < length(); i++) items.add((E) get(i));
        return items;
    }
}
