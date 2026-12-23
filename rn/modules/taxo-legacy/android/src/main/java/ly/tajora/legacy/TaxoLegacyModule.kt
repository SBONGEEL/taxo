// **قارئُ ما تركه التطبيقُ الحاليّ** — يعمل مرّةً واحدةً عند أوّل فتحٍ بعد الترقية (docs/rn/PLAN.md §٦: «أخطرُ بندٍ في الدمج»).
//
// التطبيقُ الحاليُّ غلافٌ حول صفحة ويب، فما يخصّ المستخدمَ في موضعَين داخل مساحة التطبيق الخاصّة:
//   · **رمزُ التجديد** — مكتبةُ المخزن الآمن القديمة: نصٌّ مشفَّرٌ (AES/GCM) في `WSSecureStorageSharedPreferences`،
//     ومفتاحُه في Android Keystore باسم المفتاح نفسِه. المفتاحُ يبقى للتطبيق ما بقي معرّفُه وتوقيعُه.
//   · **الإعدادات** (≈٧٠ مفتاحاً) — `localStorage` لصفحة الغلاف، محفوظةٌ عند مصدر الصفحة (نطاقُ الغلاف).
//
// **يقرأ ولا يكتب ولا يمحو** — النقلُ إلى بيوت النسخة الجديدة يفعله `core/src/legacy-migration.ts`، ولا شيءَ يُطبع في السجلّ.
// **ولا شبكة**: صفحةُ القراءة نصٌّ فارغٌ يُحمَّل بعنوان النطاق أساساً، فلا يخرج نداءٌ إليه ولا تُوقَظ خدمةُ صفحته الخلفيّة.

package ly.tajora.legacy

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayInputStream
import java.io.File
import java.security.KeyStore
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec

private const val PREFS = "WSSecureStorageSharedPreferences"
private const val SEPARATOR = '\u0010'
private const val BASE64_FLAGS = Base64.NO_PADDING or Base64.NO_WRAP
private const val READ_TIMEOUT_MS = 10_000L
private const val BLANK_PAGE = "<!doctype html><title>taxo</title>"

private const val DUMP_SCRIPT =
  "(function(){try{var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);o[k]=localStorage.getItem(k);}" +
    "return JSON.stringify(o);}catch(e){return null;}})()"

class TaxoLegacyModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TaxoLegacy")

    // أترك التطبيقُ الحاليُّ شيئاً هنا؟ — يُسأل **قبل** أيِّ قراءة: إنشاءُ صفحةٍ يصنع مجلّدَها
    Function("hasLegacyData") {
      val data = context.applicationInfo.dataDir
      File(data, "shared_prefs/$PREFS.xml").exists() ||
        File(data, "app_webview/Default/Local Storage").exists() ||
        // إصداراتُ WebView الأقدم تحفظه بلا مجلّد «Default»
        File(data, "app_webview/Local Storage").exists()
    }

    AsyncFunction("readSecureItem") { prefixedKey: String -> readSecure(prefixedKey) }

    AsyncFunction("readLocalStorage") { origin: String, promise: Promise ->
      Handler(Looper.getMainLooper()).post { readLocalStorage(origin, promise) }
    }
  }

  /** يعيد النصَّ كما حفظه التطبيقُ الحاليّ، أو `null` إن لم يوجد أو تعذّر فكُّه (مفتاحٌ أبطله تغييرُ قفل الهاتف). */
  private fun readSecure(prefixedKey: String): String? {
    return try {
      val stored = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(prefixedKey, null) ?: return null
      val parts = stored.split(SEPARATOR)
      if (parts.size != 2) return null
      val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
      val entry = keyStore.getEntry(prefixedKey, null) as? KeyStore.SecretKeyEntry ?: return null
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, entry.secretKey, GCMParameterSpec(128, Base64.decode(parts[1], BASE64_FLAGS)))
      String(cipher.doFinal(Base64.decode(parts[0], BASE64_FLAGS)), Charsets.UTF_8)
    } catch (_: Exception) {
      null
    }
  }

  /** أيُّ طلبٍ يخرج من صفحة القراءة (ولا يُنتظر واحد) يُجاب بالفارغ — لا شبكة. */
  private fun blank(): WebResourceResponse =
    WebResourceResponse("text/html", "utf-8", ByteArrayInputStream(BLANK_PAGE.toByteArray()))

  /** يفتح صفحةً فارغةً **عند مصدر الغلاف** بلا شبكة، ويقرأ `localStorage` كلَّه نصَّ JSON (أو `null`). */
  @SuppressLint("SetJavaScriptEnabled")
  private fun readLocalStorage(origin: String, promise: Promise) {
    val settled = AtomicBoolean(false)
    var webView: WebView? = null
    val handler = Handler(Looper.getMainLooper())

    fun finish(value: String?) {
      if (!settled.compareAndSet(false, true)) return
      handler.removeCallbacksAndMessages(null)
      try {
        webView?.stopLoading()
        webView?.destroy()
      } catch (_: Exception) {
        // صفحةٌ أُتلفت مرّتَين لا تُسقط القراءة
      }
      promise.resolve(value)
    }

    try {
      val view = WebView(context)
      webView = view
      view.settings.javaScriptEnabled = true
      view.settings.domStorageEnabled = true
      view.settings.blockNetworkLoads = true
      view.webViewClient = object : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse = blank()

        override fun onPageFinished(v: WebView, url: String) {
          v.evaluateJavascript(DUMP_SCRIPT) { result ->
            // النتيجةُ نصُّ JSON لقيمةٍ هي نفسُها نصُّ JSON — يفكّها الطرفُ الآخر مرّتَين
            finish(if (result == null || result == "null") null else result)
          }
        }
      }
      handler.postDelayed({ finish(null) }, READ_TIMEOUT_MS)
      // **نصٌّ يُحمَّل بعنوانٍ أساس، لا تنقّلٌ إلى النطاق**: الصفحةُ تأخذ مصدرَ الغلاف (فترى `localStorage`ه) دون طلبِ شبكة —
      // **فلا تمرّ بخدمة الصفحة الخلفيّة** (`/sw.js`): تلك تجيب كلَّ تنقّلٍ بقشرة التطبيق المحفوظة، فيقلع التطبيقُ القديمُ كلُّه
      // في صفحةٍ خفيّة، وتحفظ ما يصلها «قشرةً» جديدة. هنا لا تنقّلَ تمسكه.
      view.loadDataWithBaseURL(origin.trimEnd('/') + "/", BLANK_PAGE, "text/html", "utf-8", null)
    } catch (_: Exception) {
      finish(null)
    }
  }
}
