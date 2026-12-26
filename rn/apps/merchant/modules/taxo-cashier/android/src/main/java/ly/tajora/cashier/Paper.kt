// **الورقةُ صورة** — تُرسم بخطوط التطبيق ثمّ تُطبع نقطةً نقطة. ولمَ لا نصّاً: طابعاتُ الإيصال لا تصل الحروفَ العربيّة.
//
// العرض ٥٧٦ نقطة (ورقُ ٨٠ مم). تُرسم مرّتين: الأولى بلا لوحٍ تقيس الطول، والثانيةُ ترسم.

package ly.tajora.cashier

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import com.facebook.react.common.assets.ReactFontManager
import org.json.JSONArray
import org.json.JSONObject

internal const val DOTS = 576
private const val EDGE = 16f
private const val INNER = DOTS - 2 * EDGE

internal enum class Font(val family: String) {
  BODY("ReadexPro_500Medium"),
  BOLD("ReadexPro_700Bold"),
  NUMBER("Unbounded_800ExtraBold"),
}

internal class Fonts(private val context: Context) {
  fun of(font: Font): Typeface = ReactFontManager.getInstance().getTypeface(font.family, Typeface.NORMAL, context.assets)
}

/** فقرةٌ عربيّةٌ تبدأ من اليمين وتلتفّ حين تطول */
internal fun paragraph(text: String, paint: TextPaint, width: Int, align: Layout.Alignment): StaticLayout =
  StaticLayout.Builder.obtain(text, 0, text.length, paint, width.coerceAtLeast(1))
    .setAlignment(align)
    .setTextDirection(TextDirectionHeuristics.RTL)
    .setIncludePad(false)
    .build()

private class Pen(private val fonts: Fonts, private val canvas: Canvas?) {
  var y = 18f

