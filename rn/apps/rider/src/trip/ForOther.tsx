// **رحلةٌ لشخصٍ آخر** — منطقُ `screens/t2/ForOtherT2.tsx` ونصوصُه حرفاً: الاسمُ والرقمُ ومن يدفع. والرقمُ من دولة الحساب وحدَها
// (`usePhoneDraft`)، وتقرؤه ورقةُ الطرد كذلك. **ولا قرارَ هنا**: الخلفيةُ تطبّع الرقمَ وتفحص المفتاح.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, Sheet, Txt, useUi } from '@taxo/ui';

import type { CountryCode, RideForOther, RidePayer } from '@/api/types';
import { useConfig, useCountryConfig, usePhoneCountry } from '@/lib/config';
import { REQUESTER_METHODS } from '@/lib/for-other';
import { tr } from '@/lib/i18n';
import { methodsPhrase } from '@/lib/payment';
import { COUNTRY_LABEL, cleanSecondPhone, looksComplete } from '@/lib/phone';
import { useSession } from '@/lib/session';

import { Choice, Head, Hint } from './kit';

/** «تدفع أنت» — من يدفع بكلمة، للشارات */
export const PAYER_SHORT: Record<RidePayer, string> = {
  requester: tr('تدفع أنت'),
  passenger_cash: tr('يدفع نقداً للكابتن'),
  recipient_cash: tr('يدفع المستلمُ نقداً'),
};

/** **رقمُ شخصٍ آخر** — من دولة حسابه ولا تُغيَّر؛ والنصُّ بلفظ الأصل، والخلفيةُ ترفض بالحرف نفسِه */
export function usePhoneDraft(initial: string | null) {
  const { user } = useSession();
  const { config } = useConfig();
  const code: CountryCode = user?.country_code ?? config?.default_country_code ?? 'JO';
  const { dialCode, nationalLength, prefixes } = usePhoneCountry(code);
  const others = (config?.countries ?? []).map((entry) => entry.dial_code).filter((dial) => dial !== dialCode);
  const [state, setState] = useState(() => (dialCode === null ? { national: '', foreign: false } : cleanSecondPhone(initial ?? '', dialCode, others, nationalLength)));
  const badStart = !state.foreign && state.national.length > 0 && prefixes.length > 0 && !prefixes.some((p) => state.national.startsWith(p));
  const complete = dialCode !== null && !state.foreign && !badStart && looksComplete(state.national, nationalLength);
  const problem =
    dialCode === null
      ? tr('مفتاحُ دولتك غير متاح الآن — أعد المحاولة بعد قليل.')
      : state.foreign
        ? tr('الرقم يجب أن يكون من نفس دولة حسابك')
        : badStart
          ? tr('رقمُ الجوّال في {0} يبدأ بـ{1}', { 0: COUNTRY_LABEL[code], 1: prefixes.join(tr(' أو ')) })
          : null;
  return {
    code,
    dialCode,
    nationalLength,
    prefixes,
    phone: state.national,
    setPhone: (input: string) => {
      if (dialCode !== null) setState(cleanSecondPhone(input, dialCode, others, nationalLength));
    },
    problem,
    full: complete && dialCode !== null ? `+${dialCode}${state.national}` : null,
  };
}

/** حقلُ رقم الطرف الثاني — مفتاحُ دولة الحساب ثابتٌ أمامه */
export function PhoneField({ draft, label, error, testID }: { draft: ReturnType<typeof usePhoneDraft>; label: string; error: string | null; testID: string }) {
  const ui = useUi();
  return (
    <View style={styles.phoneRow}>
      <View style={[styles.dial, { backgroundColor: ui.c.sunken }]} accessibilityLabel={COUNTRY_LABEL[draft.code]}>
        <Txt style={styles.dialText}>{`‪+${draft.dialCode ?? ''}‬`}</Txt>
      </View>
      {/* الصفُّ يسارُه أوّلُه (مفتاحُ الدولة ثمّ الرقم) — والخانةُ بجهة الواجهة، وإلا وقف اسمُها في الجهة الأخرى */}
      <View style={[styles.grow, { direction: ui.direction }]}>
        <Field
          testID={testID}
          label={label}
          value={draft.phone}
          onChangeText={draft.setPhone}
          keyboardType="phone-pad"
          autoComplete="off"
          editable={draft.dialCode !== null}
          placeholder={(draft.prefixes[0] ?? '').padEnd(draft.nationalLength, 'X')}
          error={error ?? undefined}
        />
      </View>
    </View>
  );
}

