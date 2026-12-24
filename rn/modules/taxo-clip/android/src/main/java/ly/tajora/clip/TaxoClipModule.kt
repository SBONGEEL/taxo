// **النسخُ إلى الحافظة** — زرُّ «نسخ» في التطبيقَين الحاليَّين (`navigator.clipboard.writeText`: اسمُ كليك، مرجعُ الحوالة، المبلغ،
// رمزُ الإحالة) يُنفَّذ هنا بحافظة النظام. **كتابةٌ وحدَها**: الوحدةُ لا تقرأ الحافظةَ أبداً، فلا يراها التطبيقُ ولا تُرسل.
// **وكلُّ عطبٍ صامت**: يعود `false` فتقول الشاشةُ ما تقوله حين لا يُنسخ — كما في الأصل (`catch` ثمّ لا شيء).

package ly.tajora.clip

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TaxoClipModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TaxoClip")

    Function("copy") { text: String ->
      try {
        val context = appContext.reactContext ?: return@Function false
        val manager = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return@Function false
        manager.setPrimaryClip(ClipData.newPlainText("TAXO", text))
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}
