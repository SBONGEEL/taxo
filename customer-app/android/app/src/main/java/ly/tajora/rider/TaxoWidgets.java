package ly.tajora.rider;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.RectF;
import android.os.Bundle;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * <b>ودجاتُ الراكب</b> — من لوحة «سيارتك على الطريق» التي اعتمدها المالك ٢٠٢٦-١٢-٣٠ ({@code design/OWNER-2026-12-30-WIDGETS-ORDER.md}):
 * اطلب مشواراً، رحلتي الآن، موعدي، هديتي، عرضي، رصيدي؛ ومن الاقتراحات الودجةُ الذكيّة.
 *
 * <p><b>ترسم ولا تحسب</b>، <b>ولا تطلب رحلةً</b>: كلُّ زرٍّ يفتح التطبيقَ على شاشته والراكبُ يؤكّد. وما لا قيمةَ له يقول ذلك، والقديمُ يُقال وقتُه،
 * ومن خرج من حسابه لا يبقى له فيها شيء.
 *
 * <p><b>ومن وضع ودجةً قديمةً يراها جديدةً وحدَها</b>: المزوّداتُ القديمةُ بأسمائها باقيةٌ وترسم النوعَ الجديدَ المقابل، ولا تُعرض في المنتقي.
 */
public final class TaxoWidgets {
    private TaxoWidgets() {}

    /** ما في منتقي الودجات بترتيبه، ثمّ القديمُ الذي يبقى لمن وضعه وحدَه. */
    static final String[] KINDS = {
        "request", "on_the_way", "schedule", "points", "offers", "home", "work", "smart", "wallet",
        "quick", "favorites", "discount", "services", "current", "recent", "nearest",
    };

    static Class<?> provider(String kind) {
        switch (kind) {
            case "on_the_way": return OnTheWay.class;
            case "schedule": return Schedule.class;
            case "points": return Points.class;
            case "offers": return Offers.class;
            case "home": return Home.class;
            case "work": return Work.class;
            case "smart": return Smart.class;
            case "wallet": return Wallet.class;
            case "quick": return Quick.class;
            case "favorites": return Favorites.class;
            case "discount": return Discount.class;
            case "services": return Services.class;
            case "current": return Current.class;
            case "recent": return Recent.class;
            case "nearest": return Nearest.class;
            default: return Request.class;
        }
    }

