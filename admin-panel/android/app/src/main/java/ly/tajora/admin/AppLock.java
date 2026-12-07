package ly.tajora.admin;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

/**
 * <b>قفلُ التطبيق</b> (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً — تطبيقُ المشرف، البند ٣: «فتحٌ بالبصمة أو الوجه، وقفلٌ تلقائيٌّ بعد الخمول»).
 *
 * <p>غطاءٌ فوق الصفحة <b>يُرسم قبل أن تُرى</b> ولا يُرفع إلا بنجاح {@link BiometricPrompt} — بصمةٌ أو وجهٌ أو قفلُ الهاتف نفسُه.
 * ويُسلَّح حين تقول الصفحةُ إن جلسةً مفتوحة ({@code AdminDevice.setSession}) ويُنزع عند الخروج: شاشةُ الدخول لا تُقفل.
 *
 * <p><b>متى يُقفل</b>: عند الإقلاع والجلسةُ مفتوحة، أو عند العودة بعد خمولٍ أطولَ من المهلة (خمسُ دقائقَ افتراضاً، والمستخدمُ يغيّرها
 * من «الأمان»). <b>وهاتفٌ بلا قفلٍ مُعَدٍّ لا يُقفل</b> — لا بابَ يُفتح به فلا يُحبس صاحبُه خارج تطبيقه، والصفحةُ تقول ذلك.
 *
 * <p><b>ولا سرَّ هنا</b>: القفلُ يحجب العرض، والجلسةُ نفسُها على الخادم — وإلغاؤها من «أجهزة الموظّفين» يُخرج الجهازَ ولو كان مفتوحاً.
 */
final class AppLock {

    static final String PREFS = "taxo_admin_lock";
    static final String ENABLED = "enabled";
    static final String MINUTES = "minutes";
    static final String ARMED = "armed";
    static final int DEFAULT_MINUTES = 5;
    private static final int AUTHENTICATORS =
            BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    private final FragmentActivity activity;
    private FrameLayout cover;
    private long pausedAt = 0;
    private boolean prompting = false;
    private boolean coldStart = true;

    AppLock(FragmentActivity activity) {
        this.activity = activity;
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** <b>أيُمكن القفل؟</b> — بصمةٌ أو وجهٌ أو قفلُ شاشةٍ مُعَدّ */
    static boolean available(Context context) {
        return BiometricManager.from(context).canAuthenticate(AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    void onPause() {
        pausedAt = SystemClock.elapsedRealtime();
    }

    void onResume() {
        SharedPreferences p = prefs(activity);
        boolean armed = p.getBoolean(ARMED, false) && p.getBoolean(ENABLED, true) && available(activity);
        if (!armed) {
            coldStart = false;
            hide();
            return;
        }
        long idle = SystemClock.elapsedRealtime() - pausedAt;
        long limit = p.getInt(MINUTES, DEFAULT_MINUTES) * 60_000L;
        if (coldStart || (pausedAt > 0 && idle >= limit) || cover != null) {
            coldStart = false;
            show();
            prompt();
        }
    }

    /** <b>«أقفل الآن»</b> من الصفحة */
    void lockNow() {
        if (!prefs(activity).getBoolean(ARMED, false) || !available(activity)) return;
        show();
        prompt();
    }

    private void show() {
        if (cover != null) return;
        cover = new FrameLayout(activity);
        cover.setBackgroundColor(Color.parseColor("#0E1014"));
        cover.setClickable(true);
        cover.setFocusable(true);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        TextView mark = new TextView(activity);
        mark.setText("TAXO");
        mark.setTextColor(Color.parseColor("#F2EEE6"));
        mark.setTextSize(34);
        mark.setLetterSpacing(0.12f);
        mark.setGravity(Gravity.CENTER);
        TextView line = new TextView(activity);
        line.setText("التطبيقُ مقفل");
        line.setTextColor(Color.parseColor("#A7A9AE"));
        line.setTextSize(16);
        line.setGravity(Gravity.CENTER);
        line.setPadding(0, 24, 0, 48);
        Button open = new Button(activity);
        open.setText("افتح بالبصمة");
        open.setAllCaps(false);
        open.setTextSize(17);
        open.setTextColor(Color.WHITE);
        open.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.parseColor("#F05A28")));
        open.setMinHeight(dp(56));
        open.setPadding(dp(32), 0, dp(32), 0);
        open.setOnClickListener(v -> prompt());
        box.addView(mark);
        box.addView(line);
        box.addView(open, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        cover.addView(box, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        ((ViewGroup) activity.getWindow().getDecorView()).addView(cover, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void hide() {
        if (cover == null) return;
        ((ViewGroup) activity.getWindow().getDecorView()).removeView(cover);
        cover = null;
    }

    private void prompt() {
        if (prompting) return;
        prompting = true;
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("افتح تطبيقَ المشرف")
                .setSubtitle("بالبصمة أو الوجه أو قفل الهاتف")
                .setAllowedAuthenticators(AUTHENTICATORS)
                .build();
        new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                prompting = false;
                pausedAt = 0;
                hide();
            }

            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence message) {
                // **يبقى الغطاء** — وزرُّه يعيد السؤال
                prompting = false;
            }
        }).authenticate(info);
    }

    private int dp(int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }

    boolean locked() {
        return cover != null && cover.getVisibility() == View.VISIBLE;
    }
}
