// **الطلبات** — أوّلُ ما يراه المتجر: ما ينتظر جوابَه، وما في المطبخ، ومن وصل ليستلم.
import { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, Skeleton, useBarClearance, useUi } from '@taxo/ui';

import { clock, ltr, mmss } from '@taxo/delivery/kit/format';
import { Hero } from '@taxo/delivery/kit/Hero';
import { Mark, artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Brand, HeaderGround, Round, ThemeButton } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';
import { AskPush } from '@taxo/delivery/push/AskPush';
import { useLive } from '@taxo/delivery/state/live';
import { useLeft } from '@taxo/delivery/state/polling';

import { setBranchState } from '../api/endpoints';
import type { Branch } from '../api/types';
import { useNav } from '../nav';
import { useOrders } from '../state/orders';
import { useMenu, useStore, useTry } from '../state/store';
import { hourText, openUntil } from '../shop/hours';
import { FILL, WAITING, stageOf } from './stage';
import { OrderCard } from './pieces';

/** «طلبان جاريان» */
function running(count: number): string {
  if (count === 1) return 'طلب واحد جارٍ';
  if (count === 2) return 'طلبان جاريان';
  return count <= 10 ? `${count} طلبات جارية` : `${count} طلباً جارياً`;
}

export function AskMerchantPush() {
  return <AskPush title="ننبّهك لكل طلب جديد؟" body="ولو كان التطبيق مغلقاً" done="سننبّهك لكل طلب جديد" />;
}

