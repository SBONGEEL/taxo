package ly.tajora.driver;

import android.app.PendingIntent;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.text.TextUtils;

import androidx.core.graphics.PathParser;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * <b>قلمُ ودجات TAXO</b> (لوحةُ «سيارتك على الطريق»، اعتمدها المالك ٢٠٢٦-١٢-٣٠ — {@code design/widgets-2026-12-30/gen.py}) —
 * <b>نسختان متطابقتان في التطبيقين</b> إلا سطرَ الحزمة.
 *
 * <p><b>الودجةُ صورةٌ تُرسم بمقاسها الحقيقيّ</b> ومناطقُ لمسٍ فوقها: فخطّا TAXO وتدرّجُها وسيّارتُها كما في اللوحة في كلِّ هاتفٍ وكلِّ مقاس،
 * ولا يعيد المشغِّلُ لفَّ نصٍّ ولا يقصّه. والأرقامُ لا تُحسب هنا — تُكتب كما جاءت.
 *
 * <p>الإحداثيّاتُ بالـdp من اليسار الأعلى؛ والنصُّ من اليمين. وكلُّ نصٍّ له عرضٌ لا يتجاوزه: يصغر قليلاً ثمّ يُختصر، <b>فلا يلمس جارَه</b>.
 */
final class WidgetArt {

    static final int INK = 0xFF14161A;
    private static final int WHITE = 0xFFFFFFFF;

    /** ألوانُ اللوحة — الفاتحُ والداكنُ، ولكلٍّ وضعُه النسائيّ. */
    static final class Theme {
        final boolean dark;
        final boolean women;
        final int card, sunk, tx, mu, ac, act, on, oh, cap, btn, capi, chip, good, goodbg, dot, road, warn, warnbg;
        final int[] head;

        Theme(boolean dark, boolean women) {
            this.dark = dark;
            this.women = women;
            card = dark ? 0xFF181B21 : WHITE;
            sunk = dark ? 0xFF252A33 : 0xFFEEF0F4;
            tx = dark ? 0xFFF3F4F6 : INK;
            mu = dark ? 0xFFA9B0BB : 0xFF5B616B;
            good = dark ? 0xFF57D095 : 0xFF186F4A;
            goodbg = dark ? 0xFF1F3A2C : 0xFFDCEEE4;
            dot = dark ? 0xFF2BD07F : 0xFF1E9E63;
            road = dark ? 0xFF0B0C0F : 0xFF2A2E37;
            warn = dark ? 0xFFF0B95A : 0xFF8A5700;
            warnbg = dark ? 0xFF3A2E18 : 0xFFFBEFD9;
            cap = dark ? 0xFF0E0F12 : INK;
            // الزرُّ على بطاقةٍ داكنةٍ أفتحُ منها — وإلا ذاب فيها
            btn = dark ? 0xFF3A404C : INK;
            if (women) {
                ac = dark ? 0xFFF08CC0 : 0xFF9C2C6E;
                act = ac;
                on = dark ? INK : WHITE;
                oh = dark ? 0xFFFFECF6 : WHITE;
                capi = 0xFFF08CC0;
                chip = dark ? 0x47000000 : 0x4214161A;
                head = dark ? new int[] {0xFF7D2C5C, 0xFF5C1D43, 0xFF360F27} : new int[] {0xFFB5478A, 0xFF9C2C6E, 0xFF741B50};
            } else {
                ac = dark ? 0xFFFF6A33 : 0xFFF05A28;
                act = dark ? 0xFFFF8A5C : 0xFFB8400F;
                on = INK;
                oh = dark ? 0xFFFFF3EA : INK;
                capi = 0xFFFF7A45;
                chip = dark ? 0x47000000 : 0x2114161A;
                head = dark ? new int[] {0xFFA8461A, 0xFF84300F, 0xFF521C07} : new int[] {0xFFFF9A5C, 0xFFF05A28, 0xFFD9440F};
            }
        }
    }

    /** منطقةُ لمس — ما تفعله، وما يقوله قارئُ الشاشة. */
    static final class Hit {
        final RectF at;
        final PendingIntent go;
        final String says;

        Hit(RectF at, PendingIntent go, String says) {
            this.at = at;
            this.go = go;
            this.says = says;
        }
    }

    // ───────────────────────────── الخطوط والأيقونات

