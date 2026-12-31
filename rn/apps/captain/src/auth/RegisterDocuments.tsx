// **التسجيل — «المركبة» ثمّ «الوثائق»** (`/register/documents`) بمنطق `screens/RegisterDocuments.tsx` ونصوصِها حرفاً. الخطوتان الوحيدتان
// بعد فتح الحساب: الرفعُ يحتاج جلسة.
//
// **النداءاتُ كما في الأصل وبترتيبها**: `GET /drivers/me/documents` عند الفتح، وكلُّ وثيقةٍ تُرفع **لحظةَ اختيارها** (مصغَّرةً، بنسبتها وإلغائها
// وتاريخ انتهائها)، **والمركبةُ لا تُنشأ إلا بالزرّ الأخير** — `POST /drivers/me/vehicles` ثمّ `PATCH /drivers/me` للـalias إن كُتب ثمّ إعادةُ
// قراءة الملف. فخطوةُ «المركبة» تحفظ ما كُتب في الشاشة ولا تنادي شيئاً، وتفحصه بالقواعد المنشورة قبل أن تمضي، ثمّ يُفحص ثانيةً قبل الإرسال.
//
// **ومن له مركبةٌ مسجَّلة** (جاء من «قيد المراجعة» ليكمل ما ينقص) يبدأ من «الوثائق»، **ولا يُعرض عليه نموذجُ مركبةٍ ولا زرُّ إرسال** ينشئان
// مركبةً ثانية — ورجوعُه إلى حيث جاء.
//
// **المطلوبُ من الخادم لا من قائمةٍ هنا** (`required` / `awaiting_upload` / `hidden`)، والباقي يُوسم «اختياري».
//
// **ما اختلف ويُقال**: الكابتنُ الجديد في خطوة «المركبة» بلا سهم رجوع (لا خطوةَ قبلها تُعاد، وزرُّ النظام يُخرج من التطبيق كما في الأصل).

import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, type LineName, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { addVehicle, listDocuments, updateDriver, uploadDocument } from '@/api/endpoints';
import type { DocumentType } from '@/api/types';
import { useConfig } from '@/lib/config';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { hasCliqPayout } from '@/lib/payout';
import { checkForm, rulesFor } from '@/lib/validation';
import { useVehicleCatalog } from '@/lib/vehicle-catalog';
import { vehicleYears } from '@/lib/vehicle-options';

import { type PickedFile, RECEIPT_TYPES, asUpload, describeShrink, pickFile, shrinkImage } from '../files';
import { CheckFile } from '../CheckFile';
import { AuthHeader, Banner, DateBoxes } from './parts';
import { SIGNUP_STEPS } from './Register';
import { ColorField } from './ColorCatalog';
import { MakeField, ModelField, PLATE_PARTS, PlateField, YearField } from './VehiclePickers';

const DOC_LABEL: Record<DocumentType, string> = {
  driving_license: tr('رخصة القيادة'),
  national_id: tr('الهوية الشخصية'),
  vehicle_registration: tr('رخصة المركبة والتأمين'),
  // مهجورٌ ولا يُعرض — بقي للصفوف القديمة
  vehicle_photo: tr('صورة المركبة'),
  vehicle_front: tr('المركبة من الأمام'),
  vehicle_back: tr('المركبة من الخلف'),
  vehicle_side_right: tr('الجانب الأيمن'),
  vehicle_side_left: tr('الجانب الأيسر'),
  vehicle_interior: tr('من الداخل'),
  vehicle_plate: tr('لوحة المركبة'),
  profile_photo: tr('الصورة الشخصية'),
  taxi_licence: tr('رخصة التاكسي'),
};

/** ما يُقرأ تحت اسم كلِّ صورة: سطرٌ يقول ما المطلوب يوفّر رفضاً وإعادة */
const DOC_HINT: Partial<Record<DocumentType, string>> = {
  profile_photo: tr('وجهُك واضحاً — يراها الراكب قبل الرحلة'),
  vehicle_front: tr('الواجهة كاملةً واللوحة ظاهرة'),
  vehicle_back: tr('الخلف كاملاً واللوحة ظاهرة'),
  vehicle_side_right: tr('الجانب الأيمن كاملاً'),
  vehicle_side_left: tr('الجانب الأيسر كاملاً'),
  vehicle_interior: tr('المقاعد الأمامية والخلفية'),
  vehicle_plate: tr('اللوحة وحدها، واضحةَ الأرقام'),
};

