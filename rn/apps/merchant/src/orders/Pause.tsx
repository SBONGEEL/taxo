// **«أوقف الطلبات»** — الجاريةُ تكمل والجديدةُ لا تصل، وتعود وحدَها إن حُدِّد وقت.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Choice } from '@taxo/delivery/kit/fields';
import { clock, ltr } from '@taxo/delivery/kit/format';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { BlackBar, Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';

import { setBranchState } from '../api/endpoints';
import { useNav } from '../nav';
import { useStore, useTry } from '../state/store';
import { useNow } from './pieces';

export const PAUSES: { minutes: number | null; title: string }[] = [
  { minutes: 15, title: '15 دقيقة' },
  { minutes: 30, title: '30 دقيقة' },
  { minutes: 60, title: 'ساعة' },
  { minutes: null, title: 'حتى أعيده بنفسي' },
];
export const pauseNote = (minutes: number | null, now: number) => (minutes === null ? 'لا يعود وحده' : `يعود وحده ${ltr(clock(new Date(now + minutes * 60_000).toISOString()))}`);

export function Pause() {
  const look = useLook();
  const nav = useNav();
  const now = useNow();
  const { store, branch, learnBranch } = useStore();
  const attempt = useTry();
  const [at, setAt] = useState(1);
  const stop = async () => {
    const minutes = PAUSES[at]?.minutes ?? null;
    if (await attempt(async () => learnBranch(await setBranchState(store.id, branch.id, 'paused', minutes)), 'توقفت الطلبات الجديدة')) nav.back();
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="أوقف الطلبات" onBack={nav.back} />
      <BlackBar style={styles.bar}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar}>
            الطلبات الجارية تكمل
          </T>
          <T as="tiny" color={look.onBarSoft}>
            والجديدة لا تصلك
          </T>
        </View>
      </BlackBar>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Panel>
          {PAUSES.map((row, i) => (
            <Choice key={row.title} title={row.title} note={pauseNote(row.minutes, now)} on={i === at} onPress={() => setAt(i)} />
          ))}
        </Panel>
      </ScrollView>
      <CtaDock>
        <Cta label="أوقف" onPress={stop} testID="store-pause" />
      </CtaDock>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  bar: { paddingHorizontal: 24 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, paddingBottom: DOCK, gap: 12 },
});
