package ly.tajora.driver;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;

import org.json.JSONObject;

import java.math.BigDecimal;
import java.util.Locale;

/**
 * <b>ودجاتُ الكابتن</b> — من لوحة «سيارتك على الطريق» التي اعتمدها المالك ٢٠٢٦-١٢-٣٠ ({@code design/OWNER-2026-12-30-WIDGETS-ORDER.md}):
 * حالُه، أرباحُ يومه وزرُّ إخفاء المبلغ، رحلتُه وزرُّ الملاحة، موعدُه القادم، ما بقي من اشتراكه؛ وثلاثةٌ من الاقتراحات: أين الطلبُ الآن، هدفُ
 * اليوم، ودفعاتٌ تنتظر تأكيدَه.
 *
 * <p><b>ترسم ولا تحسب مالاً</b>: الأرقامُ نصوصٌ كتبتها الواجهةُ من أبواب الخادم ومعها وقتُها ({@code w_at}). <b>والقديمُ يُقال وقتُه</b>، وما لا
 * قيمةَ له يقول ذلك ويدلّ على الخطوة. <b>ولا نسبةَ عمولةٍ ولا ذكرَ لرحلةٍ مجّانيّة</b>. ومن خرج من حسابه لا يبقى له فيها شيء.
 *
 * <p><b>ومن وضع ودجةً قديمةً يراها جديدةً وحدَها</b>: المزوّداتُ القديمةُ بأسمائها باقيةٌ وترسم النوعَ الجديدَ المقابل.
 */
public final class TaxoWidgets {
    private TaxoWidgets() {}

    /** ما في منتقي الودجات بترتيبه. */
    static final String[] KINDS = {"status", "earnings", "ride", "booking", "subscription", "busy", "goal", "unconfirmed"};

    static Class<?> provider(String kind) {
        switch (kind) {
            case "status": return Status.class;
            case "earnings": return Earnings.class;
            case "ride": return Ride.class;
            case "booking": return Booking.class;
            case "subscription": return Subscription.class;
            case "busy": return Busy.class;
            case "goal": return Goal.class;
            case "unconfirmed": return Unconfirmed.class;
            default: return Status.class;
        }
    }

