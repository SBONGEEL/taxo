// **قلبُ جهاز الكاشير** — يسأل عن الطلبات كلَّ خمس ثوانٍ، ويطبع ما لم يُطبع، ويرنّ للجديد، ويُري الشاشةَ الثانيةَ أرقامَها.
//
// **لا يُقال للخادم «طُبع» إلا وقد قبلته الطابعةُ والورقُ فيها** — وما لم يُطبع يُعاد وحدَه في كلِّ دورة.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ApiError } from '@taxo/delivery/api/client';
import { usePolling } from '@taxo/delivery/state/polling';

import * as device from '../api/device';
import type { DeviceOrder, DevicePlace } from '../api/types';
import { type Printed, type Printer, askPrinter, print, printer, second } from '../native/cashier';
import { inStore, isOver } from '../orders/stage';
import { useRing } from '../state/ring';
import { bag, cancelled, kitchen } from './papers';

export type Paper = 'ok' | 'none' | 'empty' | 'bad';
const STATE: Record<Printed, Paper> = { done: 'ok', no_printer: 'none', no_paper: 'empty', failed: 'bad' };

export const facts = (): device.Facts => ({
  android_version: String((Platform.constants as { Release?: string }).Release ?? Platform.Version),
  printer_ok: printer()?.allowed ?? false,
});

/** `gone`: لم يعد المفتاحُ صالحاً — فُكّ الربطُ من اللوحة */
export function useBoard(start: DevicePlace | null, gone: () => void) {
  const [place, setPlace] = useState(start);
  const [orders, setOrders] = useState<DeviceOrder[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [paper, setPaper] = useState<Paper>('none');
  const [link, setLink] = useState<Printer | null>(null);
  const busy = useRef(false);
  /** ما قيل للخادم آخرَ مرّة — فلا يُعاد «لم يُطبع» كلَّ خمس ثوانٍ */
  const told = useRef<Paper>('ok');
  /** ما طُبع هنا ولم يُسلَّم بعد: إن أُلغي وجب أن يعرف المطبخ */
  const kept = useRef(new Set<string>());
  const where = useRef(place);
  where.current = place;

  const failed = useCallback(
    (reason: unknown) => {
      if (reason instanceof ApiError && reason.status === 401) gone();
      else setError(reason);
    },
    [gone],
  );
  const learn = useCallback((fresh: DeviceOrder) => {
    // اعتُذر عنه من هذه الشاشة: من أمامها يعرف، فلا ورقةَ إلغاء. وما أُلغي من الهاتف أو من الزبون تُطبع له
    if (isOver(fresh)) kept.current.delete(fresh.id);
    setOrders((was) => (was === null ? was : isOver(fresh) ? was.filter((row) => row.id !== fresh.id) : was.map((row) => (row.id === fresh.id ? fresh : row))));
  }, []);

  /** يطبع بالترتيب، ويقف عند أوّل عطب: ما بعده ينتظر الورقَ نفسَه */
  const run = useCallback(
    async (rows: DeviceOrder[], stopped: DeviceOrder[]) => {
      if (busy.current || where.current === null) return;
      busy.current = true;
      try {
        for (const order of stopped) {
          const result = STATE[await print([cancelled(order)])];
          setPaper(result);
          if (result !== 'ok') return;
          kept.current.delete(order.id);
        }
        for (const order of rows) {
          const result = STATE[await print([kitchen(order), bag(order, where.current)])];
          setPaper(result);
          if (result === 'ok') {
            kept.current.add(order.id);
            learn(await device.printed(order.id, true));
          } else if (told.current !== result) {
            await device.printed(order.id, false);
          }
          told.current = result;
          if (result !== 'ok') return;
        }
      } catch (reason) {
        // طُبع ولم يصل الإقرار: يُعاد في الدورة التالية — ورقةٌ مكرّرةٌ أهونُ من طلبٍ لم يُطبع
        failed(reason);
      } finally {
        busy.current = false;
      }
    },
    [failed, learn],
  );

  const refresh = useCallback(async () => {
    setLink(printer());
    try {
      const rows = await device.orders('active');
      setOrders(rows);
      setError(null);
      const lost = [...kept.current].filter((id) => !rows.some((row) => row.id === id));
      let stopped: DeviceOrder[] = [];
      if (lost.length > 0) {
        const past = await device.orders('past', 50);
        for (const id of lost) {
          const order = past.find((row) => row.id === id);
          // سُلّم ⇒ لا ورقة
          if (order === undefined || (order.status !== 'cancelled' && order.status !== 'rejected')) kept.current.delete(id);
        }
        stopped = past.filter((row) => kept.current.has(row.id) && lost.includes(row.id));
      }
      const waiting = rows.filter((row) => row.needs_print);
      if (waiting.length > 0 || stopped.length > 0) void run(waiting, stopped);
      else {
        const now = printer();
        setPaper((was) => (now?.allowed ? (was === 'none' ? 'ok' : was) : 'none'));
      }
    } catch (reason) {
      failed(reason);
    }
  }, [failed, run]);
  usePolling(refresh, 5000);

  const beat = useCallback(async () => {
    try {
      setPlace(await device.heartbeat(facts()));
    } catch (reason) {
      failed(reason);
    }
  }, [failed]);
  usePolling(beat, 30_000);

  // طابعةٌ وُصلت ولم يُؤذن لها بعد: يُسأل النظامُ مرّةً لكلِّ وصلة
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (link === null) asked.current = null;
    else if (!link.allowed && asked.current !== link.name) {
      asked.current = link.name;
      void askPrinter().then(() => setLink(printer()));
    }
  }, [link]);

  const here = useMemo(() => {
    const rank = (order: DeviceOrder) => (order.status === 'placed' ? 0 : order.captain_arrived_at ? 1 : 2);
    return (orders ?? []).filter(inStore).sort((a, b) => rank(a) - rank(b) || a.placed_at.localeCompare(b.placed_at));
  }, [orders]);
  useRing(here.some((order) => order.status === 'placed'), true);

  const ready = here.filter((order) => order.status === 'ready').map((order) => String(order.order_no));
  const preparing = here.filter((order) => order.status === 'accepted' || order.status === 'preparing').map((order) => String(order.order_no));
  const face = JSON.stringify(ready.length + preparing.length > 0 ? { kind: 'ready', ready, preparing } : { kind: 'idle', store: place?.store_name ?? '' });
  useEffect(() => {
    if (place !== null) second(JSON.parse(face));
  }, [face, place]);
  useEffect(() => () => void second(null), []);

  /** «اطبع ثانيةً» من هذه الشاشة */
  const again = useCallback(async (order: DeviceOrder): Promise<Paper> => {
    if (where.current === null) return 'bad';
    const result = STATE[await print([kitchen(order), bag(order, where.current)])];
    setPaper(result);
    return result;
  }, []);
  return { place, setPlace, orders, here, error, refresh, learn, paper, again };
}
