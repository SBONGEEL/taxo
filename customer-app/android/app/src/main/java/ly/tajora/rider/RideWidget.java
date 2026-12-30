package ly.tajora.rider;

/** <b>ودجةُ «اطلب رحلة» القديمة باسمها</b> — من وضعها يراها الآن «اطلب مشواراً» الجديدة (أمرُ الودجات ٣٠/١٢: القديمةُ تتحوّل وحدَها ولا تختفي). */
public class RideWidget extends TaxoWidgets.Base {
    @Override
    String kind() {
        return "request";
    }
}
