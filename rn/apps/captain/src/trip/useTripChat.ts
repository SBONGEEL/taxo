// **محادثةُ الرحلة — قراءتُها وإرسالُها وأحداثُها الحيّة** (SPEC §٦٦). من منطق التطبيق الحاليّ (`lib/comms.tsx`) ما يخصّ المحادثةَ
// وحدَها؛ المكالمةُ لم تُبنَ هنا. **نسخةُ الكابتن من الملفّ نفسِه في تطبيق الراكب** — والفرقُ الوحيد كتابةُ الوقت.
//
// القواعدُ كما هي: **فتحُ المحادثة (`GET /rides/{id}/chat`) يعلّم رسائلَ الطرف الآخر مقروءةً ويخبره** — فلا يُطلب إلا واللوحُ
// مفتوح. والرسائلُ الحيّة من المقبس القائم (`onTripComms`) لا من مقبسٍ ثانٍ. وما لم يُقرأ يُعدّ واللوحُ مغلق ويُصفَّر حين يُفتح.
// **ولا شيءَ يُفتح على شاشة الكابتن وحدَه**: رسالةٌ تصل واللوحُ مغلقٌ تزيد العدّادَ فقط.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatLine } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getTripChat, reportTripChat, sendTripChat } from '@/api/endpoints';
import type { ChatMessage, ChatReportReason, ChatThread, CommsSide } from '@/api/types';
import { tr } from '@/lib/i18n';
import { onTripComms } from '@/lib/trip-comms';
import { DISPLAY_LOCALE } from '@/lib/utils';

function clock(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

export function useTripChat(rideId: string | null, open: boolean, side: CommsSide) {
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [extra, setExtra] = useState<ChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const load = useCallback(async () => {
    if (rideId === null) return;
    try {
      const next = await getTripChat(rideId);
      setThread(next);
      setExtra([]);
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر فتح المحادثة — تحقّق من الاتصال.'));
    }
  }, [rideId]);

  // رحلةٌ أخرى ⇒ محادثةٌ أخرى
  useEffect(() => {
    setThread(null);
    setExtra([]);
    setUnread(0);
    setError(null);
  }, [rideId]);

  useEffect(() => {
    if (!open || rideId === null) return;
    setUnread(0);
    setLoading(true);
    void load().finally(() => setLoading(false));
  }, [open, rideId, load]);

  useEffect(() => {
    if (rideId === null) return undefined;
    return onTripComms((event) => {
      if (event.ride_id !== rideId) return;
      if (event.type === 'chat_message') {
        if (event.message.sender_role === side) return;
        // مفتوحٌ ⇒ يُعاد الفتحُ ليُعلَّم مقروءاً ويُخبَر الطرفُ الآخر؛ مغلقٌ ⇒ يُعدّ
        if (openRef.current) void load();
        else setUnread((count) => count + 1);
      } else if (event.type === 'chat_read' && openRef.current) {
        void load();
      }
    });
  }, [rideId, side, load]);

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      if (rideId === null) return false;
      setError(null);
      try {
        const message = await sendTripChat(rideId, text);
        setExtra((list) => [...list, message]);
        return true;
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر الإرسال — تحقّق من الاتصال وأعد المحاولة.'));
        return false;
      }
    },
    [rideId],
  );

  /** «أبلغ» على رسالة الطرف الآخر — يعيد نصَّ الخطأ أو `null` إن وصل البلاغ */
  const report = useCallback(
    async (messageId: string, reason: ChatReportReason, note: string): Promise<string | null> => {
      if (rideId === null) return tr('تعذّر إرسال البلاغ — أعد المحاولة.');
      try {
        await reportTripChat(rideId, messageId, reason, note.trim() ? note.trim() : null);
        return null;
      } catch (caught) {
        return caught instanceof ApiError ? caught.message : tr('تعذّر إرسال البلاغ — أعد المحاولة.');
      }
    },
    [rideId],
  );

  const lines = useMemo<ChatLine[]>(() => {
    const known = new Set((thread?.messages ?? []).map((message) => message.id));
    return [...(thread?.messages ?? []), ...extra.filter((message) => !known.has(message.id))].map((message) => ({
      id: message.id,
      mine: message.mine,
      body: message.body,
      time: clock(message.created_at),
      read: message.read_at !== null,
    }));
  }, [thread, extra]);

  return { thread, lines, unread, error, loading, send, report };
}
