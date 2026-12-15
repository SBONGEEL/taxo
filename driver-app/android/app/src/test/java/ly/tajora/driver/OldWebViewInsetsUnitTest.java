package ly.tajora.driver;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** **WebView قبل ١٤٠** (أمرُ المالك ١٥/١٢ الثالث) — يُقرأ إصدارُه من وكيل المستخدم، والحشوةُ الأصليّةُ لما قبل ١٤٠ وحدَه. */
public class OldWebViewInsetsUnitTest {

    @Test
    public void readsTheMajorVersionFromTheUserAgent() {
        assertEquals(138, OldWebViewInsets.chromeMajor(
                "Mozilla/5.0 (Linux; Android 9; SM-J600F Build/PPR1; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.7204.179 Mobile Safari/537.36"));
        assertEquals(158, OldWebViewInsets.chromeMajor("Mozilla/5.0 (Linux; Android 15; wv) Chrome/158.0.7800.12 Mobile Safari/537.36 TAXOCalls/1"));
        assertEquals(-1, OldWebViewInsets.chromeMajor("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36"));
        assertEquals(-1, OldWebViewInsets.chromeMajor(null));
    }

    @Test
    public void padsNativelyOnlyBeforeTheFirstReportingVersion() {
        assertTrue(OldWebViewInsets.needsNativePadding(51));
        assertTrue(OldWebViewInsets.needsNativePadding(139));
        assertFalse(OldWebViewInsets.needsNativePadding(140));
        assertFalse(OldWebViewInsets.needsNativePadding(158));
        // ما لا يُقرأ يُترك كما كان — حشوةٌ على WebView حديثٍ تُضاعف ما تحسبه الصفحة
        assertFalse(OldWebViewInsets.needsNativePadding(-1));
    }
}
