// **جسرُ React Native إلى الأصليّ المنقول** (التجربةُ الثالثة، docs/rn/PLAN.md §٨).
//
// الملفّاتُ الأصليّة في `ly.tajora.driver` تُبنى كما هي (انظر `android/build.gradle`)، وهذا الجسرُ يفعل شيئَين فقط:
//   · **ينادي أبوابَها بأسمائها**: `call("OfferAlert", "show", "{…}")` ← `OfferAlertPlugin.show` — فتبقى نداءاتُ الواجهة كما في التطبيق الحاليّ.
//   · **يمرّر دورةَ الحياة** التي كان يمرّرها نشاطُ الغلاف (`ShellLifecycle`): الاختفاءُ يُظهر الزرَّ العائم، والظهورُ يطويه ويطوي البطاقة.
// لا قرارَ هنا ولا مال: ما يُعرض ومتى يقرّره ما نُقل كما هو.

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
import ly.tajora.driver.CallBridgePlugin
import ly.tajora.driver.InAppReviewPlugin
import ly.tajora.driver.InstallReferrerPlugin
import ly.tajora.driver.LauncherPlugin
import ly.tajora.driver.MediaSavePlugin
import ly.tajora.driver.NativeCrashPlugin
import ly.tajora.driver.OfferAlertPlugin
import ly.tajora.driver.OnlinePlugin
import ly.tajora.driver.ScreenSecurePlugin
import ly.tajora.driver.ShellLifecycle

private const val EVENT = "pluginEvent"

class TaxoCaptainNativeModule : Module() {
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
    // الأسماءُ نفسُها التي يسجّلها نشاطُ الغلاف — وما لم يُنقل بعد مذكورٌ بسببه في `android/build.gradle`
    created.register(OnlinePlugin::class.java)
    created.register(OfferAlertPlugin::class.java)
    created.register(LauncherPlugin::class.java)
    created.register(ScreenSecurePlugin::class.java)
    created.register(CallBridgePlugin::class.java)
    created.register(NativeCrashPlugin::class.java)
    created.register(MediaSavePlugin::class.java)
    created.register(InAppReviewPlugin::class.java)
    created.register(InstallReferrerPlugin::class.java)
    plugins = created
    return created
  }

  private fun ownEdges(view: View) {
    if (Build.VERSION.SDK_INT >= 29) view.systemGestureExclusionRects = listOf(Rect(0, 0, view.width, view.height))
  }

  override fun definition() = ModuleDefinition {
    Name("TaxoCaptainNative")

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

    // إزالةُ التطبيق من القائمة تُنهي النشاط — وتبديلُ الشاشة لا يُنهيه
    OnActivityDestroys {
      if (appContext.currentActivity?.isFinishing != false) appContext.reactContext?.let { ShellLifecycle.onGone(it) }
    }

    OnNewIntent { intent ->
      plugins().newIntent(intent)
    }

    // نداءُ بابٍ من ملحق: الحمولةُ والجوابُ نصُّ JSON كما هما عند الغلاف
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

    // النداءُ نفسُه بعد مهلةٍ يعدّها الطرفُ الأصليّ — لتجربة ما يظهر والتطبيقُ في الخلفيّة أو الشاشةُ مقفلة
    Function("callLater") { plugin: String, method: String, args: String, delayMs: Double ->
      plugins().callLater(plugin, method, args, delayMs.toLong())
    }

    // زرُّ الرجوع من الرئيسيّة: إلى الخلفيّة، والشاشةُ باقيةٌ بحالها — كفعل النظام مع نشاط البداية (`shell-plugins.ts → toBackground`)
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

    // الواجهةُ بدأت تسمع حدثاً — يُعاد ما حُفظ له قبل أن تسمع (فعلُ الإقلاع من اختصارٍ أو ودجة)
    Function("listen") { plugin: String, event: String ->
      plugins().listen(plugin, event)
    }
  }
}
