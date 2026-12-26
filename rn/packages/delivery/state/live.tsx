// **القناةُ الحيّة** (`/ws/market` و`/ws/merchant`) — إشارةٌ تقول «تغيّر طلبك»، والشاشةُ تقرأ حالَه من بابه. **والقراءةُ الدوريّةُ باقيةٌ خلفها**: قناةٌ
// انقطعت لا تترك شاشةً قديمة. وتُفتح والتطبيقُ أمامَ صاحبه وحدَه — فمفتوحةً تُسكت إشعارَ هذا الهاتف.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { unread as fetchUnread } from '../api/account';
import { socketUrl } from '../api/client';
import { callNews } from '../call/types';
import { enrol } from '../push/push';
import { deviceId } from './device';
import { useAccount } from './session';
import { orderChanged } from './signals';

interface Live {
  /** إشعاراتٌ لم يقرأها */
  unread: number;
  setUnread: (count: number) => void;
}

const Context = createContext<Live>({ unread: 0, setUnread: () => undefined });
export const useLive = () => useContext(Context);

/** `changed` — ما يُقرأ من جديدٍ حين تصل إشارة: قائمةُ الطلبات الجارية */
export function LiveProvider({ changed: refresh, children }: { changed: () => unknown; children: ReactNode }) {
  const { phase } = useAccount();
  const [unread, setUnread] = useState(0);
  const count = useCallback(() => void fetchUnread().then((held) => setUnread(held.unread), () => undefined), []);
  const changed = useRef<(orderId: string | null) => void>(() => undefined);
  changed.current = (orderId) => {
    void refresh();
    if (orderId !== null) orderChanged(orderId);
    // الإشعارُ يُكتب بعد الإشارة بلحظة
    setTimeout(count, 1500);
  };
  useEffect(() => {
    if (phase !== 'in') {
      setUnread(0);
      return;
    }
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    let wanted = false;
    const later = () => {
      clearTimeout(timer);
      if (wanted) timer = setTimeout(() => void open(), Math.min(30_000, 1500 * 2 ** tries++));
    };
    const open = async () => {
      let url: string | null;
      try {
        url = await socketUrl(deviceId());
      } catch {
        return later();
      }
      if (!wanted || url === null || socket !== null) return;
      const mine = new WebSocket(url);
      socket = mine;
      mine.onmessage = (event) => {
        try {
          const said = JSON.parse(String(event.data)) as { type?: string; order_id?: string; what?: string };
          if (said.type === 'connected') {
            // ما فات والقناةُ مقطوعة
            if (tries > 0) changed.current(null);
            tries = 0;
            // وقد يكون الهاتفُ يرنّ من قبل أن تُفتح
            callNews('new');
          } else if (said.type === 'delivery_call') callNews(said.what === 'ringing' ? 'new' : 'moved');
          else if (said.type === 'delivery_changed') changed.current(said.order_id ?? null);
        } catch {
          // ما لا يُفهم لا يُسقط القناة
        }
      };
      mine.onclose = () => {
        if (socket !== mine) return;
        socket = null;
        later();
      };
    };
    const see = (state: string) => {
      wanted = state === 'active';
      if (wanted) {
        count();
        if (socket === null) void open();
        return;
      }
      clearTimeout(timer);
      const held = socket;
      socket = null;
      held?.close();
    };
    void enrol().catch(() => undefined);
    see(AppState.currentState ?? 'active');
    const watch = AppState.addEventListener('change', see);
    return () => {
      watch.remove();
      see('gone');
    };
  }, [count, phase]);
  const value = useMemo(() => ({ unread, setUnread }), [unread]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
