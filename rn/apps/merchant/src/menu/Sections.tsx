// **أقسامُ القائمة** — تُضاف وتُسمّى، والفارغُ وحدَه يُحذف.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Sheet, useUi } from '@taxo/ui';

import { useAsk } from '@taxo/delivery/kit/Ask';
import { Field } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { items as itemWord } from '@taxo/delivery/kit/format';
import { SIZE } from '@taxo/delivery/kit/look';
import { Cta, CtaDock, DOCK, PageHeader } from '@taxo/delivery/kit/parts';
import { Line, Panel } from '@taxo/delivery/kit/rows';
import { T } from '@taxo/delivery/kit/text';

import { addCategory, removeCategory, renameCategory } from '../api/endpoints';
import type { MenuCategory } from '../api/types';
import { useNav } from '../nav';
import { useMenu, useStore, useTry } from '../state/store';

export function Sections() {
  const ui = useUi();
  const nav = useNav();
  const ask = useAsk();
  const attempt = useTry();
  const { store } = useStore();
  const { menu, setMenu } = useMenu();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [renamed, setRenamed] = useState('');
  const sections = menu?.categories ?? [];
  const count = (id: string) => menu?.items.filter((item) => item.category_id === id).length ?? 0;
  const add = async () => {
    const done = await attempt(async () => {
      const fresh = await addCategory(store.id, name.trim());
      setMenu((was) => ({ ...was, categories: [...was.categories, fresh] }));
    }, 'أُضيف القسم');
    if (done) setName('');
  };
  const rename = async () => {
    if (editing === null) return;
    const done = await attempt(async () => {
      const fresh = await renameCategory(store.id, editing.id, renamed.trim());
      setMenu((was) => ({ ...was, categories: was.categories.map((row) => (row.id === fresh.id ? fresh : row)) }));
    }, 'حُفظ');
    if (done) setEditing(null);
  };
  const drop = async () => {
    if (editing === null) return;
    const it = editing;
    setEditing(null);
    if (!(await ask({ title: `تحذف «${it.name}»؟`, body: 'القسم فارغ، ولا يُحذف معه صنف.', yes: 'احذفه', no: 'أبقه' }))) return;
    await attempt(async () => {
      await removeCategory(store.id, it.id);
      setMenu((was) => ({ ...was, categories: was.categories.filter((row) => row.id !== it.id) }));
    }, 'حُذف القسم');
  };
  return (
    <View style={styles.grow}>
      <PageHeader title="الأقسام" onBack={nav.back} />
      <FormScroll contentContainerStyle={styles.body}>
        {sections.length > 0 ? (
          <Panel>
            {sections.map((row) => (
              <Line
                key={row.id}
                title={row.name}
                note={count(row.id) === 0 ? 'فارغ' : itemWord(count(row.id))}
                onPress={() => {
                  setRenamed(row.name);
                  setEditing(row);
                }}
              />
            ))}
          </Panel>
        ) : (
          <T color={ui.c.muted}>القسم يجمع أصنافاً متشابهة، ويراه الزبون عنواناً في قائمتك.</T>
        )}
        <Field label="قسم جديد" value={name} onChange={setName} max={60} hint="مثل: وجبات، مشروبات" />
      </FormScroll>
      <CtaDock>
        <Cta label="أضف القسم" onPress={add} disabled={name.trim().length === 0 || menu === null} testID="section-add" />
      </CtaDock>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="القسم" scroll>
        <View style={styles.sheet}>
          <Field label="الاسم" value={renamed} onChange={setRenamed} max={60} />
          <Cta label="احفظ" onPress={rename} disabled={renamed.trim().length === 0} />
          {editing && count(editing.id) === 0 ? <Cta quiet label="احذف القسم" onPress={drop} /> : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  body: { paddingHorizontal: SIZE.page, paddingTop: 4, paddingBottom: DOCK, gap: 12 },
  sheet: { gap: 12 },
});
