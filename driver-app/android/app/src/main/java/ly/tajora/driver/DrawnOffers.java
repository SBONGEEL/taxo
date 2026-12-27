package ly.tajora.driver;

import java.util.ArrayDeque;
import java.util.UUID;

/**
 * <b>ما رسمه الهاتفُ بنفسه من بطاقاتٍ قبل قليل</b> (SPEC §١٧١) — تحمله {@link OnlineService} مع كلِّ موقع ({@code shown_offers}).
 *
 * <p>البطاقةُ الواصلةُ إشعاراً يرسمها الطرفُ الأصليُّ والصفحةُ موقوفة، فلا إقرارَ منها إلى الخادم، وكان يستدلّ بوصول الموقع بعدها —
 * <b>وإشعارٌ وصل متأخّراً بعد عودة الشبكة لا يُرسم</b> ({@link OfferAlert#showFromPush} يطرح عمرَ الطريق) فيُحسب على الكابتن وهو لم يره.
 *
 * <p>في الذاكرة لا على القرص: عمرُها دقيقتان، وموتُ العمليّة يُنهي الاستقبالَ نفسَه.
 */
final class DrawnOffers {

    /** أطولُ من نافذة الخادم (٩٠ ثانية) بهامش */
    static final long KEEP_MS = 120_000L;
    /** بقيت أقلَّ من هذا — <b>لم تُرَ</b>: الحدُّ نفسُه في {@code missed-offer.ts} ({@code GLIMPSE_MS}) */
    static final long GLIMPSE_MS = 3_000L;
    /** سقفُ الخادم للقائمة */
    static final int MAX = 20;

    private static final class Item {
        final String ride;
        final long at;

        Item(String ride, long at) {
            this.ride = ride;
            this.at = at;
        }
    }

    private static final ArrayDeque<Item> ITEMS = new ArrayDeque<>();
    /** رُسم ما لم يُقل للخادم بعد — <b>فيخرج الموقعُ التالي ولو كان الكابتنُ واقفاً</b>، لا بعد نبضة الدقيقة وقد فتح التطبيق. */
    private static boolean unsaid;

    private DrawnOffers() {}

    /** رُسمت. <b>ومعرّفٌ ليس UUID يُترك</b>: الخادمُ يردّ الطلبَ كلَّه بحقلٍ فاسد، فيسقط بثُّ الموقع بسببه. */
    static synchronized void add(String ride, long now) {
        String id;
        try {
            id = UUID.fromString(ride).toString();
        } catch (RuntimeException notAnId) {
            return;
        }
        ITEMS.addLast(new Item(id, now));
        unsaid = true;
        while (ITEMS.size() > MAX) ITEMS.removeFirst();
    }

    /** اختفت — وما لمع لمعاً يخرج من القائمة. */
    static synchronized void hidden(String ride, long now) {
        if (ride == null) return;
        ITEMS.removeIf(item -> item.ride.equalsIgnoreCase(ride) && now - item.at < GLIMPSE_MS);
    }

    /** مصفوفةُ JSON ممّا رُسم قبل قليل — <b>والفارغةُ خبرٌ</b>: «لم أرسم شيئاً». */
    static synchronized String json(long now) {
        StringBuilder out = new StringBuilder("[");
        for (Item item : ITEMS) {
            if (now - item.at > KEEP_MS) continue;
            if (out.length() > 1) out.append(',');
            out.append('"').append(item.ride).append('"');
        }
        return out.append(']').toString();
    }

    static synchronized boolean unsaid() {
        return unsaid;
    }

    /** أخذها الخادم — <b>وما رُسم أثناء الإرسال يبقى لما بعده</b>: يُقارَن بما أُرسل فعلاً. */
    static synchronized void said(String sent, long now) {
        if (json(now).equals(sent)) unsaid = false;
    }

    static synchronized void clear() {
        ITEMS.clear();
        unsaid = false;
    }
}
