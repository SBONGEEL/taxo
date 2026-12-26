// **مكالمةُ الرحلة عند الراكب** — آلةُ الحالات من `lib/comms` المنقول حرفاً (الطلبُ والرنينُ والردُّ والتعذّرُ والانتهاء)، والوصلُ كما في
// `components/ride/RideComms.tsx`، وهنا الرسمُ وحدَه. **والمحادثةُ لوحُها في الغلاف**: ما تفتحه هذه الطبقةُ (نقرةُ إشعار، «راسِله
// بدلاً من ذلك») يُسلَّم له.

import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { setCallSpeaker } from '@taxo/core/src/web-rtc';
import { type CallAction, CallPanel, CallStrip, NoticeStack } from '@taxo/ui';

import { type CallView, type CommsPeer, CommsProvider, callClock, inCommsWindow, useComms } from '@/lib/comms';
import { tr } from '@/lib/i18n';
import { firstSighting } from '@/lib/notice';
import { useRide } from '@/lib/ride';
import { play } from '@/lib/sound';

const RECORDING_NOTICE = tr('هذه المكالمة ستُسجَّل للسلامة والجودة، وتُحفظ مدّةً محدودةً ثمّ تُحذف.');
const NEW_MESSAGE = tr('رسالةٌ جديدة من {0}', { 0: tr('الكابتن') });

/** أمحادثةُ الغلاف مفتوحة؟ — فلا بلاغَ لرسالةٍ أمام عينيه */
const ChatShown = createContext<{ current: boolean }>({ current: false });
export const useChatShown = () => useContext(ChatShown);

export function Calls({ children }: { children: ReactNode }) {
  const { ride, connected, notify, toasts, dismissToast } = useRide();
  const shown = useRef(false);
  const driver = ride && inCommsWindow(ride) ? ride.driver : null;
  const peer = useMemo<CommsPeer | null>(() => {
    if (!driver) return null;
    const { vehicle } = driver;
    return { name: driver.name, meta: vehicle ? `${vehicle.make} ${vehicle.model}` : null, plate: vehicle?.plate_number ?? null, avatar: null };
  }, [driver]);
  const toast = useCallback(
    (title: string, body?: string) => {
      if (title === NEW_MESSAGE && shown.current) return;
      if (!firstSighting(title, body)) return;
      notify(title, body);
      play('notify');
    },
    [notify],
  );
  return (
    <ChatShown.Provider value={shown}>
      <CommsProvider side="rider" ride={ride} peer={peer} live={connected} toast={toast}>
        {children}
        {/* بلاغاتُ الرحلة داخل التطبيق (`useRide().toasts`) — كما يرسمها التطبيقُ الحاليّ */}
        <NoticeStack notices={toasts} dismissLabel={tr('إغلاق')} onDismiss={dismissToast} />
        <CallLayer />
      </CommsProvider>
    </ChatShown.Provider>
  );
}

function stageLine(call: CallView, elapsed: number): string {
  switch (call.stage) {
    case 'preparing':
    case 'joining':
      return tr('جارٍ الاتصال…');
    case 'consent':
      return tr('قبل أن نتّصل');
    case 'dialing':
      return tr('يرنّ…');
    case 'incoming':
      return tr('مكالمةٌ واردة — رحلتُك الحالية');
    case 'talking':
      return callClock(elapsed);
    case 'broken':
      return call.reason ?? tr('تعذّر الاتصال، الشبكةُ ضعيفة.');
    case 'unanswered':
      return tr('لم يُجب');
    case 'tripover':
      return tr('انتهت الرحلة، فلا اتصال الآن.');
    case 'hungup':
      return call.lasted !== null && call.lasted > 0 ? tr('انتهت المكالمة · {0}', { 0: callClock(call.lasted) }) : tr('انتهت المكالمة');
  }
}

function useElapsed(since: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  return since === null ? 0 : Math.max(0, (now - since) / 1000);
}

function CallLayer() {
  const comms = useComms();
  const call = comms?.call ?? null;
  const elapsed = useElapsed(call?.stage === 'talking' ? call.since : null);
  const talking = call?.stage === 'talking';
  // المكبّرُ من النظام لا من مخرج المتصفّح — وكلُّ مكالمةٍ تبدأ على سمّاعة الأذن
  const [speaker, setSpeaker] = useState(false);
  useEffect(() => {
    if (!talking) setSpeaker(false);
  }, [talking]);
  if (!comms || !call) return null;
  const { stage } = call;
  const name = comms.peer?.name ?? comms.peerRole;
  const line = call.weak ? tr('الشبكةُ ضعيفة…') : stageLine(call, elapsed);
  const ongoing = stage === 'preparing' || stage === 'dialing' || stage === 'joining' || stage === 'talking';
  if (ongoing && call.minimized) return <CallStrip name={name} line={line} endLabel={tr('إنهاء')} onOpen={() => comms.minimize(false)} onEnd={comms.hangUp} />;
  const failed = stage === 'broken' || stage === 'unanswered';
  const actions: CallAction[] =
    stage === 'incoming'
      ? [
          { key: 'decline', label: tr('رفض'), icon: 'phone', tone: 'end', onPress: comms.decline },
          { key: 'answer', label: tr('ردّ'), icon: 'phone', tone: 'go', onPress: comms.answer },
        ]
      : ongoing
        ? [
            { key: 'mute', label: tr('كتم'), icon: 'mic', tone: call.muted ? 'on' : 'plain', disabled: stage === 'preparing', onPress: comms.toggleMute },
            {
              key: 'speaker',
              label: tr('مكبّر الصوت'),
              icon: 'sound',
              tone: speaker ? 'on' : 'plain',
              disabled: !talking,
              onPress: () => {
                setSpeaker(!speaker);
                setCallSpeaker(!speaker);
              },
            },
            { key: 'end', label: tr('إنهاء'), icon: 'phone', tone: 'end', onPress: comms.hangUp },
          ]
        : [];
  const buttons = [
    ...(stage === 'consent'
      ? [
          { key: 'consent-yes', label: tr('متابعة'), primary: true, onPress: () => comms.consent(true) },
          { key: 'consent-no', label: tr('إلغاء'), onPress: () => comms.consent(false) },
        ]
      : []),
    ...(ongoing && comms.canMessage ? [{ key: 'message', label: tr('رسالة'), onPress: () => comms.openChat() }] : []),
    ...(failed ? [{ key: 'message-instead', label: tr('راسِله بدلاً من ذلك'), primary: true, onPress: comms.messageInstead }] : []),
    ...(failed && comms.canCall ? [{ key: 'retry', label: tr('أعد المحاولة'), onPress: comms.retry }] : []),
    ...(failed || stage === 'tripover' ? [{ key: 'close', label: tr('إغلاق'), onPress: comms.dismissCall }] : []),
  ];
  return (
    <CallPanel
      open
      name={name}
      meta={[comms.peer?.meta, comms.peer?.plate].filter(Boolean).join(' · ') || null}
      line={line}
      alert={failed}
      note={call.recording ? (stage === 'consent' || stage === 'incoming' ? RECORDING_NOTICE : ongoing ? tr('مسجَّلة') : null) : null}
      actions={actions}
      buttons={buttons}
      minimizeLabel={tr('تصغير')}
      onMinimize={ongoing ? () => comms.minimize(true) : null}
      onBack={() => {
        if (ongoing) comms.minimize(true);
        else if (stage === 'consent') comms.consent(false);
        else if (stage !== 'incoming') comms.dismissCall();
      }}
    />
  );
}
