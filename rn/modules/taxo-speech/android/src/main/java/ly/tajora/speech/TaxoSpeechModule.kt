// **الطلبُ بالصوت** (أمرُ المالك ٢٠٢٦-١١-١٠ البند ١٠، SPEC §٩٧/١٠) — نافذةُ التعرّف الصوتيّ في الهاتف نفسِه.
//
// منقولٌ من `customer-app/android/.../SpeechInputPlugin.java` بسلوكه: `RecognizerIntent` يفتح خدمةَ النظام، **فلا يحتاج التطبيقُ
// إذنَ الميكروفون ولا يرى الصوت** — يعود بالنصِّ وحدَه. **ولا شيءَ يُحفظ هنا**. وإلغاءُ النافذة أو غيابُ الخدمة يعودان بنصٍّ فارغ.

package ly.tajora.speech

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_LISTEN = 47_311

class TaxoSpeechModule : Module() {
  /** نداءٌ واحدٌ ينتظر في المرّة — نافذةُ النظام واحدة */
  private var pending: Promise? = null

  private fun intent(language: String, prompt: String): Intent =
    Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
      putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
    }

  override fun definition() = ModuleDefinition {
    Name("TaxoSpeech")

    // أفي الهاتف نافذةُ تعرّفٍ صوتيّ؟ — يُسأل قبل رسم الزرّ: هاتفٌ بلا الخدمة لا زرَّ فيه
    Function("available") {
      val context = appContext.reactContext ?: return@Function false
      intent("ar", "").resolveActivity(context.packageManager) != null
    }

    AsyncFunction("listen") { language: String, prompt: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve("")
        return@AsyncFunction
      }
      // نداءٌ سابقٌ لم يُجَب (لا يُنتظر) يعود فارغاً — فلا يبقى وعدٌ معلّقاً
      pending?.resolve("")
      pending = promise
      try {
        activity.startActivityForResult(intent(language, prompt), REQUEST_LISTEN)
      } catch (_: ActivityNotFoundException) {
        pending = null
        promise.resolve("")
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_LISTEN) return@OnActivityResult
      val waiting = pending ?: return@OnActivityResult
      pending = null
      var text = ""
      val data = payload.data
      if (payload.resultCode == Activity.RESULT_OK && data != null) {
        val matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
        if (!matches.isNullOrEmpty()) text = matches[0] ?: ""
      }
      waiting.resolve(text)
    }
  }
}
