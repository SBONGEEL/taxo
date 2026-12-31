// **«الوثائق»** (`/account/vehicle` — «المركبة والمستندات») بمنطق `screens/t2/VehicleT2.tsx` و`useVehicleScreen` ونصوصِهما حرفاً: «X من Y سارية»
// وشريطُها للمطلوب وحدَه، «الاستقبال متوقف» من حال الكابتن، صفُّ كلِّ وثيقةٍ بحالها من صفِّها (لم يُرفع · رُفعت · مرفوضٌ بسببه ·
// سارية حتى · تنتهي خلال · انتهى في)، سطرُ الاستبدال، والمركبةُ ببياناتها ومَن يقرّر فئتَها.
//
// **والحالُ من الصفّ لا من هنا**: التعليقُ عند الانتهاء يفعله الخادم لا هذه الشاشة.
//
// **الرفع**: الصفُّ يفتح منتقي ملفّات النظام (`../files.ts`)، والصورةُ تُصغَّر قبل الرفع (حدُّ الخادم 2 م.ب) ويُقال ما وقع.
// **ما لم يُبنَ بعدُ ويُقال**: تعديلُ بيانات المركبة
// (بمنتقيات الصنع والطراز التي في شاشة التسجيل — تُبنى معها فلا يصير للمركبة اسمان).

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { listDocuments, uploadDocument } from '@/api/endpoints';
import type { DocumentType, DriverDocument, DriverDocuments } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { REQUIRED_DOCUMENTS } from '@/lib/documents';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { CATEGORY_LABEL } from '@/lib/rideFormat';
import { useSession } from '@/lib/session';
import { digits } from '@/lib/utils';
import { DOC_LABEL, REVIEW_LABEL } from '@/screens/Vehicle';
import { countDays } from '@/screens/t2/count';

import { VehicleEdit } from './VehicleEdit';
import { CheckFile } from '../CheckFile';
import { type PickedFile, RECEIPT_TYPES, asUpload, describeShrink, pickFile, shrinkImage } from '../files';