/** الوثائقُ أوّلاً (والصورةُ الشخصيّةُ أوّلُها: هي التي يراها الراكب) ثمّ صورُ المركبة */
const PAPERS: DocumentType[] = ['profile_photo', 'driving_license', 'national_id', 'vehicle_registration'];
const VEHICLE_PHOTOS: DocumentType[] = ['vehicle_front', 'vehicle_back', 'vehicle_plate', 'vehicle_side_right', 'vehicle_side_left', 'vehicle_interior'];
const ORDER: DocumentType[] = [...PAPERS, ...VEHICLE_PHOTOS];

/** ما له تاريخُ انتهاءٍ مطبوعٌ على الورقة نفسِها — والباقي لا خانةَ له */
const EXPIRING: DocumentType[] = ['driving_license', 'national_id', 'vehicle_registration'];

const DOC_ICON: Partial<Record<DocumentType, LineName>> = {
  profile_photo: 'account',
  driving_license: 'card',
  national_id: 'account',
  vehicle_registration: 'note',
  taxi_licence: 'card',
};

/** حقولُ المركبة كما تسمّيها الخلفيّة — خطأٌ يسمّي واحداً منها يُعرض تحته في «المركبة» */
const VEHICLE_FIELDS = ['make', 'model', 'year', 'color', 'plate_number'];

type Stage = 'vehicle' | 'documents';
type DocState = 'pending' | 'approved' | 'refused' | 'missing';

const PULSE_MS = 30_000;

/** **حيٌّ لا لقطة** (`lib/live-refresh`): تُعاد القراءةُ عند العودة إلى المقدّمة وكلَّ ٣٠ ثانيةً والشاشةُ ظاهرة — رفضُ وثيقةٍ أو اعتمادُها يظهر بلا إعادة فتح */
export function useLivePulse(refresh: () => unknown, enabled = true): void {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    const run = () => {
      if (AppState.currentState !== 'active') return;
      try {
        const result = latest.current();
        if (result && typeof (result as Promise<unknown>).catch === 'function') (result as Promise<unknown>).catch(() => undefined);
      } catch {
        // قراءةٌ تتعثّر لا تُسقط الشاشة — والنبضُ التالي يعيدها
      }
    };
    const listener = AppState.addEventListener('change', (next) => {
      if (next === 'active') run();
    });
    const timer = setInterval(run, PULSE_MS);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, [enabled]);
}

