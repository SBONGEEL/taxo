package ly.tajora.driver;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.RectF;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * <b>من لوحٍ مرسومٍ إلى ودجةٍ على الشاشة</b> ({@link WidgetArt}) — <b>نسختان متطابقتان في التطبيقين</b> إلا سطرَ الحزمة.
 *
 * <p>المقاسُ من المشغِّل نفسِه: على أندرويد ١٢ وما فوقه تُسلَّم كلُّ المقاسات التي يعرضها (طولاً وعرضاً) ومعها الفاتحُ والداكنُ معاً فتتبع
 * الهاتفَ بلا إعادة رسم؛ وقبله واحدٌ بمقاسه الحاضر. <b>ومناطقُ اللمس حشواتٌ فوق الصورة</b> — تعمل على كلِّ إصدار.
 */
final class WidgetHost {

    private WidgetHost() {}

    /** ما يرسم نوعاً واحداً على لوحه. */
    interface Painter {
        void paint(WidgetArt a, int shape);
    }

    /** مربّعٌ صغير · سطرٌ واحد · عريض */
    static final int SMALL = 0;
    static final int LINE = 1;
    static final int WIDE = 2;
    /** خانتان بارتفاع خانة — رقمٌ واسمُه */
    static final int TINY = 3;

    /** خالصة: <b>شكلُ الودجة من مقاسها</b> بالـdp. */
    static int shape(float w, float h) {
        if (w < 230f) return h < 104f ? TINY : SMALL;
        return h < 116f ? LINE : WIDE;
    }

    /** خالصة: <b>كم يُكبَّر الرسم</b> — مقاسُ اللوحة 173 و358×80 و358×173، والمقاسُ الحقيقيُّ حولها؛ يُحدّ فلا يصير النصُّ دقيقاً ولا ضخماً. */
    static float scale(int shape, float w, float h) {
        float bw = shape == SMALL || shape == TINY ? 173f : 358f;
        float bh = shape == LINE || shape == TINY ? 80f : 173f;
        return Math.max(0.72f, Math.min(1.5f, Math.min(w / bw, h / bh)));
    }

