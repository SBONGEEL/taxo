// **بديلٌ رفيعٌ لاسمٍ من مكتبة الغلاف** — انظر `JSObject.java`.
package com.getcapacitor;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

/**
 * أصلُ كلِّ ملحق: السياقُ والنشاطُ وإرسالُ الأحداث — <b>ما تستعمله ملفّاتُنا المنقولة وحدَه</b>.
 *
 * <p>و{@link #getContext} يعيد <b>النشاطَ إن وُجد</b> كما في الغلاف (ملحقاتُنا تفتح صفحاتِ الإعدادات به بلا علَم «مهمّة جديدة»)،
 * وسياقَ التطبيق إن لم يكن نشاط.
 */
public class Plugin {

    /** من يحمل الملحقات — جسرُ React Native. */
    public interface Host {
        Context appContext();

        Activity activity();

        void emit(String plugin, String event, JSObject data, boolean retainUntilConsumed);
    }

    private Host host;
    private String name;

    /** يُنادى مرّةً من الجسر قبل أيِّ نداء. */
    public final void taxoAttach(Host host, String name) {
        this.host = host;
        this.name = name;
    }

    /** نيّةٌ جديدةٌ بلغت النشاط — الجسرُ يمرّرها (الأصلُ {@code protected}). */
    public final void taxoNewIntent(Intent intent) {
        handleOnNewIntent(intent);
    }

    public Context getContext() {
        Activity activity = host.activity();
        return activity != null ? activity : host.appContext();
    }

    public Activity getActivity() {
        return host.activity();
    }

    public String getPluginName() {
        return name;
    }

    /** بعد التسجيل وقبل أوّل نداء. */
    public void load() {}

    protected void handleOnNewIntent(Intent intent) {}

    protected void notifyListeners(String eventName, JSObject data) {
        notifyListeners(eventName, data, false);
    }

    protected void notifyListeners(String eventName, JSObject data, boolean retainUntilConsumed) {
        if (host != null) host.emit(name, eventName, data, retainUntilConsumed);
    }
}