  private fun ink(font: Font, size: Float) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    typeface = fonts.of(font)
    textSize = size
    color = Color.BLACK
  }

  private fun put(layout: StaticLayout, x: Float, top: Float) {
    val sheet = canvas ?: return
    sheet.save()
    sheet.translate(x, top)
    layout.draw(sheet)
    sheet.restore()
  }

  fun gap(dots: Int) {
    y += dots
  }

  fun text(text: String, size: Float, font: Font = Font.BODY, align: Layout.Alignment = Layout.Alignment.ALIGN_NORMAL, inset: Float = 0f) {
    val layout = paragraph(text, ink(font, size), (INNER - inset).toInt(), align)
    put(layout, EDGE, y)
    y += layout.height
  }

  fun center(text: String, size: Float, font: Font = Font.BODY) = text(text, size, font, Layout.Alignment.ALIGN_CENTER)

  /** اسمٌ في اليمين ورقمٌ في اليسار — والاسمُ الطويلُ يلتفّ ولا يركب الرقم */
  fun pair(start: String, end: String, size: Float, font: Font = Font.BODY, endFont: Font = Font.BOLD) {
    val tail = ink(endFont, size)
    val wide = tail.measureText(end).toInt() + 1
    val right = paragraph(start, ink(font, size), (INNER - wide - 18).toInt(), Layout.Alignment.ALIGN_NORMAL)
    val left = paragraph(end, tail, wide, Layout.Alignment.ALIGN_CENTER)
    put(right, EDGE + wide + 18, y)
    put(left, EDGE, y)
    y += maxOf(right.height, left.height)
  }

  fun dashes() {
    y += 12
    canvas?.drawLine(EDGE, y, DOTS - EDGE, y, Paint().apply {
      color = Color.BLACK
      strokeWidth = 3f
      style = Paint.Style.STROKE
      pathEffect = DashPathEffect(floatArrayOf(12f, 9f), 0f)
    })
    y += 14
  }

  /** الكميّةُ في مربّعٍ أسود، ثمّ الصنفُ وخياراتُه، ثمّ ثمنُه إن كان للزبون */
  fun line(row: JSONObject, big: Boolean) {
    val size = if (big) 36f else 28f
    val box = if (big) 58f else 44f
    val qty = row.getInt("qty").toString()
    val money = row.optString("money")
    val tail = ink(Font.BOLD, size)
    val wide = if (money.isEmpty()) 0 else tail.measureText(money).toInt() + 1
    val width = (INNER - box - 14 - (if (wide > 0) wide + 14 else 0)).toInt()
    val name = paragraph(row.getString("name"), ink(Font.BOLD, size), width, Layout.Alignment.ALIGN_NORMAL)
    val options = row.optString("options").takeIf { it.isNotEmpty() }?.let { paragraph(it, ink(Font.BODY, size * 0.78f), width, Layout.Alignment.ALIGN_NORMAL) }
    val top = y
    canvas?.let { sheet ->
      val square = RectF(DOTS - EDGE - box, top, DOTS - EDGE, top + box)
      sheet.drawRoundRect(square, 10f, 10f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK })
      val digit = ink(Font.NUMBER, box * 0.56f).apply {
        color = Color.WHITE
        textAlign = Paint.Align.CENTER
      }
      sheet.drawText(qty, square.centerX(), square.centerY() - (digit.ascent() + digit.descent()) / 2, digit)
    }
    val x = EDGE + if (wide > 0) wide + 14f else 0f
    put(name, x, top + 2)
    options?.let { put(it, x, top + 2 + name.height) }
    if (wide > 0) put(paragraph(money, tail, wide, Layout.Alignment.ALIGN_CENTER), EDGE, top + 2)
    y = top + maxOf(box, 2f + name.height + (options?.height ?: 0)) + 14
  }

  fun boxed(title: String?, text: String, size: Float) {
    val pad = 16f
    val top = y
    val head = title?.let { paragraph(it, ink(Font.BODY, 24f), (INNER - 2 * pad).toInt(), Layout.Alignment.ALIGN_NORMAL) }
    val body = paragraph(text, ink(Font.BOLD, size), (INNER - 2 * pad).toInt(), Layout.Alignment.ALIGN_NORMAL)
    head?.let { put(it, EDGE + pad, top + pad) }
    put(body, EDGE + pad, top + pad + (head?.height ?: 0))
    y = top + 2 * pad + (head?.height ?: 0) + body.height
    canvas?.drawRoundRect(RectF(EDGE, top, DOTS - EDGE, y), 14f, 14f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.BLACK
      style = Paint.Style.STROKE
      strokeWidth = 4f
    })
    y += 14
  }

  /** «TAXO» وحرفُ X فيها شريطان متقاطعان — وتحتها MARKET */
  fun logo() {
    val paint = ink(Font.NUMBER, 62f)
    val head = "TA"
    val tail = "O"
    val a = paint.measureText(head)
    val o = paint.measureText(tail)
    val cap = 62f * 0.72f
    val x = cap * 1.02f
    val whole = a + 8 + x + 8 + o
    val left = (DOTS - whole) / 2
    val base = y + cap + 6
    canvas?.let { sheet ->
      sheet.drawText(head, left, base, paint)
      sheet.drawText(tail, left + a + 16 + x, base, paint)
      val bar = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.BLACK
        style = Paint.Style.STROKE
        strokeWidth = 15f
        strokeCap = Paint.Cap.ROUND
      }
      val from = left + a + 8 + 7
      val to = from + x - 14
      sheet.drawLine(from, base - 7, to, base - cap + 7, bar)
      // الشريطُ الثاني يمرّ من تحت الأوّل: فجوةٌ بيضاءُ عند التقاطع كما في العلامة
      val middleX = (from + to) / 2
      val middleY = base - cap / 2
      val away = 0.30f
      sheet.drawLine(from, base - cap + 7, middleX - x * away, middleY - cap * away, bar)
      sheet.drawLine(middleX + x * away, middleY + cap * away, to, base - 7, bar)
    }
    y = base + 14
    val small = ink(Font.NUMBER, 21f).apply {
      letterSpacing = 0.42f
      textAlign = Paint.Align.CENTER
    }
    canvas?.drawText("MARKET", DOTS / 2f, y + 18, small)
    y += 38
  }
}

private fun JSONArray.rows(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }

private fun write(pen: Pen, paper: JSONObject) {
  when (paper.getString("kind")) {
    "kitchen" -> {
      pen.pair("المطبخ", paper.getString("time"), 30f)
      pen.center(paper.getString("number"), 104f, Font.NUMBER)
      pen.dashes()
      paper.getJSONArray("lines").rows().forEach { pen.line(it, true) }
      paper.optString("note").takeIf { it.isNotEmpty() && !paper.isNull("note") }?.let {
        pen.gap(4)
        pen.boxed("ملاحظة الزبون", it, 34f)
      }
      paper.optJSONObject("due")?.let {
        pen.dashes()
        pen.pair(it.getString("title"), it.getString("money"), 32f, Font.BOLD)
        pen.text(it.getString("foot"), 25f)
      }
    }
    "bag" -> {
      pen.logo()
      pen.center(paper.getString("store"), 34f, Font.BOLD)
      pen.center(paper.getString("date"), 24f)
      pen.center(paper.getString("number"), 62f, Font.NUMBER)
      pen.dashes()
      paper.getJSONArray("lines").rows().forEach { pen.line(it, false) }
      pen.dashes()
      val sums = paper.getJSONArray("sums")
      for (i in 0 until sums.length()) sums.getJSONArray(i).let { pen.pair(it.getString(0), it.getString(1), 27f, Font.BODY, Font.BODY) }
      pen.gap(4)
      paper.getJSONArray("total").let { pen.pair(it.getString(0), it.getString(1), 38f, Font.BOLD) }
      pen.gap(8)
      pen.boxed(null, paper.getString("paid"), 30f)
      pen.text(paper.getString("customer"), 27f)
      pen.dashes()
      pen.center(paper.getString("foot"), 23f)
    }
    "cancel" -> {
      pen.pair("المطبخ", paper.getString("time"), 30f)
      pen.center("أُلغي الطلب", 52f, Font.BOLD)
      pen.center(paper.getString("number"), 104f, Font.NUMBER)
      pen.center("أوقف التحضير", 42f, Font.BOLD)
      pen.dashes()
      pen.text("السبب: ${paper.getString("reason")}", 28f)
    }
  }
  pen.gap(24)
}

internal fun draw(fonts: Fonts, paper: JSONObject): Bitmap {
  val measure = Pen(fonts, null)
  write(measure, paper)
  val sheet = Bitmap.createBitmap(DOTS, measure.y.toInt() + 1, Bitmap.Config.ARGB_8888)
  sheet.eraseColor(Color.WHITE)
  write(Pen(fonts, Canvas(sheet)), paper)
  return sheet
}

/** صورةٌ ⇐ أوامرُ الطابعة (ESC/POS): نقاطٌ سوداءُ وبيضاء، ثمّ تقدّمٌ وقصّ */
internal fun raster(sheet: Bitmap): ByteArray {
  val bytes = DOTS / 8
  val out = java.io.ByteArrayOutputStream(bytes * sheet.height + 64)
  // تهيئة
  out.write(byteArrayOf(0x1B, 0x40))
  val row = IntArray(DOTS)
  var top = 0
  while (top < sheet.height) {
    val tall = minOf(255, sheet.height - top)
    out.write(byteArrayOf(0x1D, 0x76, 0x30, 0, bytes.toByte(), 0, tall.toByte(), 0))
    for (y in top until top + tall) {
      sheet.getPixels(row, 0, DOTS, 0, y, DOTS, 1)
      for (byte in 0 until bytes) {
        var bits = 0
        for (bit in 0 until 8) {
          val pixel = row[byte * 8 + bit]
          val light = (Color.red(pixel) * 299 + Color.green(pixel) * 587 + Color.blue(pixel) * 114) / 1000
          if (light < 150) bits = bits or (0x80 shr bit)
        }
        out.write(bits)
      }
    }
    top += tall
  }
  out.write(byteArrayOf(0x1B, 0x64, 4))
  out.write(byteArrayOf(0x1D, 0x56, 0x42, 0))
  return out.toByteArray()
}