    static final int MEDIUM = 5;
    static final int SEMI = 6;
    static final int BOLD = 7;
    /** Unbounded — الأرقامُ الكبيرةُ واللوحةُ والعلامة */
    static final int BRAND = 8;
    private static final Map<Integer, Typeface> FACES = new HashMap<>();

    /** خطُّ TAXO بوزنه — وللبطاقات والأزرار العائمة أيضاً. وإن غاب الملفُّ فخطُّ الهاتف. */
    static Typeface face(Context c, int weight) {
        Typeface known = FACES.get(weight);
        if (known != null) return known;
        String file = weight == BRAND ? "Unbounded_800ExtraBold" : weight == BOLD ? "ReadexPro_700Bold" : weight == SEMI ? "ReadexPro_600SemiBold" : "ReadexPro_500Medium";
        Typeface made;
        try {
            made = Typeface.createFromAsset(c.getAssets(), "fonts/" + file + ".ttf");
        } catch (RuntimeException missing) {
            made = weight == MEDIUM ? Typeface.DEFAULT : Typeface.DEFAULT_BOLD;
        }
        FACES.put(weight, made);
        return made;
    }

    static final String HOME = "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z";
    static final String WORK = "M5.5 8h13A2.5 2.5 0 0 1 21 10.5v7A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.500v-7A2.5 2.5 0 0 1 5.500 8zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18";
    static final String LAST = "M4 12a8 8 0 1 0 2.600-5.900L4 8.500M4 4v4.500h4.500M12 8v4.500l3 1.800";
    static final String SEARCH = "M17.500 11a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0zM16 16l4.500 4.500";
    static final String GO = "M20 12H4M10 5.500L3.500 12l6.500 6.500";
    static final String PIN = "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM14.600 9.500a2.600 2.600 0 1 1-5.200 0 2.600 2.600 0 0 1 5.200 0z";
    static final String CAL = "M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8.500 3v4M15.500 3v4";
    static final String POWER = "M12 3.500v8M6.300 6.800a8 8 0 1 0 11.400 0";
    static final String EYE = "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z";
    static final String EYE_OFF = "M4 4l16 16M9.900 5.800A9.700 9.700 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.200 7.800A16 16 0 0 0 2.500 12S6 18.500 12 18.500a9.500 9.500 0 0 0 4-.900";
    static final String NAV = "M12 3l7.500 17-7.500-4-7.500 4z";
    static final String TICKET = "M4 7h16v3.500a1.800 1.800 0 0 0 0 3.500V17H4v-3a1.800 1.800 0 0 0 0-3.500zM14 7.500v1.500M14 11.500v1.500M14 15.500v1.500";
    static final String OFF = "M3 3l18 18M8.500 15.500a5 5 0 0 1 5.500-1M5.500 12a9.500 9.500 0 0 1 4-2.400M2.500 8.500A14 14 0 0 1 6 6.300M10.500 5.100A14 14 0 0 1 21.500 8.500M14.500 9.700a9.500 9.500 0 0 1 4 2.300M12 19h.01";
    static final String USER = "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.500 20.500a7.500 7.500 0 0 1 15 0";
    static final String FLAME = "M12 21c4 0 6.500-2.600 6.500-6 0-4.500-4-6-4.500-11-3.500 2-5 5-4.500 8-1-.500-1.700-1.500-2-2.700C6 11 5.500 13 5.500 15c0 3.400 2.500 6 6.500 6z";
    static final String CHECK = "M5 12.500l4.500 4.500L19 7.500";
    static final String FLAG = "M6 21V4M6 5h11l-2.500 4L17 13H6";

    // ───────────────────────────── اللوح

