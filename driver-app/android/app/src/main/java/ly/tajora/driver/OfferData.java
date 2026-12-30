package ly.tajora.driver;

import android.content.Intent;
import android.os.Bundle;

/**
 * حمولةُ بطاقة الطلب — <b>ما ترسمه الأسطحُ الثلاثةُ كلُّها</b>.
 *
 * <p><b>وبيتٌ واحدٌ لا ثلاثة</b>: الورقةُ والفقاعةُ وشاشةُ ملء الشاشة ترسم
 * الحقولَ نفسَها بأحجامٍ مختلفة — <b>ونسخُ الحقول ثلاثَ مرّاتٍ يجعل إضافةَ
 * حقلٍ إصلاحاً يقع مرّتين ويُنسى مرّة</b>، وهو الشكلُ المسجَّل في هذا المشروع.
 *
 * <p><b>ولا هويّةَ راكبٍ فيها</b>: نقطةُ الانطلاق والوجهةُ والأجرةُ والمسافةُ
 * والمهلة — <b>كما في التصميم، وكما في `OfferSheet.tsx` منذ بنائها</b>.
 */
public final class OfferData {

    public final String rideId;
    public final String fare;

    /** <b>الأجرةُ كما تكتبها بطاقةُ التطبيق</b>: «1.870» ⇐ «1.87» و«2.000» ⇐ «2» — والخانةُ الثالثةُ تبقى حين تقول شيئاً. عرضٌ لا حساب. */
    static String plain(String text) {
        if (!text.matches("\\d+\\.\\d{2}0")) return text;
        String two = text.substring(0, text.length() - 1);
        return two.endsWith(".00") ? two.substring(0, two.length() - 3) : two;
    }

    /** <b>السعرُ المقدّرُ كما تكتبه بطاقةُ التطبيق نفسِه</b> ({@code roundEstimate} في {@code estimate-money.ts}): «2.399» ⇐ «2.40» — كانت البطاقةُ
     * العائمةُ تكتب الأوّلَ والتطبيقُ الثاني للطلب نفسِه (Note 20، ٣٠/١٢). تقريبُ عرضٍ لتقديرٍ، لا مبلغٌ يُدفع. */
    static String estimate(String text) {
        if (!text.matches("\\d+\\.\\d{3}")) return text;
        return plain(new java.math.BigDecimal(text).setScale(2, java.math.RoundingMode.HALF_UP).toPlainString() + "0");
    }
    public final String currency;
    public final String method;
    public final String category;
    public final String distance;
    public final String pickup;
    public final String drop;
    public final int seconds;

    public OfferData(
            String rideId,
            String fare,
            String currency,
            String method,
            String category,
            String distance,
            String pickup,
            String drop,
            int seconds
    ) {
        this.rideId = or(rideId, "");
        this.fare = estimate(or(fare, ""));
        this.currency = or(currency, "");
        this.method = or(method, "");
        this.category = or(category, "");
        this.distance = readable(or(distance, ""));
        this.pickup = or(pickup, "");
        this.drop = or(drop, "");
        this.seconds = seconds > 0 ? seconds : 7;
    }

    private static String or(String value, String fallback) {
        return value == null ? fallback : value;
    }

    /** «كاش · ١٫٢ كم · اقتصادي» — <b>وما غاب يُطوى ولا يترك فاصلاً معلَّقاً</b>. */
    public String meta(boolean withCategory) {
        StringBuilder out = new StringBuilder();
        if (!method.isEmpty()) out.append(method);
        if (!distance.isEmpty()) {
            if (out.length() > 0) out.append(" · ");
            out.append(distance);
        }
        if (withCategory && !category.isEmpty()) {
            if (out.length() > 0) out.append(" · ");
            out.append(category);
        }
        return out.toString();
    }

    /** <b>بُعدُ الراكب عن الكابتن وحدَه، بكلمةٍ تقوله</b> (أمرُ المالك ٣٠/١٢): «يبعد عنك 12.4 كم» — كان رقماً صغيراً بين الطريقة والفئة، والنطاقُ صار
     * إلى 35 كم. وفارغٌ حين لا مسافة. */
    public String away() {
        if (distance.isEmpty()) return "";
        return distance.endsWith("m") ? "À " + distance + " de vous" : "يبعد عنك " + distance;
    }

    /** ما يبقى بجانبه: الطريقةُ والفئة. */
    public String terms(boolean withCategory) {
        if (method.isEmpty()) return withCategory ? category : "";
        return withCategory && !category.isEmpty() ? method + " · " + category : method;
    }

    public Bundle toBundle() {
        Bundle b = new Bundle();
        b.putString("ride_id", rideId);
        b.putString("fare", fare);
        b.putString("currency", currency);
        b.putString("method", method);
        b.putString("category", category);
        b.putString("distance", distance);
        b.putString("pickup", pickup);
        b.putString("drop", drop);
        b.putInt("seconds", seconds);
        return b;
    }

    public static OfferData from(Intent intent) {
        return new OfferData(
                intent.getStringExtra("ride_id"),
                intent.getStringExtra("fare"),
                intent.getStringExtra("currency"),
                intent.getStringExtra("method"),
                intent.getStringExtra("category"),
                intent.getStringExtra("distance"),
                intent.getStringExtra("pickup"),
                intent.getStringExtra("drop"),
                intent.getIntExtra("seconds", 7)
        );
    }

    /**
     * <b>مسافةٌ تُقرأ بنظرة</b>: «0.163 كم» ⇐ «160 م»، و«1.234 كم» ⇐ «1.2 كم» — من الطريقين (المقبس والإشعار)، وما لا يُعرف شكلُه يبقى كما هو.
     */
    static String readable(String raw) {
        java.util.regex.Matcher found = java.util.regex.Pattern.compile("^([0-9]+(?:\\.[0-9]+)?)\\s*(كم|km)$").matcher(raw.trim());
        if (!found.matches()) return raw;
        double km = Double.parseDouble(found.group(1));
        boolean french = "km".equals(found.group(2));
        if (km < 0.95) return Math.max(10, Math.round(km * 100) * 10) + (french ? " m" : " م");
        String shown = String.format(java.util.Locale.ROOT, "%.1f", km);
        return (shown.endsWith(".0") ? shown.substring(0, shown.length() - 2) : shown) + " " + found.group(2);
    }
}