/** أيقونةُ كلِّ نوع — وصورُ المركبة بالمركبة: صورةٌ تُلتقط لا وثيقةٌ تُحمل */
const DOC_ICON: Record<DocumentType, LineName> = {
  driving_license: 'card',
  national_id: 'account',
  vehicle_registration: 'note',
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

/** صورُ المركبة — زرُّها «ارفع صورة»، والوثائقُ «ارفع الوثيقة» */
const PHOTO = new Set<DocumentType>([
  'vehicle_photo',
  'vehicle_front',
  'vehicle_back',
  'vehicle_side_right',
  'vehicle_side_left',
  'vehicle_interior',
  'vehicle_plate',
  'profile_photo',
]);

/** عتبةُ «تنتهي خلال»: أبعدُ عتبات التنبيه في الخادم (30 · 7 · 1) — فما يُرسم كهرمانيّاً هنا هو ما وصل الكابتنَ إشعارُه */
const EXPIRING_DAYS = 30;

type Tone = 'ok' | 'warn' | 'danger' | 'off';

interface DocView {
  tone: Tone;
  sub: string;
  /** يُعدّ في «X من Y سارية»: مقبولٌ لم ينتهِ — وما ينتهي قريباً ما زال سارياً */
  valid: boolean;
  end: 'valid' | 'pending' | 'renew' | 'upload';
  /** إطارٌ أحمر: ما يوقف الاستقبالَ أو يمنع الاعتماد */
  alarm: boolean;
  note: string | null;
}

/** «2028-03-14» ← «14/03/2028» — من النصّ لا من `Date`: تاريخٌ بلا ساعةٍ لا ينزاح بمنطقة الجهاز */
function dmyOfDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** لحظةُ الرفع بيوم الجهاز */
function dmyOfInstant(iso: string): string {
  const at = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(at.getDate())}/${pad(at.getMonth() + 1)}/${at.getFullYear()}`;
}

/** الأيّامُ من اليوم إلى تاريخ — موجبٌ لما بعده وسالبٌ لما قبله (يومُ الجهاز) */
function daysUntil(iso: string, today: Date): number {
  const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / 86_400_000);
}

function viewOf(docType: DocumentType, document: DriverDocument | undefined, today: Date): DocView {
  if (!document) {
    return {
      tone: 'off',
      // الاختياريّةُ تُقال اختياريّة — رخصةُ التاكسي لمن يعمل بتاكسي مرخَّص، لا نقصٌ عند غيره
      sub: REQUIRED_DOCUMENTS.includes(docType) ? tr('لم يُرفع') : tr('اختياريّة — لمن يعمل بتاكسي مرخَّص'),
      valid: false,
      end: 'upload',
      alarm: false,
      note: null,
    };
  }
  const uploaded = tr('رُفعت {0}', { 0: dmyOfInstant(document.updated_at) });
  if (document.review_status === 'pending') {
    return { tone: 'off', sub: uploaded, valid: false, end: 'pending', alarm: false, note: null };
  }
  if (document.review_status === 'rejected') {
    // وسببُ الرفض بنصّ المشرف — سطرٌ أحمرُ تحت الصفّ
    return { tone: 'danger', sub: REVIEW_LABEL.rejected.text, valid: false, end: 'upload', alarm: true, note: document.review_note };
  }
  if (!document.expires_on) {
    return { tone: 'ok', sub: uploaded, valid: true, end: 'valid', alarm: false, note: null };
  }
  const left = daysUntil(document.expires_on, today);
  const date = dmyOfDate(document.expires_on);
  if (left <= 0) {
    const since = left === 0 ? tr('اليوم') : tr('منذ {0}', { 0: countDays(-left, true) });
    return {
      tone: 'danger',
      sub: tr('انتهى في {0}', { 0: date }),
      valid: false,
      end: 'upload',
      alarm: true,
      note: tr('انتهت صلاحية {0} {1} — لن تصلك طلبات حتى ترفع وثيقةً ساريةً ويعتمدها المشرف.', { 0: DOC_LABEL[docType], 1: since }),
    };
  }
  if (left <= EXPIRING_DAYS) {
    return { tone: 'warn', sub: tr('تنتهي خلال {0} · {1}', { 0: countDays(left, true), 1: date }), valid: true, end: 'renew', alarm: false, note: null };
  }
  return { tone: 'ok', sub: tr('سارية حتى {0}', { 0: date }), valid: true, end: 'valid', alarm: false, note: null };
}

export function Vehicle({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { profile, refresh } = useDriver();
  const { user } = useSession();
  const [state, setState] = useState<DriverDocuments | null>(null);
  const [busy, setBusy] = useState<DocumentType | null>(null);
  const [editing, setEditing] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState(await listDocuments());
  }, []);
  useEffect(() => {
    load().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة المستندات')));
  }, [load]);

  /** رفعُ مستندٍ يستبدل صفَّه ويعيد المعتمَدَ «قيد المراجعة» — من منتقي ملفّات النظام، والصورةُ تُصغَّر قبل الرفع */
  const [checking, setChecking] = useState<{ doc: DocumentType; file: PickedFile } | null>(null);
  const choose = async (docType: DocumentType) => {
    if (busy !== null) return;
    let picked;
    try {
      picked = await pickFile(RECEIPT_TYPES);
    } catch {
      return;
    }
    // **يراها قبل أن تُرسل** (أمرُ المالك ٣١/١٢)
    if (picked) setChecking({ doc: docType, file: picked });
  };
  const replace = async (docType: DocumentType, picked: PickedFile) => {
    if (busy !== null) return;
    setBusy(docType);
    setError(null);
    setDone(null);
    try {
      const shrunk = await shrinkImage(picked);
      const result = await uploadDocument(docType, asUpload(shrunk.file));
      await load();
      await refresh();
      // يُلحق بالرسالة ولا يأخذ سطراً ثانياً: خبرُ «عاد قيد المراجعة» هو الأهمّ
      const shrunkNote = describeShrink(shrunk);
      setDone(
        (result.approval_reverted ? tr('رُفع المستند — وحسابك عاد «قيد المراجعة» حتى تُراجَع الوثيقة') : tr('رُفع المستند — بانتظار المراجعة')) +
          (shrunkNote ? ` · ${shrunkNote}` : ''),
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الرفع'));
    } finally {
      setBusy(null);
    }
  };

  const vehicle = profile?.vehicles[0];
  // وثيقةٌ تشترطها فئةٌ مشتعلةٌ في سوقه (رخصةُ التاكسي لـ«تاكسي المدينة») — بعد المطلوب لا بينه، ولا تُرسم حيث لا فئةَ تشترطها
  const faces = useCountryConfig(user?.country_code)?.ride_categories ?? [];
  const extra = [...new Set(faces.flatMap((face) => (face.required_document ? [face.required_document] : [])))].filter(
    (type) => !REQUIRED_DOCUMENTS.includes(type),
  );
  // الوثائقُ ثمّ صورُ المركبة الستّ — ترتيبُ شاشة التسجيل نفسُه
  const types: DocumentType[] = [...REQUIRED_DOCUMENTS, ...extra];

  const today = new Date();
  const rows = types.map((docType) => ({
    docType,
    view: viewOf(
      docType,
      state?.documents.find((entry) => entry.doc_type === docType),
      today,
    ),
  }));
  // العدّادُ والشريطُ للمطلوب وحدَه — صفُّ رخصة التاكسي الاختياريّ لا يجعل «٩ من ١٠» لمن لا يحتاجها
  const required = rows.filter((row) => REQUIRED_DOCUMENTS.includes(row.docType));
  const valid = required.filter((row) => row.view.valid).length;
  // «الاستقبال متوقف» حالُ الكابتن لا حسابُ الشاشة: معلَّقٌ أو قيدُ المراجعة لا يصله طلب
  const stopped = profile !== null && profile.driver.status !== 'approved';

  const toneInk = (tone: Tone) => (tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : tone === 'danger' ? ui.c.danger : ui.c.muted);
  const toneBack = (tone: Tone) => (tone === 'ok' ? ui.c.successSoft : tone === 'warn' ? ui.c.warningSoft : tone === 'danger' ? ui.c.dangerSoft : ui.c.sunken);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-vehicle">
      <CheckFile
        file={checking?.file ?? null}
        title={checking ? DOC_LABEL[checking.doc] : ''}
        onClose={() => setChecking(null)}
        onAgain={() => {
          const doc = checking?.doc;
          setChecking(null);
          if (doc) void choose(doc);
        }}
        onSend={(file) => {
          const doc = checking?.doc;
          setChecking(null);
          if (doc) void replace(doc, file);
        }}
      />
      <OrangeHeader testID="vehicle-header">
        <View style={styles.head}>
          <IconButton testID="vehicle-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="vehicle-title">
            {tr('الوثائق')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {state ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="vehicle-sum">
            <View style={styles.line}>
              <Txt v="heading" color={ui.c.text} style={styles.grow} testID="vehicle-count">
                {`${digits(String(valid))} ${tr('من')} ${digits(String(required.length))} ${tr('سارية')}`}
              </Txt>
              {stopped ? (
                <View style={[styles.chip, { backgroundColor: ui.c.dangerSoft }]} testID="vehicle-stopped">
                  <Txt v="caption" color={ui.c.danger} style={styles.strong}>
                    {tr('الاستقبال متوقف')}
                  </Txt>
                </View>
              ) : null}
            </View>
            <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {required.map((row) => (
                <View key={row.docType} style={[styles.seg, { backgroundColor: row.view.tone === 'off' ? ui.c.line : toneInk(row.view.tone) }]} />
              ))}
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="vehicle-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {done ? (
          <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} accessibilityRole="summary" testID="vehicle-done">
            <LineIcon name="check" size={18} color={ui.c.success} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {done}
            </Txt>
          </View>
        ) : null}

        {state === null && !error ? (
          <View style={styles.stack} testID="vehicle-loading">
            <Skeleton height={90} round={radius.card} />
            <Skeleton height={76} round={radius.card} />
            <Skeleton height={76} round={radius.card} />
            <Skeleton height={76} round={radius.card} />
          </View>
        ) : null}

        {state ? (
          <View style={styles.stack} testID="vehicle-docs">
            {rows.map(({ docType, view }) => {
              const label = DOC_LABEL[docType];
              const upload = PHOTO.has(docType) ? tr('ارفع صورة') : tr('ارفع الوثيقة');
              return (
                <View key={docType} style={styles.docWrap}>
                  {/* الصفُّ كلُّه زرّ: «جدّد» و«ارفع الوثيقة» يُرسمان فيه، والساري وقيدُ المراجعة يُستبدلان منه */}
                  <Press
                    testID={`vehicle-doc-${docType}`}
                    label={`${label} — ${view.end === 'upload' ? tr('ارفع') : tr('استبدال الملف')}`}
                    disabled={busy !== null}
                    onPress={() => void choose(docType)}
                    style={[styles.doc, { backgroundColor: ui.c.surface, borderColor: view.alarm ? ui.c.danger : ui.c.line }]}
                  >
                    <View style={[styles.docIcon, { backgroundColor: toneBack(view.tone) }]}>
                      <LineIcon name={DOC_ICON[docType]} size={20} color={view.tone === 'off' ? ui.c.text : toneInk(view.tone)} />
                    </View>
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                        {label}
                      </Txt>
                      <Txt v="caption" color={view.tone === 'warn' ? ui.c.warning : ui.c.muted} testID={`vehicle-doc-${docType}-sub`}>
                        {view.sub}
                      </Txt>
                    </View>
                    {busy === docType ? (
                      <Txt v="label" color={ui.c.muted} testID={`vehicle-doc-${docType}-busy`}>
                        …
                      </Txt>
                    ) : view.end === 'valid' ? (
                      <View style={[styles.chip, { backgroundColor: ui.c.successSoft }]}>
                        <Txt v="caption" color={ui.c.success} style={styles.strong}>
                          {tr('سارية')}
                        </Txt>
                      </View>
                    ) : view.end === 'pending' ? (
                      <View style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
                        <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                          {REVIEW_LABEL.pending.text}
                        </Txt>
                      </View>
                    ) : (
                      <Txt v="caption" color={ui.c.accent} style={styles.strong}>
                        {view.end === 'renew' ? tr('جدّد') : upload}
                      </Txt>
                    )}
                  </Press>
                  {view.note ? (
                    <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} testID={`vehicle-doc-${docType}-note`}>
                      <LineIcon name="alert" size={18} color={ui.c.danger} />
                      <Txt v="caption" color={ui.c.text} style={styles.grow}>
                        {view.note}
                      </Txt>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* سطرُ الاستبدال بنصّه — ثمنُ الرفع يُقال قبل الرفع */}
        <Txt v="caption" color={ui.c.muted} testID="vehicle-fine">
          {tr('رفعُ مستندٍ من جديد يستبدل القديم ويعيده «قيد المراجعة». وإن كان حسابك معتمداً فسيعود قيد المراجعة حتى تُقبل الوثيقة الجديدة.')}
        </Txt>

        <Txt v="heading" color={ui.c.text}>
          {tr('المركبة')}
        </Txt>
        {vehicle ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="vehicle-car">
            <View style={styles.line}>
              <Txt v="heading" color={ui.c.text} style={styles.grow} numberOfLines={1} testID="vehicle-car-name">
                {`${vehicle.make} ${vehicle.model}`}
              </Txt>
              <View style={[styles.chip, { backgroundColor: ui.c.sunken }]}>
                <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                  {CATEGORY_LABEL[vehicle.category]}
                </Txt>
              </View>
            </View>
            <Pair label={tr('سنة الصنع')} value={digits(String(vehicle.year))} />
            <Pair label={tr('اللون')} value={vehicle.color} />
            {/* اللوحةُ معرّفٌ مطبوعٌ على المركبة — تُعرض كما هي */}
            <Pair label={tr('رقم اللوحة')} value={vehicle.plate_number} testID="vehicle-plate" />
            {/* الفئةُ قراءةً ومعها من يقرّرها — لا زرَّ لتغييرها لأنها ليست بيده */}
            <Txt v="caption" color={ui.c.muted} testID="vehicle-category-note">
              {vehicle.category_confirmed_at
                ? tr('فئةُ مركبتك يحدّدها فريقُ TAXO من طرازها وسنة صنعها وصورها.')
                : tr('فئةُ مركبتك مؤقّتة — تعمل كما هي حتى يؤكّدها فريقُ TAXO عند مراجعة مركبتك.')}
            </Txt>
            {/* صفاتُ المراجعة قراءةً — يضعها المشرف؛ ولا تُرسم ما دامت فارغة */}
            {vehicle.seats !== null && vehicle.seats !== undefined ? <Pair label={tr('المقاعد')} value={digits(String(vehicle.seats))} /> : null}
            {editing ? (
              <VehicleEdit
                vehicle={vehicle}
                approved={profile?.driver.status === 'approved'}
                onCancel={() => setEditing(false)}
                onSaved={(reverted) => {
                  setEditing(false);
                  if (reverted) setDone(tr('غُيّرت بياناتٌ في رخصة المركبة، فعاد حسابُك «قيد المراجعة» حتى يعتمدها المشرف — ولا تصلك طلباتٌ حتى ذلك.'));
                  void refresh();
                }}
              />
            ) : (
              <Button testID="vehicle-edit" label={tr('تعديل بيانات المركبة')} kind="soft" onPress={() => setEditing(true)} />
            )}
          </View>
        ) : (
          <Txt v="label" color={ui.c.muted} testID="vehicle-none">
            {tr('لا مركبة مسجّلة على حسابك. راجع الدعم لتسجيلها.')}
          </Txt>
        )}
      </ScrollView>
    </View>
  );
}

function Pair({ label, value, testID }: { label: string; value: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={styles.line} testID={testID}>
      <Txt v="label" color={ui.c.muted} style={styles.grow}>
        {label}
      </Txt>
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.md },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  strong: { fontFamily: fonts.bold },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  bar: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 6, borderRadius: 3 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  docWrap: { gap: space.sm },
  doc: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 72, borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.lg },
  docIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
