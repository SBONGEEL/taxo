package ly.tajora.driver;

/** <b>ودجةُ «أرباح اليوم» القديمة باسمها</b> — من وضعها يراها الآن بالشكل الجديد؛ كأختها {@link DriverWidget}. */
public class EarningsWidget extends TaxoWidgets.Base {
    @Override
    String kind() {
        return "earnings";
    }
}
