package ly.tajora.driver;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** الأجزاءُ الخالصة من ودجات الكابتن (لوحةُ المالك المعتمدة ٣٠/١٢) — والرسمُ نفسُه يُرى على الهاتف. */
public class TaxoWidgetsUnitTest {

    @Test
    public void shapeFollowsTheRealSize() {
        assertEquals(WidgetHost.SMALL, WidgetHost.shape(173, 173));
        assertEquals(WidgetHost.TINY, WidgetHost.shape(173, 80));
        assertEquals(WidgetHost.LINE, WidgetHost.shape(358, 80));
        assertEquals(WidgetHost.WIDE, WidgetHost.shape(358, 173));
        assertEquals(1f, WidgetHost.scale(WidgetHost.WIDE, 358, 173), 0.01f);
        assertEquals(1.5f, WidgetHost.scale(WidgetHost.SMALL, 700, 700), 0.01f);
        assertEquals(0.72f, WidgetHost.scale(WidgetHost.LINE, 200, 40), 0.01f);
    }

    @Test
    public void listedFollowsTheFlags() {
        assertFalse(TaxoWidgets.listed("status", false, true, true, true));
        assertTrue(TaxoWidgets.listed("earnings", true, false, false, false));
        assertFalse(TaxoWidgets.listed("booking", true, false, true, true));
        assertFalse(TaxoWidgets.listed("busy", true, true, false, true));
        assertFalse(TaxoWidgets.listed("unconfirmed", true, true, true, false));
    }

    @Test
    public void everyKindHasItsOwnProvider() {
        java.util.Set<Class<?>> seen = new java.util.HashSet<>();
        for (String kind : TaxoWidgets.KINDS) seen.add(TaxoWidgets.provider(kind));
        assertEquals(TaxoWidgets.KINDS.length, seen.size());
    }

    @Test
    public void wordsFollowTheNumber() {
        assertEquals("ساعة", WidgetHost.count(1, "ساعة", "ساعتين", "ساعات", "ساعة"));
        assertEquals("3 ساعات", WidgetHost.count(3, "ساعة", "ساعتين", "ساعات", "ساعة"));
        assertEquals("27 ساعة", WidgetHost.count(27, "ساعة", "ساعتين", "ساعات", "ساعة"));
        assertEquals("بعد 20 دقيقة", WidgetHost.until(20 * 60_000L));
        assertEquals("بعد 11 ساعة", WidgetHost.until(11 * 3_600_000L));
        assertEquals("بعد 3 أيام", WidgetHost.until(72 * 3_600_000L));
        assertEquals("4:30", TaxoWidgets.hours("270"));
        assertEquals("—", TaxoWidgets.hours("x"));
    }

    @Test
    public void whatIsLeftOfTheGoal() {
        assertEquals("5.50", TaxoWidgets.left("24.500", "30"));
        assertEquals("0", TaxoWidgets.left("31.000", "30"));
        assertEquals("—", TaxoWidgets.left("x", "30"));
    }

    @Test
    public void yesterdayIsNotToday() {
        long now = System.currentTimeMillis();
        assertTrue(WidgetFeed.today(now, now));
        assertFalse(WidgetFeed.today(now - 25 * 3_600_000L, now));
        assertFalse(WidgetFeed.today(0, now));
        assertEquals("", WidgetFeed.date(0));
        assertTrue(WidgetHost.stale(now - 2 * 3_600_000L));
        assertFalse(WidgetHost.stale(now - 60_000L));
    }

    @Test
    public void bookingDayByCalendarNotByHours() {
        java.util.Calendar night = java.util.Calendar.getInstance();
        night.set(2026, java.util.Calendar.DECEMBER, 30, 23, 30, 0);
        long at = night.getTimeInMillis();
        assertEquals("اليوم", WidgetHost.day(at + 10 * 60_000L, at));
        assertEquals("غداً", WidgetHost.day(at + 60 * 60_000L, at));
        assertEquals("9/1", WidgetHost.day(at + 10 * 86_400_000L, at));
    }
}
