// **ما لا تفعله شاشةُ React Native وحدَها** في تطبيق المتجر: اتّجاهُ الشاشة، وإبقاؤها مضيئة، ورنينُ الطلب، والطابعة، والشاشةُ الثانية.
// بلا إذنٍ وبلا مكتبة. والعقدُ في `src/native/cashier.ts`.

package ly.tajora.cashier

import android.content.Context
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.hardware.display.DisplayManager
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.view.WindowManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONArray
import org.json.JSONObject

class TaxoCashierModule : Module() {
  private val players = ConcurrentHashMap<Int, MediaPlayer>()
  private val next = AtomicInteger(1)
  private var second: SecondScreen? = null
  private var usb: UsbPrinter? = null

  private fun context(): Context? = appContext.reactContext

  private fun usb(): UsbPrinter? = usb ?: context()?.let { UsbPrinter(it.applicationContext).also { made -> usb = made } }

  private fun onScreen(run: (android.app.Activity) -> Unit) {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread { run(activity) }
  }

  private fun release(handle: Int) {
    val player = players.remove(handle) ?: return
    try {
      player.release()
    } catch (_: Exception) {
      // أُفلت من قبل
    }
  }

  /** `loud`: قناةُ المنبّه — جهازُ الكاشير يرنّ ولو أُسكتت نغماتُه */
  private fun ring(source: String, loud: Boolean): Int {
    val context = context() ?: return 0
    val player = MediaPlayer()
    try {
      player.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(if (loud) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      if (source.startsWith("http://") || source.startsWith("https://") || source.startsWith("file://")) {
        player.setDataSource(context, Uri.parse(source))
      } else {
        val id = context.resources.getIdentifier(source, "raw", context.packageName)
        if (id == 0) {
          player.release()
          return 0
        }
        context.resources.openRawResourceFd(id).use { player.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
      }
      player.isLooping = true
      val handle = next.getAndIncrement()
      players[handle] = player
      player.setOnPreparedListener { ready ->
        // سُكت قبل أن يجهز ⇒ لا يبدأ
        if (players[handle] === ready) ready.start()
      }
      player.setOnErrorListener { _, _, _ ->
        release(handle)
        true
      }
      player.prepareAsync()
      return handle
    } catch (_: Exception) {
      player.release()
      return 0
    }
  }

  private fun close() {
    try {
      second?.dismiss()
    } catch (_: Exception) {
      // انفصلت الشاشة
    }
    second = null
  }

  override fun definition() = ModuleDefinition {
    Name("TaxoCashier")

    Function("orientation") { landscape: Boolean ->
      onScreen {
        it.requestedOrientation =
          if (landscape) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
      }
    }

    Function("stayOn") { on: Boolean ->
      onScreen {
        if (on) it.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else it.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }

    Function("ring") { source: String, loud: Boolean -> ring(source, loud) }

    Function("stopRing") { handle: Int -> release(handle) }

    // `null` = لا طابعةَ موصولة
    Function("printer") {
      val line = usb()
      line?.find()?.let { mapOf("name" to (it.productName ?: "طابعة"), "allowed" to line.allowed(it)) }
    }

    AsyncFunction("askPrinter") { promise: Promise ->
      val answered = AtomicBoolean(false)
      val line = usb()
      if (line == null) promise.resolve(false)
      else line.ask { allowed -> if (answered.compareAndSet(false, true)) promise.resolve(allowed) }
    }

    AsyncFunction("print") { papers: String ->
      val context = context()
      val line = usb()
      val device = line?.find()
      if (context == null || line == null || device == null) "no_printer"
      else {
        val fonts = Fonts(context)
        val rows = JSONArray(papers)
        line.print((0 until rows.length()).map { raster(draw(fonts, rows.getJSONObject(it))) })
      }
    }

    // كما تخرج من الطابعة: تُحفظ في ملفّات التطبيق المؤقّتة
    AsyncFunction("preview") { paper: String ->
      val context = context() ?: throw IllegalStateException("no context")
      val it = JSONObject(paper)
      val file = File(context.cacheDir, "paper-${it.getString("kind")}.png")
      file.outputStream().use { out -> draw(Fonts(context), it).compress(Bitmap.CompressFormat.PNG, 100, out) }
      Uri.fromFile(file).toString()
    }

    // `false` = لا شاشةَ ثانية
    Function("second") { content: String? ->
      val activity = appContext.currentActivity
      val display = (activity?.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager)?.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)?.firstOrNull()
      if (activity == null) false
      else {
        activity.runOnUiThread {
          if (content == null || display == null) close()
          else {
            try {
              val held = second?.takeIf { it.display.displayId == display.displayId && it.isShowing }
              val screen = held ?: run {
                close()
                SecondScreen(activity, display).also {
                  it.show()
                  second = it
                }
              }
              screen.show(JSONObject(content))
            } catch (_: Exception) {
              close()
            }
          }
        }
        display != null
      }
    }

    OnDestroy {
      for (handle in players.keys.toList()) release(handle)
      appContext.currentActivity?.runOnUiThread { close() }
    }
  }
}
