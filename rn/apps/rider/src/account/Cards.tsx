// **«بطاقاتي»** (`/account/cards`) بمنطق `screens/Cards.tsx` ونصوصِها حرفاً (SPEC §٦.٤ — «الدفع بضغطة»).
//
// **لا رمزَ مزوّدٍ يصل هنا أبداً**: الخادمُ يسلّم العلامةَ وآخرَ أربعةٍ والانتهاءَ لا غير. **ولا زرَّ «إضافة»**: البطاقةُ تُحفظ عند الدفع
// وحدَه، والفراغُ يقول ذلك. والنداءاتُ الثلاثةُ حرفاً — ولا تأكيدَ للحذف كما لم يكن؛ وحذفُ الافتراضيّة يرقّي غيرَها في الخادم.

import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { IconButton, LineIcon, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { deleteSavedCard, listSavedCards, setDefaultCard } from '@/api/endpoints';
import type { SavedCard } from '@/api/types';
import { tr } from '@/lib/i18n';

export function Cards({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const [cards, setCards] = useState<SavedCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    () =>
      listSavedCards()
        .then(setCards)
        .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة بطاقاتك')))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function act(cardId: string, action: () => Promise<unknown>) {
    // ضغطةٌ ثانيةٌ والأولى لم تنتهِ لا تُنفَّذ
    if (busy !== null) return;
    setBusy(cardId);
    setError(null);
    try {
      await action();
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ الإجراء'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-cards">
      <OrangeHeader testID="cards-header">
        <View style={styles.head}>
          <IconButton testID="cards-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="cards-title">
            {tr('بطاقاتي')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.stack} testID="cards-loading">
            <Skeleton height={150} round={radius.card} />
          </View>
        ) : (
          <>
            {error ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="cards-error">
                <LineIcon name="alert" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {error}
                </Txt>
              </View>
            ) : null}

            {cards.length === 0 ? (
              <View style={styles.empty} testID="cards-none">
                <View style={[styles.emptyIcon, { backgroundColor: ui.c.sunken }]}>
                  <LineIcon name="card" size={28} color={ui.c.muted} />
                </View>
                <Txt v="heading" color={ui.c.text} center>
                  {tr('لا بطاقات محفوظة')}
                </Txt>
                <Txt v="label" color={ui.c.muted} center>
                  {tr('عند الدفع بالبطاقة يمكنك اختيار حفظها للمرة القادمة.')}
                </Txt>
              </View>
            ) : (
              cards.map((card) => (
                <View key={card.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: card.is_default ? ui.c.accent : ui.c.line }]} testID={`cards-${card.id}`}>
                  <View style={styles.top}>
                    <Txt v="heading" color={ui.c.text} style={[styles.grow, styles.ltr]} numberOfLines={1}>
                      {card.brand ?? tr('بطاقة')}
                    </Txt>
                    {card.is_default ? (
                      <View style={[styles.chip, { backgroundColor: ui.c.successSoft }]} testID={`cards-${card.id}-is-default`}>
                        <Txt v="caption" color={ui.c.success} style={styles.strong}>
                          {tr('الافتراضية')}
                        </Txt>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.top}>
                    {/* ما هو مطبوعٌ على البطاقة يُعرض كما هو ليطابقها صاحبُها بعينه */}
                    <Txt v="label" color={ui.c.text} style={[styles.grow, styles.num]}>
                      {`‪•••• ${card.last4}‬`}
                    </Txt>
                    <Txt v="caption" color={ui.c.muted}>
                      {`${tr('تنتهي')} ‪${String(card.expiry_month).padStart(2, '0')}/${card.expiry_year}‬`}
                    </Txt>
                  </View>
                  {/* الفعلان شريطٌ تحت البطاقة — كلٌّ منهما ٤٨ للمس، والحذفُ بلون الخطر */}
                  <View style={[styles.acts, { borderTopColor: ui.c.line }]}>
                    {card.is_default ? null : (
                      <Press
                        testID={`cards-${card.id}-default`}
                        label={tr('اجعلها الافتراضية')}
                        disabled={busy !== null}
                        onPress={() => void act(card.id, () => setDefaultCard(card.id))}
                        outerStyle={styles.grow}
                        style={styles.act}
                      >
                        <LineIcon name="star" size={16} color={ui.c.text} />
                        <Txt v="label" color={ui.c.text} style={styles.strong}>
                          {tr('اجعلها الافتراضية')}
                        </Txt>
                      </Press>
                    )}
                    <Press
                      testID={`cards-${card.id}-delete`}
                      label={tr('حذف البطاقة')}
                      disabled={busy !== null}
                      onPress={() => void act(card.id, () => deleteSavedCard(card.id))}
                      outerStyle={card.is_default ? styles.actEnd : styles.actNarrow}
                      style={styles.act}
                    >
                      <LineIcon name="trash" size={18} color={ui.c.danger} />
                    </Press>
                  </View>
                </View>
              ))
            )}
          </>
        )}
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
  empty: { alignItems: 'center', gap: space.lg, paddingVertical: space.section },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  acts: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, marginHorizontal: -space.xxl, marginBottom: -space.xxl },
  act: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
  actNarrow: { width: 64 },
  actEnd: { width: 64, marginStart: 'auto' },
  strong: { fontFamily: fonts.bold },
  ltr: { textAlign: 'left', writingDirection: 'ltr' },
  num: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr' },
});
