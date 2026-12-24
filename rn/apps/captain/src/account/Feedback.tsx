// **الملاحظة** (`/account/feedback` و`/account/feedback/mine`) بمنطق `screens/t2/FeedbackT2.tsx` و`ShareFeedbackT2.tsx` ونصوصِهما حرفاً:
// - والمفتاحُ `rate_prompt_captain` **مطفأ** ⇐ «أرسل ملاحظة» القديمة: نصٌّ (٢٠٠٠ حرف) ومعه إصدارُ التطبيق والمنصّة والمسار.
// - **مشتعلاً** ⇐ «شاركنا ملاحظاتك»: النوعُ (اقتراح · مشكلة · شكر) والنصُّ (١٠٠٠ حرف) ومعه نسخةُ التطبيق وطرازُ الجهاز وحدَهما، ثمّ
//   «ملاحظاتي» بحالها (وصلت · قيد المتابعة · تمّ الرد) وردِّ الدعم.
//
// «أرفق صورة شاشة» في القديمة: من منتقي ملفّات النظام (`../files.ts` — مكتبةٌ مجّانيّةٌ بلا إذن)، مصغَّرتُها والزرُّ «أزل الصورة»، وتُصغَّر قبل الإرسال.

import { useEffect, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { App } from '@capacitor/app';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, Field, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listMyFeedback, sendFeedback, type FeedbackKind, type FeedbackState, type MyFeedback } from '@/api/endpoints';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';

import { IMAGE_TYPES, type PickedFile, asUpload, pickFile, shrinkImage } from '../files';

const FEEDBACK_APP = 'driver' as const;
const OLD_MAX = 2000;
const NEW_MAX = 1000;

const KINDS: { key: FeedbackKind; label: string }[] = [
  { key: 'suggestion', label: tr('اقتراح') },
  { key: 'problem', label: tr('مشكلة') },
  { key: 'thanks', label: tr('شكر') },
];
const KIND_LABEL: Record<FeedbackKind, string> = { suggestion: tr('اقتراح'), problem: tr('مشكلة'), thanks: tr('شكر') };
const STATE_LABEL: Record<FeedbackState, string> = { new: tr('وصلت'), in_progress: tr('قيد المتابعة'), replied: tr('تمّ الرد') };

/** إصدارُ الحزمة المثبَّتة — والشاشاتُ هنا جزءٌ منها فلا «حزمةَ شاشاتٍ» ثانية. **واسمُ الإصدار فارغٌ في الجسر الآن** (`bridge/capacitor/app.ts`)
 *  فيُرسل رقمُ البناء وحدَه (`2110`) لا «`+2110`» — قِيس على S21 (2110). */
async function appVersion(): Promise<string | undefined> {
  try {
    const info = await App.getInfo();
    return (info.version ? `${info.version}+${info.build}` : info.build).slice(0, 40);
  } catch {
    return undefined;
  }
}

/** **طرازُ الجهاز** (`SM-G991B`) من ثوابت المنصّة — لا معرّفَ جهازٍ ولا شيءَ يعرّف صاحبه. */
function deviceModel(): string | undefined {
  const model = (Platform.constants as { Model?: unknown }).Model;
  return typeof model === 'string' && model.trim() ? model.trim().slice(0, 60) : undefined;
}

export function Feedback({ onBack }: { onBack: () => void }) {
  const { profile } = useDriver();
  const on = useFeature(profile?.user.country_code, 'rate_prompt_captain');
  const [mine, setMine] = useState<{ sent: boolean } | null>(null);

  if (!on) return <OldForm onBack={onBack} />;
  if (mine) return <Mine sent={mine.sent} onBack={() => setMine(null)} />;
  return <ShareForm onBack={onBack} onMine={(sent) => setMine({ sent })} />;
}

function Frame({ id, title, onBack, children }: { id: string; title: string; onBack: () => void; children: React.ReactNode }) {
  const ui = useUi();
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID={id}>
      <OrangeHeader testID="feedback-header">
        <View style={styles.head}>
          <IconButton testID="feedback-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="feedback-title">
            {title}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  );
}

function ErrorNote({ message }: { message: string | null }) {
  const ui = useUi();
  if (!message) return null;
  return (
    <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="feedback-error">
      <LineIcon name="alert" size={18} color={ui.c.danger} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {message}
      </Txt>
    </View>
  );
}

