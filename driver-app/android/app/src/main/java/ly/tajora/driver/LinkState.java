package ly.tajora.driver;

import android.content.SharedPreferences;

/**
 * <b>«يريد الاستقبال» غيرُ «الوصلةُ حيّة»</b> (أمرُ المالك ٢٠٢٦-١٢-٢٧ التاسع، ٢/٣، SPEC §١٧١).
 *
 * <p>كانت علامةٌ واحدة ({@code online}) تخدم الاثنين: يقرؤها الهاتفُ ليقبل الطلبَ الواصلَ إشعاراً ({@link OfferAlert#showFromPush})،
 * ويقرؤها الزرُّ العائمُ والبلاطةُ والودجات ليقولوا «متّصل» — <b>فإطفاؤها عند الانقطاع يرمي الطلبات، وإبقاؤها يكذب</b>.
 * فبقيت {@code online} «يريد الاستقبال»، و{@link #DOWN} تقول إن الوصلةَ منقطعةٌ الآن.
 *
 * <p><b>ويكتبها من يعرف</b>: {@link OnlineService} وحدَها — موقعٌ وصل الخادمَ أو سقط في الطريق. والصفحةُ تُوقَف في الخلفيّة فلا يُعوَّل عليها.
 */
final class LinkState {

    static final String DOWN = "link_down";

    private LinkState() {}

    /** خالصة: <b>أيُقال «متّصل»؟</b> */
    static boolean live(boolean online, boolean down) {
        return online && !down;
    }

    /** خالصة: ما يُكتب على البلاطة والودجات. */
    static String label(boolean online, boolean down) {
        return !online ? "غير متّصل" : down ? "انقطع الاتصال" : "متّصل";
    }

    static boolean down(SharedPreferences prefs) {
        return prefs.getBoolean(DOWN, false);
    }
}