    /** خالصة: <b>ما ترسمه كلُّ ودجة</b> — ستّةَ عشرَ مزوّداً على ثمانيةِ رسوم. */
    static String art(String kind) {
        switch (kind) {
            case "on_the_way":
            case "current": return "ride";
            case "schedule": return "sched";
            case "points": return "gift";
            case "offers":
            case "discount": return "offer";
            case "home":
            case "work":
            case "smart":
            case "wallet": return kind;
            default: return "ask";
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject json(SharedPreferences p, String key) {
        String raw = p.getString(key, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    /** ما يظهر في المنتقي من {@code w_kinds} — <b>وما له ودجةٌ قائمةٌ يبقى</b> — ثم رسمُ كلِّ ما على الشاشة. */
    public static void sync(Context ctx) {
        String raw = prefs(ctx).getString("w_kinds", "[]");
        PackageManager pm = ctx.getPackageManager();
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        for (String kind : KINDS) {
            ComponentName name = new ComponentName(ctx, provider(kind));
            int[] ids = ids(manager, name);
            int state = listed(raw, kind) || ids.length > 0 ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
            if (pm.getComponentEnabledSetting(name) != state) pm.setComponentEnabledSetting(name, state, PackageManager.DONT_KILL_APP);
            draw(ctx, manager, kind, ids);
        }
        legacy(ctx, pm, manager, RiderQuickWidget.class);
        legacy(ctx, pm, manager, RideWidget.class);
    }

    private static int[] ids(AppWidgetManager manager, ComponentName name) {
        try {
            return manager.getAppWidgetIds(name);
        } catch (RuntimeException off) {
            // المزوّدُ مطفأ — لا ودجاتٍ له
            return new int[0];
        }
    }

    private static void legacy(Context ctx, PackageManager pm, AppWidgetManager manager, Class<?> cls) {
        ComponentName name = new ComponentName(ctx, cls);
        int[] ids = ids(manager, name);
        int state = ids.length > 0 ? PackageManager.COMPONENT_ENABLED_STATE_DEFAULT : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        if (pm.getComponentEnabledSetting(name) != state) pm.setComponentEnabledSetting(name, state, PackageManager.DONT_KILL_APP);
        draw(ctx, manager, "request", ids);
    }

    /** خالصة: أفي القائمة؟ */
    static boolean listed(String json, String kind) {
        try {
            JSONArray list = new JSONArray(json == null ? "[]" : json);
            for (int i = 0; i < list.length(); i++) if (kind.equals(list.optString(i))) return true;
        } catch (Exception ignored) {
            // قائمةٌ تالفةٌ = فارغة
        }
        return false;
    }

    static void draw(Context ctx, AppWidgetManager manager, String kind, int[] ids) {
        boolean women = prefs(ctx).getBoolean("w_women", false);
        for (int id : ids) {
            try {
                manager.updateAppWidget(id, WidgetHost.views(ctx, manager.getAppWidgetOptions(id), women, 173, (a, shape) -> paint(a, shape, kind)));
            } catch (RuntimeException refused) {
                // المشغِّلُ رفض مقاساً — تبقى على آخر رسمٍ لها ولا يسقط التطبيق
            }
        }
    }

    // ───────────────────────────── الأفعال — كلُّها تفتح التطبيقَ على شاشة

    private static PendingIntent go(WidgetArt a, String kind, String action, int slot) {
        Intent intent = new Intent(a.c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null) intent.putExtra(LauncherPlugin.EXTRA, action);
        int base = 3099;
        for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(kind)) base = 3100 + i * 10 + slot;
        return PendingIntent.getActivity(a.c, base, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // ───────────────────────────── الرسم

    /** لونُ حرف X على البرتقاليّ أو الورديّ */
    private static int x(WidgetArt a) {
        return a.t.dark ? a.t.ac : 0xFFFFFFFF;
    }

    private static int car(WidgetArt a) {
        return a.t.women ? R.drawable.w_women : R.drawable.w_car;
    }

    static void paint(WidgetArt a, int shape, String kind) {
        SharedPreferences p = prefs(a.c);
        RectF all = new RectF(0, 0, a.w, a.h);
        String art = art(kind);
        boolean in = p.getBoolean("signed_in", false);
        boolean on = p.getBoolean("rider_widgets_plus", false);
        // «اطلب مشواراً» لمن لم يدخل بعدُ أيضاً: التطبيقُ يدلّه
        if (!in && !"ask".equals(art)) {
            if (shape == WidgetHost.TINY) WidgetHost.tiny(a, "TAXO", true, a.t.act, "ادخل إلى حسابك", go(a, kind, null, 9));
            else signedOut(a, shape, kind, all);
            return;
        }
        JSONObject feed = on ? json(p, "w_feed") : null;
        switch (art) {
            case "ride": ride(a, shape, kind, p, all); break;
            case "sched": sched(a, shape, kind, feed, all); break;
            case "gift": gift(a, shape, kind, feed, all); break;
            case "offer": offer(a, shape, kind, feed, all); break;
            case "wallet": wallet(a, shape, kind, feed, all); break;
            case "home":
            case "work": place(a, shape, kind, p, all); break;
            case "smart": smart(a, shape, kind, p, feed, all); break;
            default: ask(a, shape, kind, p, all); break;
        }
    }

    private static void signedOut(WidgetArt a, int shape, String kind, RectF all) {
        a.says = "TAXO. ادخل إلى حسابك";
        a.brandCard();
        if (shape == WidgetHost.LINE) {
            a.mark(a.w - 16, a.h / 2, 17, a.t.oh, x(a));
            a.text("ادخل إلى حسابك", a.w - 92, a.h / 2, a.w - 210, 17, WidgetArt.BOLD, a.t.oh);
            a.pill(new RectF(14, a.h / 2 - 24, 108, a.h / 2 + 24), "دخول", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        } else {
            a.mark(a.w - 14, 24, 16, a.t.oh, x(a));
            a.text("ادخل إلى حسابك", a.w - 14, a.h - 89, a.w - 28, 17, WidgetArt.BOLD, a.t.oh);
            a.text("لترى رحلاتك ونقاطك", a.w - 14, a.h - 67, a.w - 28, 13, WidgetArt.MEDIUM, a.t.oh);
            a.pill(new RectF(14, a.h - 53, shape == WidgetHost.SMALL ? a.w - 14 : 150, a.h - 11), "دخول", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        }
        a.hit(all, go(a, kind, null, 9), "ادخل إلى حسابك");
    }

    /** لا شيءَ بعد: يقول ذلك ويدلّ على الخطوة. */
    private static void hint(WidgetArt a, int shape, String kind, RectF all, String icon, String title, String sub, String button, String action) {
        PendingIntent go = go(a, kind, action, 1);
        if (shape == WidgetHost.TINY) {
            WidgetHost.tiny(a, title, false, a.t.tx, button, go);
            return;
        }
        a.says = title + ". " + sub;
        a.card(a.t.card);
        if (shape == WidgetHost.SMALL) {
            a.ring(a.w - 39, 38, 25, a.t.sunk, icon, 25, 2.1f, a.t.mu);
            a.text(title, a.w - 14, a.h - 89, a.w - 28, 16, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 14, a.h - 68, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
            a.pill(new RectF(14, a.h - 53, a.w - 14, a.h - 11), button, null, a.t.btn, 0xFFFFFFFF, 0, 15);
        } else {
            float mid = a.h / 2;
            a.ring(a.w - 39, mid, 25, a.t.sunk, icon, 25, 2.1f, a.t.mu);
            float wide = Math.max(76, a.width(button, 15, WidgetArt.SEMI) + 32);
            a.pill(new RectF(14, mid - 23, 14 + wide, mid + 23), button, null, a.t.btn, 0xFFFFFFFF, 0, 15);
            float room = a.w - 74 - 24 - wide;
            a.text(title, a.w - 74, mid - 11, room, 16, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 74, mid + 11, room, 13, WidgetArt.MEDIUM, a.t.mu);
        }
        a.hit(all, go, title + ". " + button);
    }

    /** «حتى 2:14 مساءً» — وما جاوز نصفَ الساعة شارةٌ ظاهرة. */
    private static void when(WidgetArt a, long at, float right, float midY, float max) {
        if (at <= 0) return;
        if (WidgetHost.stale(at)) a.chip("آخر تحديث " + stamp(at), right, midY, max, 12, a.t.warnbg, a.t.warn, null);
        else a.text("حتى " + WidgetHost.clock(at), right, midY, max, 13, WidgetArt.MEDIUM, a.t.mu);
    }

    /** ساعةُ اليوم، وما قبله بيومه */
    private static String stamp(long at) {
        String day = WidgetHost.past(at, System.currentTimeMillis());
        return day.isEmpty() ? WidgetHost.clock(at) : day;
    }

    // ——— اطلب مشواراً
    private static String recent(SharedPreferences p) {
        try {
            JSONArray list = new JSONArray(p.getString("rider_recent", "[]"));
            String name = list.length() > 0 ? list.optString(0, "") : "";
            return name.split("[،,]")[0].trim();
        } catch (Exception e) {
            return "";
        }
    }

    private static void ask(WidgetArt a, int shape, String kind, SharedPreferences p, RectF all) {
        a.says = "اطلب مشواراً. إلى أين؟";
        String last = p.getBoolean("signed_in", false) ? recent(p) : "";
        PendingIntent open = go(a, kind, "where_to", 0);
        if (shape == WidgetHost.TINY) {
            a.brandCard();
            a.icon(WidgetArt.SEARCH, a.w - 28, a.h / 2, 24, 2.4f, a.t.oh);
            a.text("إلى أين؟", a.w - 50, a.h / 2, a.w - 64, 18, WidgetArt.BOLD, a.t.oh);
            a.hit(all, open, a.says);
            return;
        }
        a.brandCard();
        a.hit(all, open, a.says);
        if (shape == WidgetHost.SMALL) {
            a.mark(a.w - 14, 26, 16, a.t.oh, x(a));
            a.text("إلى أين؟", a.w - 14, a.h - 88, a.w - 28, 21, WidgetArt.BOLD, a.t.oh);
            a.pill(new RectF(14, a.h - 62, a.w - 14, a.h - 14), "اطلب مشواراً", WidgetArt.SEARCH, a.t.cap, 0xFFFFFFFF, 0xFFFFFFFF, 16);
            return;
        }
        int count = last.isEmpty() ? 2 : 3;
        String[] icons = {WidgetArt.HOME, WidgetArt.WORK, WidgetArt.LAST};
        String[] names = {"البيت", "العمل", last};
        String[] actions = {"ride_home", "ride_work", "recent_0"};
        if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            float left = 14;
            for (int i = count - 1; i >= 0; i--) {
                a.ring(left + 26, mid, 26, a.t.card, icons[i], 22, 2.1f, a.t.act);
                a.hit(new RectF(left, mid - 26, left + 52, mid + 26), go(a, kind, actions[i], 2 + i), "إلى " + names[i]);
                left += 59;
            }
            RectF cap = new RectF(left, mid - 26, a.w - 14, mid + 26);
            a.pill(cap, "إلى أين؟", WidgetArt.SEARCH, a.t.cap, 0xFFFFFFFF, 0xFFFFFFFF, 17);
            return;
        }
        a.mark(a.w - 14, 28, 19, a.t.oh, x(a));
        a.dashes(a.w - 118, 53, 14, 53, 2, WidgetArt.alpha(a.t.oh, 0.45f), 6, 5);
        float wide = a.t.women ? 82 : 96;
        float high = wide * WidgetArt.ratio(a.c, car(a));
        a.image(car(a), 20, 54 - high + (a.t.women ? 6 : 0), wide);
        // الشريطُ والأزرارُ من الأسفل — وما زاد ارتفاعُها عنه يبقى بينه وبين الرأس
        float row = a.h - 12 - 44;
        RectF cap = new RectF(14, row - 8 - 48, a.w - 14, row - 8);
        a.round(cap.left, cap.top, cap.width(), cap.height(), 24, a.t.cap);
        a.icon(WidgetArt.SEARCH, cap.right - 27, cap.centerY(), 21, 2.3f, 0xFFFFFFFF);
        a.text("إلى أين؟", cap.right - 47, cap.centerY(), cap.width() - 110, 18, WidgetArt.SEMI, 0xFFFFFFFF);
        a.ring(cap.left + 24, cap.centerY(), 19, a.t.ac, WidgetArt.GO, 20, 2.5f, a.t.on);
        float each = (a.w - 28 - 7 * (count - 1)) / count;
        for (int i = 0; i < count; i++) {
            float right = a.w - 14 - i * (each + 7);
            RectF at = new RectF(right - each, row, right, row + 44);
            a.pill(at, a.words(names[i], each - 52, 15, WidgetArt.SEMI), icons[i], a.t.card, a.t.tx, a.t.act, 15);
            a.hit(at, go(a, kind, actions[i], 2 + i), "إلى " + names[i]);
        }
    }

    // ——— إلى البيت · إلى العمل
    private static void place(WidgetArt a, int shape, String kind, SharedPreferences p, RectF all) {
        boolean home = "home".equals(kind);
        JSONObject places = json(p, "rider_places");
        boolean saved = places != null && places.optBoolean(kind, false);
        String title = home ? "إلى البيت" : "إلى العمل";
        String sub = saved ? "تؤكّد الطلب أنت" : home ? "احفظ عنوان بيتك" : "احفظ عنوان عملك";
        String icon = home ? WidgetArt.HOME : WidgetArt.WORK;
        a.says = title + ". " + sub;
        a.brandCard();
        a.hit(all, go(a, kind, home ? "ride_home" : "ride_work", 0), a.says);
        if (shape == WidgetHost.TINY || shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            a.ring(a.w - 36, mid, 24, a.t.card, icon, 24, 2.2f, a.t.act);
            a.text(title, a.w - 70, mid - 10, a.w - 84 - (shape == WidgetHost.LINE ? 106 : 0), 17, WidgetArt.BOLD, a.t.oh);
            a.text(sub, a.w - 70, mid + 12, a.w - 84 - (shape == WidgetHost.LINE ? 106 : 0), 12.5f, WidgetArt.MEDIUM, a.t.oh);
            if (shape == WidgetHost.LINE) a.pill(new RectF(14, mid - 24, 108, mid + 24), saved ? "اطلب" : "احفظه", null, a.t.cap, 0xFFFFFFFF, 0, 16);
            return;
        }
        a.ring(a.w - 39, 38, 25, a.t.card, icon, 25, 2.2f, a.t.act);
        a.mark(14 + 62, 38, 13, a.t.oh, x(a));
        a.text(title, a.w - 14, a.h - 86, a.w - 28, 21, WidgetArt.BOLD, a.t.oh);
        a.text(sub, a.w - 14, a.h - 62, a.w - 28, 13, WidgetArt.MEDIUM, a.t.oh);
        a.road(14, a.h - 5, a.w - 28, 0, 62, car(a), WidgetArt.END_PIN, a.t.dark ? 0x73000000 : 0x8C14161A, 0xFFFFFFFF, 0);
    }

    // ——— رحلتي الآن
    private static void ride(WidgetArt a, int shape, String kind, SharedPreferences p, RectF all) {
        JSONObject ride = json(p, "rider_ride");
        String phase = ride == null ? "" : ride.optString("phase");
        long at = WidgetHost.at(p, "rider_ride_at");
        // رحلةٌ لم يصل عنها شيءٌ من ساعاتٍ لا تُعرض كأنها قائمة
        if (ride == null || !RiderBubbleLogic.showsFor(phase) || at > 0 && System.currentTimeMillis() - at > 4 * 3_600_000L) {
            hint(a, shape, kind, all, WidgetArt.PIN, "لا رحلة الآن", "تظهر هنا حين تطلب", "اطلب", "where_to");
            return;
        }
        boolean searching = "searching".equals(phase);
        boolean arrived = "arrived".equals(phase);
        boolean assigned = "assigned".equals(phase);
        String title = searching ? "نبحث لك عن كابتن" : arrived ? "وصل الكابتن" : assigned ? "الكابتن في الطريق" : "في الطريق إلى وجهتك";
        String who = join(ride.optString("driver"), join(ride.optString("car"), ride.optString("color"), " "), " · ");
        String plate = ride.optString("plate");
        // **وقتُ الوصول بالساعة لا بالعدّ**: الودجةُ لا تُرسم كلَّ دقيقة، و«4 دقائق» تكذب بعد أربع
        int eta = ride.optInt("eta_min", -1);
        String due = assigned && eta >= 0 && at > 0 ? WidgetHost.hour(at + eta * 60_000L) : "";
        float pct = searching ? 0f : arrived ? 1f : assigned ? RiderBubbleLogic.approach(phase, eta, ride.optInt("eta_first", -1)) : 0.55f;
        PendingIntent open = go(a, kind, null, 0);
        a.says = title + (due.isEmpty() ? "" : "، يصل " + due) + (plate.isEmpty() ? "" : "، اللوحة " + plate);
        if (shape == WidgetHost.TINY) {
            WidgetHost.tiny(a, title, false, a.t.tx, due.isEmpty() ? plate.isEmpty() ? "افتح التطبيق" : WidgetArt.ltr(plate) : "يصل " + due + (plate.isEmpty() ? "" : " · " + WidgetArt.ltr(plate)), open);
            return;
        }
        a.card(a.t.card);
        a.hit(all, open, a.says);
        if (shape == WidgetHost.SMALL) {
            a.chip(arrived ? "وصل" : searching ? "نبحث" : "في الطريق", a.w - 13, 27, a.w - 26, 13, a.t.goodbg, a.t.good, a.t.dot);
            if (!due.isEmpty()) {
                float used = a.text("يصل", a.w - 14, a.h - 95, 44, 15, WidgetArt.SEMI, a.t.mu);
                a.text(due, a.w - 21 - used, a.h - 98, a.w - 35 - used, 30, WidgetArt.BRAND, a.t.tx);
            } else a.text(arrived ? "هو بانتظارك" : searching ? "لحظات" : "إلى وجهتك", a.w - 14, a.h - 98, a.w - 28, 19, WidgetArt.BOLD, a.t.tx);
            if (!plate.isEmpty()) a.plate(plate, a.w - 14, a.h - 65, 13);
            a.road(14, a.h - 5, a.w - 28, pct, 60, car(a), WidgetArt.END_PIN, a.t.road, a.t.ac, 0);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            badge(a, a.w - 40, mid, 28, 20, arrived, due, searching);
            float room = a.w - 80 - 108;
            a.text(title, a.w - 80, mid - 13, room, 16, WidgetArt.BOLD, a.t.tx);
            float used = a.plate(plate, a.w - 80, mid + 13, 12);
            a.text(ride.optString("car"), a.w - 80 - (used == 0 ? 0 : used + 7), mid + 13, room - used - 7, 13, WidgetArt.MEDIUM, a.t.mu);
            float wide = a.t.women ? 76 : 88;
            a.image(car(a), 13, mid - wide * WidgetArt.ratio(a.c, car(a)) / 2, wide);
        } else {
            float box = arrived ? 74 : 78;
            badge(a, 16 + box / 2, 15 + box / 2, box / 2, arrived ? 37 : 26, arrived, due, searching);
            float room = a.w - 32 - box - 10;
            a.text(title, a.w - 16, 28, room, 17, WidgetArt.BOLD, a.t.tx);
            a.text(who, a.w - 16, 52, room, 14, WidgetArt.MEDIUM, a.t.mu);
            if (!plate.isEmpty()) a.plate(plate, a.w - 16, 78, 14);
            a.road(16, a.h - 7, a.w - 32, pct, 82, car(a), WidgetArt.END_PIN, a.t.road, a.t.ac, 0);
        }
    }

    /** المربّعُ البرتقاليّ: وقتُ الوصول، أو علامةُ «وصل». */
    private static void badge(WidgetArt a, float cx, float cy, float r, float corner, boolean arrived, String due, boolean searching) {
        int ink = a.t.dark || !arrived ? arrived ? WidgetArt.INK : a.t.on : 0xFFFFFFFF;
        a.round(cx - r, cy - r, 2 * r, 2 * r, corner, arrived ? a.t.dot : a.t.ac);
        if (arrived) a.icon(WidgetArt.CHECK, cx, cy, r, 3, ink);
        else if (due.isEmpty()) a.icon(searching ? WidgetArt.SEARCH : WidgetArt.NAV, cx, cy, r, 2.3f, ink);
        else {
            a.centered(due, cx, cy - r * 0.16f, 2 * r - 8, r * 0.54f, WidgetArt.BRAND, ink);
            a.centered("الوصول", cx, cy + r * 0.48f, 2 * r - 8, Math.max(10.5f, r * 0.33f), WidgetArt.SEMI, ink);
        }
    }

    static String join(String a, String b, String by) {
        return a.isEmpty() ? b : b.isEmpty() ? a : a + by + b;
    }

    // ——— رحلتي المجدولة
    private static void sched(WidgetArt a, int shape, String kind, JSONObject feed, RectF all) {
        JSONObject booking = feed == null ? null : feed.optJSONObject("booking");
        long at = booking == null ? 0 : booking.optLong("at", 0);
        long now = System.currentTimeMillis();
        if (at < now - 30 * 60_000L) {
            hint(a, shape, kind, all, WidgetArt.CAL, "لا رحلة مجدولة", "احجز رحلتك لوقتها", "احجز", "bookings");
            return;
        }
        String day = WidgetHost.day(at, now);
        String to = booking.optString("to", "");
        PendingIntent open = go(a, kind, "bookings", 0);
        a.says = "رحلتك " + day + " " + WidgetHost.clock(at) + (to.isEmpty() ? "" : " إلى " + to);
        if (shape == WidgetHost.TINY) {
            WidgetHost.tiny(a, WidgetHost.clock(at), false, a.t.tx, "رحلتك " + day, open);
            return;
        }
        a.card(a.t.card);
        a.hit(all, open, a.says);
        if (shape == WidgetHost.SMALL) {
            a.image(R.drawable.w_sched, a.w - 60, 12, 46);
            a.text(day, a.w - 68, 26, a.w - 82, 14, WidgetArt.BOLD, a.t.act);
            a.text("موعدك", a.w - 68, 45, a.w - 82, 13, WidgetArt.MEDIUM, a.t.mu);
            a.text(WidgetHost.hour(at), a.w - 14, a.h - 73, a.w - 28, 34, WidgetArt.BRAND, a.t.tx);
            a.text(WidgetHost.half(at), a.w - 14, a.h - 45, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
            if (!to.isEmpty()) {
                a.icon(WidgetArt.PIN, a.w - 23, a.h - 22, 17, 2.4f, a.t.ac);
                a.text(to, a.w - 37, a.h - 22, a.w - 50, 14, WidgetArt.SEMI, a.t.tx);
            }
        } else {
            float mid = a.h / 2;
            a.image(R.drawable.w_sched, a.w - 64, mid - 25, 50);
            String left = WidgetHost.until(at - now);
            float chip = a.chip(left, 14 + a.width(left, 13, WidgetArt.SEMI) + 21, mid, 130, 13, a.t.sunk, a.t.tx, null);
            float room = a.w - 75 - 24 - chip;
            a.text(day + " " + WidgetHost.clock(at), a.w - 75, mid - 11, room, 17, WidgetArt.BOLD, a.t.tx);
            a.text(to.isEmpty() ? "رحلتك المجدولة" : "إلى " + to, a.w - 75, mid + 12, room, 14, WidgetArt.MEDIUM, a.t.mu);
        }
    }

    // ——— هديتي
    private static void gift(WidgetArt a, int shape, String kind, JSONObject feed, RectF all) {
        JSONObject gift = feed == null ? null : feed.optJSONObject("gift");
        if (gift == null) {
            hint(a, shape, kind, all, WidgetArt.TICKET, "هديتي", "تظهر بعد فتح التطبيق", "افتح", "go:/gift-points");
            return;
        }
        int have = gift.optInt("have", 0);
        int need = gift.optInt("need", 0);
        int left = Math.max(0, need - have);
        String unit = left == 1 ? "نقطة" : left == 2 ? "نقطتان" : left % 100 >= 3 && left % 100 <= 10 ? "نقاط" : "نقطة";
        long at = feed.optLong("at", 0);
        PendingIntent open = go(a, kind, "go:/gift-points", 0);
        boolean ready = need > 0 && left == 0;
        String title = need <= 0 ? "معك " + many(have) + " نقطة" : ready ? "هديتك جاهزة، اخترها" : "بقي " + many(left) + " " + unit + " على هديتك";
        a.says = title;
        if (shape == WidgetHost.TINY) {
            WidgetHost.tiny(a, need <= 0 ? many(have) : ready ? "جاهزة" : many(left) + " " + unit, need <= 0, a.t.act, need <= 0 ? "نقاطك" : ready ? "هديتك، اخترها" : "وتصل هديتك", open);
            return;
        }
        float pct = need <= 0 ? 0f : Math.min(1f, (float) have / need);
        a.card(a.t.card);
        a.hit(all, open, title);
        if (shape == WidgetHost.SMALL) {
            a.text("هديتي", a.w - 14, 25, a.w - 28, 15, WidgetArt.SEMI, a.t.mu);
            if (ready) a.text("جاهزة", a.w - 14, a.h - 92, a.w - 28, 28, WidgetArt.BOLD, a.t.act);
            else {
                float used = a.text(many(need <= 0 ? have : left), a.w - 14, a.h - 92, a.w - 28 - 48, 38, WidgetArt.BRAND, a.t.act);
                a.text(need <= 0 ? "نقطة" : unit, a.w - 21 - used, a.h - 87, a.w - 40 - used, 15, WidgetArt.SEMI, a.t.tx);
            }
            a.text(need <= 0 ? "معك الآن" : ready ? "اخترها الآن" : "وتصل هديتك", a.w - 14, a.h - 61, a.w - 28, 15, WidgetArt.SEMI, a.t.tx);
            a.road(14, a.h - 5, a.w - 28, pct, 56, car(a), WidgetArt.END_GIFT, a.t.road, a.t.ac, R.drawable.w_gift);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            a.image(R.drawable.w_gift, a.w - 66, mid - 27, 54);
            a.text(title, a.w - 76, mid - 11, a.w - 92, 17, WidgetArt.BOLD, a.t.tx);
            a.text(need <= 0 ? "حتى " + stamp(at) : "معك " + many(have) + " من " + many(need), a.w - 76, mid + 12, a.w - 92, 14, WidgetArt.MEDIUM, a.t.mu);
        } else {
            a.image(R.drawable.w_gift, 16, 13, 66);
            a.text(title, a.w - 16, 32, a.w - 110, 19, WidgetArt.BOLD, a.t.tx);
            a.text(need <= 0 ? "حتى " + stamp(at) : "معك " + many(have) + " من " + many(need) + " نقطة", a.w - 16, 58, a.w - 110, 14, WidgetArt.MEDIUM, a.t.mu);
            a.road(16, a.h - 7, a.w - 32, pct, 82, car(a), WidgetArt.END_FLAG, a.t.road, a.t.ac, 0);
        }
    }

    /** «15,000» */
    static String many(int n) {
        return String.format(java.util.Locale.US, "%,d", n);
    }

    // ——— عرضي
    private static void offer(WidgetArt a, int shape, String kind, JSONObject feed, RectF all) {
        JSONObject offers = feed == null ? null : feed.optJSONObject("offers");
        String title = offers == null || offers.isNull("title") ? "" : offers.optString("title");
        String big = offers == null || offers.isNull("headline") ? "" : offers.optString("headline");
        if (title.isEmpty()) {
            hint(a, shape, kind, all, WidgetArt.TICKET, "لا عرض الآن", "نخبرك حين يصلك عرض", "عروضي", "go:/offers");
            return;
        }
        PendingIntent open = go(a, kind, "go:/offers", 0);
        a.says = "عرضك: " + title;
        a.brandCard();
        a.hit(all, open, a.says);
        if (shape == WidgetHost.TINY) {
            a.text(big.isEmpty() ? "عرضك" : big, a.w - 14, a.h / 2 - 11, a.w - 28, 18, WidgetArt.BOLD, a.t.oh);
            a.text(title, a.w - 14, a.h / 2 + 14, a.w - 28, 13, WidgetArt.MEDIUM, a.t.oh);
        } else if (shape == WidgetHost.SMALL) {
            a.chip("عرضك", a.w - 13, 27, a.w - 26, 13, a.t.chip, a.t.oh, null);
            if (!big.isEmpty()) a.text(big, a.w - 14, a.h - 104, a.w - 28, 25, WidgetArt.BOLD, a.t.oh);
            a.text(title, a.w - 14, a.h - 76, a.w - 28, big.isEmpty() ? 17 : 14, big.isEmpty() ? WidgetArt.BOLD : WidgetArt.MEDIUM, a.t.oh);
            a.pill(new RectF(14, a.h - 57, a.w - 14, a.h - 13), "شاهده", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            a.pill(new RectF(14, mid - 24, 104, mid + 24), "شاهده", null, a.t.cap, 0xFFFFFFFF, 0, 16);
            a.text(big.isEmpty() ? "عرضك" : big, a.w - 16, mid - 12, a.w - 136, 18, WidgetArt.BOLD, a.t.oh);
            a.text(title, a.w - 16, mid + 12, a.w - 136, 14, WidgetArt.MEDIUM, a.t.oh);
        } else {
            // تذكرةٌ بثقبَيها — تُرى خلفيّةُ الشاشة منهما
            float cut = big.isEmpty() ? 0 : 118;
            if (cut > 0) {
                a.hole(cut, 0, 13);
                a.hole(cut, a.h, 13);
                a.dashes(cut, 20, cut, a.h - 20, 2.5f, WidgetArt.alpha(a.t.oh, 0.5f), 7, 6);
                a.centered(big, cut / 2, a.h / 2, cut - 18, 29, WidgetArt.BOLD, a.t.oh);
            }
            float room = a.w - 18 - cut - 12;
            a.chip("عرضك", a.w - 17, 31, room, 13, a.t.chip, a.t.oh, null);
            a.text(title, a.w - 18, a.h - 86, room, 18, WidgetArt.BOLD, a.t.oh);
            float wide = 146;
            a.pill(new RectF(a.w - 18 - wide, a.h - 62, a.w - 18, a.h - 16), "شاهد العرض", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        }
    }

    // ——— رصيدي
    private static void wallet(WidgetArt a, int shape, String kind, JSONObject feed, RectF all) {
        JSONObject wallet = feed == null ? null : feed.optJSONObject("wallet");
        if (wallet == null) {
            hint(a, shape, kind, all, WidgetArt.TICKET, "رصيدي", "يظهر بعد فتح التطبيق", "افتح", "wallet");
            return;
        }
        String amount = wallet.optString("amount");
        String unit = wallet.optString("unit");
        long at = feed.optLong("at", 0);
        PendingIntent open = go(a, kind, "wallet", 0);
        a.says = "رصيدي " + amount + " " + unit;
        if (shape == WidgetHost.TINY) {
            WidgetHost.tiny(a, amount + " " + unit, false, a.t.tx, "رصيدي، " + stamp(at), open);
            return;
        }
        a.card(a.t.card);
        a.hit(all, open, a.says);
        int ink = WidgetHost.stale(at) ? a.t.mu : a.t.tx;
        if (shape == WidgetHost.SMALL) {
            a.text("رصيدي", a.w - 14, 27, a.w - 28, 15, WidgetArt.SEMI, a.t.mu);
            float used = a.text(amount, a.w - 14, a.h - 66, a.w - 62, 30, WidgetArt.BRAND, ink);
            a.text(unit, a.w - 20 - used, a.h - 62, 44, 15, WidgetArt.SEMI, a.t.mu);
            when(a, at, a.w - 14, a.h - 27, a.w - 28);
        } else {
            float mid = a.h / 2;
            a.text("رصيدي", a.w - 16, mid - 17, 130, 13, WidgetArt.SEMI, a.t.mu);
            float used = a.text(amount, a.w - 16, mid + 9, 170, 25, WidgetArt.BRAND, ink);
            a.text(unit, a.w - 22 - used, mid + 12, 44, 14, WidgetArt.SEMI, a.t.mu);
            when(a, at, 14 + 142, mid, 142);
        }
    }

    // ——— الذكيّة: رحلتُه إن كانت، ثمّ موعدُه القريب، ثمّ ما يناسب الساعة
    private static void smart(WidgetArt a, int shape, String kind, SharedPreferences p, JSONObject feed, RectF all) {
        JSONObject ride = json(p, "rider_ride");
        long at = WidgetHost.at(p, "rider_ride_at");
        long now = System.currentTimeMillis();
        if (ride != null && RiderBubbleLogic.showsFor(ride.optString("phase")) && now - at < 4 * 3_600_000L) {
            ride(a, shape, kind, p, all);
            return;
        }
        JSONObject booking = feed == null ? null : feed.optJSONObject("booking");
        long due = booking == null ? 0 : booking.optLong("at", 0);
        if (due > now && due - now < 12 * 3_600_000L) {
            sched(a, shape, kind, feed, all);
            return;
        }
        JSONObject places = json(p, "rider_places");
        String to = suggest(Calendar.getInstance().get(Calendar.HOUR_OF_DAY), places != null && places.optBoolean("home"), places != null && places.optBoolean("work"));
        if (to == null) {
            ask(a, shape, kind, p, all);
            return;
        }
        boolean work = "work".equals(to);
        String title = work ? "صباح الخير، إلى العمل؟" : "مساء الخير، إلى البيت؟";
        String action = work ? "ride_work" : "ride_home";
        String name = work ? "إلى العمل" : "إلى البيت";
        String icon = work ? WidgetArt.WORK : WidgetArt.HOME;
        a.says = title;
        a.brandCard();
        PendingIntent open = go(a, kind, action, 0);
        a.hit(all, open, title);
        if (shape == WidgetHost.WIDE) {
            a.mark(a.w - 16, 28, 17, a.t.oh, x(a));
            a.text(title, a.w - 16, a.h - 104, a.w - 32, 21, WidgetArt.BOLD, a.t.oh);
            a.text("بلمسة، وتؤكّد الطلب أنت", a.w - 16, a.h - 78, a.w - 32, 14, WidgetArt.MEDIUM, a.t.oh);
            float half = (a.w - 32 - 8) / 2;
            a.pill(new RectF(a.w - 16 - half, a.h - 62, a.w - 16, a.h - 14), name, icon, a.t.cap, 0xFFFFFFFF, a.t.capi, 17);
            RectF other = new RectF(16, a.h - 62, 16 + half, a.h - 14);
            a.pill(other, "مكان آخر", null, a.t.card, a.t.tx, 0, 16);
            a.hit(other, go(a, kind, "where_to", 2), "مكان آخر");
        } else if (shape == WidgetHost.SMALL) {
            a.ring(a.w - 39, 38, 25, a.t.card, icon, 25, 2.2f, a.t.act);
            a.mark(14 + 62, 38, 13, a.t.oh, x(a));
            a.text(work ? "صباح الخير" : "مساء الخير", a.w - 14, a.h - 90, a.w - 28, 15, WidgetArt.MEDIUM, a.t.oh);
            a.pill(new RectF(14, a.h - 66, a.w - 14, a.h - 14), name, null, a.t.cap, 0xFFFFFFFF, 0, 17);
        } else {
            float mid = a.h / 2;
            a.ring(a.w - 36, mid, 24, a.t.card, icon, 24, 2.2f, a.t.act);
            boolean line = shape == WidgetHost.LINE;
            a.text(line ? title : name, a.w - 70, mid, a.w - 84 - (line ? 106 : 0), 17, WidgetArt.BOLD, a.t.oh);
            if (line) a.pill(new RectF(14, mid - 24, 108, mid + 24), "اطلب", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        }
    }

    /** خالصة: صباحاً إلى العمل، ومن العصر إلى البيت — <b>لمن حفظ المكان وحدَه</b>؛ وإلا {@code null}. */
    static String suggest(int hour, boolean home, boolean work) {
        if (hour >= 5 && hour < 12) return work ? "work" : null;
        if (hour >= 14 || hour < 2) return home ? "home" : null;
        return null;
    }

    // ───────────────────────────── المزوّدات

    /** الأصلُ المشترك: يرسم كلَّ ودجةٍ من نوعه، ويستيقظ على {@code LAUNCHER_CHANGED}. */
    public abstract static class Base extends AppWidgetProvider {
        abstract String kind();

        @Override
        public void onUpdate(Context ctx, AppWidgetManager manager, int[] ids) {
            draw(ctx, manager, kind(), ids);
        }

        @Override
        public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager manager, int id, Bundle options) {
            draw(ctx, manager, kind(), new int[] {id});
        }

        @Override
        public void onReceive(Context ctx, Intent intent) {
            super.onReceive(ctx, intent);
            if (LauncherPlugin.CHANGED.equals(intent.getAction())) {
                AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
                onUpdate(ctx, manager, manager.getAppWidgetIds(new ComponentName(ctx, getClass())));
            }
        }
    }

    public static final class Request extends Base { String kind() { return "request"; } }
    public static final class OnTheWay extends Base { String kind() { return "on_the_way"; } }
    public static final class Schedule extends Base { String kind() { return "schedule"; } }
    public static final class Points extends Base { String kind() { return "points"; } }
    public static final class Offers extends Base { String kind() { return "offers"; } }
    public static final class Home extends Base { String kind() { return "home"; } }
    public static final class Work extends Base { String kind() { return "work"; } }
    public static final class Smart extends Base { String kind() { return "smart"; } }
    public static final class Wallet extends Base { String kind() { return "wallet"; } }
    public static final class Quick extends Base { String kind() { return "quick"; } }
    public static final class Favorites extends Base { String kind() { return "favorites"; } }
    public static final class Discount extends Base { String kind() { return "discount"; } }
    public static final class Services extends Base { String kind() { return "services"; } }
    public static final class Current extends Base { String kind() { return "current"; } }
    public static final class Recent extends Base { String kind() { return "recent"; } }
    public static final class Nearest extends Base { String kind() { return "nearest"; } }
}
