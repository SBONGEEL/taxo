// **أبوابُ ملحق الإشعارات** للواجهة (`rn/packages/core/bridge/capacitor/push-notifications.ts`): أمسجَّلٌ التطبيق؟ حالُ الإذن، الرمز،
// القنوات — والأحداثُ من `PushHub`. وسؤالُ النظام عن الإذن من React Native نفسِه.

package ly.tajora.push

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val EVENT = "pushEvent"
private const val PREFS = "taxo.push"
private const val ASKED = "asked"

class TaxoPushModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val sink = PushHub.Sink { event, json -> sendEvent(EVENT, mapOf("event" to event, "data" to json)) }

  override fun definition() = ModuleDefinition {
    Name("TaxoPush")

    Events(EVENT)

    OnCreate { PushHub.attach(sink) }

    OnDestroy { PushHub.detach(sink) }

    // النقرةُ التي فتحت التطبيقَ من إغلاقه على نيّة النشاط، وما بعدها نيّةٌ جديدة
    OnActivityEntersForeground { PushHub.opened(appContext.currentActivity?.intent) }

    OnNewIntent { intent -> PushHub.opened(intent) }

    // **حزمةٌ بُنيت بلا ملفّ التسجيل لا خدمةَ إشعاراتٍ فيها** — فتقول «غيرُ مدعومة» ولا يُدَّعى وصولُ شيء
    Function("available") { FirebaseApp.getApps(context).isNotEmpty() }

    // بأسماء حالات الملحق الأربع: لم يُسأل بعد · رفض مرّةً فيُشرح له · ممنوح · رفضٌ لا يُسأل بعده
    Function("permission") {
      val activity = appContext.currentActivity
      when {
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU -> "granted"
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED -> "granted"
        activity?.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) == true -> "prompt-with-rationale"
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(ASKED, false) -> "denied"
        else -> "prompt"
      }
    }

    // سُئل النظام — فـ«لا» بعدها رفضٌ لا «لم يُسأل»
    Function("asked") {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(ASKED, true).apply()
    }

    // يبدأ التسجيل، والرمزُ يصل بحدث `registration`
    Function("register") {
      FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
        val token = if (task.isSuccessful) task.result else null
        if (token.isNullOrEmpty()) PushHub.tokenFailed() else PushHub.token(token)
      }
      Unit
    }

    Function("channels") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) emptyList<String>()
      else context.getSystemService(NotificationManager::class.java).notificationChannels.map { it.id }
    }

    Function("listen") { event: String -> PushHub.listen(event) }
  }
}
