// **الطابعةُ الموصولةُ بالجهاز** (USB، ومنها المدمجةُ التي تُعرّف نفسَها طابعةً). بلا إذنٍ في التطبيق: النظامُ يسأل مرّةً عن هذا الجهاز وحدَه.
//
// **لا بلوتوث ولا شبكة** حتى يصل الجهازُ ويُعرف ما فيه — والأوّلُ يحتاج إذناً يقرّره المالك.

package ly.tajora.cashier

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build

private const val ASK = "ly.tajora.cashier.USB_PRINTER"
private const val WAIT_MS = 5000

internal class UsbPrinter(private val context: Context) {
  private val manager = context.getSystemService(Context.USB_SERVICE) as? UsbManager

  private fun face(device: UsbDevice): UsbInterface? =
    (0 until device.interfaceCount).map { device.getInterface(it) }.firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER }

  fun find(): UsbDevice? = manager?.deviceList?.values?.firstOrNull { face(it) != null }

  fun allowed(device: UsbDevice) = manager?.hasPermission(device) == true

  fun ask(done: (Boolean) -> Unit) {
    val device = find() ?: return done(false)
    if (allowed(device)) return done(true)
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(from: Context, intent: Intent) {
        try {
          context.unregisterReceiver(this)
        } catch (_: Exception) {
          // أُزيل من قبل
        }
        done(allowed(device))
      }
    }
    if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, IntentFilter(ASK), Context.RECEIVER_NOT_EXPORTED)
    else @Suppress("UnspecifiedRegisterReceiverFlag") context.registerReceiver(receiver, IntentFilter(ASK))
    val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
    manager?.requestPermission(device, PendingIntent.getBroadcast(context, 0, Intent(ASK).setPackage(context.packageName), flags))
  }

  /** `done` · `no_printer` · `no_paper` · `failed` — **ولا تقول «done» إلا وقد قبلت الطابعةُ كلَّ البايتات والورقُ فيها بعدها** */
  @Synchronized
  fun print(sheets: List<ByteArray>): String {
    val device = find() ?: return "no_printer"
    if (!allowed(device)) return "no_printer"
    val face = face(device) ?: return "no_printer"
    val ends = (0 until face.endpointCount).map { face.getEndpoint(it) }.filter { it.type == UsbConstants.USB_ENDPOINT_XFER_BULK }
    val out = ends.firstOrNull { it.direction == UsbConstants.USB_DIR_OUT } ?: return "failed"
    val back = ends.firstOrNull { it.direction == UsbConstants.USB_DIR_IN }
    val line = manager?.openDevice(device) ?: return "failed"
    try {
      if (!line.claimInterface(face, true)) return "failed"
      if (empty(line, out, back)) return "no_paper"
      for (sheet in sheets) if (!send(line, out, sheet)) return if (empty(line, out, back)) "no_paper" else "failed"
      return if (empty(line, out, back)) "no_paper" else "done"
    } finally {
      try {
        line.releaseInterface(face)
      } catch (_: Exception) {
        // تُغلق بعدها
      }
      line.close()
    }
  }

  private fun send(line: UsbDeviceConnection, out: UsbEndpoint, bytes: ByteArray): Boolean {
    var at = 0
    while (at < bytes.size) {
      val sent = line.bulkTransfer(out, bytes, at, minOf(8192, bytes.size - at), WAIT_MS)
      if (sent <= 0) return false
      at += sent
    }
    return true
  }

  /** سؤالُ حسّاس الورق (DLE EOT 4). وطابعةٌ لا تجيب لا تُتّهم */
  private fun empty(line: UsbDeviceConnection, out: UsbEndpoint, back: UsbEndpoint?): Boolean {
    if (back == null) return false
    if (!send(line, out, byteArrayOf(0x10, 0x04, 0x04))) return false
    val answer = ByteArray(back.maxPacketSize.coerceAtLeast(8))
    val got = line.bulkTransfer(back, answer, answer.size, 400)
    return got > 0 && (answer[got - 1].toInt() and 0x60) == 0x60
  }
}
