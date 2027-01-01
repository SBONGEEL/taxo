// **ما تأخذه مكالمةُ الرحلة من المتصفّح** — `lib/call-session` و`lib/comms` المنقولان يفترضان `RTCPeerConnection` و`getUserMedia`
// و`Audio`، وهنا تُوفَّر من مكتبة WebRTC الأصليّة، **فتبقى آلةُ الحالات نفسُها التي تعمل في التطبيق الحاليّ بلا سطرٍ يتغيّر**.
//
//   · الصوتُ البعيدُ تعزفه المكتبةُ وحدَها، فـ`Audio` هنا يضبط **طريقَ الصوت**: وصلَ صوتُ الطرف الآخر ⇐ وضعُ المكالمة على سمّاعة
//     الأذن، وأُغلقت الجلسة ⇐ يعود كما كان.
//   · علامةُ الميكروفون (`TAXOCalls/1`) في وصف الجهاز — بها يعرف `lib/mic-gate` أن الحزمةَ تحمل الإذن، فيُرسم زرُّ «اتصال». **ولا
//     علامةَ في بناءٍ بلا الوحدة الأصليّة**.
//   · **لا تسجيلَ في هذه النسخة**: `MediaRecorder` غائبٌ والأصلُ يعامله صمتاً (`startRecording`).
//
// يُستورد في `index.ts` لكلِّ تطبيقٍ بعد `web-env` مباشرةً.

import { NativeModules } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import { Capacitor, registerPlugin } from '../bridge/capacitor/core';

interface CallAudio {
  callAudio?(active: boolean, speaker: boolean): void;
}

const audio = requireOptionalNativeModule<CallAudio>('TaxoSound');

function route(active: boolean, speaker: boolean): void {
  try {
    audio?.callAudio?.(active, speaker);
  } catch {
    // بناءٌ أقدم بلا هذا الباب — الصوتُ على ما يختاره النظام
  }
}

interface CallBridge {
  speaker(options: { on: boolean }): Promise<{ routed: boolean }>;
  end(options: { reason: string }): Promise<void>;
}

const bridge = registerPlugin<CallBridge>('CallBridge');
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
let wanted = false;

/** «مكبّر الصوت» في شاشة المكالمة.
 *
 *  **مكالمةٌ يديرها أندرويد (`native_call_ui`) لا تسمع لـ`AudioManager`** — فكان الزرُّ يضيء والصوتُ في سمّاعة الأذن (قِيس على S21 ١/١/٢٠٢٧).
 *  فيُطلب الطريقُ من مكالمة النظام. **وحزمةٌ أقدمُ بلا هذا الباب**: تُنهى مكالمةُ النظام وحدَها (والحديثُ قائمٌ كما هو) فيعود الصوتُ إلى التطبيق،
 *  ويُضبط مرّتين لأن النظامَ يعيد وضعَه بعد لحظةٍ من الإنهاء. */
export function setCallSpeaker(on: boolean): void {
  wanted = on;
  void (async () => {
    if (Capacitor.isPluginAvailable('CallBridge')) {
      try {
        if ((await bridge.speaker({ on })).routed) return;
      } catch {
        await bridge.end({ reason: 'local' }).catch(() => undefined);
        for (const ms of [300, 900]) {
          await pause(ms);
          if (wanted === on) route(true, on);
        }
        return;
      }
    }
    route(true, on);
  })();
}

/** مقابلُ عنصر الصوت في الصفحة — يحمل مجرى الطرف الآخر ولا يعزفه (تعزفه المكتبة) */
class CallAudioElement {
  autoplay = false;
  private source: unknown = null;

  get srcObject(): unknown {
    return this.source;
  }

  set srcObject(next: unknown) {
    this.source = next;
    route(next !== null && next !== undefined, false);
  }

  play(): Promise<void> {
    return Promise.resolve();
  }
}

if (NativeModules.WebRTCModule) {
  // `require` لا `import`: المكتبةُ ترمي عند تحميلها في حزمةٍ بلا طرفها الأصليّ
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const webrtc = require('react-native-webrtc') as { registerGlobals(): void };
  webrtc.registerGlobals();
  const g = globalThis as unknown as { Audio?: unknown; navigator: { userAgent?: string } };
  g.Audio = CallAudioElement;
  Object.defineProperty(g.navigator, 'userAgent', { value: `${g.navigator.userAgent ?? ''} TAXOCalls/1`.trim(), configurable: true });
}
