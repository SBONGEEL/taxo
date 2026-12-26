// **كشفُ التسوية** — عن أيِّ طلبات، وكم وصل، وكيف. وصاحبُ المتجر يؤكّد أو يقول «لم يصلني» فتقف التسويةُ حتى يراجعها المشرف.
import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { LineIcon, Skeleton, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { Field } from '@taxo/delivery/kit/fields';
import { amount, ltr, sign } from '@taxo/delivery/kit/format';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Cta, CtaDock, DOCK, Middle, PageHeader } from '@taxo/delivery/kit/parts';
import { Line } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';

import { confirmSettlement, disputeSettlement, settlement } from '../api/endpoints';
import type { SettlementDetail } from '../api/types';
import { useNav } from '../nav';
import { Two } from '../orders/OrderView';
import { useStore, useTry } from '../state/store';
import { lastDay, named, short } from './dates';
import { Card, Row } from './Money';

const KIND: Record<string, string> = { store_earning: 'طلب', refund: 'مبلغ أُعيد للزبون', store_charge: 'خصم بقرار مشرف', shortage_received: 'نقص سدّده الكابتن' };
const CHANNEL: Record<string, string> = { transfer: 'تحويل إلى حسابك', office: 'استلمته من مكتب TAXO' };

function heading(it: SettlementDetail): string {
  if (it.status === 'pending') return 'بانتظار الصرف';
  if (it.status === 'disputed') return 'يراجعه مشرف TAXO';
  return `${it.status === 'settled' ? 'وصلك' : 'صُرف لك'} ${it.paid_at ? named(it.paid_at) : ''}`.trim();
}

export function Statement({ id }: { id: string }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const ask = useAsk();
  const attempt = useTry();
  const { store } = useStore();
  const [it, setIt] = useState<SettlementDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** `null` = لم يقل «لم يصلني» */
  const [missing, setMissing] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setIt(await settlement(store.id, id));
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [id, store.id]);
  useEffect(() => void load(), [load]);
  if (it === null)
    return (
      <View style={styles.grow}>
        <PageHeader title="كشف التسوية" onBack={nav.back} />
        {error !== null ? (
          <Middle>
            <Notice mark="wifi" cut title="تعذّر فتح الكشف" body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: load }} />
          </Middle>
        ) : (
          <View style={styles.body}>
            <Skeleton height={240} round={28} />
          </View>
        )}
      </View>
    );
  const line = (entry: SettlementDetail['entries'][number]) => `${KIND[entry.kind] ?? 'تصحيح'}${entry.order_no === null ? '' : ` ${ltr(`#${entry.order_no}`)}`}`;
  const span = `من ${short(it.period_from)} إلى ${short(lastDay(it.period_to))}`;
  const share = async () => {
    const rows = it.entries.map((entry) => `${line(entry)}: ${amount(entry.amount)}`);
    const text = [`كشف تسوية ${store.name}`, span, ...rows, `المجموع: ${amount(it.amount)} ${sign(it.currency)}`, heading(it)].join('\n');
    await Share.share({ message: text }).catch(() => undefined);
  };
  const got = async () => {
    if (await ask({ title: 'وصلك المبلغ؟', body: `${ltr(amount(it.amount))} ${sign(it.currency)}. أكّد فقط بعد أن تراه في حسابك أو يدك.`, yes: 'نعم، وصلني', no: 'ليس بعد', lead: 'yes' }))
      await attempt(async () => setIt(await confirmSettlement(store.id, id)), 'شكراً، أُغلق الكشف');
  };
  const lost = async () => {
    if (missing === null) return setMissing('');
    if (await attempt(async () => setIt(await disputeSettlement(store.id, id, missing.trim())), 'وصل المشرف، ويراجعه معك')) setMissing(null);
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="كشف التسوية" onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <View style={[styles.disc, { backgroundColor: '#F05A28' }]}>
          <LineIcon name={it.status === 'settled' ? 'check' : it.status === 'disputed' ? 'help' : 'wallet'} size={21} color={ui.c.onAccent} />
        </View>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {heading(it)}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {span}
          </T>
        </View>
      </BlackBar>
      <FormScroll contentContainerStyle={styles.body}>
        {it.status === 'paid' && missing !== null ? <Field label="ما الذي لم يصلك؟" value={missing} onChange={setMissing} max={300} lines hint="مثلاً: لم أجد التحويل في حسابي" /> : null}
        {it.status === 'disputed' && it.dispute_note ? <Line alone icon={{ line: 'help' }} title="ما قلته للمشرف" note={it.dispute_note} /> : null}
        <Card>
          {it.entries.map((entry, i) => (
            <Row key={i} name={line(entry)} value={entry.amount} currency={it.currency} />
          ))}
          <Row name={it.status === 'pending' ? 'يُصرف لك' : 'المجموع'} value={it.amount} currency={it.currency} all />
        </Card>
        {it.channel ? <Line alone icon={{ line: 'swap' }} title={CHANNEL[it.channel] ?? it.channel} note={it.payment_reference ? `المرجع ${ltr(it.payment_reference)}` : undefined} /> : null}
        {it.note ? <Line alone icon={{ mark: 'note' }} title={it.note} /> : null}
        <Line alone icon={{ line: 'cash' }} title="النقد خارج هذا الكشف" note="استلمته من الكباتن مباشرة" />
      </FormScroll>
      <CtaDock>
        {it.status === 'paid' ? (
          <Two no={missing === null ? 'لم يصلني' : 'أرسل للمشرف'} onNo={missing !== null && missing.trim().length < 3 ? () => undefined : lost}>
            <Cta label="وصلني" onPress={got} testID="settlement-got" />
          </Two>
        ) : (
          <Cta label="شارك الكشف" onPress={share} testID="settlement-share" />
        )}
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingStart: 7, paddingEnd: 22 },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
});
