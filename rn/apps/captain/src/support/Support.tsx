// **طلباتي ومحادثات الدعم** — `/support` و`/support/:ticketId` و`/rides/:rideId/report` في الجرد. اللوحةُ ج لا ترسمها؛ فبُنيت بلغتها
// فوق منطق `screens/t2/SupportT2.tsx` نفسِه ونصوصِه حرفاً: «محادثة مع الدعم» و«نسيت شيئاً في السيارة» و«شكوى على هذه الرحلة».
//
// **بلا أرقام هواتف**: خيطُ المفقودات يجمع الراكبَ والكابتنَ وفريقَ الدعم، والخلفيّةُ ترفض رقماً أو رابطاً فيه. **والحالُ والقرارُ
// وسببُه** كما تصل من الخلفيّة. والخيطُ يُعاد قراءتُه كلَّ ثلاثين ثانيةً كما في الأصل.
//
// **نسخةُ الكابتن**: الملفُّ واحدٌ في التطبيقين الحاليَّين بفرق `APP` وحدَه — وهنا كذلك (`app: 'driver'`، وأنواعُ الشكوى أربعةٌ لا ستّة،
// و«نسيت شيئاً» للراكب وحدَه فلا يفتحها الكابتن).
//
// **إرفاقُ صورةٍ بالشكوى** من منتقي ملفّات النظام (`../files.ts`) — وتُرفع كما هي كما في الأصل.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, Field, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { getMyTicket, listMyTickets, openTicket, postTicketMessage, type MyTicket, type MyTicketDetail, type TicketKind } from '@/api/endpoints';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE } from '@/lib/utils';

import { IMAGE_TYPES, type PickedFile, asUpload, pickFile } from '../files';

const KIND_LABEL: Record<TicketKind, string> = {
  support: 'محادثة مع الدعم',
  lost_item: 'غرضٌ نسيته في السيارة',
  complaint: 'شكوى على رحلة',
};

const STATUS_LABEL: Record<string, string> = {
  open: 'مفتوح',
  in_review: 'قيد المراجعة',
  resolved: 'محسوم',
  rejected: 'مُغلق',
};

/** أنواعُ الشكوى التي يراها الكابتن (الأصلُ يصفّيها بالتطبيق: «السيارة» و«المسار» للراكب وحدَه) */
const CATEGORIES: { key: string; label: string }[] = [
  { key: 'behavior', label: 'السلوك' },
  { key: 'fare', label: 'الأجرة والدفع' },
  { key: 'safety', label: 'السلامة' },
  { key: 'other', label: 'أخرى' },
];

function when(iso: string): string {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }).format(new Date(iso));
}

function authorLabel(role: string, mine: 'user' | 'party'): string {
  if (role === 'staff') return tr('فريق الدعم');
  if (role === mine) return tr('أنت');
  return role === 'party' ? tr('الكابتن') : tr('الراكب');
}

function Head({ title, onBack, testID }: { title: string; onBack: () => void; testID: string }) {
  const ui = useUi();
  return (
    <OrangeHeader testID={`${testID}-header`}>
      <View style={styles.head}>
        <IconButton testID={`${testID}-back`} icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID={`${testID}-title`}>
          {title}
        </Txt>
      </View>
    </OrangeHeader>
  );
}

function ErrorNote({ message, testID }: { message: string | null; testID: string }) {
  const ui = useUi();
  if (!message) return null;
  return (
    <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID={testID}>
      <LineIcon name="alert" size={18} color={ui.c.danger} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {message}
      </Txt>
    </View>
  );
}

