// **الطرد و«أحضر غرضي»** — منطقُ `screens/t2/ParcelT2.tsx` ونصوصُه حرفاً: الشروطُ بلفظ الخلفية ومربّعُ الإقرار بها، ثمّ الطرفُ الآخر
// (اسمُه ورقمُه وعنوانُه) ومن يدفع، وملخّصُ الطلب قبل «تأكيد». **ولا رسمَ ولا شرطَ يُكتب هنا**: كلاهما من تقدير الخلفية.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, Sheet, Txt, useUi } from '@taxo/ui';

import type { RideParcel } from '@/api/types';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { methodsPhrase } from '@/lib/payment';
import { useSession } from '@/lib/session';

import { PhoneField, usePhoneDraft } from './ForOther';
import { Check, Choice, Head, Hint } from './kit';

export interface ParcelSummary {
  from: string;
  to: string;
  fare: string | null;
  payment: string | null;
}

interface Props {
  open: boolean;
  /** شروطُ التقدير (`parcel_terms`) — و`null` ما دام يُحسب أو إن تعثّر */
  terms: string[] | null;
  failed: boolean;
  initial: RideParcel | null;
  /** «أحضر غرضي»: الغرضُ ومن يسلّمه وعنوانُ الاستلام — ولا «من يدفع» */
  fetch: boolean;
  summary: ParcelSummary;
  onSave: (next: RideParcel) => void;
  onClose: () => void;
}

export function ParcelSheet(props: Props) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title={props.fetch ? tr('أحضر غرضي') : tr('طرد')} testID="parcel-sheet">
      {props.open ? <Body {...props} /> : null}
    </Sheet>
  );
}

