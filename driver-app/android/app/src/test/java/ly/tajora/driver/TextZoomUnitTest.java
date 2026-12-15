package ly.tajora.driver;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** **النصُّ الكبير** (SPEC §١٠٣ C/40) — النسبةُ بحدّيها. */
public class TextZoomUnitTest {

    @Test
    public void clampsToTheAllowedRange() {
        assertEquals(100, TextZoomPlugin.clamp(null));
        assertEquals(100, TextZoomPlugin.clamp(80));
        assertEquals(130, TextZoomPlugin.clamp(130));
        assertEquals(160, TextZoomPlugin.clamp(300));
    }

    /** خطُّ الهاتف (أمرُ المالك ١٥/١٢ الثالث): يُحترم حتى ١٣٠، ولا ينقص عن اختيار التطبيق، والأصغرُ من العاديّ يبقى ١٠٠. */
    @Test
    public void followsThePhoneFontUpToTheCap() {
        assertEquals(100, TextZoomPlugin.withSystem(100, 1.0f));
        assertEquals(100, TextZoomPlugin.withSystem(100, 0.85f));
        assertEquals(115, TextZoomPlugin.withSystem(100, 1.15f));
        assertEquals(130, TextZoomPlugin.withSystem(100, 1.3f));
        assertEquals(130, TextZoomPlugin.withSystem(100, 2.0f));
        assertEquals(130, TextZoomPlugin.withSystem(130, 1.0f));
        assertEquals(130, TextZoomPlugin.withSystem(130, 1.15f));
    }
}