/** **طلباتي** — القائمةُ و«محادثة جديدة مع الدعم» */
export function SupportList({ onBack, onOpen }: { onBack: () => void; onOpen: (ticketId: string) => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<MyTicket[] | null>(null);
  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    listMyTickets()
      .then((list) => {
        if (live) setRows(list);
      })
      .catch((cause: Error) => {
        if (live) setError(cause.message);
      });
    return () => {
      live = false;
    };
  }, []);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const ticket = await openTicket({ app: 'driver', kind: 'support', body: body.trim() }, null);
      onOpen(ticket.id);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-support">
      <Head testID="support" title={tr('طلباتي ومحادثات الدعم')} onBack={onBack} />
      <ScrollView
        style={styles.grow}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {composing ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
            <Field
              testID="support-new-body"
              label={tr('اكتب سؤالك أو مشكلتك — يردّ عليك فريقُ الدعم هنا')}
              value={body}
              onChangeText={setBody}
              maxLength={2000}
              multiline
            />
            <Button testID="support-new-send" label={tr('أرسل')} kind="primary" busy={busy} disabled={busy || !body.trim()} onPress={() => void send()} />
          </View>
        ) : (
          <Button testID="support-new" label={tr('محادثة جديدة مع الدعم')} kind="primary" onPress={() => setComposing(true)} />
        )}
        <ErrorNote testID="support-error" message={error} />
        {rows === null && error === null ? (
          <View style={styles.stack} testID="support-loading">
            <Skeleton height={68} round={radius.card} />
            <Skeleton height={68} round={radius.card} />
          </View>
        ) : null}
        {rows !== null && rows.length === 0 ? (
          <View style={styles.empty} testID="support-empty">
            <LineIcon name="empty" size={30} color={ui.c.muted} />
            <Txt v="body" color={ui.c.muted} center>
              {tr('لا طلبات بعد.')}
            </Txt>
          </View>
        ) : null}
        {(rows ?? []).map((row, index) => (
          <Press
            key={row.id}
            testID={`support-row-${index}`}
            label={`${tr(KIND_LABEL[row.kind])} · ${tr(STATUS_LABEL[row.status] ?? row.status)}`}
            onPress={() => onOpen(row.id)}
            style={[styles.row, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
          >
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                {tr(KIND_LABEL[row.kind])}
              </Txt>
              <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                {`${tr(STATUS_LABEL[row.status] ?? row.status)} · ${when(row.last_message_at)}`}
              </Txt>
            </View>
            <LineIcon name="forward" size={18} color={ui.c.muted} />
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

/** **خيطُ الطلب** — الحالُ والقرارُ وسببُه، والرسائلُ، وخانةُ الردّ ما دام مفتوحاً */
export function SupportThread({ ticketId, onBack }: { ticketId: string; onBack: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<MyTicketDetail | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    getMyTicket(ticketId)
      .then(setData)
      .catch((cause: Error) => setError(cause.message));
  }, [ticketId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [load]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      setData(await postTicketMessage(ticketId, body.trim()));
      setBody('');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const active = data ? data.status === 'open' || data.status === 'in_review' : false;
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-support-thread">
      <Head testID="thread" title={data ? tr(KIND_LABEL[data.kind]) : '…'} onBack={onBack} />
      <ScrollView
        style={styles.grow}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {data === null && error === null ? (
          <View style={styles.stack} testID="thread-loading">
            <Skeleton height={40} round={radius.field} />
            <Skeleton height={96} round={radius.card} />
          </View>
        ) : null}
        {data ? (
          <View style={[styles.status, { backgroundColor: ui.c.sunken }]} testID="thread-status">
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {`${tr(STATUS_LABEL[data.status] ?? data.status)}${data.decision_reason ? ` — ${data.decision_reason}` : ''}`}
            </Txt>
          </View>
        ) : null}
        {data?.kind === 'lost_item' ? (
          <Txt v="label" color={ui.c.muted} testID="thread-hint">
            {tr('التواصلُ هنا وحدَه — بلا أرقام هواتف، وفريقُ الدعم يرى المحادثة.')}
          </Txt>
        ) : null}
        {(data?.messages ?? []).map((message, index) => {
          const mine = message.author_role === data?.my_role;
          return (
            <View
              key={message.id}
              testID={`thread-message-${index}`}
              style={[
                styles.message,
                mine ? styles.messageMine : styles.messageTheirs,
                { backgroundColor: mine ? ui.c.warningSoft : ui.c.surface, borderColor: ui.c.line },
              ]}
            >
              <Txt v="caption" color={ui.c.muted}>
                {`${authorLabel(message.author_role, data?.my_role ?? 'user')} · ${when(message.created_at)}`}
              </Txt>
              <Txt v="body" color={ui.c.text}>
                {message.body}
              </Txt>
            </View>
          );
        })}
        <ErrorNote testID="thread-error" message={error} />
        {active ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
            <Field testID="thread-body" label={tr('رسالتك')} value={body} onChangeText={setBody} maxLength={2000} multiline />
            <Button testID="thread-send" label={tr('أرسل')} kind="primary" busy={busy} disabled={busy || !body.trim()} onPress={() => void send()} />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** **بلاغٌ على رحلة** — «نسيت شيئاً في السيارة» أو «شكوى على هذه الرحلة» (بنوعها)، ثمّ خيطُه */
export function ReportRide({
  rideId,
  kind,
  onBack,
  onOpened,
}: {
  rideId: string;
  kind: 'lost_item' | 'complaint';
  onBack: () => void;
  /** فُتح الطلبُ — إلى خيطه (يحلّ محلَّ هذه الصفحة كما في الأصل) */
  onOpened: (ticketId: string) => void;
}) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const ticket = await openTicket(
        { app: 'driver', kind, body: body.trim(), ride_id: rideId, category: kind === 'complaint' ? (category ?? undefined) : undefined },
        photo ? asUpload(photo) : null,
      );
      onOpened(ticket.id);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const ready = body.trim().length > 0 && (kind !== 'complaint' || category !== null);
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-report">
      <Head testID="report" title={kind === 'lost_item' ? tr('نسيت شيئاً في السيارة') : tr('شكوى على هذه الرحلة')} onBack={onBack} />
      <ScrollView
        style={styles.grow}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {kind === 'lost_item' ? (
          <Txt v="label" color={ui.c.muted} testID="report-hint">
            {tr('صِف ما نسيته — يصل الكابتنَ وفريقَ الدعم، ويردّون عليك هنا بلا أرقام هواتف.')}
          </Txt>
        ) : (
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={tr('نوع الشكوى')} testID="report-categories">
            {CATEGORIES.map((item) => (
              <Chip key={item.key} testID={`report-category-${item.key}`} label={tr(item.label)} selected={category === item.key} onPress={() => setCategory(item.key)} />
            ))}
          </View>
        )}
        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
          <Field
            testID="report-body"
            label={kind === 'lost_item' ? tr('ما الذي نسيته؟ وأين كان في السيارة؟') : tr('ماذا حدث؟')}
            value={body}
            onChangeText={setBody}
            maxLength={2000}
            multiline
          />
          {kind === 'complaint' ? (
            <Press
              testID="report-photo"
              label={tr('أرفق صورة (اختياري)')}
              onPress={() => void pickFile(IMAGE_TYPES).then((picked) => (picked ? setPhoto(picked) : undefined), () => undefined)}
              style={[styles.photo, { borderColor: photo ? ui.c.success : ui.c.line }]}
            >
              <LineIcon name={photo ? 'check' : 'plus'} size={18} color={photo ? ui.c.success : ui.c.muted} />
              <Txt v="label" color={photo ? ui.c.text : ui.c.muted} numberOfLines={1} testID="report-photo-name">
                {photo ? photo.name : tr('أرفق صورة (اختياري)')}
              </Txt>
            </Press>
          ) : null}
          <Button testID="report-send" label={tr('أرسل')} kind="primary" busy={busy} disabled={busy || !ready} onPress={() => void send()} />
        </View>
        <ErrorNote testID="report-error" message={error} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg },
  stack: { gap: space.md },
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.section },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.lg, paddingHorizontal: space.xl },
  strong: { fontFamily: fonts.bold },
  status: { borderRadius: radius.field, paddingVertical: space.md, paddingHorizontal: space.lg },
  message: { maxWidth: '88%', borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.md, paddingHorizontal: space.lg, gap: 2 },
  messageMine: { alignSelf: 'flex-start' },
  messageTheirs: { alignSelf: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  photo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1, borderStyle: 'dashed', paddingVertical: space.lg },
});