function Body({ terms, failed, initial, fetch, summary, onSave }: Props) {
  const ui = useUi();
  const { user } = useSession();
  const phone = usePhoneDraft(initial?.recipient_phone ?? null);
  const payPhrase = methodsPhrase(useCountryConfig(user?.country_code));
  const [accepted, setAccepted] = useState(initial?.accepted_terms ?? false);
  const [name, setName] = useState(initial?.recipient_name ?? '');
  const [address, setAddress] = useState(initial?.recipient_address ?? '');
  const [payer, setPayer] = useState<RideParcel['payer']>(initial?.payer ?? 'requester');
  const [item, setItem] = useState(initial?.item ?? '');

  // الزرُّ المعطَّلُ يقول ما ينقص — بترتيب الورقة من أعلاها
  const missing =
    terms === null
      ? failed
        ? tr('تعذّرت قراءة الشروط — أغلق الورقة وأعد المحاولة.')
        : tr('نقرأ الشروط…')
      : !accepted
        ? tr('وافق على الشروط أولاً')
        : fetch && item.trim().length < 2
          ? tr('اكتب ما الغرض')
          : name.trim().length < 2
            ? fetch
              ? tr('اكتب اسم المُسلِّم')
              : tr('اكتب اسم المستلم')
            : phone.full === null
              ? fetch
                ? tr('أدخل رقم المُسلِّم')
                : tr('أدخل رقم المستلم')
              : address.trim().length < 3
                ? fetch
                  ? tr('اكتب عنوان الاستلام')
                  : tr('اكتب عنوان التسليم')
                : null;

  const save = () => {
    if (phone.full === null) return;
    const base = { recipient_name: name.trim(), recipient_phone: phone.full, recipient_address: address.trim(), accepted_terms: true };
    onSave(fetch ? { ...base, payer: 'requester', fetch: true, item: item.trim() } : { ...base, payer });
  };

  return (
    <View style={styles.body}>
      {fetch ? <Hint icon="empty" text={tr('يأخذ الكابتنُ غرضك من حيث تقول ويوصله إليك.')} /> : null}
      <View style={[styles.box, { backgroundColor: ui.c.sunken }]}>
        <Txt style={styles.boxTitle}>{fetch ? tr('الشروط') : tr('شروط الطرد')}</Txt>
        {terms ? (
          terms.map((term) => (
            <Txt key={term} style={styles.term}>
              {`• ${term}`}
            </Txt>
          ))
        ) : (
          <Txt color={ui.c.muted} style={styles.term}>
            {failed ? tr('تعذّرت قراءة الشروط — أغلق الورقة وأعد المحاولة.') : tr('نقرأ الشروط…')}
          </Txt>
        )}
      </View>
      <Check testID="parcel-accept" on={accepted} disabled={terms === null} text={tr('قرأتُ الشروط وأوافق عليها')} onPress={() => setAccepted((value) => !value)} />
      {fetch ? (
        <>
          <Field testID="parcel-item" label={tr('ما الغرض؟')} value={item} maxLength={120} autoComplete="off" placeholder={tr('مثلاً: شاحن هاتف على طاولة المدخل')} onChangeText={setItem} />
          <Head text={tr('من يسلّمه للكابتن؟')} />
        </>
      ) : null}
      <Field testID="parcel-name" label={fetch ? tr('الاسم') : tr('اسم المستلم')} value={name} maxLength={80} autoComplete="off" placeholder={tr('الاسم كما يناديه الكابتن')} onChangeText={setName} />
      <PhoneField testID="parcel-phone" draft={phone} label={fetch ? tr('رقمه') : tr('رقم المستلم')} error={phone.problem} />
      <Field
        testID="parcel-address"
        label={fetch ? tr('عنوان الاستلام') : tr('عنوان التسليم')}
        value={address}
        maxLength={255}
        autoComplete="off"
        placeholder={fetch ? tr('الحيّ والشارع والبناية والطابق') : tr('الحيّ والشارع والبناية')}
        onChangeText={setAddress}
      />
      {fetch ? (
        <Hint icon="cash" text={payPhrase ? tr('تدفع أنت حين يصلك — {0}.', { 0: payPhrase }) : tr('تدفع أنت حين يصلك.')} />
      ) : (
        <>
          <Head text={tr('من يدفع؟')} />
          <Choice testID="parcel-pay-me" on={payer === 'requester'} icon="wallet" title={tr('أنا أدفع')} hint={tr('عند الاستلام منك — بأيِّ طريقة دفع')} onPress={() => setPayer('requester')} />
          <Choice testID="parcel-pay-them" on={payer === 'recipient_cash'} icon="cash" title={tr('المستلم يدفع نقداً عند التسليم')} hint={tr('يسلّم الأجرةَ للكابتن بيده')} onPress={() => setPayer('recipient_cash')} />
        </>
      )}
      <Hint icon="account" text={tr('يرى الكابتنُ الرقمَ أثناء هذا الطلب فقط، ويُخفى عنه بعد انتهائه.')} />
      <Hint
        icon="lock"
        text={fetch ? tr('نحفظ اسمَ من يسلّم الغرضَ ورقمَه ووصفَ الغرض لهذا الطلب وحده، ونحذفها بعد ثلاثين يوماً.') : tr('نحفظ بيانات المستلم لهذا التوصيل وحده، ونحذفها بعد ثلاثين يوماً.')}
      />
      <View style={[styles.box, { backgroundColor: ui.c.sunken }]} accessibilityLabel={tr('ملخّص الطلب')} testID="parcel-summary">
        <Line label={tr('من')} value={summary.from} />
        <Line label={tr('إلى')} value={summary.to} />
        {summary.fare ? <Line label={tr('السعر التقديري')} value={summary.fare} /> : null}
        {summary.payment ? <Line label={tr('الدفع')} value={summary.payment} /> : null}
      </View>
      {missing ? <Hint icon="alert" text={missing} testID="parcel-missing" /> : null}
      <Button testID="parcel-save" label={tr('تأكيد')} kind="primary" size="md" disabled={missing !== null} onPress={save} />
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  const ui = useUi();
  return (
    <View style={styles.line}>
      <Txt color={ui.c.muted} style={styles.term}>
        {label}
      </Txt>
      <Txt numberOfLines={1} style={styles.value}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingBottom: space.md },
  box: { borderRadius: radius.field, padding: space.xl, gap: 5 },
  boxTitle: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20 },
  term: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
});
