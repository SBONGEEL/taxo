// **«حفظ» و«مشاركة» بالملفّ نفسِه، والرسمُ في الجهاز** (قوالبُ «كابتن مؤسِّس» وملصقُ الدعوة وبطاقتا الحصّالة) — بديلُ `MediaSavePlugin.java` و`lib/founder-art.ts` في التطبيق السابق.
//
// **القالبُ لا يُعاد كتابتُه**: `assets/taxo-art/*.js` هي ملفّاتُ الرسم في `driver-app/src/lib` نفسُها (يولّدها ويحرسها
// `rn/tools/device-art.mjs`)، تُرسم على لوحة رسمٍ في عارضٍ لا يُرى ثمّ يُهدم — فما يحفظه الكابتنُ هو ما تنزّله لوحةُ الإدارة.
// الصورُ إلى `Pictures/TAXO` والـPDF إلى `Download/TAXO` عبر `MediaStore` **بلا إذن تخزين** (أندرويد ١٠ فما فوق)، وما دونه إلى مجلّد
// التطبيق. والمشاركةُ تعطي ورقةَ النظام الملفَّ بـ`FileProvider`.

package ly.tajora.files

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException

/** مزوّدٌ باسمه وحدَه — فلا يتنازع مع مزوّدِ مكتبةٍ أخرى */
class TaxoFilesProvider : FileProvider()

class TaxoFilesModule : Module() {
  private val main = Handler(Looper.getMainLooper())

  private fun context(): Context = appContext.reactContext ?: throw IOException("context")

  private fun safeName(name: String): String = name.replace(Regex("[^A-Za-z0-9._-]"), "_").ifEmpty { "taxo-file" }

  private fun shared(name: String): File {
    val dir = File(context().cacheDir, "taxo-shared")
    if (!dir.exists() && !dir.mkdirs()) throw IOException("dir")
    return File(dir, safeName(name))
  }

  override fun definition() = ModuleDefinition {
    Name("TaxoFiles")

    /** يرسم ويكتب في الذاكرة المؤقّتة — يعيد مسارَ الملفّ. `art` اسمُ ملفّ الرسم، و`input` نصُّ JSON بما يحتاجه */
    AsyncFunction("draw") { art: String, input: String, name: String, promise: Promise ->
      main.post { draw(art, input, name, promise) }
    }

    AsyncFunction("save") { name: String, mime: String ->
      save(shared(name), safeName(name), mime)
    }

    AsyncFunction("share") { name: String, mime: String, text: String ->
      val file = shared(name)
      if (!file.exists()) throw IOException("file")
      val uri = FileProvider.getUriForFile(context(), context().packageName + ".taxofiles", file)
      val send = Intent(Intent.ACTION_SEND).apply {
        type = mime
        putExtra(Intent.EXTRA_STREAM, uri)
        if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val chooser = Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      context().startActivity(chooser)
    }
  }

  private fun save(file: File, name: String, mime: String): String {
    if (!file.exists()) throw IOException("file")
    val image = mime.startsWith("image/")
    val folder = (if (image) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/TAXO"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val resolver = context().contentResolver
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mime)
        put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val collection =
        if (image) MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        else MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      val uri = resolver.insert(collection, values) ?: throw IOException("insert")
      (resolver.openOutputStream(uri) ?: throw IOException("stream")).use { out -> file.inputStream().use { it.copyTo(out) } }
      values.clear()
      values.put(MediaStore.MediaColumns.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
    } else {
      val dir = File(context().getExternalFilesDir(if (image) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOCUMENTS), "TAXO")
      if (!dir.exists() && !dir.mkdirs()) throw IOException("dir")
      val target = File(dir, name)
      file.copyTo(target, overwrite = true)
      MediaScannerConnection.scanFile(context(), arrayOf(target.absolutePath), arrayOf(mime), null)
    }
    return folder
  }

  /** عارضٌ لا يُرى لرسمٍ واحد — يُهدم عند الجواب أو بعد نصف دقيقة، والوعدُ يُحسم مرّةً واحدة */
  @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
  private fun draw(art: String, input: String, name: String, promise: Promise) {
    var view: WebView? = null
    var settled = false
    fun finish(done: () -> Unit) {
      if (settled) return
      settled = true
      view?.destroy()
      view = null
      done()
    }
    try {
      val script = context().assets.open("taxo-art/${safeName(art)}.js").bufferedReader().use { it.readText() }
      val page = context().assets.open("taxo-art/page.html").bufferedReader().use { it.readText() }
      val target = shared(name)
      val web = WebView(context())
      view = web
      web.settings.javaScriptEnabled = true
      web.settings.allowFileAccess = false
      web.settings.allowContentAccess = false
      web.addJavascriptInterface(
        object {
          @JavascriptInterface
          fun input(): String = input

          @JavascriptInterface
          fun done(data: String) {
            val written = runCatching {
              target.writeBytes(Base64.decode(data, Base64.DEFAULT))
              "file://" + target.absolutePath
            }
            main.post { finish { written.fold({ promise.resolve(it) }, { promise.reject("art_write", it.message, it) }) } }
          }

          @JavascriptInterface
          fun fail(why: String) {
            main.post { finish { promise.reject("art_draw", why, null) } }
          }
        },
        "Host",
      )
      main.postDelayed({ finish { promise.reject("art_timeout", "timeout", null) } }, 30_000)
      web.loadDataWithBaseURL("https://taxo.tajora.ly/", page.replace("/*ART*/", script), "text/html", "utf-8", null)
    } catch (error: Exception) {
      finish { promise.reject("art_view", error.message, error) }
    }
  }
}
