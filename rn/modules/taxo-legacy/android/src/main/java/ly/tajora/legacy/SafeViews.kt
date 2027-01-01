// **عنصرٌ لا موضعَ له لا يُغلق التطبيق** (عطلا الكابتن 9b81377b في ٣٠/١٢/٢٠٢٦ و16da1850 في ١/١/٢٠٢٧: `addViewAt: failed to insert view`).
//
// **المقيس**: كلاهما في أوّل ثانيةٍ من ظهور الرئيسيّة — الواجهةُ تطلب إضافةَ عنصرٍ في الموضع N وأبوه يحمل أقلَّ من N، فيرمي أندرويد
// `IndexOutOfBoundsException` ويسقط التطبيقُ كلُّه. والمكتبةُ تعرف أنّ الطبقتين قد تفترقان («We don't know why this happens yet») وتحتمله عند الحذف
// والنقل — تبحث عن العنصر باسمه — **ولا تحتمله عند الإضافة**. فهنا يوضع في آخر أبيه: في أسوأ حالٍ عنصرٌ في غير ترتيبه، لا تطبيقٌ مغلق.
//
// **ويُبلَّغ ولا يُستر**: اسمُ الأب (`testID`) والأعدادُ تُحفظ حيث يُحفظ التعطّلُ الأصليّ وتصل صفحةَ «الأعطال» عند الفتح التالي باسم `ViewMisplaced` —
// وهو ما ينقصنا لمعرفة أصل العلّة. يُركَّب في مقدّمة الحزم من `tools/with-safe-views.js`.

package ly.tajora.legacy

import android.content.Context
import android.util.Log
import android.view.View
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.ViewManagerOnDemandReactPackage
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager

/** مخزنُ `NativeCrashPlugin` نفسُه — قارئُه عند الفتح التالي واحد */
private const val CRASHES = "taxo_native_crash"

class SafeViewManager : ReactViewManager() {
  override fun addView(parent: ReactViewGroup, child: View, index: Int) {
    val count = getChildCount(parent)
    if (index <= count) {
      super.addView(parent, child, index)
      return
    }
    note(parent, child, index, count)
    super.addView(parent, child, count)
  }

  private fun note(parent: ReactViewGroup, child: View, index: Int, count: Int) {
    try {
      val prefs = parent.context.applicationContext.getSharedPreferences(CRASHES, Context.MODE_PRIVATE)
      // **تعطّلٌ محفوظٌ أَولى** — لا يُمحى بخبرٍ أخفّ
      if (prefs.contains("name")) return
      prefs.edit()
        .putString("name", "ViewMisplaced")
        .putString("stack", "child ${nameOf(child)} at $index of $count\n${trail(parent)}")
        .putLong("at", System.currentTimeMillis())
        .apply()
    } catch (ignored: RuntimeException) {
      // الخبرُ زيادةٌ لا شرط
    }
  }

  /** الأبُ فمن فوقه — أسماءُ اختبارٍ من شيفرتنا، بلا نصٍّ ممّا يراه المستخدم */
  private fun trail(from: View): String {
    val out = StringBuilder()
    var at: Any? = from
    var steps = 0
    while (at is View && steps++ < 12) {
      out.append("    in ").append(nameOf(at)).append('\n')
      at = at.parent
    }
    return out.toString()
  }

  private fun nameOf(view: View): String = "${view.javaClass.simpleName}(${view.getTag(com.facebook.react.R.id.react_test_id) ?: "-"})"
}

class SafeViewsPackage : ReactPackage, ViewManagerOnDemandReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = emptyList()

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = listOf(SafeViewManager())

  override fun getViewManagerNames(reactContext: ReactApplicationContext): Collection<String> = listOf(NAME)

  override fun createViewManager(reactContext: ReactApplicationContext, viewManagerName: String): ViewManager<*, *>? {
    if (viewManagerName != NAME) return null
    if (reactContext.packageName.endsWith(".rn")) reactContext.runOnUiQueueThread { proveOnTrial(reactContext) }
    return SafeViewManager()
  }

  /** **بناءُ التجربة وحدَه**: الموضعُ الخاطئُ يُسقط المديرَ الأصليَّ ولا يُسقط هذا — سطرٌ في سجلّ الهاتف */
  private fun proveOnTrial(context: ReactApplicationContext) {
    val stock = runCatching { ReactViewManager().addView(ReactViewGroup(context), ReactViewGroup(context), 3) }.exceptionOrNull()
    val parent = ReactViewGroup(context)
    val ours = runCatching { SafeViewManager().addView(parent, ReactViewGroup(context), 3) }.exceptionOrNull()
    Log.i("TaxoSafeViews", "stock=${stock?.javaClass?.simpleName} safe=${ours?.javaClass?.simpleName} children=${parent.childCount} fast=${runCatching { Class.forName(SafeViewManager::class.java.name + "\$\$PropsSetter") }.isSuccess}")
    context.getSharedPreferences(CRASHES, Context.MODE_PRIVATE).let { if (it.getString("name", null) == "ViewMisplaced") it.edit().clear().apply() }
  }

  private companion object {
    const val NAME = "RCTView"
  }
}
