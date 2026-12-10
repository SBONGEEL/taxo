package ly.tajora.driver;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.core.content.ContextCompat;

/**
 * <b>افتتاحُ الافتتاحيّة قبل أن تصل الصفحة</b> (قرارُ المالك ٢٠٢٦-١٢-١٠، البند ٢: «املأ ما بقي من الانتظار بافتتاحٍ هادئٍ للافتتاحيّة نفسِها
 * لا بشاشةٍ فارغة»).
 *
 * <p>الشاشاتُ تُحمَّل من النطاق ({@code server.url})، فبين ضغطة الأيقونة وأوّلِ رسمٍ لـ{@code index.html} رحلةُ شبكةٍ وإقلاعُ WebView —
 * كان يُرى فيها لونُ الخلفيّة وحدَه <b>ثانيتين أو ثلاثاً</b> (قِيس على S21). فيرسم الغلافُ هنا <b>أوّلَ ما ترسمه الافتتاحيّة</b>: نقاطَ
 * المسار الأربعَ الخافتة (لونُ الحبر بشفافيّة ٠٫٣٢) <b>في مواضعها من مسرح ٣٩٠×٨٤٤ نفسِها</b>، تظهر بهدوءٍ ثمّ تتنفّس.
 *
 * <p><b>والتسليمُ بلا أثر</b>: يُسأل الويبُ كلَّ ٥٠ م.ث عن {@code window.__taxoSplash} (يكتبه سطرُ الإقلاع في الصفحة)، فإذا رُسمت أُزيلت
 * النقاطُ الأصليّةُ <b>في اللحظة التي تبلغ فيها نقاطُ الصفحة الشفافيّةَ نفسَها</b> (~٢٩٦ م.ث من بدئها) — فلا ومضةَ ولا قفزة. ولا تظهر
 * قبل ٢٢٠ م.ث: من وصلته الصفحةُ أسرعَ لا يرى شيئاً من هذا. و«تقليلُ الحركة» أو صفحةُ «بلا اتصال» ⇐ تذوب في ١٨٠ م.ث.
 */
final class SplashDots extends View {
  /** نقاطُ المسار في مسرح الافتتاحيّة ({@code art.json}: {@code <circle r="3">} الأربع). */
  private static final float[][] DOTS = {{96, 654}, {306, 592}, {334, 352}, {166, 290}};
  private static final float ALPHA = 0.32f;
  private static final long APPEAR_AFTER_MS = 220;
  private static final long FADE_IN_MS = 520;
  private static final long STAGGER_MS = 80;
  private static final long BREATH_MS = 2400;
  private static final long POLL_MS = 50;
  private static final long HANDOFF_AT_MS = 296;
  private static final long FADE_OUT_MS = 180;
  private static final long GIVE_UP_MS = 6_000;
  private static final String PROBE =
      "(function(){var s=window.__taxoSplash;if(s&&document.getElementById('boot'))return s.reduced?-2:Math.round(performance.now()-s.start);"
          + "return (document.readyState==='complete'&&location.href!=='about:blank')?-3:-1})()";

  private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Handler main = new Handler(Looper.getMainLooper());
  private final long born = SystemClock.uptimeMillis();
  private final int ink;
  private final WebView web;
  private boolean done;
  private boolean handing;
  private long fadeFrom = -1;

  private SplashDots(Context context, WebView web) {
    super(context);
    this.web = web;
    this.ink = ContextCompat.getColor(context, R.color.splash_ink);
    setClickable(false);
    setFocusable(false);
    setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
  }

  /** يُركَّب فوق الويب في {@code onCreate} — ولا يلمس شيئاً: لا يأخذ لمساً ولا تركيزاً. */
  static void attach(Activity activity, WebView web) {
    ViewGroup root = activity.findViewById(android.R.id.content);
    if (root == null || web == null) return;
    SplashDots view = new SplashDots(activity, web);
    root.addView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    view.main.postDelayed(view::poll, POLL_MS);
    // **ولا تبقى أبداً**: صفحةٌ لم تُجب في ستّ ثوانٍ تُترك لما ترسمه هي (حالُ الشبكة أو «إعادة المحاولة») — كانت عشرين (البند ١-هـ، ٢٠٢٦-١٢-١٠)
    view.main.postDelayed(view::fadeOut, GIVE_UP_MS);
  }

  private void poll() {
    if (done || handing) return;
    try {
      web.evaluateJavascript(PROBE, value -> {
        long at;
        try {
          at = Long.parseLong(String.valueOf(value).trim());
        } catch (NumberFormatException e) {
          at = -1;
        }
        if (at >= 0) {
          handing = true;
          main.postDelayed(this::remove, Math.max(0, HANDOFF_AT_MS - at));
        } else if (at == -2 || at == -3) {
          fadeOut();
        } else {
          main.postDelayed(this::poll, POLL_MS);
        }
      });
    } catch (RuntimeException e) {
      fadeOut();
    }
  }

  private void fadeOut() {
    if (done || fadeFrom >= 0) return;
    handing = true;
    fadeFrom = SystemClock.uptimeMillis();
    postInvalidateOnAnimation();
  }

  private void remove() {
    if (done) return;
    done = true;
    main.removeCallbacksAndMessages(null);
    ViewGroup parent = (ViewGroup) getParent();
    if (parent != null) parent.removeView(this);
  }

  private static float decel(float p) {
    float q = 1f - Math.max(0f, Math.min(1f, p));
    return 1f - q * q * q;
  }

  @Override
  protected void onDraw(Canvas canvas) {
    if (done) return;
    long now = SystemClock.uptimeMillis();
    float out = 1f;
    if (fadeFrom >= 0) {
      out = 1f - (now - fadeFrom) / (float) FADE_OUT_MS;
      if (out <= 0f) {
        remove();
        return;
      }
    }
    long t = now - born - APPEAR_AFTER_MS;
    if (t >= 0) {
      float density = getResources().getDisplayMetrics().density;
      float w = getWidth();
      float h = getHeight();
      float s = Math.min(w / density / 390f, h / density / 844f) * density;
      long settled = FADE_IN_MS + STAGGER_MS * (DOTS.length - 1);
      float breath = t > settled ? 0.84f + 0.16f * (float) Math.cos(2 * Math.PI * (t - settled) / BREATH_MS) : 1f;
      for (int i = 0; i < DOTS.length; i++) {
        float e = decel((t - i * STAGGER_MS) / (float) FADE_IN_MS);
        if (e <= 0f) continue;
        paint.setColor(ink);
        paint.setAlpha(Math.round(255 * ALPHA * e * breath * out));
        float cx = w / 2f + (DOTS[i][0] - 195f) * s;
        float cy = h / 2f + (DOTS[i][1] - 422f) * s;
        canvas.drawCircle(cx, cy, 3f * s * (0.4f + 0.6f * e), paint);
      }
    }
    postInvalidateOnAnimation();
  }
}
