// **القائمة** — أقسامُها على الشريط الأسود، ومفتاحُ كلِّ صنفٍ في صفّه: ضغطةٌ تخفيه عن الزبائن حتى الغد.
import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Press, Skeleton, Toggle, useBarClearance, useUi } from '@taxo/ui';

import { sayError } from '@taxo/delivery/api/client';
import { TabBar } from '@taxo/delivery/kit/fields';
import { type ArtName, artOf } from '@taxo/delivery/kit/icons';
import { SIZE, useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { PageHeader, Round } from '@taxo/delivery/kit/parts';
import { Cash, T } from '@taxo/delivery/kit/text';
import { Plate } from '@taxo/delivery/kit/X';

import { setSoldOut } from '../api/endpoints';
import type { Currency, MenuItem } from '../api/types';
import { useNav } from '../nav';
import { hourText } from '../shop/hours';
import { useMenu, useStore, useTry } from '../state/store';

export const CURRENCY: Currency = 'JOD';
export const isOut = (item: MenuItem) => item.sold_out_until !== null && new Date(item.sold_out_until).getTime() > Date.now();

/** `onBack`: تُفتح وحدَها قبل اعتماد المتجر */
export function MenuTab({ active, onBack }: { active?: boolean; onBack?: () => void }) {
  const ui = useUi();
  const nav = useNav();
  const clearance = useBarClearance();
  const { store } = useStore();
  const { menu, menuError, loadMenu } = useMenu();
  const [at, setAt] = useState(0);
  // ما نفد باعتذارٍ عن طلب — من هنا أو من جهاز الكاشير — يظهر نافداً حين يفتحها
  useEffect(() => {
    if (active) void loadMenu();
  }, [active, loadMenu]);
  const sections = menu?.categories ?? [];
  const names = useMemo(() => ['الكل', ...(menu?.categories ?? []).map((row) => row.name)], [menu]);
  const section = at > 0 ? sections[at - 1] : undefined;
  const items = useMemo(() => {
    if (menu === null) return [];
    if (section) return menu.items.filter((item) => item.category_id === section.id);
    const rank = new Map(menu.categories.map((row, i) => [row.id, i]));
    return [...menu.items].sort((a, b) => (rank.get(a.category_id) ?? 0) - (rank.get(b.category_id) ?? 0));
  }, [menu, section]);
  const art = artOf(store.category);
  const add = () => nav.open(sections.length === 0 ? { name: 'sections' } : { name: 'item', item: null, category: section?.id });
  return (
    <View style={styles.grow}>
      <PageHeader
        title="القائمة"
        onBack={onBack}
        end={
          <>
            <Round icon="edit" label="الأقسام" onPress={() => nav.open({ name: 'sections' })} />
            <Round icon="plus" label={sections.length === 0 ? 'أضف قسماً' : 'أضف صنفاً'} onPress={add} />
          </>
        }
      />
      <TabBar slide names={names} at={Math.min(at, names.length - 1)} onPick={setAt} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.body, { paddingBottom: clearance + 16 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={loadMenu} colors={[ui.c.accent]} progressBackgroundColor={ui.c.surface} />}
        ListEmptyComponent={
          menu === null ? (
            menuError !== null ? (
              <Notice mark="wifi" cut title="تعذّر فتح القائمة" body={sayError(menuError)} action={{ label: 'أعد المحاولة', onPress: loadMenu }} />
            ) : (
              <View style={styles.wait}>
                <Skeleton height={92} round={28} />
                <Skeleton height={92} round={28} />
                <Skeleton height={92} round={28} />
              </View>
            )
          ) : sections.length === 0 ? (
            <Notice art={art} title="ابدأ بقسم" body="مثل: وجبات، أو مشروبات. ثم أضف أصنافك إليه." action={{ label: 'أضف قسماً', onPress: add }} />
          ) : (
            <Notice art={art} title="لا أصناف هنا بعد" action={{ label: 'أضف صنفاً', onPress: add }} />
          )
        }
        renderItem={({ item }) => <Row item={item} art={art} />}
      />
    </View>
  );
}

function Row({ item, art }: { item: MenuItem; art: ArtName }) {
  const ui = useUi();
  const look = useLook();
  const nav = useNav();
  const { store } = useStore();
  const { learnItem } = useMenu();
  const attempt = useTry();
  const [busy, setBusy] = useState(false);
  const out = isOut(item);
  const flip = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    await attempt(async () => learnItem(await setSoldOut(store.id, item.id, !on)), on ? `عاد «${item.name}» إلى قائمتك` : `اختفى «${item.name}» حتى الغد`);
    setBusy(false);
  };
  const note = out ? 'نفد حتى الغد' : item.available_from && item.available_to ? `من ${hourText(item.available_from)} إلى ${hourText(item.available_to)}` : null;
  return (
    <View style={[styles.row, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <Press label={`عدّل ${item.name}`} onPress={() => nav.open({ name: 'item', item })} outerStyle={styles.grow} style={styles.open}>
        <View style={out ? styles.dim : null}>
          <Plate uri={item.image_url} art={art} size={68} line={ui.c.line} />
        </View>
        <View style={[styles.grow, styles.text]}>
          <T as="row" numberOfLines={2} color={out ? ui.c.muted : ui.c.text}>
            {item.name}
          </T>
          {note ? (
            <T as="small" color={out ? ui.c.danger : ui.c.muted} numberOfLines={1}>
              {note}
            </T>
          ) : null}
          <Cash value={item.base_price} currency={CURRENCY} size={15} />
        </View>
      </Press>
      <Toggle value={!out} onChange={(on) => void flip(on)} label={`${item.name} متوفر`} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 14, gap: 10 },
  wait: { gap: 10 },
  row: { minHeight: 92, borderRadius: 28, paddingStart: 11, paddingEnd: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 92 },
  text: { alignItems: 'flex-start' },
  dim: { opacity: 0.45 },
});
