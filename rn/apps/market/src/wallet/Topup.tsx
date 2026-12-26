// **شحنُ المحفظة بكليك** — يحوّل من بنكه إلى حساب TAXO ويكتب رقمَ الحوالة، والرصيدُ يدخل حين يؤكّد المشرفُ وصولَها.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { fonts } from '@taxo/core';
import { LineIcon, Press, Skeleton, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { sendTopup, topupWays } from '../api/endpoints';
import type { TopupWays } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { amount as show, clock, day, ltr, sign } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Head, Line, Panel } from '@taxo/delivery/kit/rows';
import { N, T } from '@taxo/delivery/kit/text';
import { useNav } from '../nav';

const QUICK = ['5', '10', '20', '50'];
const STATE: Record<string, string> = { pending: 'بانتظار التأكيد', confirmed: 'دخل محفظتك', rejected: 'لم تصل الحوالة' };

/** أرقامٌ لاتينيّةٌ وفاصلةٌ واحدة — ما يُكتب بلوحةٍ عربيّةٍ يُقرأ كما قُصد */
function clean(typed: string): string {
  const latin = typed.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/g, '.');
  const [whole = '', ...rest] = latin.replace(/[^\d.]/g, '').split('.');
  return rest.length > 0 ? `${whole.slice(0, 5)}.${rest.join('').slice(0, 3)}` : whole.slice(0, 5);
}

export function Topup() {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const { say } = useFeedback();
  const [ways, setWays] = useState<TopupWays | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [value, setValue] = useState('10');
  const [reference, setReference] = useState('');
  const field = useRef<TextInputInstance>(null);
  const load = useCallback(async () => {
    try {
      setWays(await topupWays());
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, []);
  useEffect(() => void load(), [load]);
  const good = Number(value) > 0;
  const send = async () => {
    if (!good || reference.trim().length < 4) {
      say(good ? 'اكتب رقم الحوالة كما يظهر في تطبيق بنكك' : 'اكتب المبلغ الذي حوّلته');
      return;
    }
    try {
      await sendTopup(value, reference.trim());
      setReference('');
      Keyboard.dismiss();
      say('وصلنا رقم الحوالة. يدخل المبلغ محفظتك بعد التأكيد.');
      await load();
    } catch (failed) {
      say(sayError(failed));
    }
  };
  if (ways === null || ways.cliq_alias === null)
    return (
      <View style={styles.grow}>
        <PageHeader title="شحن المحفظة" onBack={nav.back} />
        {ways === null && error === null ? (
          <View style={[styles.body, styles.bones]}>
            <Skeleton height={60} round={30} />
            <Skeleton height={150} round={28} />
          </View>
        ) : (
          <Middle>
            {ways === null ? (
              <Notice mark="wifi" cut title="تعذّر فتح الشحن" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
            ) : (
              <Notice mark="shield" title="الشحن غير متاح الآن" body="رصيدك محفوظ كما هو." action={{ label: 'رجوع', onPress: nav.back }} />
            )}
          </Middle>
        )}
      </View>
    );
  return (
    <View style={styles.grow}>
      <PageHeader title="شحن المحفظة" onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <TextInput
          ref={field}
          value={value}
          onChangeText={(typed) => setValue(clean(typed))}
          keyboardType="decimal-pad"
          accessibilityLabel="المبلغ"
          cursorColor="#F05A28"
          selectTextOnFocus
          style={[styles.value, { color: look.onBar }]}
        />
        <T as="bar" color={look.onBarSoft}>
          {sign(ways.currency)}
        </T>
        {/* الشريطُ كلُّه يفتح الكتابة لا الرقمُ وحدَه */}
        <Press label="غيّر المبلغ" onPress={() => field.current?.focus()} outerStyle={styles.grow} style={styles.rest}>
          {null}
        </Press>
      </BlackBar>
      <FormScroll contentContainerStyle={styles.body}>
        <View style={styles.quick}>
          {QUICK.map((quick) => {
            const on = quick === value;
            return (
              <Press key={quick} role="tab" selected={on} label={`${quick} ${sign(ways.currency)}`} onPress={() => setValue(quick)} outerStyle={styles.grow} style={[styles.pick, { backgroundColor: ui.c.surface, boxShadow: on ? `0 0 0 2.5px ${ui.c.accent}` : look.lowShadow }]}>
                <N size={16}>{quick}</N>
              </Press>
            );
          })}
        </View>
        <Head>1. حوّل من تطبيق بنكك بكليك</Head>
        <View style={[styles.alias, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
          <LineIcon name="swap" size={22} color={ui.c.accentText} />
          <View style={styles.grow}>
            <T as="small" color={ui.c.muted}>
              إلى حساب TAXO
            </T>
            <N size={20} selectable>
              {ways.cliq_alias}
            </N>
          </View>
        </View>
        <Head>2. اكتب رقم الحوالة</Head>
        <TextInput
          value={reference}
          onChangeText={setReference}
          maxLength={120}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel="رقم الحوالة"
          placeholder="كما يظهر في تطبيق بنكك"
          placeholderTextColor={ui.c.muted}
          cursorColor={ui.c.accent}
          style={[styles.reference, { color: ui.c.text, backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}
        />
        {ways.recent.length > 0 ? (
          <>
            <Head>آخر ما أرسلت</Head>
            <Panel>
              {ways.recent.map((row) => (
                <Line
                  key={row.id}
                  title={`${ltr(show(row.amount))} ${sign(ways.currency)}`}
                  note={[STATE[row.status] ?? '', row.status === 'rejected' ? row.note : null, `${day(row.created_at)} ${ltr(clock(row.created_at))}`].filter(Boolean).join('، ')}
                  bad={row.status === 'rejected'}
                />
              ))}
            </Panel>
          </>
        ) : null}
      </FormScroll>
      <CtaDock>
        <Cta label="أرسل للتأكيد" value={good ? { money: value, currency: ways.currency } : null} onPress={send} testID="topup-send" />
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingHorizontal: 24, gap: 8 },
  value: { flexShrink: 1, minWidth: 30, height: SIZE.bar, padding: 0, fontFamily: fonts.bold, fontSize: 26, textAlign: 'right' },
  rest: { height: SIZE.bar },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, paddingBottom: DOCK },
  bones: { gap: 12 },
  quick: { flexDirection: 'row', gap: 10, direction: 'ltr' },
  pick: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  alias: { minHeight: 74, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 10 },
  reference: { height: 56, borderRadius: 28, paddingHorizontal: 20, fontFamily: fonts.semibold, fontSize: 16, textAlign: 'right' },
});
