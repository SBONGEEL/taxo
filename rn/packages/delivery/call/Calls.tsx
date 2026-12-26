// **مكالمةُ الطلب** — واحدةٌ في التطبيق كلِّه، وشاشتُها تعلو ما تحتها. والقاعدةُ في الخادم: من يكلّم من، ومتى تنتهي.
// **والحالُ من بابٍ واحد** (`follow`): يُسأل كلَّ ثانيةٍ حتى يتّصلا، والقناةُ الحيّةُ تعجّله ولا تحمل عنه — فمن فاته حدثٌ يقرؤه في التي بعدها.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import type { MediaStream } from 'react-native-webrtc';
import { loopSoundAsset } from '@taxo/core/src/sound';

import { useFeedback } from '../kit/feedback';
import { usePolling } from '../state/polling';
import { CallScreen } from './CallScreen';
import { NoMicrophone, Session, microphone, silence } from './session';
import { type CallDoor, CALLS, type EndReason, type IceServer, type Party, onCallNews } from './types';

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const RING = require('@taxo/core/sounds/request.mp3') as number;
/** كم تبقى «انتهت المكالمة» أمامه */
const OVER_MS = 2_400;
const JOINING_EVERY = 1_000;
const TALKING_EVERY = 5_000;
/** الخادمُ يكتبها فائتةً — وهذه لمن انقطعت شبكتُه وهو ينتظر */
const LATE_S = 4;

export type Phase = 'calling' | 'ringing' | 'incoming' | 'joining' | 'on' | 'over';

export interface Current {
  id: string | null;
  party: Party;
  name: string;
  orderNo: number | null;
  phase: Phase;
  weak: boolean;
  muted: boolean;
  /** بدأ الصوت */
  since: number | null;
  /** ما يُقال حين تنتهي */
  words: string;
}

interface Calls {
  start: (orderId: string, to: Party, name: string) => void;
}

const Context = createContext<Calls | null>(null);

export function useCalls(): Calls | null {
  return useContext(Context);
}

const WHO: Record<Party, string> = { customer: 'الزبون', store: 'المتجر', captain: 'الكابتن' };

function overWords(reason: EndReason | null, mine: boolean, party: Party): string {
  const who = WHO[party];
  switch (reason) {
    case 'declined':
      return mine ? `${who} لا يستطيع الرد الآن` : 'رفضت المكالمة';
    case 'busy':
      return mine ? `${who} في مكالمة أخرى` : 'فاتتك المكالمة';
    case 'no_answer':
      return mine ? `${who} لم يرد` : 'فاتتك المكالمة';
    case 'cancelled':
      return mine ? 'ألغيت المكالمة' : `${who} أنهى الاتصال`;
    case 'failed':
      return 'انقطعت المكالمة';
    case 'order_ended':
      return 'انتهى الطلب، وانتهت المكالمة معه';
    default:
      return 'انتهت المكالمة';
  }
}

interface Props {
  door: CallDoor;
  /** نصُّ خطأ الخادم كما يقوله عميلُ هذا التطبيق */
  sayError: (error: unknown) => string;
  /** كلَّ كم يُسأل «أيرنّ؟» حيث لا قناةَ تنبّه (الكابتن وبيده طلب) */
  watch?: number | null;
  children: ReactNode;
}

/** وبناءٌ بلا مكالمةٍ لا يُصغي ولا يعرض زرّاً */
export function CallsProvider(props: Props) {
  return CALLS ? <Provider {...props} /> : <>{props.children}</>;
}

