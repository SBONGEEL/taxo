package ly.tajora.driver;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** **الزرُّ العائمُ لا يقول «متّصل» أثناء انقطاع** (أمرُ المالك ٢٠٢٦-١٢-٢٧ التاسع، ٢/٣) — والحالاتُ أربع. */
public class LinkStateUnitTest {

    @Test
    public void liveOnlyWhenWantedAndLinked() {
        assertTrue(LinkState.live(true, false));
        assertFalse(LinkState.live(true, true));
        assertFalse(LinkState.live(false, false));
        assertFalse(LinkState.live(false, true));
    }

    @Test
    public void theLabelNamesTheCut() {
        assertEquals("متّصل", LinkState.label(true, false));
        assertEquals("انقطع الاتصال", LinkState.label(true, true));
        assertEquals("غير متّصل", LinkState.label(false, true));
    }
}
