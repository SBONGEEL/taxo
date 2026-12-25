// **القناةُ الحيّة** (`/ws/market`) — إشارةٌ تقول «تغيّر طلبك»، والشاشةُ تقرأ حالَه من بابه. **والقراءةُ الدوريّةُ باقيةٌ خلفها**: قناةٌ
// انقطعت لا تترك شاشةً قديمة. وتُفتح والتطبيقُ أمامَ صاحبه وحدَه — فمفتوحةً تُسكت إشعارَ هذا الهاتف.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { socketUrl } from '../api/client';
import { unread as fetchUnread } from '../api/endpoints';
import { useNav } from '../nav';
import { enrol } from '../push/push';
import { deviceId } from './device';
import { useOrders } from './orders';
import { useSession } from './session';
import { orderChanged } from './signals';

interface Live {
  /** إشعاراتٌ لم يقرأها */
  unread: number;
  setUnread: (count: number) => void;
}

const Context = createContext<Live>({ unread: 0, setUnread: () => undefined });
export const useLive = () => useContext(Context);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { phase } = useSession();
  const { refresh } = useOrders();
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
          const said = JSON.parse(String(event.data)) as { type?: string; order_id?: string };
          if (said.type === 'connected') {
            // ما فات والقناةُ مقطوعة
            if (tries > 0) changed.current(null);
            tries = 0;
          } else if (said.type === 'delivery_changed') changed.current(said.order_id ?? null);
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

/** **إلى أين يأخذ الإشعار** — طلبٌ بعينه، أو متجرٌ فتح، وما لا يُعرف يبقى حيث هو */
export function useNoticeRoute(): (data: Record<string, unknown> | null) => boolean {
  const { open } = useNav();
  return useCallback(
    (data) => {
      if (typeof data?.order_id === 'string') open({ name: 'order', id: data.order_id });
      else if (data?.type === 'delivery_store_open' && typeof data.merchant_id === 'string') open({ name: 'store', store: { id: data.merchant_id } });
      else return false;
      return true;
    },
    [open],
  );
}