function Provider({ door, sayError, watch = null, children }: Props) {
  const { say } = useFeedback();
  const [now, setNow] = useState<Current | null>(null);
  const held = useRef<Current | null>(null);
  const session = useRef<Session | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** كم إشارةً قُرئت */
  const read = useRef(0);
  /** كلُّ مكالمةٍ برقم: جوابٌ تأخّر عن مكالمةٍ أُغلقت لا يفتحها */
  const turn = useRef(0);

  const put = useCallback((next: Current | null) => {
    held.current = next;
    setNow(next);
  }, []);
  const patch = useCallback(
    (part: Partial<Current>) => {
      if (held.current) put({ ...held.current, ...part });
    },
    [put],
  );
  const drop = useCallback(() => {
    clearTimeout(timer.current);
    turn.current += 1;
    session.current?.close();
    session.current = null;
    read.current = 0;
  }, []);
  const over = useCallback(
    (words: string) => {
      if (held.current === null || held.current.phase === 'over') return;
      drop();
      patch({ phase: 'over', words, weak: false });
      timer.current = setTimeout(() => put(null), OVER_MS);
    },
    [drop, patch, put],
  );
  /** يغلقها هنا وعند الخادم */
  const quit = useCallback(
    (words: string) => {
      const id = held.current?.id;
      if (id) void door.end(id).catch(() => undefined);
      over(words);
    },
    [door, over],
  );
  const failed = useCallback(
    (error: unknown) => quit(error instanceof NoMicrophone ? 'المكالمة تحتاج إذن الميكروفون. اسمح به من إعدادات الهاتف.' : sayError(error)),
    [quit, sayError],
  );

  const open = useCallback(
    (id: string, servers: IceServer[], local: MediaStream) => {
      const line = new Session(servers, local, (kind, payload) => door.signal(id, kind, payload), {
        on: () => patch({ phase: 'on', since: Date.now(), weak: false }),
        weak: (weak) => patch({ weak }),
        broken: () => quit('تعذر الاتصال. جرب الاتصال العادي.'),
      });
      session.current = line;
      return line;
    },
    [door, patch, quit],
  );

  const start = useCallback(
    (orderId: string, to: Party, name: string) => {
      if (held.current !== null && held.current.phase !== 'over') return;
      drop();
      const mine = turn.current;
      put({ id: null, party: to, name, orderNo: null, phase: 'calling', weak: false, muted: false, since: null, words: '' });
      void (async () => {
        let local: MediaStream | null = null;
        try {
          local = await microphone();
          const made = mine === turn.current ? await door.start(orderId, to) : null;
          if (made === null || mine !== turn.current) {
            // أغلقها قبل أن يصل الجواب
            silence(local);
            local = null;
            if (made) await door.end(made.id);
            return;
          }
          const line = open(made.id, made.ice_servers, local);
          local = null;
          patch({ id: made.id, orderNo: made.order_no, phase: 'ringing' });
          timer.current = setTimeout(() => quit(overWords('no_answer', true, to)), (made.ring_seconds_left + LATE_S) * 1000);
          await line.offer();
        } catch (error) {
          if (local) silence(local);
          if (mine === turn.current) failed(error);
        }
      })();
    },
    [door, drop, failed, open, patch, put, quit],
  );

  const ringing = useCallback(async () => {
    const call = await door.ringing();
    if (call === null || held.current?.id === call.id) return;
    if (held.current !== null && held.current.phase !== 'over') {
      await door.decline(call.id, true);
      return;
    }
    drop();
    put({ id: call.id, party: call.other, name: call.other_name, orderNo: call.order_no, phase: 'incoming', weak: false, muted: false, since: null, words: '' });
    timer.current = setTimeout(() => over(overWords('no_answer', false, call.other)), (call.ring_seconds_left + LATE_S) * 1000);
  }, [door, drop, over, put]);
  usePolling(ringing, watch);

  const accept = useCallback(() => {
    const call = held.current;
    if (call === null || call.id === null || call.phase !== 'incoming') return;
    const { id } = call;
    clearTimeout(timer.current);
    patch({ phase: 'joining' });
    const mine = turn.current;
    void (async () => {
      let local: MediaStream | null = null;
      try {
        local = await microphone();
        const joined = mine === turn.current ? await door.answer(id) : null;
        if (joined === null || mine !== turn.current) {
          silence(local);
          return;
        }
        const line = open(id, joined.ice_servers, local);
        local = null;
        line.expect();
      } catch (error) {
        if (local) silence(local);
        if (mine === turn.current) failed(error);
      }
    })();
  }, [door, failed, open, patch]);

  const hangUp = useCallback(() => {
    const call = held.current;
    if (call === null) return;
    const { id, phase, party } = call;
    if (phase === 'over') {
      clearTimeout(timer.current);
      put(null);
    } else if (phase === 'incoming') {
      if (id !== null) void door.decline(id).catch(() => undefined);
      over(overWords('declined', false, party));
    } else quit(overWords(phase === 'on' ? 'completed' : 'cancelled', true, party));
  }, [door, over, put, quit]);

  const follow = useCallback(async () => {
    const id = held.current?.id;
    if (!id || held.current?.phase === 'over') return;
    const line = session.current;
    const state = await door.follow(id, read.current);
    const call = held.current;
    if (call?.id !== id || call.phase === 'over') return;
    if (state.status === 'ended') {
      over(overWords(state.end_reason, state.mine, state.other));
      return;
    }
    if (state.status === 'active' && call.phase === 'incoming') {
      // رُدّ عليها من هاتفٍ آخر بالحساب نفسِه
      drop();
      put(null);
      return;
    }
    if (state.status === 'active' && call.phase === 'ringing') {
      clearTimeout(timer.current);
      patch({ phase: 'joining' });
      line?.expect();
    }
    // قبل الردّ لا خطَّ يسمعها — تبقى في صندوقها
    if (line === null || line !== session.current) return;
    read.current += state.signals.length;
    try {
      for (const { kind, payload } of state.signals) await line.hear(kind, payload);
    } catch (error) {
      if (line === session.current) failed(error);
    }
  }, [door, drop, failed, over, patch, put]);

  const id = now === null || now.phase === 'over' ? null : now.id;
  const talking = now?.phase === 'on';
  const nudge = useRef<() => void>(() => undefined);
  // لا قراءتان معاً: الإشاراتُ بترتيبها. و`usePolling` تقف والتطبيقُ في الخلفيّة، والمكالمةُ لا تقف
  useEffect(() => {
    if (id === null) return;
    let next: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    let again = false;
    const go = async () => {
      if (running) {
        again = true;
        return;
      }
      clearTimeout(next);
      running = true;
      do {
        again = false;
        await follow().catch(() => undefined);
      } while (again && !stopped);
      running = false;
      if (!stopped) next = setTimeout(() => void go(), talking ? TALKING_EVERY : JOINING_EVERY);
    };
    nudge.current = () => void go();
    void go();
    return () => {
      stopped = true;
      clearTimeout(next);
      nudge.current = () => undefined;
    };
  }, [follow, id, talking]);

  useEffect(
    () =>
      onCallNews((news) => {
        nudge.current();
        if (news === 'new') void ringing().catch(() => undefined);
      }),
    [ringing],
  );
  // خرج من حسابه أو أُغلقت الشاشةُ التي تحملها
  useEffect(
    () => () => {
      const last = held.current;
      if (last?.id && last.phase !== 'over') void door.end(last.id).catch(() => undefined);
      drop();
    },
    [door, drop],
  );

  const rings = now?.phase === 'incoming';
  useEffect(() => {
    if (!rings) return;
    const stop = loopSoundAsset(RING);
    Vibration.vibrate([0, 700, 1100], true);
    return () => {
      stop();
      Vibration.cancel();
    };
  }, [rings]);

  const mute = useCallback(() => {
    if (held.current === null || session.current === null) return;
    const muted = !held.current.muted;
    session.current.mute(muted);
    patch({ muted });
    say(muted ? 'لا يسمعك الآن' : 'يسمعك الآن');
  }, [patch, say]);

  const value = useMemo(() => ({ start }), [start]);
  return (
    <Context.Provider value={value}>
      {children}
      {now ? <CallScreen call={now} onAccept={accept} onHangUp={hangUp} onMute={mute} /> : null}
    </Context.Provider>
  );
}
