package ly.tajora.driver;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** <b>«قبول» و«رفض» لا يسقطان برمزٍ منتهٍ</b> (٣٠/١٢): يُعاد النداءُ برمزٍ جديدٍ وحدَه — لا بالذي رُدّ، ولا بعد خروجٍ من الحساب. */
public class OfferRenewUnitTest {

    @Test
    public void onlyANewTokenIsWorthASecondCall() {
        assertTrue(OfferApi.renewed("old", "new"));
        assertFalse(OfferApi.renewed("old", "old"));
        assertFalse(OfferApi.renewed("old", null));
    }
}
