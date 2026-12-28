// **«طلبك قيد المراجعة»** (C03) بمنطق `screens/t2/PendingT2.tsx` ونصوصِها حرفاً: `GET /drivers/me/documents` عند الفتح، الخطُّ الزمنيُّ للمنتظِر
// وحدَه (استلمنا طلبك · مراجعة الوثائق · فحص المركبة إن كان مفتاحُ الدولة مشتعلاً · تفعيل الحساب)، حالُ كلِّ مستندٍ وسببُ رفضه وزرُّ إعادته،
// بابُ ما ينقص بشرطه، وتسجيلُ الخروج. وحالُ الرفض بلا خطٍّ زمنيٍّ يقول «جارٍ الآن» عمّا رُفض.
//
// **حيٌّ لا لقطة**: يُعاد قراءةُ الملف والمستندات عند العودة إلى المقدّمة وكلَّ ٣٠ ثانية — اعتمادُ المشرف يفتح الرئيسيّةَ بلا إعادة تشغيل.
// و«عرض الباقات» صفحةُ عرضٍ بلا شراء (`PlansPreview.tsx`).

import { useCallback, useEffect, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, type LineName, Press, Txt, useUi } from '@taxo/ui';

import { listDocuments } from '@/api/endpoints';
import type { DocumentType, DriverDocument } from '@/api/types';
import { useFeature } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE, digits } from '@/lib/utils';
import { DOC_LABEL } from '@/screens/Vehicle';

import { DURATION_T2 } from '../account/Subscription';
import { PlansPreview } from './PlansPreview';
import { useLivePulse } from './RegisterDocuments';

const DOC_ICON: Record<DocumentType, LineName> = {
  driving_license: 'card',
  national_id: 'account',
  vehicle_registration: 'garage',
  vehicle_photo: 'garage',
  vehicle_front: 'garage',
  vehicle_back: 'garage',
  vehicle_side_right: 'garage',
  vehicle_side_left: 'garage',
  vehicle_interior: 'garage',
  vehicle_plate: 'garage',
  profile_photo: 'account',
  taxi_licence: 'card',
};

const STATUS_LABEL = {
  approved: tr('مقبول'),
  rejected: tr('مرفوض'),
  pending: tr('قيد المراجعة'),
} as const;

const DAY = 24 * 60 * 60 * 1000;
const timeOf = (at: Date) => digits(at.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
const dateOf = (at: Date) => digits(at.toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }));

/** «اليوم · 09:12» — بخاناتٍ لاتينيّةٍ وساعةٍ بأربعٍ وعشرين */
function receivedAt(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = timeOf(at);
  if (at.getTime() >= today) return { day: tr('اليوم'), time };
  if (at.getTime() >= today - DAY) return { day: tr('أمس'), time };
  return { day: dateOf(at), time };
}

/** موعدُ الفحص: «غداً · 10:30» */
function appointmentAt(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = timeOf(at);
  if (at.getTime() >= today && at.getTime() < today + DAY) return { day: tr('اليوم'), time };
  if (at.getTime() >= today + DAY && at.getTime() < today + 2 * DAY) return { day: tr('غداً'), time };
  return { day: dateOf(at), time };
}

type Dot = 'done' | 'now' | 'later';

