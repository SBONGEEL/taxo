// **قارئُ ما تركه التطبيقُ الحاليّ** — يعمل مرّةً واحدةً عند أوّل فتحٍ بعد الترقية (docs/rn/PLAN.md §٦: «أخطرُ بندٍ في الدمج»).
//
// التطبيقُ الحاليُّ غلافٌ حول صفحة ويب، فما يخصّ المستخدمَ في موضعَين داخل مساحة التطبيق الخاصّة:
//   · **رمزُ التجديد** — مكتبةُ المخزن الآمن القديمة: نصٌّ مشفَّرٌ (AES/GCM) في `WSSecureStorageSharedPreferences`،
//     ومفتاحُه في Android Keystore باسم المفتاح نفسِه. المفتاحُ يبقى للتطبيق ما بقي معرّفُه وتوقيعُه.
//   · **الإعدادات** (≈٧٠ مفتاحاً) — `localStorage` لصفحة الغلاف، محفوظةٌ عند مصدر الصفحة (نطاقُ الغلاف).
//
// **يقرأ الإعداداتِ ولا يكتبها** — النقلُ إلى بيوت النسخة الجديدة يفعله `core/src/legacy-migration.ts`، ولا شيءَ يُطبع في السجلّ.
//
// **ويكتب شيئاً واحداً: رمزَ التجديد الجاري** (`mirrorSecureItem`) في موضعه القديم وبمفتاحه القديم — طريقُ التراجع: الخادمُ يُبطل الرمزَ
// السابقَ عند كلِّ تدوير، فلو عاد التطبيقُ الحاليُّ (بإصدارٍ أعلى رقماً) لوجد رمزاً ميتاً وخرج كلُّ مستخدمٍ من حسابه. **وعلى هاتفٍ مُرقّى
// وحدَه**: لا مفتاحَ قديمٌ ⇐ لا كتابة.
// **ولا شبكة**: صفحةُ القراءة نصٌّ فارغٌ يُحمَّل بعنوان النطاق أساساً، فلا يخرج نداءٌ إليه ولا تُوقَظ خدمةُ صفحته الخلفيّة.

package ly.tajora.legacy

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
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
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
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
  private companion object {
    const val ROOT_MS = 5_000L

    @Volatile var rootShown = false
    @Volatile var reopened = false
  }

  private fun reopen() {
    try {
      val context = context
      val state = ActivityManager.RunningAppProcessInfo().also { ActivityManager.getMyMemoryState(it) }
      if (state.importance != ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) return
      val screen = Intent("ly.tajora.action.OPEN").setPackage(context.packageName).resolveActivity(context.packageManager) ?: return
      val top = (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).appTasks.firstOrNull()?.taskInfo?.topActivity
      if (top?.className != screen.className) return
      reopened = true
      context.startActivity(Intent().setComponent(screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
    } catch (failed: Exception) {
      // يبقى ما كان: يعمل عند الفتح التالي
    }
  }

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

    // **رقمُ الحزمة المثبَّتة** — من النظام: الشيفرةُ قد تكون أحدثَ منها (التحديثُ المباشر)، وحكمُ «حدّث من المتجر» وميزاتُ الغلاف بالحزمة لا بالشيفرة
    Function("build") {
      try {
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        if (android.os.Build.VERSION.SDK_INT >= 28) info.longVersionCode.toString() else @Suppress("DEPRECATION") info.versionCode.toString()
      } catch (missing: Exception) {
        ""
      }
    }

    // **الشيفرةُ عملت والشاشةُ لم تُرسم** — تحديثٌ مباشرٌ سقط قبل الرسم فأعادت المكتبةُ ما قبله، ونشاطُ التطبيق بقي بلا سطحٍ يرسم عليه: برتقاليٌّ
    // حتى يُغلق ويُفتح (قِيس على S21 ٣١/١٢). فيُفتح النشاطُ من جديدٍ مرّةً. **ولا يُمسّ غيرُه**: نشاطُ التطبيق نفسُه هو الأعلى والناسُ أمامه —
    // لا بطاقةُ طلبٍ فوق القفل ولا شيفرةٌ أيقظها إشعار
    Function("rootWatch") {
      rootShown = false
      Handler(Looper.getMainLooper()).postDelayed({ if (!rootShown && !reopened) reopen() }, ROOT_MS)
    }

    Function("rootShown") { rootShown = true }

    // **صفحةُ التطبيق في Google Play بعينه** (`core/src/store-page.ts`) — `false` حيث لا Google Play
    Function("openPlay") { id: String ->
      try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$id"))
          .setPackage("com.android.vending")
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
      } catch (missing: Exception) {
        false
      }
    }

    AsyncFunction("readSecureItem") { prefixedKey: String -> readSecure(prefixedKey) }

    AsyncFunction("mirrorSecureItem") { prefixedKey: String, value: String? -> mirrorSecure(prefixedKey, value) }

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

  /**
   * يكتب القيمةَ بصيغة المكتبة القديمة نفسِها، أو ينزعها (`null` — خروجٌ من الحساب). **والمفتاحُ في Keystore يبقى** فدخولٌ لاحقٌ يُكتب كذلك.
   * **وإن لم يكن مفتاحٌ أُنشئ كما تنشئه المكتبةُ القديمة** (قِيس على S21 ٢٠٢٦-١٢-٢٧): من خرج من التطبيق الحاليّ تمحو المكتبةُ مفتاحَه، ومن سجّل في
   * الجديد لا مفتاحَ له أصلاً — فكان التراجعُ يُخرجهما من حسابيهما. يعيد `false` إن تعذّرت الكتابة.
   */
  private fun mirrorSecure(prefixedKey: String, value: String?): Boolean {
    return try {
      val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (value == null) return prefs.edit().remove(prefixedKey).commit()
      val secret = (keyStore.getEntry(prefixedKey, null) as? KeyStore.SecretKeyEntry)?.secretKey ?: createSecret(prefixedKey)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, secret)
      val sealed = Base64.encodeToString(cipher.doFinal(value.toByteArray(Charsets.UTF_8)), BASE64_FLAGS)
      prefs.edit().putString(prefixedKey, sealed + SEPARATOR + Base64.encodeToString(cipher.iv, BASE64_FLAGS)).commit()
    } catch (_: Exception) {
      false
    }
  }

  /** المفتاحُ بمواصفة المكتبة القديمة حرفاً (AES/GCM بلا حشو، باسم المفتاح نفسِه) — فيقرأ به التطبيقُ الحاليّ */
  private fun createSecret(alias: String): SecretKey =
    KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .build(),
      )
      generateKey()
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