export function RegisterDocuments({ onBack }: { onBack?: () => void }) {
  const ui = useUi();
  const { config } = useConfig();
  const { profile, refresh } = useDriver();
  const cliqPayout = hasCliqPayout(profile?.user.country_code);
  const catalog = useVehicleCatalog(profile?.user.country_code);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('');
  const [plate, setPlate] = useState('');
  const [alias, setAlias] = useState('');

  // أمسجَّلةٌ له مركبةٌ قبل أن يفتح الشاشة؟ — يُقرأ مرّةً حين يُعرف الملف، ولا يتبدّل بعد إنشاء المركبة هنا
  const [returning, setReturning] = useState<boolean | null>(() => (profile ? (profile.vehicles ?? []).length > 0 : null));
  useEffect(() => {
    if (returning === null && profile) setReturning((profile.vehicles ?? []).length > 0);
  }, [profile, returning]);
  const [chosen, setChosen] = useState<Stage | null>(null);
  const stage: Stage = chosen ?? (returning ? 'documents' : 'vehicle');

  const [uploaded, setUploaded] = useState<Set<DocumentType>>(new Set());
  const [approved, setApproved] = useState<Set<DocumentType>>(new Set());
  // ما على الكابتن أن يرفعه — المرفوعُ المنتظِرُ مراجعةً لا يُوسم «مطلوب»
  const [required, setRequired] = useState<DocumentType[]>([]);
  const [requiredAll, setRequiredAll] = useState<DocumentType[]>([]);
  const [hidden, setHidden] = useState<Set<DocumentType>>(new Set());
  const [rejections, setRejections] = useState<Partial<Record<DocumentType, string | null>>>({});
  const [uploading, setUploading] = useState<DocumentType | null>(null);
  const [progress, setProgress] = useState(0);
  const uploadAbort = useRef<AbortController | null>(null);
  // آخرُ محاولةٍ فاشلةٍ تبقى محفوظةً ليكون للخطأ زرٌّ لا نصٌّ وحدَه
  const [retry, setRetry] = useState<{ doc: DocumentType; file: PickedFile; message: string } | null>(null);
  const [checking, setChecking] = useState<{ doc: DocumentType; file: PickedFile } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shrunkNote, setShrunkNote] = useState<Partial<Record<DocumentType, string>>>({});
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [expiry, setExpiry] = useState<Partial<Record<DocumentType, string>>>({});

  const loadDocuments = useCallback(
    () =>
      listDocuments()
        .then((response) => {
          setUploaded(new Set(response.documents.map((item) => item.doc_type)));
          setApproved(new Set(response.documents.filter((item) => item.review_status === 'approved').map((item) => item.doc_type)));
          setRequired(response.awaiting_upload);
          setRequiredAll(response.required);
          setHidden(new Set(response.hidden ?? []));
          const notes: Partial<Record<DocumentType, string | null>> = {};
          for (const item of response.documents) {
            if (item.review_status === 'rejected') notes[item.doc_type] = item.review_note;
          }
          setRejections(notes);
        })
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);
  // ولا يُقرأ أثناء رفعٍ جارٍ فلا تقفز الحالُ تحت يدِه
  useLivePulse(loadDocuments, uploading === null);

  // الخطوةُ الجديدةُ تُفتح من أعلاها
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [stage]);

  // حدُّ السنة من القاعدة المنشورة لا من هنا
  const yearRule = rulesFor(config?.validation, 'vehicle_create').year;
  const yearOptions = vehicleYears(typeof yearRule?.min === 'number' ? yearRule.min : 1990, typeof yearRule?.max === 'number' ? yearRule.max : 2100);

  async function send(docType: DocumentType, file: PickedFile) {
    setUploading(docType);
    setProgress(0);
    setError(null);
    setRetry(null);
    const controller = new AbortController();
    uploadAbort.current = controller;
    try {
      // يُصغَّر قبل أن يخرج: حدُّ الخادم 2 م.ب وصورةُ الهاتف تزيد عليه
      const shrunk = await shrinkImage(file);
      await uploadDocument(docType, asUpload(shrunk.file), { onProgress: setProgress, signal: controller.signal, expiresOn: expiry[docType] });
      // يُقال بعد نجاح الرفع لا قبله
      setShrunkNote((current) => ({ ...current, [docType]: describeShrink(shrunk) ?? undefined }));
      setUploaded((current) => new Set(current).add(docType));
      // الجديدُ ينتظر المراجعةَ من جديد — ولو كانت التي قبله معتمدة
      setApproved((current) => {
        const next = new Set(current);
        next.delete(docType);
        return next;
      });
      setRequired((current) => current.filter((item) => item !== docType));
      setRejections((current) => {
        const next = { ...current };
        delete next[docType];
        return next;
      });
    } catch (caught) {
      // من ألغى يعرف أنه ألغى — ورسالةٌ حمراءُ بعده تجعله يظنّ شيئاً انكسر
      if ((caught as Error)?.name === 'AbortError') return;
      setRetry({ doc: docType, file, message: caught instanceof ApiError ? caught.message : tr('تعذّر رفع الملف') });
    } finally {
      uploadAbort.current = null;
      setUploading(null);
      setProgress(0);
    }
  }

  async function pick(docType: DocumentType) {
    if (uploading !== null) return;
    let picked: PickedFile | null;
    try {
      picked = await pickFile(RECEIPT_TYPES);
    } catch {
      return;
    }
    // **يراها قبل أن تُرسل** (أمرُ المالك ٣١/١٢) — والإرسالُ بزرّه
    if (picked) setChecking({ doc: docType, file: picked });
  }

  const missing = ORDER.filter((doc) => required.includes(doc) && !uploaded.has(doc));
  const missingAll = requiredAll.filter((doc) => !uploaded.has(doc) || doc in rejections).length;
  const vehicleReady = Boolean(make.trim() && model.trim() && year.trim() && color.trim() && plate.replace(/-/g, '').trim());
  const plateClean = () => plate.replace(/^-+|-+$/g, '').trim();

  /** تحقّقٌ فوريٌّ بالقواعد المنشورة قبل رحلة الشبكة — ونصُّه نصُّ الخلفيّة بعينه */
  function vehicleRejection() {
    return checkForm(rulesFor(config?.validation, 'vehicle_create'), { make, model, year, color, plate_number: plateClean() });
  }

  function toDocuments() {
    if (!vehicleReady) return;
    const rejected = vehicleRejection();
    if (rejected) {
      setFieldError(rejected);
      return;
    }
    setFieldError(null);
    setChosen('documents');
  }

  async function submit() {
    if (sending.current) return;
    const rejected = vehicleRejection();
    if (rejected) {
      setFieldError(rejected);
      setError(null);
      setChosen('vehicle');
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(null);
    setFieldError(null);
    try {
      await addVehicle({ make: make.trim(), model: model.trim(), year: Number(year), color: color.trim(), plate_number: plateClean() });
      if (cliqPayout && alias.trim()) await updateDriver({ cliq_alias: alias.trim() });
      // الملفُّ صار بمركبة ⇒ التطبيقُ يرسم «قيد المراجعة» وحدَه
      await refresh();
    } catch (caught) {
      if (caught instanceof ApiError) {
        const field = caught.field('field');
        if (field && (VEHICLE_FIELDS.includes(field) || field === 'cliq_alias')) {
          // تحت حقله — حقولُ المركبة في خطوتها فيُعاد إليها، والـalias هنا
          setFieldError({ field, message: caught.message });
          setError(null);
          if (field !== 'cliq_alias') setChosen('vehicle');
        } else {
          setFieldError(null);
          setError(caught.message);
        }
      } else {
        setFieldError(null);
        setError(tr('تعذّر الاتصال بالخادم — تحقّق من شبكتك ثم أعد المحاولة'));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const errorFor = (field: string) => (fieldError?.field === field ? fieldError.message : null);
  const stateOf = (doc: DocumentType): DocState => (doc in rejections ? 'refused' : approved.has(doc) ? 'approved' : uploaded.has(doc) ? 'pending' : 'missing');

  function renderRow(doc: DocumentType) {
    const state = stateOf(doc);
    // «اختياري» تُقال، و«مطلوب» للناقص وحدَه — والقائمةُ من الخلفيّة
    const optional = requiredAll.length > 0 && !requiredAll.includes(doc);
    const tag = optional ? tr('اختياري') : required.includes(doc) && !uploaded.has(doc) ? tr('مطلوب') : null;
    const note = rejections[doc];
    const sub = DOC_HINT[doc] ?? (state === 'missing' ? tr('صورة أو PDF') : null);
    const mine = uploading === doc;
    const frame = state === 'refused' ? ui.c.danger : state === 'missing' ? ui.c.line : 'transparent';
    return (
      <View key={doc} style={styles.docItem} testID={`reg-doc-${doc}`}>
        <Press
          testID={`reg-doc-${doc}-open`}
          label={DOC_LABEL[doc]}
          disabled={uploading !== null}
          onPress={() => void pick(doc)}
          style={[styles.doc, { backgroundColor: ui.c.surface, borderColor: frame, borderStyle: state === 'missing' ? 'dashed' : 'solid' }]}
        >
          <View style={[styles.docIcon, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name={DOC_ICON[doc] ?? 'garage'} size={22} color={ui.c.accent} />
          </View>
          <View style={styles.grow}>
            <View style={styles.docTitle}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {DOC_LABEL[doc]}
              </Txt>
              {tag ? (
                <Txt v="caption" color={optional ? ui.c.muted : ui.c.accent} style={styles.strong} testID={`reg-doc-${doc}-tag`}>
                  {tag}
                </Txt>
              ) : null}
            </View>
            {sub ? (
              <Txt v="caption" color={ui.c.muted}>
                {sub}
              </Txt>
            ) : null}
            {shrunkNote[doc] ? (
              <Txt v="caption" color={ui.c.success} testID={`reg-doc-${doc}-shrunk`}>
                {shrunkNote[doc]}
              </Txt>
            ) : null}
          </View>
          {/* حبّةُ الحال — الكلمةُ مكتوبةٌ دائماً، فاللونُ لا يحمل المعنى وحدَه */}
          {mine ? (
            <Txt v="label" color={ui.c.text} style={styles.strong} testID={`reg-doc-${doc}-pct`}>
              {tr('{0}٪', { 0: progress })}
            </Txt>
          ) : state === 'approved' ? (
            <View style={[styles.chip, { backgroundColor: ui.c.successSoft }]}>
              <LineIcon name="check" size={14} color={ui.c.success} />
              <Txt v="caption" color={ui.c.success} style={styles.strong} testID={`reg-doc-${doc}-state`}>
                {tr('معتمدة')}
              </Txt>
            </View>
          ) : state === 'pending' ? (
            <View style={[styles.chip, { backgroundColor: ui.c.warningSoft }]}>
              <Txt v="caption" color={ui.c.warning} style={styles.strong} testID={`reg-doc-${doc}-state`}>
                {tr('قيد المراجعة')}
              </Txt>
            </View>
          ) : state === 'refused' ? (
            <View style={styles.refused}>
              <View style={[styles.chip, { backgroundColor: ui.c.dangerSoft }]}>
                <Txt v="caption" color={ui.c.danger} style={styles.strong} testID={`reg-doc-${doc}-state`}>
                  {tr('مرفوضة')}
                </Txt>
              </View>
              <Txt v="caption" color={ui.c.accent} style={styles.strong}>
                {tr('أعد الرفع')}
              </Txt>
            </View>
          ) : (
            <LineIcon name="plus" size={20} color={ui.c.muted} />
          )}
        </Press>

        {state === 'refused' && note ? <Banner text={note} testID={`reg-doc-${doc}-note`} /> : null}

        {retry?.doc === doc && !uploading ? (
          <Banner text={retry.message} testID={`reg-doc-${doc}-failed`}>
            <Button testID={`reg-doc-${doc}-retry`} label={`${tr('أعد رفع «')}${DOC_LABEL[retry.doc]}»`} kind="soft" size="md" onPress={() => void send(retry.doc, retry.file)} />
          </Banner>
        ) : null}

        {mine ? (
          <View style={styles.progress}>
            {/* شريطُ تقدّمٍ يقول «يتقدّم»، لا دوّامةٌ تقول «انتظر» */}
            <View
              style={[styles.bar, { backgroundColor: ui.c.sunken }]}
              accessibilityRole="progressbar"
              accessibilityLabel={tr('رفع {0}', { 0: DOC_LABEL[doc] })}
              accessibilityValue={{ min: 0, max: 100, now: progress }}
            >
              <View style={[styles.barFill, { backgroundColor: ui.c.accent, width: `${progress}%` }]} />
            </View>
            <Press testID={`reg-doc-${doc}-cancel`} label={tr('إلغاء')} onPress={() => uploadAbort.current?.abort()} style={styles.link}>
              <Txt v="label" color={ui.c.danger} style={styles.strong}>
                {tr('إلغاء')}
              </Txt>
            </Press>
          </View>
        ) : null}

        {/* التاريخُ يُملأ **قبل** الرفع فيذهب معه في الطلب نفسِه */}
        {EXPIRING.includes(doc) ? (
          <View style={styles.expiry}>
            <Txt v="caption" color={ui.c.muted}>
              {tr('تنتهي في')}
            </Txt>
            <DateBoxes
              testID={`reg-doc-${doc}-expiry`}
              label={tr('تنتهي في — {0}', { 0: DOC_LABEL[doc] })}
              value={expiry[doc] ?? ''}
              future
              onChange={(value) => setExpiry((current) => ({ ...current, [doc]: value || undefined }))}
            />
          </View>
        ) : null}
      </View>
    );
  }

  const plateCountry = profile?.user.country_code ?? 'JO';

  if (stage === 'vehicle') {
    return (
      <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-register-vehicle">
        <AuthHeader testID="register-header" title={tr('بيانات المركبة')} sub={tr('أدخل بيانات مركبتك')} step={4} total={SIGNUP_STEPS} onBack={onBack} />
        <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('الصانع')}
            </Txt>
            <MakeField
              makes={catalog.rows}
              value={make}
              invalid={Boolean(errorFor('make'))}
              onChange={(next) => {
                // طرازُ شركةٍ أخرى لا يبقى — كان يُرسل «كيا كامري»
                if (next !== make) setModel('');
                setMake(next);
              }}
            />
            <FieldError text={errorFor('make')} testID="vehicle-make-error" />
          </View>

          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('الطراز')}
            </Txt>
            <ModelField makes={catalog.rows} make={make} value={model} invalid={Boolean(errorFor('model'))} onChange={setModel} />
            <FieldError text={errorFor('model')} testID="vehicle-model-error" />
          </View>

          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('سنة الصنع')}
            </Txt>
            <YearField years={yearOptions} value={year} invalid={Boolean(errorFor('year'))} onChange={setYear} />
            <FieldError text={errorFor('year')} testID="vehicle-year-error" />
          </View>

          <ColorField value={color} error={errorFor('color')} onChange={setColor} />

          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted}>
              {tr('رقم اللوحة')}
            </Txt>
            <PlateField value={plate} parts={PLATE_PARTS[plateCountry] ?? [2, 6]} invalid={Boolean(errorFor('plate_number'))} onChange={setPlate} />
            <FieldError text={errorFor('plate_number')} testID="vehicle-plate-error" />
          </View>

          {/* الفئةُ لا تُختار هنا: يعيّنها فريقُ TAXO — ويُقال ذلك قبل أن يبحث عنها */}
          <Txt v="caption" color={ui.c.muted} testID="vehicle-category-note">
            {tr('فئةُ مركبتك يحدّدها فريقُ TAXO عند مراجعتها، من طرازها وسنة صنعها وصورها.')}
          </Txt>

          <Button testID="vehicle-next" label={tr('التالي')} kind="primary" size="lg" disabled={!vehicleReady} onPress={toDocuments} />
        </ScrollView>
      </View>
    );
  }

  const shownDocs = ORDER.filter((doc) => !hidden.has(doc) || doc in rejections);
  const doneCount = requiredAll.length - missingAll;
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-register-documents">
      <CheckFile
        file={checking?.file ?? null}
        title={checking ? DOC_LABEL[checking.doc] : ''}
        onClose={() => setChecking(null)}
        onAgain={() => {
          const doc = checking?.doc;
          setChecking(null);
          if (doc) void pick(doc);
        }}
        onSend={(file) => {
          const doc = checking?.doc;
          setChecking(null);
          if (doc) void send(doc, file);
        }}
      />
      <AuthHeader
        testID="register-header"
        title={tr('رفع الوثائق')}
        sub={tr('قم برفع المستندات المطلوبة لإكمال عملية التحقق')}
        step={5}
        total={SIGNUP_STEPS}
        // الرجوعُ إلى «المركبة» — ومن جاء ليكمل وثائقه يعود إلى حيث جاء
        onBack={returning ? onBack : () => setChosen('vehicle')}
      />
      <ScrollView ref={scroll} style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* التقدّمُ أعلى: المطلوبُ المرفوعُ من المطلوب كلِّه — والقائمةُ من الخلفيّة */}
        {requiredAll.length > 0 ? (
          <View style={styles.progress} accessibilityRole="summary" testID="reg-docs-progress">
            <View style={[styles.bar, { backgroundColor: ui.c.sunken }]}>
              <View style={[styles.barFill, { backgroundColor: ui.c.accent, width: `${Math.round((doneCount / requiredAll.length) * 100)}%` }]} />
            </View>
            <Txt v="label" color={ui.c.text} style={styles.strong} testID="reg-docs-count">{`${doneCount}/${requiredAll.length}`}</Txt>
          </View>
        ) : null}

        <View style={styles.docs}>{shownDocs.map(renderRow)}</View>

        {returning || !cliqPayout ? null : (
          <Field
            testID="reg-cliq-alias"
            label={tr('حساب CliQ للسحب')}
            hint={tr('عليه تستلم تحويلات السحب — تأكد من مطابقته لبنكك.')}
            value={alias}
            onChangeText={setAlias}
            autoCapitalize="none"
            autoCorrect={false}
            textAlign="left"
            error={errorFor('cliq_alias') ?? undefined}
          />
        )}

        {error ? <Banner text={error} testID="reg-docs-error" /> : null}

        {returning ? null : (
          <>
            {/* لا تُفعَّل إلا وكلُّ المطلوب مرفوع */}
            <Button
              testID="reg-submit"
              label={busy ? tr('لحظة…') : tr('إرسال للمراجعة')}
              kind="primary"
              size="lg"
              busy={busy}
              disabled={busy || !vehicleReady || missing.length > 0}
              onPress={() => void submit()}
            />
            <Txt v="caption" color={ui.c.muted} style={styles.center} testID="reg-after">
              {missing.length > 0 ? tr('أكمل الوثائق الناقصة ليتفعّل الإرسال.') : tr('لا يُعتمد الكابتن قبل مراجعة الإدارة للمستندات.')}
            </Txt>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function FieldError({ text, testID }: { text: string | null; testID: string }) {
  const ui = useUi();
  if (!text) return null;
  return (
    <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID={testID}>
      {text}
    </Txt>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  block: { gap: space.sm },
  strong: { fontFamily: fonts.bold },
  center: { textAlign: 'center' },
  docs: { gap: space.lg },
  docItem: { gap: space.md },
  doc: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 72, borderRadius: radius.card, borderWidth: 1.5, padding: space.lg },
  docIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  docTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 4 },
  refused: { alignItems: 'flex-end', gap: 4 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  bar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  expiry: { gap: space.sm },
});