export function Pending({ onDocuments, onSignOut }: { onDocuments: () => void; onSignOut: () => void | Promise<void> }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { profile, refresh } = useDriver();
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  // ما ينقص للاعتماد — من الخلفيّة لا من قائمةٍ في الشاشة
  const [missing, setMissing] = useState<DocumentType[]>([]);
  const [plansOpen, setPlansOpen] = useState(false);

  const load = useCallback(
    () =>
      listDocuments()
        .then((response) => {
          setDocuments(response.documents);
          setMissing(response.awaiting_upload);
        })
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const closePlans = useCallback(() => setPlansOpen(false), []);
  useEffect(() => {
    if (!plansOpen) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closePlans();
      return true;
    });
    return () => sub.remove();
  }, [closePlans, plansOpen]);
  useLivePulse(() => {
    void load();
    return refresh();
  });

  const driver = profile?.driver ?? null;
  // «فحصُ المركبة» مفتاحُ دولة: مطفأٌ ⇐ لا خطوةَ فحصٍ ولا موعد
  const inspectionOn = useFeature(profile?.user.country_code, 'vehicle_inspection');
  const passed = Boolean(driver?.inspection_passed_at);
  const appointment = driver?.inspection_at ? appointmentAt(driver.inspection_at) : null;
  const reviewed = documents.length > 0 && missing.length === 0 && documents.every((document) => document.review_status === 'approved');
  const rejected = driver?.status === 'rejected';
  const received = driver ? receivedAt(driver.created_at) : null;

  const tone = (status: DriverDocument['review_status']) =>
    status === 'approved' ? { ink: ui.c.success, back: ui.c.successSoft } : status === 'rejected' ? { ink: ui.c.danger, back: ui.c.dangerSoft } : { ink: ui.c.warning, back: ui.c.warningSoft };

  const step = (dot: Dot, title: string, sub: string | null, last: boolean, testID: string) => (
    <View style={styles.step} testID={testID}>
      <View style={styles.rail}>
        <View
          style={[
            styles.dot,
            dot === 'done' ? { backgroundColor: ui.c.success, borderColor: ui.c.success } : dot === 'now' ? { backgroundColor: ui.c.accent, borderColor: ui.c.accent } : { backgroundColor: 'transparent', borderColor: ui.c.line },
          ]}
        >
          {dot === 'done' ? <LineIcon name="check" size={12} color={ui.c.ground} /> : null}
        </View>
        {last ? null : <View style={[styles.line, { backgroundColor: dot === 'done' ? ui.c.success : ui.c.line }]} />}
      </View>
      <View style={styles.stepText}>
        <Txt v="label" color={dot === 'later' ? ui.c.muted : ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        {sub ? (
          <Txt v="caption" color={dot === 'now' ? ui.c.accent : ui.c.muted}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </View>
  );

  if (plansOpen) return <PlansPreview onBack={closePlans} durations={DURATION_T2} />;
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-pending">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: insets.top + space.section, paddingBottom: insets.bottom + space.section }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.ring, { borderColor: rejected ? ui.c.danger : ui.c.accent, backgroundColor: rejected ? ui.c.dangerSoft : ui.c.sunken }]}>
          <LineIcon name={rejected ? 'alert' : 'history'} size={40} color={rejected ? ui.c.danger : ui.c.accent} />
        </View>

        <Txt v="title" color={ui.c.text} style={styles.center} testID="pending-title">
          {rejected ? tr('لم يُقبل طلبك') : tr('طلبك قيد المراجعة')}
        </Txt>
        <Txt v="body" color={ui.c.muted} style={styles.center} testID="pending-lede">
          {rejected ? tr('راجع أسباب رفض مستنداتك أدناه، ثم أعد رفعها.') : tr('نراجع وثائقك عادةً خلال 24 ساعة، ونرسل لك إشعاراً فور الاعتماد.')}
        </Txt>

        {/* الخطُّ الزمنيُّ للمنتظِر وحدَه — و«مراجعة الوثائق» تمّت حين لا ينقص مستندٌ ولا ينتظر، من القائمة المقروءة نفسِها */}
        {rejected ? null : (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="pending-steps">
            {step('done', tr('استلمنا طلبك'), received ? `${received.day} · ${received.time}` : null, false, 'pending-step-received')}
            {step(reviewed ? 'done' : 'now', tr('مراجعة الوثائق'), reviewed ? tr('اعتُمدت وثائقُك') : tr('جارٍ الآن'), false, 'pending-step-review')}
            {inspectionOn
              ? step(
                  passed ? 'done' : appointment ? 'now' : 'later',
                  tr('فحص المركبة'),
                  passed
                    ? tr('اجتزتَ الفحص')
                    : appointment
                      ? `${appointment.day} · ${appointment.time}${driver?.inspection_place ? ` — ${driver.inspection_place}` : ''}`
                      : tr('نحدد موعدك بعد اعتماد الوثائق'),
                  false,
                  'pending-step-inspection',
                )
              : null}
            {step('later', tr('تفعيل الحساب'), null, true, 'pending-step-activate')}
          </View>
        )}

        <View style={[styles.hint, { backgroundColor: ui.c.sunken }]} testID="pending-hint">
          <LineIcon name="help" size={18} color={ui.c.text} />
          <Txt v="label" color={ui.c.text} style={styles.grow}>
            {tr('لن تصلك طلبات قبل الاعتماد وتفعيل اشتراك.')}
          </Txt>
        </View>

        {documents.length > 0 ? (
          <View style={styles.docs} testID="pending-docs">
            {documents.map((document) => {
              const paint = tone(document.review_status);
              return (
                <View key={document.id} style={[styles.doc, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`pending-doc-${document.doc_type}`}>
                  <View style={styles.docRow}>
                    <View style={[styles.docIcon, { backgroundColor: paint.back }]}>
                      <LineIcon name={DOC_ICON[document.doc_type]} size={18} color={paint.ink} />
                    </View>
                    <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                      {DOC_LABEL[document.doc_type]}
                    </Txt>
                    <View style={[styles.chip, { backgroundColor: paint.back }]}>
                      <Txt v="caption" color={paint.ink} style={styles.strong} testID={`pending-doc-${document.doc_type}-state`}>
                        {STATUS_LABEL[document.review_status]}
                      </Txt>
                    </View>
                  </View>
                  {/* سببُ الرفض هو ما يجعل إعادةَ الرفع مجدية */}
                  {document.review_note ? (
                    <Txt v="caption" color={ui.c.danger} testID={`pending-doc-${document.doc_type}-note`}>
                      {document.review_note}
                    </Txt>
                  ) : null}
                  {document.review_status === 'rejected' ? (
                    <Button
                      testID={`pending-doc-${document.doc_type}-redo`}
                      label={tr('أعد رفع «{0}»', { 0: DOC_LABEL[document.doc_type] })}
                      kind="soft"
                      size="md"
                      onPress={onDocuments}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* البابُ إلى ما ينقص بشرطه — قاعدةٌ بلا بابٍ ليست قاعدة */}
        {missing.length > 0 || rejected ? (
          <Button testID="pending-complete" label={rejected ? tr('أعد رفع المستندات') : tr('أكمِل ما ينقص')} kind="primary" size="lg" onPress={onDocuments} />
        ) : null}

        {/* لمن ينتظر لا لمن رُفض */}
        {rejected ? null : <Button testID="pending-plans" label={tr('عرض الباقات')} kind="soft" size="md" onPress={() => setPlansOpen(true)} />}

        <Press testID="pending-signout" label={tr('تسجيل الخروج')} onPress={() => void onSignOut()} style={styles.signout}>
          <Txt v="label" color={ui.c.muted} style={styles.strong}>
            {tr('تسجيل الخروج')}
          </Txt>
        </Press>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: space.page, gap: space.xl },
  strong: { fontFamily: fonts.bold },
  center: { textAlign: 'center' },
  ring: { width: 104, height: 104, borderRadius: 52, borderWidth: 4, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xl },
  step: { flexDirection: 'row', gap: space.lg },
  rail: { alignItems: 'center', width: 22 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 22 },
  stepText: { flex: 1, minWidth: 0, paddingBottom: space.lg },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  docs: { gap: space.md },
  doc: { borderRadius: radius.card, borderWidth: 1, padding: space.lg, gap: space.md },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  docIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 4 },
  signout: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