interface Props {
  open: boolean;
  initial: RideForOther | null;
  /** أتُتاح المحفظةُ أو البطاقةُ في هذه الدولة؟ — بغيرهما «أنا أدفع» بابٌ بلا قناة */
  requesterPayable: boolean;
  onSave: (next: RideForOther) => void;
  onClose: () => void;
}

export function ForOtherSheet({ open, initial, requesterPayable, onSave, onClose }: Props) {
  return (
    <Sheet open={open} onClose={onClose} title={tr('لشخص آخر')} testID="for-other-sheet">
      {open ? <Body initial={initial} requesterPayable={requesterPayable} onSave={onSave} /> : null}
    </Sheet>
  );
}

function Body({ initial, requesterPayable, onSave }: Pick<Props, 'initial' | 'requesterPayable' | 'onSave'>) {
  const { user } = useSession();
  const phone = usePhoneDraft(initial?.phone ?? null);
  const [name, setName] = useState(initial?.name ?? '');
  const [payer, setPayer] = useState<RidePayer>(initial?.payer ?? (requesterPayable ? 'requester' : 'passenger_cash'));
  const phrase = methodsPhrase(useCountryConfig(user?.country_code), REQUESTER_METHODS);
  const own = phone.full !== null && phone.full === user?.phone;
  const error = phone.problem ?? (own ? tr('هذا رقمُك — اطلب الرحلةَ لنفسك') : null);
  const ready = name.trim().length >= 2 && phone.full !== null && !own && (payer !== 'requester' || requesterPayable);
  return (
    <View style={styles.body}>
      <Field testID="for-other-name" label={tr('اسم الراكب')} value={name} maxLength={80} autoComplete="off" placeholder={tr('الاسم كما يناديه الكابتن')} onChangeText={setName} />
      <PhoneField testID="for-other-phone" draft={phone} label={tr('رقم هاتفه')} error={error} />
      <Head text={tr('من يدفع؟')} />
      <Choice
        testID="for-other-me"
        on={payer === 'requester'}
        disabled={!requesterPayable}
        icon="wallet"
        title={phrase ? tr('أنا أدفع — {0}', { 0: phrase }) : tr('أنا أدفع')}
        hint={requesterPayable ? tr('من تطبيقك بعد الرحلة') : tr('لا محفظةَ ولا بطاقةَ مفعّلتان في بلدك')}
        onPress={() => setPayer('requester')}
      />
      <Choice testID="for-other-cash" on={payer === 'passenger_cash'} icon="cash" title={tr('الراكب يدفع نقداً عند الوصول')} hint={tr('يسلّم الأجرةَ للكابتن بيده')} onPress={() => setPayer('passenger_cash')} />
      <Hint icon="account" text={tr('يرى الكابتنُ الرقمَ أثناء هذه الرحلة فقط، ويُخفى عنه بعد انتهائها.')} />
      <Hint icon="lock" text={tr('نحفظ اسمه ورقمه لهذه الرحلة وحدها، ونحذفهما بعد ثلاثين يوماً.')} />
      <Button testID="for-other-save" label={tr('تأكيد')} kind="primary" size="md" disabled={!ready} onPress={() => {
          if (phone.full !== null) onSave({ name: name.trim(), phone: phone.full, payer });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  body: { gap: space.md, paddingBottom: space.md },
  // المفتاحُ يسار الرقم في اللغتين — الرقمُ يُقرأ من اليسار
  phoneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, direction: 'ltr' },
  dial: { minWidth: 68, height: 52, marginTop: 26, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  dialText: { fontFamily: fonts.num, fontSize: 15, lineHeight: 21 },
});
