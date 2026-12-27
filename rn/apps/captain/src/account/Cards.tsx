// **«البطاقات المحفوظة»** (`/account/cards`) بمنطق `screens/Cards.tsx` ونصوصِها حرفاً (SPEC §٦.٤).
//
// **لا رقمَ بطاقةٍ هنا ولا رمزَ مزوّد**: المحفوظُ `provider_token` ولا يخرج من الخلفية أبداً — فما يُعرض ما يعرّف البطاقةَ لصاحبها:
// العلامةُ وآخرُ أربعةٍ وانتهاؤها. **ولا زرَّ «إضافة بطاقة»**: البطاقةُ تُحفظ حين يُدفع بها — والشاشةُ تقول ذلك بدل زرٍّ يعد بما لا يقع.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { deleteSavedCard, listSavedCards, makeCardDefault } from '@/api/endpoints';
import type { SavedCard } from '@/api/types';
import { tr } from '@/lib/i18n';

export function Cards({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [cards, setCards] = useState<SavedCard[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setCards(await listSavedCards());
  }, []);

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة البطاقات')));
  }, [load]);

  async function act(cardId: string, action: () => Promise<unknown>) {
    setBusy(cardId);
    setError(null);
    try {
      await action();
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر التنفيذ'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-cards">
      <OrangeHeader testID="cards-header">
        <View style={styles.head}>
          <IconButton testID="cards-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="cards-title">
            {tr('البطاقات المحفوظة')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="cards-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {cards === null && !error ? (
          <View style={styles.stack} testID="cards-loading" accessibilityLabel={tr('جارٍ التحميل')}>
            <Skeleton height={150} round={radius.card} />
          </View>
        ) : null}

        {cards?.length === 0 ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="cards-none">
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('لا بطاقات محفوظة')}
            </Txt>
            <Txt v="label" color={ui.c.muted}>
              {tr('تُحفظ البطاقة حين تدفع بها وتختار حفظها — لا من هذه الشاشة.')}
            </Txt>
          </View>
        ) : null}

        {(cards ?? []).map((card) => (
          <View
            key={card.id}
            style={[styles.card, { backgroundColor: ui.c.surface, borderColor: card.is_default ? ui.c.accent : ui.c.line }]}
            testID={`cards-${card.id}`}
          >
            <View style={styles.top}>
              <View style={[styles.brand, { backgroundColor: ui.c.sunken }]}>
                <Txt v="caption" color={ui.c.text} numberOfLines={1} style={styles.strong}>
                  {card.brand ?? tr('بطاقة')}
                </Txt>
              </View>
              <View style={styles.grow}>
                {/* ما هو مطبوعٌ على البطاقة يُعرض كما هو ليطابقها الكابتنُ بعينه */}
                <Txt v="label" color={ui.c.text} style={styles.num}>
                  {`‪•••• ${card.last4}‬`}
                </Txt>
                <Txt v="caption" color={ui.c.muted} style={styles.num}>
                  {`${String(card.expiry_month).padStart(2, '0')}/${card.expiry_year}`}
                </Txt>
              </View>
              {card.is_default ? (
                <View style={[styles.chip, { backgroundColor: ui.c.successSoft }]}>
                  <Txt v="caption" color={ui.c.success} style={styles.strong}>
                    {tr('افتراضية')}
                  </Txt>
                </View>
              ) : null}
            </View>
            {/* **الفعلان شريطٌ تحت البطاقة** — كلٌّ منهما ٤٤ للمس، والحذفُ بلون الخطر نصّاً لا زرّاً ممتلئاً */}
            <View style={[styles.acts, { borderTopColor: ui.c.line }]}>
              {card.is_default ? null : (
                <Press
                  testID={`cards-${card.id}-default`}
                  label={tr('اجعلها افتراضية')}
                  disabled={busy === card.id}
                  onPress={() => void act(card.id, () => makeCardDefault(card.id))}
                  outerStyle={styles.grow}
                  style={styles.act}
                >
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('اجعلها افتراضية')}
                  </Txt>
                </Press>
              )}
              <Press
                testID={`cards-${card.id}-delete`}
                label={tr('حذف البطاقة •••• {0}', { 0: card.last4 })}
                disabled={busy === card.id}
                onPress={() => void act(card.id, () => deleteSavedCard(card.id))}
                outerStyle={styles.grow}
                style={styles.act}
              >
                <Txt v="label" color={ui.c.danger} style={styles.strong}>
                  {tr('حذف')}
                </Txt>
              </Press>
            </View>
          </View>
        ))}

        <View style={styles.fine} testID="cards-fine">
          <LineIcon name="lock" size={16} color={ui.c.muted} />
          <Txt v="caption" color={ui.c.muted} style={styles.grow}>
            {tr('لا نحتفظ برقم بطاقتك ولا برمزها السري — رمزٌ من المزوّد فقط. وتُحفظ البطاقة حين تدفع بها وتختار حفظها.')}
          </Txt>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  brand: { minWidth: 56, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  acts: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, marginHorizontal: -space.xxl, marginBottom: -space.xxl },
  act: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  fine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
});
