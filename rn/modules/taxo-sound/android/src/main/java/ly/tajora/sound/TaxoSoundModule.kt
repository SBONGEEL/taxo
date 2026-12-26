// **نغماتُ التطبيق القصيرة** — ما يعزفه التطبيقان الحاليّان بصوت المتصفّح (`lib/sound.ts`: `AudioContext`) يُعزف هنا
// بمشغّل النظام، **من الملفّات نفسِها** (تُحزم مع التطبيق أصولاً). لا مكتبةَ ولا إذن.
//
// **على قناة الوسائط كما في التطبيق الحاليّ** (صوتُ المتصفّح يخرج منها) — فمن أسكت وسائطَه أسكتها، ولا تعلو على مكالمة.
// **والمصدر** إمّا اسمُ موردٍ خامّ في الحزمة (بناءُ الإصدار)، أو عنوانٌ (`http`/`file` — بناءُ التطوير وحزمةٌ محمَّلةٌ من ملفّ).
// **وكلُّ عطبٍ صامت**: نغمةٌ لم تُعزف أهونُ من تطبيقٍ يسقط — كما في الأصل (`catch` ثمّ لا شيء).

package ly.tajora.sound

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class TaxoSoundModule : Module() {
  private val players = ConcurrentHashMap<Int, MediaPlayer>()
  private val next = AtomicInteger(1)

  private fun release(handle: Int) {
    val player = players.remove(handle) ?: return
    try {
      player.release()
    } catch (_: Exception) {
      // أُفلت من قبل
    }
  }

  private fun setSource(context: Context, player: MediaPlayer, source: String): Boolean {
    if (source.startsWith("http://") || source.startsWith("https://") || source.startsWith("file://")) {
      player.setDataSource(context, Uri.parse(source))
      return true
    }
    val id = context.resources.getIdentifier(source, "raw", context.packageName)
    if (id == 0) return false
    context.resources.openRawResourceFd(id).use { fd ->
      player.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
    }
    return true
  }

  /** يبدأ العزف ويعيد مقبضاً (0 = لم يُعزف). غيرُ المتكرّر يُفلت نفسَه حين ينتهي. */
  private fun open(source: String, looping: Boolean): Int {
    val context = appContext.reactContext ?: return 0
    val player = MediaPlayer()
    try {
      player.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      if (!setSource(context, player, source)) {
        player.release()
        return 0
      }
      player.isLooping = looping
      val handle = next.getAndIncrement()
      players[handle] = player
      player.setOnPreparedListener { ready ->
        // أُوقف قبل أن يجهز ⇒ لا يبدأ
        if (players[handle] === ready) {
          try {
            ready.start()
          } catch (_: Exception) {
            release(handle)
          }
        }
      }
      player.setOnCompletionListener { if (!looping) release(handle) }
      player.setOnErrorListener { _, _, _ ->
        release(handle)
        true
      }
      player.prepareAsync()
      return handle
    } catch (_: Exception) {
      try {
        player.release()
      } catch (_: Exception) {
        // لا شيء
      }
      return 0
    }
  }

  /** **طريقُ صوت المكالمة** — سمّاعةُ الأذن أو المكبّر، وسمّاعةُ الرأس والبلوتوث كما يختارهما النظام؛ وعند الانتهاء يعود كلُّ شيء */
  private fun routeCall(active: Boolean, speaker: Boolean) {
    val manager = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    try {
      manager.mode = if (active) AudioManager.MODE_IN_COMMUNICATION else AudioManager.MODE_NORMAL
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val loud = manager.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
        if (active && speaker && loud != null) manager.setCommunicationDevice(loud) else manager.clearCommunicationDevice()
      } else {
        @Suppress("DEPRECATION")
        manager.isSpeakerphoneOn = active && speaker
      }
    } catch (_: Exception) {
      // جهازٌ يرفض — يبقى ما اختاره النظام
    }
  }

  override fun definition() = ModuleDefinition {
    Name("TaxoSound")

    // نغمةٌ مرّةً واحدة
    Function("play") { source: String -> open(source, false) }

    // نغمةٌ تتكرّر حتى يُنادى `stop` بمقبضها (رنينُ المكالمة)
    Function("loop") { source: String -> open(source, true) }

    Function("stop") { handle: Int -> release(handle) }

    Function("callAudio") { active: Boolean, speaker: Boolean -> routeCall(active, speaker) }

    OnDestroy {
      for (handle in players.keys.toList()) release(handle)
    }
  }
}
