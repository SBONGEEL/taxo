package ly.tajora.driver;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Before;
import org.junit.Test;

/** **ما رسمه الهاتفُ يُقال للخادم** (SPEC §١٧١) — ولا يُسقط حقلٌ فاسدٌ بثَّ الموقع. */
public class DrawnOffersUnitTest {

    private static final String A = "11111111-1111-4111-8111-111111111111";
    private static final String B = "22222222-2222-4222-8222-222222222222";

    @Before
    public void empty() {
        DrawnOffers.clear();
    }

    @Test
    public void whatWasDrawnGoesOutWithTheNextFix() {
        assertEquals(false, DrawnOffers.unsaid());
        DrawnOffers.add(A, 1_000);
        assertEquals(true, DrawnOffers.unsaid());
        String sent = DrawnOffers.json(2_000);
        // رُسمت ثانيةٌ والأولى في الطريق — فلا تُحسب مقولة
        DrawnOffers.add(B, 2_500);
        DrawnOffers.said(sent, 3_000);
        assertEquals(true, DrawnOffers.unsaid());
        DrawnOffers.said(DrawnOffers.json(4_000), 4_000);
        assertEquals(false, DrawnOffers.unsaid());
    }

    @Test
    public void aGlimpseIsNotSeen() {
        DrawnOffers.add(A, 1_000);
        DrawnOffers.hidden(A, 1_400);
        assertEquals("[]", DrawnOffers.json(1_500));
        DrawnOffers.add(B, 2_000);
        DrawnOffers.hidden(B, 2_000 + DrawnOffers.GLIMPSE_MS);
        DrawnOffers.hidden(null, 9_000);
        assertEquals("[\"" + B + "\"]", DrawnOffers.json(9_000));
    }

    @Test
    public void namesWhatWasDrawnRecently() {
        assertEquals("[]", DrawnOffers.json(0));
        DrawnOffers.add(A, 1_000);
        DrawnOffers.add(B, 2_000);
        assertEquals("[\"" + A + "\",\"" + B + "\"]", DrawnOffers.json(3_000));
        // **الأقدمُ يسقط بعمره** والأحدثُ يبقى
        assertEquals("[\"" + B + "\"]", DrawnOffers.json(1_500 + DrawnOffers.KEEP_MS));
    }

    @Test
    public void aBadIdNeverReachesTheServer() {
        DrawnOffers.add("", 0);
        DrawnOffers.add(null, 0);
        DrawnOffers.add("test-offer", 0);
        assertEquals("[]", DrawnOffers.json(0));
    }

    @Test
    public void neverMoreThanTheServerAccepts() {
        for (int i = 0; i < DrawnOffers.MAX + 5; i++) DrawnOffers.add(A, i);
        assertEquals(DrawnOffers.MAX, DrawnOffers.json(10).split(",").length);
        assertTrue(DrawnOffers.json(10).endsWith("]"));
    }
}
