// **محادثةُ الرحلة** — لوحٌ يصعد من الأسفل فوق شاشة الرحلة (SPEC §٦٦): الرسائلُ، ثمّ **ملصقاتُ نشمي** بضغطةٍ واحدة، ثمّ خانةُ الكتابة.
// رسمٌ وحدَه: القراءةُ والإرسالُ والأحداثُ الحيّة عند الشاشة التي تفتحه (`useTripChat` في كلِّ تطبيق).
//
// **الملصقُ رسالةٌ نصّيّةٌ عاديّة نصُّها العبارةُ المعتمدةُ نفسُها** (الأمرُ الخامس ٢٥/١٢، البند ٨): فمن كان على نسخةٍ لا تعرف
// الملصقاتِ يقرؤها نصّاً. و`stickerArt` يقرّر الرسمَ هنا: مطفأً (دولةٌ لم تُشعل نشمي، أو كابتنٌ يقود) تُرسم العبارةُ فقاعةَ نصٍّ كغيرها.
// **لا صوتَ ولا نافذةَ تُفتح وحدَها** — اللوحُ يفتحه صاحبُه بزرّ «رسالة».

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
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
  testID?: string;
}

export function ChatSheet({ open, onClose, title, lines, loading, notice, canWrite, closedText, error, maxChars, stickers, stickerArt, onSend, testID = 'chat' }: ChatSheetProps) {
  const ui = useUi();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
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
    <Sheet open={open} onClose={onClose} title={title} testID={`${testID}-sheet`}>
      <View style={styles.body}>
        <ScrollView ref={list} style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID={`${testID}-list`}>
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

        {canWrite ? (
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
  body: { gap: space.lg },
  list: { maxHeight: 300 },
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
});
