// **محادثةُ الرحلة** — لوحٌ يصعد من الأسفل فوق شاشة الرحلة (SPEC §٦٦): الرسائلُ، ثمّ **ملصقاتُ نشمي** بضغطةٍ واحدة، ثمّ خانةُ الكتابة.
// رسمٌ وحدَه: القراءةُ والإرسالُ والأحداثُ الحيّة عند الشاشة التي تفتحه (`useTripChat` في كلِّ تطبيق).
//
// **الملصقُ رسالةٌ نصّيّةٌ عاديّة نصُّها العبارةُ المعتمدةُ نفسُها** (الأمرُ الخامس ٢٥/١٢، البند ٨): فمن كان على نسخةٍ لا تعرف
// الملصقاتِ يقرؤها نصّاً. و`stickerArt` يقرّر الرسمَ هنا: مطفأً (دولةٌ لم تُشعل نشمي، أو كابتنٌ يقود) تُرسم العبارةُ فقاعةَ نصٍّ كغيرها.
// **لا صوتَ ولا نافذةَ تُفتح وحدَها** — اللوحُ يفتحه صاحبُه بزرّ «رسالة».

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';

import { Sheet } from './chrome';
import { NashmiSticker, isNashmiSticker } from './Nashmi';
import { Press, Txt } from './primitives';
import { Skeleton } from './states';
import { useUi } from './theme';

export interface ChatLine {
  id: string;
  mine: boolean;
  body: string;
  /** الوقتُ مكتوباً كما يُعرض */
  time: string;
  read: boolean;
}

export interface ChatSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  lines: ChatLine[];
  loading: boolean;
  /** سطرُ المراجعة من الخادم */
  notice?: string | null;
  /** أيُكتب فيها الآن؟ */
  canWrite: boolean;
  /** ما يُقال حين لا يُكتب فيها */
  closedText: string;
  error: string | null;
  maxChars: number;
  /** العباراتُ التي تُعرض ملصقاتٍ لهذا الطرف الآن — فارغةٌ فلا صفَّ ملصقات */
  stickers: readonly string[];
  /** أتُرسم العباراتُ المعتمدةُ ملصقاتٍ برأس نشمي؟ */
  stickerArt: boolean;
  /** يعيد صحيحاً إن أُرسلت */
  onSend: (text: string) => Promise<boolean>;
  /** **«أبلغ عن الرسالة»** — ضغطةٌ مطوَّلةٌ على رسالة الطرف الآخر، كما في التطبيق الحاليّ. يعيد نصَّ الخطأ أو `null` إن وصل البلاغ. */
  onReport?: (messageId: string, reason: ChatReportKey, note: string) => Promise<string | null>;
  testID?: string;
}

export type ChatReportKey = 'abuse' | 'harassment' | 'fraud' | 'other';
const REPORT_REASONS: { value: ChatReportKey; ar: string; fr: string }[] = [
  { value: 'abuse', ar: 'إساءة', fr: 'Insulte' },
  { value: 'harassment', ar: 'تحرّش', fr: 'Harcèlement' },
  { value: 'fraud', ar: 'احتيال', fr: 'Fraude' },
  { value: 'other', ar: 'غير ذلك', fr: 'Autre' },
];