    final Context c;
    final Theme t;
    /** مقاسُ اللوح بوحدة اللوحة المعتمدة، و{@code k} كم يُكبَّر إلى الشاشة */
    final float w;
    final float h;
    final float k;
    final Bitmap bitmap;
    /** ما يقوله قارئُ الشاشة عن الودجة كلِّها */
    String says = "TAXO";
    final List<Hit> hits = new ArrayList<>();
    private final Canvas g;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);

    /** لوحٌ بمقاسه بالـdp — والكثافةُ تُحدّ فلا تتجاوز صورُ الودجات سقفَ المشغِّل. */
    WidgetArt(Context c, Theme t, float wide, float high, float k) {
        this.c = c;
        this.t = t;
        this.k = k;
        w = wide / k;
        h = high / k;
        float d = Math.min(c.getResources().getDisplayMetrics().density, 2.75f);
        bitmap = Bitmap.createBitmap(Math.max(1, Math.round(wide * d)), Math.max(1, Math.round(high * d)), Bitmap.Config.ARGB_8888);
        g = new Canvas(bitmap);
        g.scale(bitmap.getWidth() / w, bitmap.getHeight() / h);
    }

    static boolean night(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** نصفُ قطر الزوايا — 30 كاللوحة، وأقلُّ في السطر الواحد */
    private float corner() {
        return Math.min(30f, h / 2.6f);
    }

    WidgetArt card(int color) {
        p.reset();
        p.setAntiAlias(true);
        p.setColor(color);
        g.drawRoundRect(0, 0, w, h, corner(), corner(), p);
        return this;
    }

    /** تدرّجُ TAXO (200° في اللوحة: من أعلى اليمين إلى أسفل اليسار). */
    WidgetArt brandCard() {
        return gradientCard(t.head, new float[] {0f, 0.48f, 1f});
    }

    WidgetArt inkCard() {
        return gradientCard(new int[] {0xFF2A2E37, 0xFF0C0D10}, null);
    }

    private WidgetArt gradientCard(int[] colors, float[] stops) {
        p.reset();
        p.setAntiAlias(true);
        p.setShader(new LinearGradient(w * 0.68f, 0, w * 0.32f, h, colors, stops, Shader.TileMode.CLAMP));
        g.drawRoundRect(0, 0, w, h, corner(), corner(), p);
        p.setShader(null);
        return this;
    }

    void round(float x, float y, float bw, float bh, float r, int color) {
        p.reset();
        p.setAntiAlias(true);
        p.setColor(color);
        g.drawRoundRect(x, y, x + bw, y + bh, r, r, p);
    }

    void circle(float cx, float cy, float r, int color) {
        p.reset();
        p.setAntiAlias(true);
        p.setColor(color);
        g.drawCircle(cx, cy, r, p);
    }

    /** ثقبُ التذكرة — يُمحى من الودجة فتُرى خلفيّةُ الشاشة منه. */
    void hole(float cx, float cy, float r) {
        p.reset();
        p.setAntiAlias(true);
        p.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
        g.drawCircle(cx, cy, r, p);
        p.setXfermode(null);
    }

    void dashes(float x1, float y1, float x2, float y2, float width, int color, float on, float off) {
        p.reset();
        p.setAntiAlias(true);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setColor(color);
        p.setPathEffect(new DashPathEffect(new float[] {on, off}, 0));
        Path line = new Path();
        line.moveTo(x1, y1);
        line.lineTo(x2, y2);
        g.drawPath(line, p);
        p.setPathEffect(null);
    }

    /** أيقونةٌ خطّيّةٌ من شبكة 24. */
    void icon(String d, float cx, float cy, float size, float stroke, int color) {
        Path path = PathParser.createPathFromPathData(d);
        if (path == null) return;
        p.reset();
        p.setAntiAlias(true);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(stroke);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setColor(color);
        g.save();
        g.translate(cx - size / 2f, cy - size / 2f);
        g.scale(size / 24f, size / 24f);
        g.drawPath(path, p);
        g.restore();
    }

    /** صورةٌ بعرضها — وارتفاعُها من نسبتها؛ يُعاد. {@code y} أعلاها. */
    float image(int res, float x, float y, float width) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        Bitmap b = BitmapFactory.decodeResource(c.getResources(), res, o);
        if (b == null) return 0;
        float height = width * b.getHeight() / b.getWidth();
        p.reset();
        p.setAntiAlias(true);
        p.setFilterBitmap(true);
        g.drawBitmap(b, null, new RectF(x, y, x + width, y + height), p);
        return height;
    }

    static float ratio(Context c, int res) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        o.inScaled = false;
        BitmapFactory.decodeResource(c.getResources(), res, o);
        return o.outWidth <= 0 ? 0 : (float) o.outHeight / o.outWidth;
    }

    // ───────────────────────────── النصّ

    private TextPaint pen(float size, int weight, int color) {
        tp.reset();
        tp.setAntiAlias(true);
        tp.setTypeface(face(c, weight));
        tp.setTextSize(size);
        tp.setColor(color);
        return tp;
    }

    float width(String s, float size, int weight) {
        return Layout.getDesiredWidth(s, pen(size, weight, 0));
    }

    /** رقمٌ بشرطةٍ وسطَ كلامٍ عربيّ («22-48153») — يُعزل اتّجاهُه وإلا انقلب نصفاه. */
    static String ltr(String s) {
        return "\u2066" + s + "\u2069";
    }

    /** ما يسعه {@code max} من <b>كلماتٍ كاملة</b> — «الجامعة» لا «الجامعة ا…». الأولى تبقى دائماً. */
    String words(String s, float max, float size, int weight) {
        String shown = s;
        while (shown.lastIndexOf(' ') > 0 && width(shown, size, weight) > max) shown = shown.substring(0, shown.lastIndexOf(' '));
        return shown;
    }

    /** سطرٌ ينتهي يمينُه عند {@code right} ووسطُه الرأسيُّ {@code midY} — يصغر إلى 78٪ ثمّ يُختصر بنقاط. يعيد عرضَه. */
    float text(String s, float right, float midY, float max, float size, int weight, int color) {
        return line(s, right, midY, max, size, weight, color, false);
    }

    /** وفي الوسط حول {@code cx}. */
    float centered(String s, float cx, float midY, float max, float size, int weight, int color) {
        return line(s, cx, midY, max, size, weight, color, true);
    }

    private float line(String raw, float x, float midY, float max, float size, int weight, int color, boolean center) {
        String s = raw == null ? "" : raw;
        if (s.isEmpty() || max <= 0) return 0;
        float fit = size;
        TextPaint pen = pen(fit, weight, color);
        float wide = Layout.getDesiredWidth(s, pen);
        if (wide > max) {
            // **الرقمُ لا يُقصّ أبداً** — «150…» بدل «15000» رقمٌ آخر؛ يصغر حتى يسع. والكلامُ يصغر قليلاً ثمّ يُختصر
            fit = Math.max(size * (weight == BRAND ? 0.3f : 0.78f), size * max / wide * 0.995f);
            pen.setTextSize(fit);
            wide = Layout.getDesiredWidth(s, pen);
        }
        CharSequence shown = wide > max ? TextUtils.ellipsize(s, pen, max, TextUtils.TruncateAt.END) : s;
        float box = Math.min(max, (float) Math.ceil(Layout.getDesiredWidth(shown, pen)) + 1f);
        StaticLayout layout = StaticLayout.Builder.obtain(shown, 0, shown.length(), pen, (int) Math.ceil(box) + 2)
                .setTextDirection(TextDirectionHeuristics.RTL)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setIncludePad(false)
                .setMaxLines(1)
                .build();
        g.save();
        float left = center ? x - layout.getWidth() / 2f : x - layout.getWidth();
        // الوسطُ وسطُ الحروف لا وسطُ السطر: خطّا TAXO لهما ارتفاعان مختلفان
        g.translate(left, midY - layout.getLineBaseline(0) + (weight == BRAND ? 0.355f : 0.30f) * fit);
        layout.draw(g);
        g.restore();
        return box;
    }

    // ───────────────────────────── قطعُ اللوحة

    /** «TAXO» — حرفُ X خطّان، أحدُهما بلون {@code x}. {@code right} يمينُها و{@code midY} وسطُها. */
    float mark(float right, float midY, float size, int color, int x) {
        float k = size / 17f;
        TextPaint pen = pen(size, BRAND, color);
        float o = pen.measureText("O");
        float ta = pen.measureText("TA");
        float gap = 1.5f * k;
        float ex = 16f * k;
        float total = ta + gap + ex + gap + o;
        float left = right - total;
        float base = midY + size * 0.355f;
        g.drawText("TA", left, base, pen);
        g.drawText("O", right - o, base, pen);
        p.reset();
        p.setAntiAlias(true);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(3.8f * k);
        float x0 = left + ta + gap;
        float y0 = midY - 6.5f * k;
        p.setColor(x);
        g.drawLine(x0 + 2.5f * k, y0 + 2f * k, x0 + 13.5f * k, y0 + 11f * k, p);
        p.setColor(color);
        g.drawLine(x0 + 13.5f * k, y0 + 2f * k, x0 + 2.5f * k, y0 + 11f * k, p);
        return total;
    }

    /** كبسولةٌ بنصٍّ وأيقونةٍ على يمينه. */
    void pill(RectF at, String label, String icon, int bg, int fg, int iconColor, float size) {
        round(at.left, at.top, at.width(), at.height(), at.height() / 2f, bg);
        float side = icon == null ? 0 : size + 5f;
        float gap = icon == null ? 0 : 8f;
        float room = at.width() - 22f - side - gap;
        float wide = Math.min(room, width(label, size, SEMI) + 1f);
        float right = at.centerX() + (wide + side + gap) / 2f;
        if (icon != null) icon(icon, right - side / 2f, at.centerY(), side, 2.4f, iconColor);
        text(label, right - side - gap, at.centerY(), room, size, SEMI, fg);
    }

    /** شارةٌ صغيرةٌ تنتهي يمينُها عند {@code right}؛ تعيد عرضَها. */
    float chip(String label, float right, float midY, float max, float size, int bg, int fg, Integer dot) {
        float side = dot == null ? 0 : 14f;
        float wide = Math.min(max - 20f - side, width(label, size, SEMI) + 1f);
        float all = wide + 20f + side;
        round(right - all, midY - 13f, all, 26f, 13f, bg);
        if (dot != null) circle(right - 14f, midY, 4f, dot);
        text(label, right - 10f - side, midY, wide + 1f, size, SEMI, fg);
        return all;
    }

    /** لوحةُ السيّارة — بيضاءُ دائماً كاللوحة الحقيقيّة. */
    float plate(String number, float right, float midY, float size) {
        if (number == null || number.isEmpty()) return 0;
        float wide = width(number, size, BRAND) + 18f;
        float high = size + 11f;
        round(right - wide, midY - high / 2f, wide, high, 8f, INK);
        round(right - wide + 1.5f, midY - high / 2f + 1.5f, wide - 3f, high - 3f, 6.5f, WHITE);
        centered(number, right - wide / 2f, midY, wide, size, BRAND, INK);
        return wide;
    }

    void ring(float cx, float cy, float r, int bg, String d, float size, float stroke, int color) {
        circle(cx, cy, r, bg);
        icon(d, cx, cy, size, stroke, color);
    }

    static final int NONE = 0;
    static final int END_PIN = 1;
    static final int END_FLAG = 2;
    static final int END_GIFT = 3;

    /**
     * <b>الطريق</b> — من اليمين إلى اليسار؛ {@code pct} كم قُطع. السيّارةُ فوقه والهدفُ في آخره. {@code bottom} أسفلُه، وارتفاعُه 44.
     * {@code base}/{@code done} لونا الطريق وما قُطع منه.
     */
    void road(float left, float bottom, float width, float pct, float carWidth, int car, int end, int base, int done, int gift) {
        float right = left + width;
        float k = Math.max(0f, Math.min(1f, pct));
        float wide = t.women ? carWidth * 0.86f : carWidth;
        float high = wide * ratio(c, car);
        float x = (width - carWidth - (end == NONE ? 4f : 30f)) * k;
        round(left, bottom - 16f, width, 13f, 7f, base);
        round(right - (x + carWidth * 0.5f + 6f), bottom - 16f, x + carWidth * 0.5f + 6f, 13f, 7f, done);
        dashes(right - 8f, bottom - 9.5f, left + 8f, bottom - 9.5f, 2f, 0x8CFFFFFF, 6f, 5f);
        // سيّارةُ الوضع النسائيّ مائلةٌ فتقف أدنى قليلاً
        image(car, right - x - 4f - wide, bottom - 8f + (t.women ? 6f : 1f) - high, wide);
        if (end == END_PIN) icon(PIN, left + 12f, bottom - 26f, 24f, 2.4f, done);
        else if (end == END_FLAG) icon(FLAG, left + 12f, bottom - 26f, 24f, 2.4f, done);
        else if (end == END_GIFT && gift != 0) image(gift, left, bottom - 44f, 34f);
    }

    void hit(RectF at, PendingIntent go, String says) {
        hits.add(new Hit(at, go, says));
    }

    static int alpha(int color, float a) {
        return Color.argb(Math.round(Color.alpha(color) * a), Color.red(color), Color.green(color), Color.blue(color));
    }
}