    static RemoteViews views(Context c, Bundle options, boolean women, int fallbackHeight, Painter painter) {
        if (Build.VERSION.SDK_INT >= 31) {
            List<SizeF> sizes = options == null ? null : options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes != null && !sizes.isEmpty()) {
                Map<SizeF, RemoteViews> map = new ArrayMap<>();
                for (SizeF s : sizes) {
                    if (map.size() >= 3) break;
                    if (s.getWidth() >= 40 && s.getHeight() >= 40) map.put(s, one(c, s.getWidth(), s.getHeight(), women, painter));
                }
                if (!map.isEmpty()) return map.size() == 1 ? map.values().iterator().next() : new RemoteViews(map);
            }
        }
        // قبله: الهاتفُ واقفٌ ⇐ أصغرُ العرض وأكبرُ الارتفاع
        int w = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return one(c, w > 40 ? w : 358, h > 40 ? h : fallbackHeight, women, painter);
    }

    private static WidgetArt draw(Context c, float w, float h, boolean dark, boolean women, Painter painter) {
        int shape = shape(w, h);
        WidgetArt art = new WidgetArt(c, new WidgetArt.Theme(dark, women), w, h, scale(shape, w, h));
        painter.paint(art, shape);
        return art;
    }

    private static RemoteViews one(Context c, float w, float h, boolean women, Painter painter) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.tw_canvas);
        WidgetArt shown;
        if (Build.VERSION.SDK_INT >= 31) {
            shown = draw(c, w, h, false, women, painter);
            WidgetArt dark = draw(c, w, h, true, women, painter);
            v.setIcon(R.id.tw_img, "setImageIcon", Icon.createWithBitmap(shown.bitmap), Icon.createWithBitmap(dark.bitmap));
        } else {
            shown = draw(c, w, h, WidgetArt.night(c), women, painter);
            v.setImageViewBitmap(R.id.tw_img, shown.bitmap);
        }
        v.setContentDescription(R.id.tw_img, shown.says);
        v.removeAllViews(R.id.tw_hits);
        float d = c.getResources().getDisplayMetrics().density * shown.k;
        for (WidgetArt.Hit hit : shown.hits) {
            RemoteViews cell = new RemoteViews(c.getPackageName(), R.layout.tw_hit);
            RectF r = hit.at;
            cell.setViewPadding(R.id.tw_pad, px(r.left * d), px(r.top * d), px((shown.w - r.right) * d), px((shown.h - r.bottom) * d));
            cell.setOnClickPendingIntent(R.id.tw_press, hit.go);
            cell.setContentDescription(R.id.tw_press, hit.says);
            v.addView(R.id.tw_hits, cell);
        }
        return v;
    }

    private static int px(float v) {
        return Math.max(0, Math.round(v));
    }

    /** <b>أصغرُ مقاس</b>: ما يهمّ كبيراً واسمُه تحته — لكلِّ نوعٍ في التطبيقين. */
    static void tiny(WidgetArt a, String big, boolean brand, int color, String label, android.app.PendingIntent go) {
        a.says = label + " " + big;
        a.card(a.t.card);
        a.text(big, a.w - 14, a.h / 2 - 11, a.w - 28, brand ? 21 : 17, brand ? WidgetArt.BRAND : WidgetArt.BOLD, color);
        a.text(label, a.w - 14, a.h / 2 + 15, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
        a.hit(new RectF(0, 0, a.w, a.h), go, a.says);
    }

    // ───────────────────────────── الوقتُ والصدق

    /** أقدمُ من هذا يُقال معه وقتُه بوضوح — رقمٌ قديمٌ لا يظهر كأنه جديد. (النظامُ يوقظ الودجةَ كلَّ نصف ساعة، فما جاوزها لم يصل.) */
    static final long FRESH_MS = 40 * 60_000L;

    static boolean stale(long at) {
        return at <= 0 || System.currentTimeMillis() - at > FRESH_MS;
    }

    /** «2:14 مساءً» — ساعةُ الهاتف باثنتي عشرة. */
    static String clock(long at) {
        Calendar when = Calendar.getInstance();
        when.setTimeInMillis(at);
        int hour = when.get(Calendar.HOUR);
        return String.format(Locale.US, "%d:%02d %s", hour == 0 ? 12 : hour, when.get(Calendar.MINUTE), when.get(Calendar.AM_PM) == Calendar.AM ? "صباحاً" : "مساءً");
    }

    static String hour(long at) {
        String full = clock(at);
        return full.substring(0, full.indexOf(' '));
    }

    static String half(long at) {
        String full = clock(at);
        return full.substring(full.indexOf(' ') + 1);
    }

    /** خالصة: «اليوم» · «غداً» · «الخميس» · «7/1» — بفرق الأيّام. */
    static String day(long at, long now) {
        int gap = days(at) - days(now);
        if (gap <= 0) return "اليوم";
        if (gap == 1) return "غداً";
        if (gap < 7) return new SimpleDateFormat("EEEE", new Locale("ar")).format(new Date(at));
        Calendar when = Calendar.getInstance();
        when.setTimeInMillis(at);
        return when.get(Calendar.DAY_OF_MONTH) + "/" + (when.get(Calendar.MONTH) + 1);
    }

    private static int days(long at) {
        Calendar when = Calendar.getInstance();
        when.setTimeInMillis(at);
        return (int) ((at + when.get(Calendar.ZONE_OFFSET) + when.get(Calendar.DST_OFFSET)) / 86_400_000L);
    }

    /** خالصة: العددُ كما يُقال — {@code forms}: واحد، اثنان، جمع (٣–١٠)، مفردٌ منصوب (١١+). */
    static String count(int n, String... forms) {
        if (n == 1) return forms[0];
        if (n == 2) return forms[1];
        int tail = n % 100;
        return n + " " + (tail >= 3 && tail <= 10 ? forms[2] : forms[3]);
    }

    /** خالصة: «بعد 11 ساعة» · «بعد 20 دقيقة» · «بعد 3 أيام». */
    static String until(long ms) {
        long minutes = Math.max(0, ms / 60_000L);
        if (minutes < 1) return "الآن";
        if (minutes < 60) return "بعد " + count((int) minutes, "دقيقة", "دقيقتين", "دقائق", "دقيقة");
        long hours = Math.round(minutes / 60.0);
        if (hours < 48) return "بعد " + count((int) hours, "ساعة", "ساعتين", "ساعات", "ساعة");
        return "بعد " + count((int) Math.round(hours / 24.0), "يوم", "يومين", "أيام", "يوماً");
    }

    /** خالصة: يومُ وقتٍ مضى — {@code ""} لليوم نفسِه، «أمس»، وإلا «7/1». */
    static String past(long at, long now) {
        int gap = days(now) - days(at);
        if (gap <= 0) return "";
        if (gap == 1) return "أمس";
        Calendar when = Calendar.getInstance();
        when.setTimeInMillis(at);
        return when.get(Calendar.DAY_OF_MONTH) + "/" + (when.get(Calendar.MONTH) + 1);
    }

    static long at(SharedPreferences p, String key) {
        try {
            return Long.parseLong(p.getString(key, "0"));
        } catch (RuntimeException e) {
            return 0;
        }
    }
}
