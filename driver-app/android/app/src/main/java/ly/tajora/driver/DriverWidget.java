package ly.tajora.driver;

/**
 * <b>ودجةُ الكابتن القديمة باسمها</b> (٢٠/١١) — من وضعها يراها الآن ودجةَ «حالي» الجديدة (أمرُ الودجات ٣٠/١٢: القديمةُ تتحوّل وحدَها ولا تختفي).
 * المكوّنُ باقٍ فلا تنكسر نسخةٌ على شاشة، ويُخفيه {@link TaxoWidgets#sync} من المنتقي ما لم تكن له نسخةٌ موضوعة.
 */
public class DriverWidget extends TaxoWidgets.Base {
    @Override
    String kind() {
        return "status";
    }
}
