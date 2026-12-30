package ly.tajora.rider;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** الأجزاءُ الخالصة من ودجات الراكب (لوحةُ المالك المعتمدة ٣٠/١٢) — والرسمُ نفسُه يُرى على الهاتف. */
public class TaxoWidgetsUnitTest {

    @Test
    public void everyKindHasItsOwnProvider() {
        java.util.Set<Class<?>> seen = new java.util.HashSet<>();
        for (String kind : TaxoWidgets.KINDS) seen.add(TaxoWidgets.provider(kind));
        assertEquals(TaxoWidgets.KINDS.length, seen.size());
    }

    /** من وضع ودجةً قديمةً يرى الجديدةَ المقابلة — ولا نوعَ بلا رسم. */
    @Test
    public void oldKindsDrawTheNewOnes() {
        assertEquals("ask", TaxoWidgets.art("quick"));
        assertEquals("ask", TaxoWidgets.art("nearest"));
        assertEquals("ride", TaxoWidgets.art("current"));
        assertEquals("offer", TaxoWidgets.art("discount"));
        assertEquals("gift", TaxoWidgets.art("points"));
        assertEquals("wallet", TaxoWidgets.art("wallet"));
    }

    @Test
    public void listedReadsTheAppsList() {
        assertTrue(TaxoWidgets.listed("[\"request\",\"smart\"]", "smart"));
        assertFalse(TaxoWidgets.listed("[\"request\"]", "smart"));
        assertFalse(TaxoWidgets.listed("تالف", "request"));
        assertFalse(TaxoWidgets.listed(null, "request"));
    }

    @Test
    public void smartSuggestsOnlySavedPlaces() {
        assertEquals("work", TaxoWidgets.suggest(8, true, true));
        assertNull(TaxoWidgets.suggest(8, true, false));
        assertEquals("home", TaxoWidgets.suggest(17, true, true));
        assertEquals("home", TaxoWidgets.suggest(1, true, false));
        assertNull(TaxoWidgets.suggest(17, false, true));
        assertNull(TaxoWidgets.suggest(12, true, true));
    }

    /** الرحلةُ من إشعار الخادم والتطبيقُ مغلق. */
    @Test
    public void ridePhaseFollowsThePush() {
        assertEquals("assigned", WidgetFeed.phase("driver_assigned"));
        assertEquals("assigned", WidgetFeed.phase("driver_approaching"));
        assertEquals("arrived", WidgetFeed.phase("driver_arrived"));
        assertEquals("in_progress", WidgetFeed.phase("ride_started"));
        assertEquals("", WidgetFeed.phase("ride_completed"));
        assertEquals("", WidgetFeed.phase("ride_cancelled"));
        assertNull(WidgetFeed.phase("promo"));
        assertNull(WidgetFeed.phase(null));
        assertEquals("محمد", WidgetFeed.first(" محمد أحمد "));
    }

    @Test
    public void pastDayByName() {
        java.util.Calendar noon = java.util.Calendar.getInstance();
        noon.set(2026, java.util.Calendar.DECEMBER, 30, 12, 0, 0);
        long now = noon.getTimeInMillis();
        assertEquals("", WidgetHost.past(now - 3_600_000L, now));
        assertEquals("أمس", WidgetHost.past(now - 24 * 3_600_000L, now));
        assertEquals("20/12", WidgetHost.past(now - 10 * 86_400_000L, now));
    }

    @Test
    public void joinSkipsTheMissing() {
        assertEquals("محمد · كورولا", TaxoWidgets.join("محمد", "كورولا", " · "));
        assertEquals("كورولا", TaxoWidgets.join("", "كورولا", " · "));
        assertEquals("محمد", TaxoWidgets.join("محمد", "", " · "));
    }
}