    /** خالصة: <b>أيُعرض النوعُ في المنتقي؟</b> — ما لا بابَ لبياناته في بلده لا يُعرض: لا ودجةَ لا تعمل. */
    static boolean listed(String kind, boolean plus, boolean booking, boolean busyArea, boolean unconfirmed) {
        if (!plus) return false;
        switch (kind) {
            case "booking": return booking;
            case "busy": return busyArea;
            case "unconfirmed": return unconfirmed;
            default: return true;
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(LauncherPlugin.PREFS, Context.MODE_PRIVATE);
    }

    /** أعلى الشاشة ودجةٌ من ودجاتنا؟ — وإلا فلا قراءةَ من الخادم أصلاً. */
    static boolean placed(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        for (String kind : KINDS) if (ids(manager, new ComponentName(ctx, provider(kind))).length > 0) return true;
        return ids(manager, new ComponentName(ctx, DriverWidget.class)).length > 0 || ids(manager, new ComponentName(ctx, EarningsWidget.class)).length > 0;
    }

    /** ما يظهر في المنتقي — <b>وما له ودجةٌ قائمةٌ يبقى</b> — ثم رسمُ كلِّ ما على الشاشة. */
    public static void sync(Context ctx) {
        SharedPreferences p = prefs(ctx);
        PackageManager pm = ctx.getPackageManager();
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        for (String kind : KINDS) {
            ComponentName name = new ComponentName(ctx, provider(kind));
            int[] ids = ids(manager, name);
            boolean want = listed(kind, p.getBoolean("driver_widgets_plus", false), p.getBoolean("w_has_bookings", false), p.getBoolean("bubble_busy_area", false),
                    p.getBoolean("w_has_unconfirmed", false)) || ids.length > 0;
            int state = want ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
            if (pm.getComponentEnabledSetting(name) != state) pm.setComponentEnabledSetting(name, state, PackageManager.DONT_KILL_APP);
            draw(ctx, manager, kind, ids);
        }
        // **القديمتان**: تبقيان ما دامت لهما نسخةٌ موضوعة، وتُخفَيان من المنتقي وإلا
        legacy(ctx, pm, manager, DriverWidget.class, "status");
        legacy(ctx, pm, manager, EarningsWidget.class, "earnings");
    }

    private static int[] ids(AppWidgetManager manager, ComponentName name) {
        try {
            return manager.getAppWidgetIds(name);
        } catch (RuntimeException off) {
            // المزوّدُ مطفأ — لا ودجاتٍ له
            return new int[0];
        }
    }

    private static void legacy(Context ctx, PackageManager pm, AppWidgetManager manager, Class<?> cls, String kind) {
        ComponentName name = new ComponentName(ctx, cls);
        int[] ids = ids(manager, name);
        int state = ids.length > 0 ? PackageManager.COMPONENT_ENABLED_STATE_DEFAULT : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        if (pm.getComponentEnabledSetting(name) != state) pm.setComponentEnabledSetting(name, state, PackageManager.DONT_KILL_APP);
        draw(ctx, manager, kind, ids);
    }

    static void draw(Context ctx, AppWidgetManager manager, String kind, int[] ids) {
        for (int id : ids) {
            try {
                manager.updateAppWidget(id, WidgetHost.views(ctx, manager.getAppWidgetOptions(id), false, 173, (a, shape) -> paint(a, shape, kind)));
            } catch (RuntimeException refused) {
                // المشغِّلُ رفض مقاساً — تبقى على آخر رسمٍ لها ولا يسقط التطبيق
            }
        }
    }

    // ───────────────────────────── الأفعال

    private static PendingIntent open(Context ctx, String action, int code) {
        Intent intent = new Intent(ctx, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null) intent.putExtra(LauncherPlugin.EXTRA, action);
        return PendingIntent.getActivity(ctx, code, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static int code(String kind, int slot) {
        for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(kind)) return 3300 + i * 10 + slot;
        return 3299;
    }

    private static PendingIntent go(WidgetArt a, String kind, String action, int slot) {
        return open(a.c, action, code(kind, slot));
    }

    /** إلى الخرائط مباشرةً — رابطُها يفتح تطبيقَها، وبلا تطبيقٍ يفتحها المتصفّح. */
    private static PendingIntent maps(WidgetArt a, String kind, double lat, double lng) {
        Intent nav = new Intent(Intent.ACTION_VIEW, Uri.parse(String.format(Locale.ROOT, "https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=%.6f,%.6f", lat, lng)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(a.c, code(kind, 3), nav, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static final String HIDE = "ly.tajora.driver.HIDE_AMOUNT";
    static final String HIDDEN = "w_hide_amount";

    private static PendingIntent toggle(WidgetArt a) {
        return PendingIntent.getBroadcast(a.c, 3298, new Intent(a.c, Earnings.class).setAction(HIDE), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // ───────────────────────────── الرسم

    private static final int CAR = R.drawable.w_car;

    static void paint(WidgetArt a, int shape, String kind) {
        SharedPreferences p = prefs(a.c);
        RectF all = new RectF(0, 0, a.w, a.h);
        if (shape == WidgetHost.TINY) {
            tiny(a, p, kind);
            return;
        }
        if (!p.getBoolean("signed_in", false)) {
            signedOut(a, shape, kind, all);
            return;
        }
        if (!p.getBoolean("driver_widgets_plus", false)) {
            hint(a, shape, kind, all, WidgetArt.POWER, "تطبيق TAXO", "افتحه لترى يومك", "افتح", null);
            return;
        }
        switch (kind) {
            case "earnings": earnings(a, shape, p, all); break;
            case "ride": ride(a, shape, p, all); break;
            case "booking": booking(a, shape, p, all); break;
            case "subscription": subscription(a, shape, p, all); break;
            case "busy": busy(a, shape, p, all); break;
            case "goal": goal(a, shape, p, all); break;
            case "unconfirmed": unconfirmed(a, shape, p, all); break;
            default: status(a, shape, p, all); break;
        }
    }

    /** خانتان بارتفاع خانة: الأهمُّ وحدَه — وما لا قيمةَ له يقول ماذا يفعل. */
    private static void tiny(WidgetArt a, SharedPreferences p, String kind) {
        if (!p.getBoolean("signed_in", false) || !p.getBoolean("driver_widgets_plus", false)) {
            WidgetHost.tiny(a, "TAXO", true, a.t.act, p.getBoolean("signed_in", false) ? "افتح التطبيق" : "ادخل إلى حسابك", go(a, kind, null, 9));
            return;
        }
        boolean online = p.getBoolean("online", false);
        String big = online ? LinkState.live(true, LinkState.down(p)) ? "متصل" : "انقطع الاتصال" : "غير متصل";
        String label = online ? "افتح" : "اضغط لتبدأ";
        String action = online ? null : "go_online";
        boolean brand = false;
        long now = System.currentTimeMillis();
        if ("earnings".equals(kind)) {
            String earned = today(p);
            big = earned == null ? "أرباح اليوم" : p.getBoolean(HIDDEN, false) ? "••••" : OfferData.plain(earned) + " " + p.getString("currency_label", "");
            label = earned == null ? "افتح التطبيق" : WidgetHost.stale(WidgetHost.at(p, "today_at")) ? "حتى " + WidgetHost.clock(WidgetHost.at(p, "today_at")) : rides(p) + " اليوم";
            action = "earnings";
        } else if ("ride".equals(kind)) {
            JSONObject ride = DriverBubbleMenu.ride(p);
            big = ride == null ? "لا رحلة الآن" : "accepted".equals(ride.optString("status")) ? "إلى الراكب" : "arrived".equals(ride.optString("status")) ? "وصلت" : "إلى الوجهة";
            label = ride == null ? online ? "تستقبل الطلبات" : "اضغط لتبدأ" : ride.optString("place", "");
            action = ride == null && !online ? "go_online" : null;
        } else if ("booking".equals(kind)) {
            long at = WidgetHost.at(p, "w_booking_at");
            boolean none = at < now - 30 * 60_000L;
            big = none ? "لا موعد لك" : WidgetHost.clock(at);
            label = none ? "شاهد الحجوزات" : "موعدك " + WidgetHost.day(at, now);
            action = "bookings";
        } else if ("subscription".equals(kind)) {
            String days = p.getString("sub_days", null);
            big = p.getBoolean("sub_forever", false) ? "دائم" : days == null ? "اشتراكي" : "0".equals(days) ? "انتهى" : DriverBubbleMenu.daysText(days);
            label = days == null ? "افتح التطبيق" : "0".equals(days) ? "جدّد اشتراكك" : "باقٍ من اشتراكك";
            if (p.getBoolean("sub_forever", false)) label = "اشتراكك";
            action = "subscribe";
        } else if ("busy".equals(kind)) {
            JSONObject area = DriverBubbleMenu.busy(p);
            big = area == null ? "أين الطلب؟" : area.isNull("name") || area.optString("name").isEmpty() ? "منطقة قريبة" : place(area);
            label = area == null ? online ? "لا منطقة مزدحمة" : "اضغط لتبدأ" : "الطلب الآن";
        } else if ("goal".equals(kind)) {
            String goal = p.getString("bubble_goal", null);
            String earned = today(p);
            boolean set = goal != null && !goal.isEmpty();
            brand = set && earned != null;
            big = !set ? "هدف اليوم" : earned == null ? "هدف اليوم" : Math.round(BubbleLogic.goalFraction(earned, goal) * 100) + "%";
            label = !set ? "ضع هدفك" : earned == null ? "افتح التطبيق" : "من هدف اليوم";
            action = set ? "earnings" : "goal";
        } else if ("unconfirmed".equals(kind)) {
            String n = p.getString("w_wait_count", "0");
            brand = !"0".equals(n);
            big = brand ? n : "لا دفعات";
            label = "تنتظر تأكيدك";
            action = brand ? "unconfirmed" : null;
        }
        WidgetHost.tiny(a, big, brand, a.t.tx, label, go(a, kind, action, 8));
    }

    /** بعد الخروج: لا بيانات — ودعوةٌ إلى الدخول. */
    private static void signedOut(WidgetArt a, int shape, String kind, RectF all) {
        a.says = "TAXO. ادخل إلى حسابك";
        a.brandCard();
        int mark = a.t.dark ? a.t.ac : 0xFFFFFFFF;
        PendingIntent open = go(a, kind, null, 9);
        if (shape == WidgetHost.LINE) {
            a.mark(a.w - 16, a.h / 2, 17, a.t.oh, mark);
            a.text("ادخل إلى حسابك", a.w - 92, a.h / 2, a.w - 210, 17, WidgetArt.BOLD, a.t.oh);
            a.pill(new RectF(14, a.h / 2 - 24, 108, a.h / 2 + 24), "دخول", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        } else {
            a.mark(a.w - 14, 24, 16, a.t.oh, mark);
            a.text("ادخل إلى حسابك", a.w - 14, a.h - 89, a.w - 28, 17, WidgetArt.BOLD, a.t.oh);
            a.text("لترى أرباحك ورحلاتك", a.w - 14, a.h - 67, a.w - 28, 13, WidgetArt.MEDIUM, a.t.oh);
            a.pill(new RectF(14, a.h - 53, shape == WidgetHost.SMALL ? a.w - 14 : 150, a.h - 11), "دخول", null, a.t.cap, 0xFFFFFFFF, 0, 16);
        }
        a.hit(all, open, "ادخل إلى حسابك");
    }

    /** لا شيءَ بعد: يقول ذلك ويدلّ على الخطوة. */
    private static void hint(WidgetArt a, int shape, String kind, RectF all, String icon, String title, String sub, String button, String action) {
        a.says = title + ". " + sub;
        a.card(a.t.card);
        PendingIntent go = go(a, kind, action, 1);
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

    /** «حتى 2:14 مساءً» — وبعد عشرين دقيقةً تصير شارةً ظاهرةً برمز الشبكة. */
    private static void when(WidgetArt a, long at, float right, float midY, float max) {
        if (at <= 0) return;
        if (WidgetHost.stale(at)) a.chip("آخر تحديث " + WidgetHost.clock(at), right, midY, max, 12, a.t.warnbg, a.t.warn, null);
        else a.text("حتى " + WidgetHost.clock(at), right, midY, max, 13, WidgetArt.MEDIUM, a.t.mu);
    }

    // ——— حالي
    private static void status(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        boolean online = p.getBoolean("online", false);
        boolean live = LinkState.live(online, LinkState.down(p)) && p.getBoolean(StatusBubble.CONFIRMED, true);
        String word = !online ? "غير متصل" : live ? "متصل" : "انقطع الاتصال";
        String line = !online ? "لا تصلك طلبات الآن" : live ? "تستقبل الطلبات الآن" : "افتح التطبيق ليعود";
        int dot = live ? 0xFF2BD07F : 0xFFA9B0BB;
        a.says = "حالي: " + word;
        a.inkCard();
        PendingIntent go = go(a, "status", online ? null : "go_online", 1);
        String act = online ? "افتح" : "ابدأ العمل";
        if (shape == WidgetHost.SMALL) {
            a.chip(word, a.w - 13, 26, a.w - 26, 13, 0x24FFFFFF, 0xFFFFFFFF, dot);
            float cy = 39 + (a.h - 39 - 40) / 2;
            float r = Math.min(33, (a.h - 86) / 2);
            a.ring(a.w / 2, cy, r, live ? a.t.dot : a.t.ac, WidgetArt.POWER, r * 0.97f, 2.8f, live && !a.t.dark ? 0xFFFFFFFF : WidgetArt.INK);
            a.centered(online ? live ? "تستقبل الطلبات" : "انقطع الاتصال" : "ابدأ العمل", a.w / 2, a.h - 23, a.w - 24, 18, WidgetArt.BOLD, 0xFFFFFFFF);
        } else {
            float mid = a.h / 2;
            a.circle(a.w - 24, mid, 6, dot);
            float wide = online ? 108 : 154;
            a.pill(new RectF(14, mid - 25, 14 + wide, mid + 25), act, WidgetArt.POWER, a.t.ac, a.t.on, a.t.on, 17);
            a.text(word, a.w - 42, mid - 12, a.w - 66 - wide, 18, WidgetArt.BOLD, 0xFFFFFFFF);
            a.text(line, a.w - 42, mid + 12, a.w - 66 - wide, 14, WidgetArt.MEDIUM, 0xFFC9CED6);
        }
        a.hit(all, go, "حالي: " + word + ". " + act);
    }

    /** صافي اليوم كما وصل — و{@code null} لما لم يصل أو كان ليومٍ مضى. */
    private static String today(SharedPreferences p) {
        return WidgetFeed.today(WidgetHost.at(p, "today_at"), System.currentTimeMillis()) ? p.getString("today_earned", null) : null;
    }

    // ——— أرباحُ اليوم
    static String rides(SharedPreferences p) {
        int n;
        try {
            n = Integer.parseInt(p.getString("today_rides", "0"));
        } catch (NumberFormatException e) {
            n = 0;
        }
        return n == 0 ? "لا رحلات بعد" : WidgetHost.count(n, "رحلة واحدة", "رحلتان", "رحلات", "رحلة");
    }

    private static void earnings(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        String earned = today(p);
        if (earned == null) {
            hint(a, shape, "earnings", all, WidgetArt.EYE, "أرباح اليوم", "تظهر بعد فتح التطبيق", "افتح", "earnings");
            return;
        }
        boolean hidden = p.getBoolean(HIDDEN, false);
        String unit = p.getString("currency_label", "");
        String amount = hidden ? "••••" : OfferData.plain(earned);
        long at = WidgetHost.at(p, "today_at");
        a.says = hidden ? "أرباح اليوم مخفية" : "أرباح اليوم " + amount + " " + unit + "، " + rides(p);
        a.card(a.t.card);
        a.hit(all, go(a, "earnings", "earnings", 1), a.says);
        boolean old = WidgetHost.stale(at);
        int number = old ? a.t.mu : a.t.tx;
        float eye = shape == WidgetHost.LINE ? a.h / 2 : 33;
        a.ring(36, eye, 22, a.t.sunk, hidden ? WidgetArt.EYE_OFF : WidgetArt.EYE, 21, 2.1f, a.t.tx);
        if (shape == WidgetHost.SMALL) {
            a.text("أرباح اليوم", a.w - 14, 33, a.w - 80, 15, WidgetArt.SEMI, a.t.mu);
            float used = a.text(amount, a.w - 14, a.h - 72, a.w - 28 - (hidden ? 0 : 34), 30, WidgetArt.BRAND, number);
            if (!hidden) a.text(unit, a.w - 20 - used, a.h - 68, 44, 15, WidgetArt.SEMI, a.t.mu);
            a.text(rides(p), a.w - 14, a.h - 44, a.w - 28, 16, WidgetArt.BOLD, old ? a.t.mu : a.t.act);
            when(a, at, a.w - 14, a.h - 22, a.w - 28);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            a.text("أرباح اليوم", a.w - 16, mid - 17, 130, 13, WidgetArt.SEMI, a.t.mu);
            float used = a.text(amount, a.w - 16, mid + 9, 128, 25, WidgetArt.BRAND, number);
            if (!hidden) a.text(unit, a.w - 22 - used, mid + 12, 44, 14, WidgetArt.SEMI, a.t.mu);
            float from = a.w - 194;
            a.text(rides(p), from, mid - 9, from - 66, 15, WidgetArt.BOLD, a.t.act);
            a.text((old ? "آخر تحديث " : "حتى ") + WidgetHost.clock(at), from, mid + 13, from - 66, 12.5f, WidgetArt.MEDIUM, old ? a.t.warn : a.t.mu);
        } else {
            a.text("أرباح اليوم", a.w - 16, 27, 160, 15, WidgetArt.SEMI, a.t.mu);
            float used = a.text(amount, a.w - 16, 56, a.w - 190, 34, WidgetArt.BRAND, number);
            if (!hidden) a.text(unit, a.w - 23 - used, 61, 50, 17, WidgetArt.SEMI, a.t.mu);
            a.image(R.drawable.w_earn, 70, 13, 58);
            when(a, at, a.w - 16, 84, a.w - 150);
            String minutes = p.getString("today_minutes", null);
            String goal = p.getString("bubble_goal", null);
            boolean aim = goal != null && !goal.isEmpty();
            float y = a.h - 14 - 54;
            // الثالثةُ هدفُه إن وضعه — ولا «معدّلَ» يُحسب على الهاتف
            float cell = aim ? (a.w - 32 - 16) / 3 : (a.w - 32 - 8) / 2;
            box(a, a.w - 16 - cell, y, cell, p.getString("today_rides", "0"), "رحلات");
            box(a, a.w - 24 - 2 * cell, y, cell, minutes == null ? "—" : hours(minutes), "ساعات العمل");
            if (aim) box(a, 16, y, cell, hidden ? "••" : OfferData.plain(goal), "هدف اليوم");
        }
        a.hit(new RectF(8, eye - 28, 66, eye + 28), toggle(a), hidden ? "إظهار المبلغ" : "إخفاء المبلغ");
    }

    private static void box(WidgetArt a, float x, float y, float w, String number, String label) {
        a.round(x, y, w, 54, 18, a.t.sunk);
        a.text(number, x + w - 12, y + 18, w - 24, 18, WidgetArt.BRAND, a.t.tx);
        a.text(label, x + w - 12, y + 39, w - 20, 13, WidgetArt.MEDIUM, a.t.mu);
    }

    /** خالصة: «4:30» من الدقائق. */
    static String hours(String minutes) {
        try {
            int m = Integer.parseInt(minutes);
            return String.format(Locale.US, "%d:%02d", m / 60, m % 60);
        } catch (NumberFormatException e) {
            return "—";
        }
    }

    // ——— رحلتي الآن
    private static void ride(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        JSONObject ride = DriverBubbleMenu.ride(p);
        if (ride == null) {
            boolean online = p.getBoolean("online", false);
            hint(a, shape, "ride", all, WidgetArt.NAV, "لا رحلة الآن", online ? "تستقبل الطلبات" : "ابدأ العمل لتصلك", online ? "افتح" : "ابدأ", online ? null : "go_online");
            return;
        }
        String status = ride.optString("status", "");
        boolean going = "accepted".equals(status);
        String head = going ? "إلى الراكب" : "arrived".equals(status) ? "وصلت. الراكب قادم" : "إلى الوجهة";
        String place = ride.optString("place", "");
        int minutes = ride.optInt("minutes", -1);
        String far = minutes < 0 ? "" : minutes == 0 ? "أقل من دقيقة" : WidgetHost.count(minutes, "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة");
        String km = ride.optString("km", "");
        if (!km.isEmpty() && !far.isEmpty()) far += " · " + km + " كم";
        float pct = going ? 0.42f : "arrived".equals(status) ? 1f : 0.7f;
        a.says = "رحلتي الآن: " + head + " " + place + " " + far;
        a.card(a.t.card);
        a.hit(all, go(a, "ride", null, 1), a.says);
        boolean nav = ride.has("nav_lat") && !"arrived".equals(status);
        PendingIntent maps = nav ? maps(a, "ride", ride.optDouble("nav_lat"), ride.optDouble("nav_lng")) : go(a, "ride", null, 2);
        String act = nav ? "الملاحة" : "افتح";
        RectF at;
        if (shape == WidgetHost.SMALL) {
            a.text(head, a.w - 14, 25, a.w - 28, 15, WidgetArt.BOLD, a.t.tx);
            a.text(place, a.w - 14, 48, a.w - 28, 14, WidgetArt.MEDIUM, a.t.mu);
            a.text(far, a.w - 14, 72, a.w - 28, 15, WidgetArt.BOLD, a.t.act);
            at = new RectF(13, a.h - 65, a.w - 13, a.h - 13);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            at = new RectF(14, mid - 26, 14 + 126, mid + 26);
            a.text(far.isEmpty() ? head : head + " · " + (minutes < 0 ? "" : far.split(" · ")[0]), a.w - 16, mid - 11, a.w - 172, 17, WidgetArt.BOLD, a.t.tx);
            a.text(place, a.w - 16, mid + 12, a.w - 172, 14, WidgetArt.MEDIUM, a.t.mu);
        } else {
            a.text(head, a.w - 16, 26, a.w - 32, 14, WidgetArt.SEMI, a.t.mu);
            a.text(place.isEmpty() ? "افتح التطبيق للعنوان" : place, a.w - 16, 50, a.w - 32, 18, WidgetArt.BOLD, a.t.tx);
            a.text(far, a.w - 16, 74, a.w - 32, 15, WidgetArt.BOLD, a.t.act);
            float road = (a.w - 44) * 0.5f;
            a.road(a.w - 16 - road, a.h - 14, road, pct, 70, CAR, WidgetArt.END_PIN, a.t.road, a.t.ac, 0);
            at = new RectF(16, a.h - 70, a.w - 28 - road, a.h - 14);
        }
        a.pill(at, act, nav ? WidgetArt.NAV : null, a.t.ac, a.t.on, a.t.on, 18);
        a.hit(at, maps, act);
    }

    // ——— موعدي القادم
    private static void booking(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        long at = WidgetHost.at(p, "w_booking_at");
        long now = System.currentTimeMillis();
        String place = p.getString("w_booking_place", "");
        if (at < now - 30 * 60_000L) {
            hint(a, shape, "booking", all, WidgetArt.CAL, "لا موعد لك", "الحجوزات القريبة في التطبيق", "شاهدها", "bookings");
            return;
        }
        String day = WidgetHost.day(at, now);
        a.says = "موعدي القادم " + day + " " + WidgetHost.clock(at) + " " + place;
        a.card(a.t.card);
        if (shape == WidgetHost.SMALL) {
            a.image(R.drawable.w_sched, a.w - 60, 12, 46);
            a.text(day, a.w - 68, 26, a.w - 82, 14, WidgetArt.BOLD, a.t.act);
            a.text("موعدك", a.w - 68, 45, a.w - 82, 13, WidgetArt.MEDIUM, a.t.mu);
            a.text(WidgetHost.hour(at), a.w - 14, a.h - 73, a.w - 28, 34, WidgetArt.BRAND, a.t.tx);
            a.text(WidgetHost.half(at), a.w - 14, a.h - 45, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
            a.icon(WidgetArt.PIN, a.w - 23, a.h - 22, 17, 2.4f, a.t.ac);
            a.text(place, a.w - 37, a.h - 22, a.w - 50, 14, WidgetArt.SEMI, a.t.tx);
        } else {
            float mid = a.h / 2;
            a.image(R.drawable.w_sched, a.w - 64, mid - 25, 50);
            String left = WidgetHost.until(at - now);
            float chip = a.chip(left, 14 + a.width(left, 13, WidgetArt.SEMI) + 21, mid, 130, 13, a.t.sunk, a.t.tx, null);
            float room = a.w - 75 - 24 - chip;
            a.text(day + " " + WidgetHost.clock(at), a.w - 75, mid - 11, room, 17, WidgetArt.BOLD, a.t.tx);
            a.text(place.isEmpty() ? "" : "من " + place, a.w - 75, mid + 12, room, 14, WidgetArt.MEDIUM, a.t.mu);
        }
        a.hit(all, go(a, "booking", "bookings", 1), a.says);
    }

    // ——— اشتراكي
    private static void subscription(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        if (p.getBoolean("sub_forever", false)) {
            hint(a, shape, "subscription", all, WidgetArt.CHECK, "اشتراكك دائم", "سفير TAXO", "افتح", "subscribe");
            return;
        }
        int days;
        try {
            days = Integer.parseInt(p.getString("sub_days", ""));
        } catch (NumberFormatException e) {
            hint(a, shape, "subscription", all, WidgetArt.CAL, "اشتراكي", "يظهر بعد فتح التطبيق", "افتح", "subscribe");
            return;
        }
        if (days <= 0) {
            hint(a, shape, "subscription", all, WidgetArt.CAL, "انتهى اشتراكك", "جدّده لتصلك الطلبات", "جدّد", "subscribe");
            return;
        }
        String unit = days == 1 ? "يوم" : days == 2 ? "يومان" : days % 100 >= 3 && days % 100 <= 10 ? "أيام" : "يوماً";
        String until = p.getString("sub_until", "");
        String left = days == 1 ? "باقٍ" : "باقية";
        String line = (days == 1 ? "بقي يوم واحد" : days == 2 ? "بقي يومان" : "بقي " + days + " " + unit) + " من اشتراكك";
        float pct = 1f - BubbleLogic.subscriptionFraction(days);
        a.says = line;
        a.card(a.t.card);
        if (shape == WidgetHost.SMALL) {
            a.text("اشتراكي", a.w - 14, 25, a.w - 28, 15, WidgetArt.SEMI, a.t.mu);
            float used = a.text(String.valueOf(days), a.w - 14, a.h - 93, 100, 40, WidgetArt.BRAND, days <= 3 ? a.t.act : a.t.tx);
            a.text(unit, a.w - 21 - used, a.h - 88, a.w - 40 - used, 16, WidgetArt.SEMI, a.t.tx);
            a.text(until.isEmpty() ? left : left + "، حتى " + until, a.w - 14, a.h - 62, a.w - 28, 14, WidgetArt.MEDIUM, a.t.mu);
            a.road(14, a.h - 5, a.w - 28, pct, 58, CAR, WidgetArt.END_FLAG, a.t.road, a.t.ac, 0);
        } else {
            float mid = a.h / 2;
            a.text(line, a.w - 16, until.isEmpty() ? mid : mid - 11, a.w - 160, 17, WidgetArt.BOLD, a.t.tx);
            if (!until.isEmpty()) a.text("حتى " + until, a.w - 16, mid + 12, a.w - 160, 14, WidgetArt.MEDIUM, a.t.mu);
            a.road(16, mid + 20, 112, pct, 50, CAR, WidgetArt.NONE, a.t.road, a.t.ac, 0);
        }
        a.hit(all, go(a, "subscription", "subscribe", 1), line);
    }

    /** أوّلُ مقطعٍ من اسم المنطقة — «طرابلس» لا «طرابلس، شعبية طرابلس، ليبيا». */
    private static String place(JSONObject area) {
        return area.isNull("name") ? "" : area.optString("name", "").split("[،,]")[0].trim();
    }

    // ——— أين الطلبُ الآن
    private static void busy(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        JSONObject area = DriverBubbleMenu.busy(p);
        if (area == null) {
            boolean online = p.getBoolean("online", false);
            hint(a, shape, "busy", all, WidgetArt.FLAME, "أين الطلب الآن؟", online ? "لا منطقة مزدحمة قريبة" : "ابدأ العمل لترى", online ? "افتح" : "ابدأ", online ? null : "go_online");
            return;
        }
        String name = place(area);
        String title = "الطلب الآن في " + (name.isEmpty() || "null".equals(name) ? "منطقة قريبة" : name);
        long at = WidgetHost.at(p, "busy_at");
        String sub = String.format(Locale.US, "على بعد %.0f كم", Math.max(1, area.optDouble("distance_km", 0))) + (at > 0 ? " · حتى " + WidgetHost.hour(at) : "");
        a.says = title + " " + sub;
        a.card(a.t.card);
        a.hit(all, go(a, "busy", null, 1), a.says);
        RectF pill;
        if (shape == WidgetHost.SMALL) {
            a.ring(a.w - 39, 38, 25, a.t.warnbg, WidgetArt.FLAME, 27, 2.2f, a.t.act);
            a.text(title, a.w - 14, a.h - 89, a.w - 28, 16, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 14, a.h - 68, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
            pill = new RectF(14, a.h - 53, a.w - 14, a.h - 11);
        } else {
            float mid = a.h / 2;
            a.ring(a.w - 39, mid, 25, a.t.warnbg, WidgetArt.FLAME, 27, 2.2f, a.t.act);
            pill = new RectF(14, mid - 24, 104, mid + 24);
            a.text(title, a.w - 74, mid - 11, a.w - 190, 17, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 74, mid + 12, a.w - 190, 14, WidgetArt.MEDIUM, a.t.mu);
        }
        a.pill(pill, "اذهب", WidgetArt.NAV, a.t.ac, a.t.on, a.t.on, 16);
        a.hit(pill, maps(a, "busy", area.optDouble("lat"), area.optDouble("lng")), "اذهب إليها");
    }

    // ——— هدفُ اليوم
    private static void goal(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        String goal = p.getString("bubble_goal", null);
        String earned = today(p);
        String unit = p.getString("currency_label", "");
        if (goal == null || goal.isEmpty()) {
            hint(a, shape, "goal", all, WidgetArt.FLAG, "هدف اليوم", "ضع هدفك من الإعدادات", "ضعه", "goal");
            return;
        }
        if (earned == null) {
            hint(a, shape, "goal", all, WidgetArt.FLAG, "هدف اليوم", "يظهر بعد فتح التطبيق", "افتح", "earnings");
            return;
        }
        String now = earned;
        boolean done = BubbleLogic.goalReached(now, goal);
        boolean hidden = p.getBoolean(HIDDEN, false);
        String title = done ? "بلغت هدف اليوم" : hidden ? "تقترب من هدفك" : "بقي " + left(now, goal) + " " + unit + " على هدفك";
        String sub = hidden ? "المبلغ مخفي" : OfferData.plain(now) + " من " + OfferData.plain(goal) + " " + unit + " اليوم";
        float pct = BubbleLogic.goalFraction(now, goal);
        a.says = title;
        a.card(a.t.card);
        if (shape == WidgetHost.SMALL) {
            a.text("هدف اليوم", a.w - 14, 25, a.w - 28, 15, WidgetArt.SEMI, a.t.mu);
            a.text(done ? "أحسنت" : Math.round(pct * 100) + "%", a.w - 14, a.h - 93, a.w - 28, 34, done ? WidgetArt.BOLD : WidgetArt.BRAND, a.t.act);
            a.text(sub, a.w - 14, a.h - 64, a.w - 28, 14, WidgetArt.MEDIUM, a.t.tx);
            a.road(14, a.h - 5, a.w - 28, pct, 58, CAR, WidgetArt.END_FLAG, a.t.road, a.t.ac, 0);
        } else if (shape == WidgetHost.LINE) {
            float mid = a.h / 2;
            a.text(title, a.w - 16, mid - 11, a.w - 160, 17, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 16, mid + 12, a.w - 160, 14, WidgetArt.MEDIUM, a.t.mu);
            a.road(16, mid + 20, 112, pct, 50, CAR, WidgetArt.NONE, a.t.road, a.t.ac, 0);
        } else {
            a.text(title, a.w - 16, 32, a.w - 32, 19, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 16, 58, a.w - 32, 14, WidgetArt.MEDIUM, a.t.mu);
            a.road(16, a.h - 10, a.w - 32, pct, 82, CAR, WidgetArt.END_FLAG, a.t.road, a.t.ac, 0);
        }
        a.hit(all, go(a, "goal", "earnings", 1), title);
    }

    /** خالصة: ما بقي على الهدف — <b>عرضٌ</b> لفرق رقمين معروضين لا مبلغٌ يُرسل. */
    static String left(String earned, String goal) {
        try {
            BigDecimal rest = new BigDecimal(goal.trim()).subtract(new BigDecimal(earned.trim()));
            return OfferData.plain(rest.max(BigDecimal.ZERO).setScale(Math.max(2, Math.min(3, rest.scale())), java.math.RoundingMode.HALF_UP).toPlainString().replaceAll("(\\.\\d{2})$", "$10"));
        } catch (NumberFormatException e) {
            return "—";
        }
    }

    // ——— ينتظر تأكيدك
    private static void unconfirmed(WidgetArt a, int shape, SharedPreferences p, RectF all) {
        int n;
        try {
            n = Integer.parseInt(p.getString("w_wait_count", "0"));
        } catch (NumberFormatException e) {
            n = 0;
        }
        if (n == 0) {
            hint(a, shape, "unconfirmed", all, WidgetArt.CHECK, "لا دفعات تنتظرك", "كل ما وصلك مؤكَّد", "افتح", null);
            return;
        }
        String title = n == 1 ? "دفعة بانتظار تأكيدك" : n == 2 ? "دفعتان بانتظار تأكيدك" : (n <= 10 ? "دفعات" : "دفعة") + " بانتظار تأكيدك";
        String total = p.getString("w_wait_total", "");
        String sub = total.isEmpty() ? "أكّد ما وصلك" : p.getBoolean(HIDDEN, false) ? "المبلغ مخفي" : OfferData.plain(total) + " " + p.getString("currency_label", "");
        a.says = n + " " + title;
        a.card(a.t.card);
        PendingIntent go = go(a, "unconfirmed", "unconfirmed", 1);
        if (shape == WidgetHost.SMALL) {
            a.circle(a.w - 39, 38, 25, a.t.warnbg);
            a.centered(String.valueOf(n), a.w - 39, 38, 40, 22, WidgetArt.BRAND, a.t.warn);
            a.text(title, a.w - 14, a.h - 89, a.w - 28, 16, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 14, a.h - 68, a.w - 28, 13, WidgetArt.MEDIUM, a.t.mu);
            a.pill(new RectF(14, a.h - 53, a.w - 14, a.h - 11), "أكّد", null, a.t.btn, 0xFFFFFFFF, 0, 16);
        } else {
            float mid = a.h / 2;
            a.circle(a.w - 39, mid, 25, a.t.warnbg);
            a.centered(String.valueOf(n), a.w - 39, mid, 40, 22, WidgetArt.BRAND, a.t.warn);
            a.pill(new RectF(14, mid - 24, 90, mid + 24), "أكّد", null, a.t.btn, 0xFFFFFFFF, 0, 16);
            a.text(title, a.w - 74, mid - 11, a.w - 176, 17, WidgetArt.BOLD, a.t.tx);
            a.text(sub, a.w - 74, mid + 12, a.w - 176, 14, WidgetArt.MEDIUM, a.t.mu);
        }
        a.hit(all, go, a.says);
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
            if (AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) {
                // نداءُ النظام كلَّ نصف ساعة، وأوّلَ وضعها، وبعد إقلاع الهاتف
                PendingResult hold = goAsync();
                WidgetFeed.refresh(ctx, () -> {
                    if (hold != null) hold.finish();
                });
            }
            if (HIDE.equals(intent.getAction())) {
                SharedPreferences p = prefs(ctx);
                p.edit().putBoolean(HIDDEN, !p.getBoolean(HIDDEN, false)).commit();
                sync(ctx);
            } else if (LauncherPlugin.CHANGED.equals(intent.getAction())) {
                AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
                onUpdate(ctx, manager, manager.getAppWidgetIds(new ComponentName(ctx, getClass())));
            }
        }
    }

    public static final class Status extends Base { String kind() { return "status"; } }
    public static final class Earnings extends Base { String kind() { return "earnings"; } }
    public static final class Ride extends Base { String kind() { return "ride"; } }
    public static final class Booking extends Base { String kind() { return "booking"; } }
    public static final class Subscription extends Base { String kind() { return "subscription"; } }
    public static final class Busy extends Base { String kind() { return "busy"; } }
    public static final class Goal extends Base { String kind() { return "goal"; } }
    public static final class Unconfirmed extends Base { String kind() { return "unconfirmed"; } }
}