/** «أرسل ملاحظة» القديمة — تبقى كما هي حرفاً والمفتاحُ مطفأ. */
function OldForm({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [message, setMessage] = useState('');
  const [shot, setShot] = useState<PickedFile | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const busy = progress !== null;
  const ready = message.trim().length > 0 && !busy;

  const send = async () => {
    if (!ready) return;
    setError(null);
    setProgress(0);
    try {
      await sendFeedback(
        { app: FEEDBACK_APP, message: message.trim(), app_version: await appVersion(), platform: Platform.OS, route: '/account/feedback' },
        // تُصغَّر إلى 1600 JPEG — وأيُّ تعثّرٍ يعيد الأصل لا يُسقط الإرسال
        shot ? asUpload((await shrinkImage(shot, { quality: 0.85, name: 'screenshot.jpg' })).file) : null,
        { onProgress: setProgress },
      );
      setSent(true);
      setMessage('');
      setShot(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسالُ الملاحظة — أعد المحاولة'));
    } finally {
      setProgress(null);
    }
  };

  return (
    <Frame id="captain-feedback" title={tr('أرسل ملاحظة')} onBack={onBack}>
      {sent ? (
        <View style={[styles.card, styles.center, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityRole="summary" testID="feedback-done">
          <View style={[styles.medal, { backgroundColor: ui.c.successSoft }]}>
            <LineIcon name="check" size={26} color={ui.c.success} />
          </View>
          <Txt v="title" color={ui.c.text} center>
            {tr('وصلت ملاحظتك — شكراً لك')}
          </Txt>
          <Txt v="label" color={ui.c.muted} center>
            {tr('يقرؤها فريقُ TAXO ويعمل بها. يمكنك إرسالُ غيرها متى شئت.')}
          </Txt>
          <Button testID="feedback-again" label={tr('أرسل ملاحظةً أخرى')} kind="soft" onPress={() => setSent(false)} style={styles.wide} />
        </View>
      ) : (
        <>
          <Txt v="label" color={ui.c.muted}>
            {tr('رأيُك أو خللٌ رأيتَه أو فكرةٌ تريدها — اكتبها هنا وتصل فريقَ TAXO مباشرة، ومعها إصدارُ التطبيق ليُعرف ما كنتَ تستعمل.')}
          </Txt>
          <Field
            testID="feedback-text"
            label={tr('ملاحظتك')}
            value={message}
            onChangeText={setMessage}
            editable={!busy}
            maxLength={OLD_MAX}
            placeholder={tr('ما الذي حدث؟ ما الذي توقّعتَه؟')}
            multiline
          />
          <Txt v="caption" color={ui.c.muted} style={styles.count} testID="feedback-count">
            {`${message.length}/${OLD_MAX}`}
          </Txt>
          {shot ? (
            <>
              <Image source={{ uri: shot.uri }} resizeMode="cover" style={[styles.thumb, { borderColor: ui.c.line }]} accessibilityLabel={tr('صورة الشاشة المرفقة')} testID="feedback-thumb" />
              <Button testID="feedback-shot-remove" label={tr('أزل الصورة')} kind="soft" disabled={busy} onPress={() => setShot(null)} />
            </>
          ) : (
            <Button
              testID="feedback-shot"
              label={tr('أرفق صورة شاشة (اختياري)')}
              kind="soft"
              icon="plus"
              disabled={busy}
              onPress={() => void pickFile(IMAGE_TYPES).then((picked) => (picked ? setShot(picked) : undefined), () => undefined)}
            />
          )}
          <ErrorNote message={error} />
          <Button testID="feedback-send" label={busy ? tr('يُرسل… {0}٪', { 0: progress ?? 0 }) : tr('أرسل')} disabled={!ready} onPress={() => void send()} />
        </>
      )}
    </Frame>
  );
}

/** «شاركنا ملاحظاتك» — خلف مفتاح التقييم. */
function ShareForm({ onBack, onMine }: { onBack: () => void; onMine: (sent: boolean) => void }) {
  const ui = useUi();
  const [kind, setKind] = useState<FeedbackKind>('suggestion');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = message.trim().length > 0 && !busy;

  const send = async () => {
    if (!ready) return;
    setError(null);
    setBusy(true);
    try {
      await sendFeedback(
        { app: FEEDBACK_APP, message: message.trim(), kind, app_version: await appVersion(), platform: Platform.OS, device_model: deviceModel() },
        null,
      );
      onMine(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إرسالُ الملاحظة — أعد المحاولة'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame id="captain-feedback" title={tr('شاركنا ملاحظاتك')} onBack={onBack}>
      <Txt v="label" color={ui.c.muted}>
        {tr('ملاحظتك بتوصل لفريق الدعم مباشرة، وما حدا غيرهم بشوفها.')}
      </Txt>
      <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel={tr('نوع الملاحظة')}>
        {KINDS.map((item) => (
          <Chip key={item.key} testID={`feedback-kind-${item.key}`} label={item.label} selected={kind === item.key} onPress={() => (busy ? undefined : setKind(item.key))} />
        ))}
      </View>
      <Field
        testID="feedback-text"
        label={tr('ملاحظتك')}
        value={message}
        onChangeText={setMessage}
        editable={!busy}
        maxLength={NEW_MAX}
        placeholder={tr('احكيلنا شو صار أو شو بتقترح…')}
        multiline
      />
      <Txt v="caption" color={ui.c.muted} style={styles.count} testID="feedback-count">
        {`${message.length} / ${NEW_MAX}`}
      </Txt>
      <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="feedback-privacy">
        <LineIcon name="help" size={18} color={ui.c.muted} />
        <Txt v="caption" color={ui.c.muted} style={styles.grow}>
          {tr('بنرفق معها نسخة التطبيق ونوع الجهاز بس، عشان نفهم المشكلة أسرع — بدون موقعك ولا أي بيانات ثانية.')}
        </Txt>
      </View>
      <ErrorNote message={error} />
      <Button testID="feedback-send" label={busy ? tr('يُرسل…') : tr('أرسل')} disabled={!ready} onPress={() => void send()} />
      <Press testID="feedback-mine" label={tr('ملاحظاتي')} onPress={() => onMine(false)} style={styles.link}>
        <Txt v="label" color={ui.c.accentText} center style={styles.strong}>
          {tr('ملاحظاتي')}
        </Txt>
      </Press>
    </Frame>
  );
}

function Mine({ sent, onBack }: { sent: boolean; onBack: () => void }) {
  const ui = useUi();
  const [rows, setRows] = useState<MyFeedback[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    listMyFeedback(FEEDBACK_APP)
      .then((value) => {
        if (live) setRows(value);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Frame id="captain-feedback-mine" title={tr('ملاحظاتي')} onBack={onBack}>
      {sent ? (
        <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} accessibilityRole="summary" testID="feedback-sent">
          <LineIcon name="check" size={18} color={ui.c.success} />
          <Txt v="label" color={ui.c.text} style={styles.grow}>
            {tr('وصلت ملاحظتك، شكراً إلك!')}
          </Txt>
        </View>
      ) : null}
      {failed ? (
        <Txt v="label" color={ui.c.muted} testID="feedback-mine-error">
          {tr('تعذّر تحميلُ ملاحظاتك — أعد المحاولة')}
        </Txt>
      ) : null}
      {rows === null && !failed ? <Skeleton height={120} round={radius.card} /> : null}
      {rows && rows.length === 0 ? (
        <Txt v="label" color={ui.c.muted} testID="feedback-mine-none">
          {tr('ما في ملاحظات لسّا.')}
        </Txt>
      ) : null}
      {(rows ?? []).map((row) => (
        <View key={row.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`feedback-item-${row.id}`}>
          <View style={styles.itemHead}>
            <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
              {row.kind ? KIND_LABEL[row.kind] : tr('ملاحظة')}
            </Txt>
            <View style={[styles.state, { backgroundColor: row.state === 'replied' ? ui.c.successSoft : ui.c.sunken }]}>
              <Txt v="caption" color={row.state === 'replied' ? ui.c.success : ui.c.muted} style={styles.strong}>
                {STATE_LABEL[row.state]}
              </Txt>
            </View>
          </View>
          <Txt v="label" color={ui.c.text}>
            {row.message}
          </Txt>
          {row.reply ? (
            <View style={[styles.reply, { backgroundColor: ui.c.sunken }]}>
              <Txt v="label" color={ui.c.text}>
                {`${tr('ردّ الدعم:')} ${row.reply}`}
              </Txt>
            </View>
          ) : null}
        </View>
      ))}
    </Frame>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  center: { alignItems: 'center' },
  thumb: { width: 120, height: 180, borderRadius: radius.field, borderWidth: 1, alignSelf: 'flex-start' },
  medal: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  wide: { alignSelf: 'stretch' },
  count: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: fonts.bold },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  state: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  reply: { borderRadius: radius.field, padding: space.lg },
});