export function Orders() {
  const ui = useUi();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const clearance = useBarClearance();
  const { live, here, error, refresh } = useOrders();
  const { store, branch } = useStore();
  const { pictureOf } = useMenu();
  const { unread } = useLive();
  const fresh = here.find((order) => order.status === 'placed');
  const left = useLeft(fresh?.accept_by ?? null);
  const lead = fresh ?? here[0];
  const art = artOf(store.category);
  const cut = error !== null;
  const paused = branch.status !== 'active';
  const stopped = store.status === 'suspended';
  const branches = useMemo(() => (store.branches.length > 1 ? new Map(store.branches.map((row) => [row.id, row.name])) : null), [store.branches]);
  const stage = lead ? stageOf(lead) : null;
  return (
    <View style={styles.grow}>
      <View style={styles.header}>
        <HeaderGround round={36} />
        <View style={[styles.clip, { paddingTop: insets.top, paddingBottom: lead ? 0 : 42 }]}>
          <View style={styles.top}>
            <View style={styles.grow}>
              <Brand size={22} />
            </View>
            <ThemeButton />
            <Round icon="bell" label={unread > 0 ? `الإشعارات، ${unread} جديدة` : 'الإشعارات'} dot={unread > 0} onPress={() => nav.open({ name: 'notes' })} />
          </View>
          {lead && stage ? (
            <Hero
              title={fresh ? 'طلب جديد' : running(here.length)}
              chip={fresh ? (left > 0 ? `اقبل خلال ${ltr(mmss(left))}` : 'انتهى وقت القبول') : 'المطبخ يعمل'}
              store={fresh ? 0 : FILL[stage][0]}
              captain={fresh ? 0 : FILL[stage][1]}
              waiting={WAITING[stage]}
              uri={pictureOf(lead)}
              art={art}
            />
          ) : null}
        </View>
      </View>
      {stopped ? <StoppedBar reason={store.suspended_reason} /> : <OpenBar branch={branch} />}
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }, here.length === 0 ? styles.fill : null]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} colors={[ui.c.accent]} progressBackgroundColor={ui.c.surface} />}
      >
        {cut ? <Notice compact={here.length > 0} mark="wifi" cut title="انقطع الإنترنت" body="لا يصلك طلب جديد حتى يعود. طلباتك الجارية هنا." action={{ label: 'أعد المحاولة', onPress: refresh }} /> : null}
        {here.length > 0 && !cut ? <AskMerchantPush /> : null}
        {here.map((order) => (
          <OrderCard key={order.id} order={order} uri={pictureOf(order)} art={art} branch={branches?.get(order.branch_id)} onPress={() => nav.open({ name: 'order', id: order.id })} />
        ))}
        {live === null && !cut ? (
          <>
            <Skeleton height={124} round={32} />
            <Skeleton height={124} round={32} />
          </>
        ) : null}
        {live !== null && here.length === 0 && !cut ? (
          stopped ? (
            <Notice mark="pause" cut title="متجرك موقوف الآن" body={store.suspended_reason ?? 'راجع فريق TAXO.'} />
          ) : paused ? (
            <Paused branch={branch} />
          ) : (
            <>
              <Notice art="bag" title="بانتظار الطلب القادم" body={branch.is_open_now ? 'يرنّ الهاتف لحظة وصوله.' : 'متجرك خارج أوقات العمل الآن، ويراه الزبون «مغلق».'} />
              <AskMerchantPush />
            </>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function useResume(branch: Branch): () => Promise<boolean> {
  const { store, learnBranch } = useStore();
  const attempt = useTry();
  return () => attempt(async () => learnBranch(await setBranchState(store.id, branch.id, 'active')), 'عاد المتجر، ويراك الزبائن');
}

function backAt(branch: Branch): string {
  return branch.paused_until ? `تعود وحدها ${ltr(clock(branch.paused_until))}.` : 'لا يصلك طلب جديد حتى تعيدها.';
}

function Paused({ branch }: { branch: Branch }) {
  const resume = useResume(branch);
  return <Notice mark="pause" cut title="الطلبات متوقفة" body={backAt(branch)} action={{ label: 'أعدها الآن', onPress: async () => void (await resume()) }} />;
}

/** أوقفه مشرف: لا زرَّ يعيده من هنا، والسببُ مكتوب */
function StoppedBar({ reason }: { reason: string | null }) {
  const look = useLook();
  return (
    <BlackBar style={styles.stopped}>
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1}>
          أوقفه فريق TAXO
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {reason ?? 'لا يراه الزبائن الآن'}
        </T>
      </View>
    </BlackBar>
  );
}

/** «المتجر مفتوح · حتى 11:00» وزرُّ الإيقاف */
function OpenBar({ branch }: { branch: Branch }) {
  const look = useLook();
  const nav = useNav();
  const resume = useResume(branch);
  const active = branch.status === 'active';
  const until = openUntil(branch.opening_hours);
  const title = !active ? 'الطلبات متوقفة' : branch.is_open_now ? 'المتجر مفتوح' : 'المتجر مغلق الآن';
  const note = !active ? (branch.paused_until ? `حتى ${ltr(clock(branch.paused_until))}` : 'حتى تعيدها بنفسك') : branch.is_open_now ? (until ? `حتى ${hourText(until)}` : 'طول اليوم') : 'خارج أوقات العمل';
  return (
    <BlackBar style={styles.bar}>
      <View style={styles.grow}>
        <T as="store" color={look.onBar} numberOfLines={1}>
          {title}
        </T>
        <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
          {note}
        </T>
      </View>
      <Press
        label={!active ? 'أعد استقبال الطلبات' : branch.is_open_now ? 'أوقف الطلبات الجديدة' : 'أوقات العمل'}
        onPress={() => (!active ? void resume() : nav.open(branch.is_open_now ? { name: 'pause' } : { name: 'hours' }))}
        style={[styles.stop, { backgroundColor: active ? look.barSoft : '#F05A28' }]}
      >
        {active && branch.is_open_now ? <Mark name="pause" size={18} color={look.onBar} /> : null}
        <T as="chipOn" color={active ? look.onBar : '#14161A'}>
          {!active ? 'أعدها' : branch.is_open_now ? 'أوقف' : 'الأوقات'}
        </T>
      </Press>
    </BlackBar>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  fill: { flexGrow: 1, justifyContent: 'center' },
  header: { zIndex: 2 },
  clip: { overflow: 'hidden', borderBottomStartRadius: 36, borderBottomEndRadius: 36 },
  top: { minHeight: SIZE.top + 8, paddingTop: 8, paddingHorizontal: SIZE.page, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { paddingStart: 24, paddingEnd: 7 },
  stopped: { paddingHorizontal: 24 },
  stop: { height: 46, borderRadius: 23, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 6 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 16, gap: 12 },
});
