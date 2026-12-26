// **الشاشةُ الثانية** — يراها من ينتظر في المتجر: «جاهز» ورقمُه كبيراً، و«يُجهَّز» تحته. **رقمٌ وحدَه: لا اسمَ ولا مبلغ.**

package ly.tajora.cashier

import android.app.Presentation
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.os.Bundle
import android.text.Layout
import android.text.TextPaint
import android.view.Display
import android.view.View
import org.json.JSONArray
import org.json.JSONObject

private const val INK = 0xFF14161A.toInt()

internal class SecondScreen(context: Context, display: Display) : Presentation(context, display) {
  private lateinit var face: Face

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    face = Face(context, Fonts(context))
    setContentView(face)
  }

  fun show(content: JSONObject) {
    face.content = content
    face.invalidate()
  }
}

private fun JSONArray.words(): List<String> = (0 until length()).map { getString(it) }

private class Face(context: Context, private val fonts: Fonts) : View(context) {
  var content: JSONObject? = null

  private fun ink(font: Font, size: Float, tone: Int = INK) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    typeface = fonts.of(font)
    textSize = size
    color = tone
  }

  override fun onDraw(canvas: Canvas) {
    val w = width.toFloat()
    val h = height.toFloat()
    val unit = h / 100f
    canvas.drawPaint(Paint().apply { shader = LinearGradient(0f, 0f, w, h, 0xFFFF7A45.toInt(), 0xFFF05A28.toInt(), Shader.TileMode.CLAMP) })
    cross(canvas, w * 0.24f, h * 0.5f, h * 0.36f)
    val it = content ?: return
    val textWidth = (w * 0.5f).toInt()
    val x = w - textWidth - 7 * unit
    if (it.getString("kind") == "idle") {
      val title = paragraph("${it.getString("store")}\nعلى TAXO Market", ink(Font.BOLD, 9 * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
      val sub = paragraph("اطلب من هاتفك، ونصل إلى باب بيتك.", ink(Font.BODY, 4.6f * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
      val top = (h - title.height - sub.height - 3 * unit) / 2
      at(canvas, x, top) { title.draw(canvas) }
      at(canvas, x, top + title.height + 3 * unit) { sub.draw(canvas) }
      return
    }
    val ready = it.getJSONArray("ready").words()
    val waiting = it.getJSONArray("preparing").words()
    var y = 9 * unit
    if (ready.isNotEmpty()) {
      val head = paragraph("جاهز", ink(Font.BOLD, 7 * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
      at(canvas, x, y) { head.draw(canvas) }
      y += head.height + unit
      ready.take(2).forEachIndexed { i, number ->
        val big = paragraph(number, ink(Font.NUMBER, (if (i == 0) 21f else 12f) * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
        at(canvas, x, y) { big.draw(canvas) }
        y += big.height + unit
      }
    }
    if (waiting.isNotEmpty()) {
      y = maxOf(y + 3 * unit, h * 0.62f)
      val head = paragraph("يُجهَّز", ink(Font.BODY, 5 * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
      at(canvas, x, y) { head.draw(canvas) }
      y += head.height + 1.5f * unit
      val list = paragraph(waiting.take(6).joinToString("    "), ink(Font.NUMBER, 7 * unit), textWidth, Layout.Alignment.ALIGN_NORMAL)
      at(canvas, x, y) { list.draw(canvas) }
    }
  }

  private fun at(canvas: Canvas, x: Float, y: Float, run: () -> Unit) {
    canvas.save()
    canvas.translate(x, y)
    run()
    canvas.restore()
  }

  /** شريطا X: الداكنُ من تحت والفاتحُ فوقه */
  private fun cross(canvas: Canvas, x: Float, y: Float, reach: Float) {
    val wide = reach * 0.42f
    val bar = RectF(-reach * 1.12f, -wide / 2, reach * 1.12f, wide / 2)
    for ((angle, tone) in listOf(45f to INK, -45f to Color.WHITE)) {
      canvas.save()
      canvas.translate(x, y)
      canvas.rotate(angle)
      canvas.drawRoundRect(bar, wide / 2, wide / 2, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = tone })
      canvas.restore()
    }
  }
}
