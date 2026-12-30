// **جسرُ React Native إلى الأصليّ المنقول للراكب** — أخو `TaxoCaptainNativeModule` وبأبوابه نفسِها (`call` · `callLater` · `listen`)،
// فيناديهما `packages/core/src/shell-plugins.ts` بلا فرق. لا قرارَ هنا ولا مال.

package ly.tajora.rnbridge

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.view.View
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import ly.tajora.rider.CallBridgePlugin
import ly.tajora.rider.InAppReviewPlugin
import ly.tajora.rider.InstallReferrerPlugin
import ly.tajora.rider.LauncherPlugin
import ly.tajora.rider.NativeCrashPlugin
import ly.tajora.rider.RideLivePlugin
import ly.tajora.rider.RiderBubblePlugin
import ly.tajora.rider.ScreenSecurePlugin
import ly.tajora.rider.ShellLifecycle
import ly.tajora.rider.VolumeTriggerPlugin

private const val EVENT = "pluginEvent"

class TaxoRiderNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var plugins: ShellPlugins? = null

  private fun plugins(): ShellPlugins {
    plugins?.let { return it }
    val created = ShellPlugins(
      context,
      { appContext.currentActivity },
      { plugin, event, json -> sendEvent(EVENT, mapOf("plugin" to plugin, "event" to event, "data" to json)) },
    )
    // الأسماءُ نفسُها التي يسجّلها نشاطُ الغلاف — وما لم يُنقل مذكورٌ بسببه في `android/build.gradle`.
    created.register(ScreenSecurePlugin::class.java)
    created.register(NativeCrashPlugin::class.java)
    created.register(RideLivePlugin::class.java)
    created.register(LauncherPlugin::class.java)
    created.register(RiderBubblePlugin::class.java)
    created.register(InAppReviewPlugin::class.java)
    created.register(InstallReferrerPlugin::class.java)
    created.register(CallBridgePlugin::class.java)
    // يرى المفاتيحَ من `KeyWatch` — يُعلَّق بنشاط React Native عند كلِّ ظهور
    created.register(VolumeTriggerPlugin::class.java)
    plugins = created
    return created
  }

  private fun ownEdges(view: View) {
    if (Build.VERSION.SDK_INT >= 29) view.systemGestureExclusionRects = listOf(Rect(0, 0, view.width, view.height))
  }

  override fun definition() = ModuleDefinition {
    Name("TaxoRiderNative")

    Events(EVENT)

    OnCreate {
      appContext.reactContext?.let { ShellLifecycle.onCreate(it) }
    }

    OnActivityEntersForeground {
      appContext.reactContext?.let {
        ShellLifecycle.onResume(appContext.currentActivity ?: it)
        plugins().loadOnce()
      }
    }

    OnActivityEntersBackground {
      appContext.reactContext?.let { ShellLifecycle.onPause(appContext.currentActivity ?: it) }
    }

    OnNewIntent { intent ->
      plugins().newIntent(intent)
    }

    AsyncFunction("call") { plugin: String, method: String, args: String, promise: Promise ->
      plugins().call(
        plugin,
        method,
        args,
        object : ShellPlugins.Reply {
          override fun resolve(json: String?) = promise.resolve(json)

          override fun reject(code: String, message: String?) = promise.reject(code, message, null)
        },
      )
    }

    Function("callLater") { plugin: String, method: String, args: String, delayMs: Double ->
      plugins().callLater(plugin, method, args, delayMs.toLong())
    }

    Function("toBackground") {
      appContext.currentActivity?.moveTaskToBack(true) ?: false
    }

    // **السحبُ على هذا الشريط له لا لإيماءة «رجوع»**: على هاتفٍ رُفعت فيه حساسيّةُ الحافّة كان سحبُ «ابدأ الاستقبال» يُخرج التطبيق (Note 20)
    AsyncFunction("ownEdges") { tag: Int ->
      val view = if (Build.VERSION.SDK_INT >= 29) appContext.findView<View>(tag) else null
      if (view != null) {
        ownEdges(view)
        view.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> ownEdges(view) }
      }
      view != null
    }.runOnQueue(Queues.MAIN)

    Function("listen") { plugin: String, event: String ->
      plugins().listen(plugin, event)
    }
  }
}