export function ChatSheet({ open, onClose, title, lines, loading, notice, canWrite, closedText, error, maxChars, stickers, stickerArt, onSend, onReport, testID = 'chat' }: ChatSheetProps) {
  const ui = useUi();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // البلاغ: الرسالةُ المختارة ⇐ السببُ وسطرٌ اختياريّ ⇐ «وصل بلاغُك»
  const [reporting, setReporting] = useState<string | null>(null);
  const [reason, setReason] = useState<ChatReportKey>('abuse');
  const [note, setNote] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  useEffect(() => {
    if (!open) setReporting(null);
  }, [open]);
  const startReport = (id: string) => {
    setReporting(id);
    setReason('abuse');
    setNote('');
    setReportError(null);
    setReported(false);
  };
  const sendReport = async () => {
    if (reporting === null || !onReport || busy) return;
    setBusy(true);
    const failed = await onReport(reporting, reason, note);
    setBusy(false);
    setReportError(failed);
    if (failed === null) setReported(true);
  };
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const count = lines.length;
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => list.current?.scrollToEnd({ animated: false }), 60);
    return () => clearTimeout(timer);
  }, [open, count]);

  const send = async (body: string, typed: boolean) => {
    const clean = body.trim();
    if (clean === '' || busy) return;
    setBusy(true);
    const sent = await onSend(clean);
    setBusy(false);
    if (sent && typed) setText('');
  };

  return (
    <Sheet open={open} onClose={onClose} title={title} testID={`${testID}-sheet`} scroll={false}>
      <View style={styles.body}>
        <ScrollView ref={list} onLayout={() => list.current?.scrollToEnd({ animated: false })} style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID={`${testID}-list`}>
          {notice ? (
            <Txt color={ui.c.muted} center style={styles.notice} testID={`${testID}-notice`}>
              {notice}
            </Txt>
          ) : null}
          {loading && count === 0 ? <Skeleton height={44} round={radius.field} /> : null}
          {!loading && count === 0 ? (
            <Txt color={ui.c.muted} center style={styles.empty} testID={`${testID}-empty`}>
              {ui.pick('لا رسائل بعد', 'Aucun message')}
            </Txt>
          ) : null}
          {lines.map((line) => {
            const sticker = stickerArt && isNashmiSticker(line.body);
            return (
              <View key={line.id} style={[styles.line, { alignItems: line.mine ? 'flex-end' : 'flex-start' }]} testID={`${testID}-line-${line.mine ? 'mine' : 'theirs'}`}>
                {sticker ? (
                  <NashmiSticker label={line.body.trim()} size={104} testID={`${testID}-sticker`} />
                ) : !line.mine && onReport ? (
                  <Pressable
                    onLongPress={() => startReport(line.id)}
                    delayLongPress={550}
                    accessibilityHint={ui.pick('اضغط مطوّلاً للإبلاغ عن الرسالة', 'Appui long pour signaler')}
                    style={[styles.bubble, { backgroundColor: ui.c.sunken }]}
                    testID={`${testID}-bubble-theirs`}
                  >
                    <Txt style={styles.bubbleText}>{line.body}</Txt>
                  </Pressable>
                ) : (
                  <View style={[styles.bubble, { backgroundColor: line.mine ? MINE : ui.c.sunken }]}>
                    <Txt color={line.mine ? ON_MINE : undefined} style={styles.bubbleText}>
                      {line.body}
                    </Txt>
                  </View>
                )}
                <Txt color={ui.c.muted} style={styles.time}>
                  {line.mine && line.read ? `${line.time} · ${ui.pick('قُرئت', 'Lu')}` : line.time}
                </Txt>
              </View>
            );
          })}
        </ScrollView>

        {error ? (
          <Txt color={ui.c.danger} style={styles.error} testID={`${testID}-error`}>
            {error}
          </Txt>
        ) : null}

        {reporting !== null ? (
          <View style={[styles.report, { backgroundColor: ui.c.sunken }]} testID={`${testID}-report`}>
            {reported ? (
              <>
                <Txt style={styles.reportTitle} testID={`${testID}-report-done`}>
                  {ui.pick('وصل بلاغُك، وسيراجعه فريقُ TAXO.', 'Signalement reçu. L’équipe TAXO va l’examiner.')}
                </Txt>
                <Press testID={`${testID}-report-close`} onPress={() => setReporting(null)} label={ui.pick('تمّ', 'OK')} style={[styles.reportGo, { backgroundColor: ui.c.surface }]}>
                  <Txt style={styles.sendText}>{ui.pick('تمّ', 'OK')}</Txt>
                </Press>
              </>
            ) : (
              <>
                <Txt style={styles.reportTitle}>{ui.pick('أبلغ عن الرسالة', 'Signaler le message')}</Txt>
                <View style={styles.reasons}>
                  {REPORT_REASONS.map((option) => {
                    const on = option.value === reason;
                    return (
                      <Press
                        key={option.value}
                        testID={`${testID}-report-${option.value}`}
                        onPress={() => setReason(option.value)}
                        label={ui.pick(option.ar, option.fr)}
                        style={[styles.reason, { backgroundColor: on ? MINE : ui.c.surface }]}
                      >
                        <Txt color={on ? ON_MINE : undefined} style={styles.reasonText}>
                          {ui.pick(option.ar, option.fr)}
                        </Txt>
                      </Press>
                    );
                  })}
                </View>
                <TextInput
                  testID={`${testID}-report-note`}
                  value={note}
                  onChangeText={setNote}
                  maxLength={200}
                  placeholder={ui.pick('سطرٌ يوضّح ما وقع (اختياريّ)', 'Une ligne d’explication (facultatif)')}
                  placeholderTextColor={ui.c.muted}
                  style={[styles.reportNote, { color: ui.c.text, backgroundColor: ui.c.surface, textAlign: ui.direction === 'rtl' ? 'right' : 'left' }]}
                />
                {reportError ? (
                  <Txt color={ui.c.danger} style={styles.error}>
                    {reportError}
                  </Txt>
                ) : null}
                <View style={styles.reportActions}>
                  <Press testID={`${testID}-report-send`} disabled={busy} onPress={() => void sendReport()} label={ui.pick('أبلغ', 'Signaler')} outerStyle={styles.grow} style={[styles.reportGo, { backgroundColor: MINE, opacity: busy ? 0.5 : 1 }]}>
                    <Txt color={ON_MINE} style={styles.sendText}>
                      {ui.pick('أبلغ', 'Signaler')}
                    </Txt>
                  </Press>
                  <Press testID={`${testID}-report-cancel`} onPress={() => setReporting(null)} label={ui.pick('تراجع', 'Annuler')} outerStyle={styles.grow} style={[styles.reportGo, { backgroundColor: ui.c.surface }]}>
                    <Txt style={styles.sendText}>{ui.pick('تراجع', 'Annuler')}</Txt>
                  </Press>
                </View>
              </>
            )}
          </View>
        ) : canWrite ? (
          <>
            {stickers.length > 0 ? (
              <View style={styles.tray} testID={`${testID}-stickers`} accessibilityLabel={ui.pick('ملصقات نشمي', 'Autocollants')}>
                {stickers.map((label) => (
                  <Press key={label} testID={`${testID}-sticker-send`} disabled={busy} onPress={() => void send(label, false)} label={label} style={styles.trayItem}>
                    <NashmiSticker label={label} size={74} />
                  </Press>
                ))}
              </View>
            ) : null}
            <View style={[styles.inputRow, { backgroundColor: ui.c.sunken }]}>
              <TextInput
                testID={`${testID}-input`}
                value={text}
                onChangeText={setText}
                maxLength={maxChars}
                multiline
                placeholder={ui.pick('اكتب رسالة…', 'Écrire un message…')}
                placeholderTextColor={ui.c.muted}
                style={[styles.input, { color: ui.c.text, textAlign: ui.direction === 'rtl' ? 'right' : 'left' }]}
              />
              <Press testID={`${testID}-send`} disabled={busy || text.trim() === ''} onPress={() => void send(text, true)} label={ui.pick('إرسال', 'Envoyer')} style={[styles.send, { backgroundColor: MINE, opacity: busy || text.trim() === '' ? 0.45 : 1 }]}>
                <Txt color={ON_MINE} style={styles.sendText}>
                  {ui.pick('إرسال', 'Envoyer')}
                </Txt>
              </Press>
            </View>
          </>
        ) : (
          <Txt color={ui.c.muted} center style={styles.closed} testID={`${testID}-closed`}>
            {closedText}
          </Txt>
        )}
      </View>
    </Sheet>
  );
}

const MINE = '#F05A28';
/** النصُّ على البرتقاليّ داكنٌ دائماً */
const ON_MINE = '#14161A';

const styles = StyleSheet.create({
  // **القائمةُ وحدَها تنكمش** (S21، ٢٨/١٢): بلا هذا كانت لوحةُ المفاتيح تغطّي خانةَ الكتابة و«إرسال» متى كثرت الرسائل
  body: { gap: space.lg, flexShrink: 1 },
  list: { maxHeight: 300, flexShrink: 1 },
  listContent: { gap: space.md, paddingVertical: space.xs },
  notice: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 17 },
  empty: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, paddingVertical: space.xl },
  line: { gap: 2 },
  bubble: { maxWidth: '82%', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },
  bubbleText: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 21 },
  time: { fontFamily: fonts.medium, fontSize: 10.5, lineHeight: 15 },
  error: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  tray: { flexDirection: 'row', justifyContent: 'center', gap: space.md },
  trayItem: { borderRadius: 18 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, borderRadius: 24, paddingStart: 14, paddingEnd: 6, paddingVertical: 6 },
  input: { flex: 1, minHeight: 36, maxHeight: 96, fontFamily: fonts.medium, fontSize: 14.5, paddingVertical: 6 },
  send: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  closed: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, paddingVertical: space.md },
  grow: { flex: 1 },
  report: { borderRadius: radius.field, padding: space.lg, gap: space.md },
  reportTitle: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 21 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  reason: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reasonText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  reportNote: { minHeight: 44, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, fontFamily: fonts.medium, fontSize: 14 },
  reportActions: { flexDirection: 'row', gap: space.md },
  reportGo: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
