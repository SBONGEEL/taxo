// **«المستوى والمهام»** — تبويبُ الكابتن، بمنطق `screens/t2/MissionsT2.tsx` ونصوصِها حرفاً: نداءٌ واحد (`GET /drivers/me/progress`) عند
// الفتح؛ بطاقةُ المستوى وسلّمُ المستويات (منجَزٌ · حاليّ · مقفل)؛ أثرُ المستوى **بالأمتار أو «لا أثر»** — جملةٌ مقيسة لا وعد؛ «للمستوى
// التالي: …» من أوّل مهمّةٍ ناقصة؛ مهامُّ الشهر بشريط تقدّمها؛ و«شاراتي» بتواريخها (تُعرض ولو كان المفتاحُ مطفأً).
//
// شريطُ التقدّم نسبةُ رسمٍ من حقيقتَين لا رقمُ عمل — ولا نقاطَ ولا مكافأةَ ولا «استلم»: ليست في التطبيق.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space, useRetry } from '@taxo/core';
import { InkSurface, LineIcon, OrangeHeader, Skeleton, Txt, useBarClearance, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyProgress } from '@/api/endpoints';
import type { MyProgress } from '@/api/types';
import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';
import { LEVEL_LABEL, nextStep } from '@/screens/Missions';

export function Missions({ active }: { active: boolean }) {
  const ui = useUi();
  const clearance = useBarClearance();
  const [data, setData] = useState<MyProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const again = useRetry(active && error !== null && data === null);
  useEffect(() => {
    if (!active) return;
    getMyProgress()
      .then((next) => {
        setData(next);
        setError(null);
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة المهام')));
  }, [active, again]);

  // سلّمُ المستويات: كلُّ ما في الجدول حتى أعلاه — الاسمُ من بيته الواحد (`LEVEL_LABEL`)
  const ladder = data ? Array.from({ length: Math.max(data.max_level + 1, data.level + 1) }, (_, index) => index) : [];
  const next = data ? nextStep(data.missions) : null;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-missions">
      {/* تبويبٌ لا صفحةٌ داخليّة — فلا رجوعَ والشريطُ تحته */}
      <OrangeHeader testID="missions-header">
        <Txt v="title" color={ui.c.onHeader} numberOfLines={1} testID="missions-title">
          {tr('المستوى والمهام')}
        </Txt>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={[styles.content, { paddingBottom: clearance + space.section }]} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="missions-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null ? (
          error ? null : (
            <View style={styles.stack} testID="missions-loading">
              <Skeleton height={220} round={radius.card} />
              <Skeleton height={96} round={radius.card} />
              <Skeleton height={96} round={radius.card} />
            </View>
          )
        ) : (
          <>
            {data.enabled ? (
              <View style={styles.level} testID="missions-level">
                <InkSurface id="taxo-level" />
                <View style={styles.line}>
                  <View style={[styles.medal, { backgroundColor: ui.c.accent }]}>
                    <LineIcon name="level" size={22} color={ui.c.headerInk} />
                  </View>
                  <View style={styles.grow}>
                    <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                      {tr('مستواك')}
                    </Txt>
                    <Txt v="title" color={ui.c.onInk} testID="missions-level-name">
                      {LEVEL_LABEL[data.level] ?? tr('المستوى {0}', { 0: digits(String(data.level)) })}
                    </Txt>
                  </View>
                </View>

                <View style={styles.ladder} testID="missions-ladder">
                  {ladder.map((index) => {
                    const done = index < data.level;
                    const now = index === data.level;
                    return (
                      <View
                        key={index}
                        style={[styles.rung, now ? { backgroundColor: ui.c.accent, borderColor: ui.c.accent } : { borderColor: ui.c.onInk }, done || now ? null : styles.locked]}
                        testID={`missions-rung-${index}`}
                      >
                        <LineIcon name={done ? 'check' : now ? 'star' : 'lock'} size={13} color={now ? ui.c.headerInk : ui.c.onInk} />
                        <Txt v="caption" color={now ? ui.c.headerInk : ui.c.onInk} style={styles.strong}>
                          {LEVEL_LABEL[index] ?? digits(String(index))}
                        </Txt>
                      </View>
                    );
                  })}
                </View>

                {/* الأثرُ بالأمتار — جملةٌ مقيسة لا وعد */}
                {data.level_effect_meters > 0 ? (
                  <Txt v="label" color={ui.c.onInk} testID="missions-effect">
                    {`${tr('يقرّبك من الطلبات القريبة')} ${digits(String(data.level_effect_meters))} ${tr('متراً — والأقربُ إليك يبقى الأوّلَ دائماً.')}`}
                  </Txt>
                ) : (
                  <Txt v="label" color={ui.c.onInk} style={styles.dim} testID="missions-effect">
                    {tr('لا أثرَ لمستواك على ترتيب الطلبات في سوقك حالياً.')}
                  </Txt>
                )}
                {/* ومستوىً بلا «كم بقي» شارةٌ لا حافز */}
                {next ? (
                  <Txt v="label" color={ui.c.accent} style={styles.strong} testID="missions-next">
                    {`${tr('للمستوى التالي:')} ${next}`}
                  </Txt>
                ) : data.missions_total > 0 ? (
                  <Txt v="label" color={ui.c.onInk} testID="missions-alldone">
                    {`${tr('أنجزتَ مهامَّ الشهر كلَّها —')} ${digits(String(data.missions_done))} ${tr('من')} ${digits(String(data.missions_total))}.`}
                  </Txt>
                ) : null}
              </View>
            ) : null}

            {data.enabled ? (
              <>
                <Txt v="heading" color={ui.c.text}>
                  {tr('مهامُّ هذا الشهر')}
                </Txt>
                {(data.missions ?? []).length === 0 ? (
                  <Txt v="label" color={ui.c.muted} testID="missions-empty">
                    {tr('لا مهامَّ هذا الشهر بعد.')}
                  </Txt>
                ) : (
                  <View style={styles.stack}>
                    {data.missions.map((item, index) => {
                      // نسبةُ رسمٍ من حقيقتَين لا قيمةٌ يرسلها الخادم
                      const ratio = Math.min(1, Number(item.value) / Math.max(1e-9, Number(item.target)));
                      const tone = item.done ? ui.c.success : ui.c.accent;
                      return (
                        <View key={item.mission.id} style={[styles.card, { backgroundColor: ui.c.surface, borderColor: item.done ? ui.c.success : ui.c.line }]} testID={`missions-item-${index}`}>
                          <View style={styles.line}>
                            <View style={[styles.tile, { backgroundColor: item.done ? ui.c.successSoft : ui.c.sunken }]}>
                              <LineIcon name={item.done ? 'check' : item.mission.metric === 'min_rating' ? 'star' : 'level'} size={18} color={item.done ? ui.c.success : ui.c.text} />
                            </View>
                            <View style={styles.grow}>
                              <Txt v="label" color={ui.c.text} style={styles.strong}>
                                {item.mission.title}
                              </Txt>
                              {item.mission.description ? (
                                <Txt v="caption" color={ui.c.muted}>
                                  {item.mission.description}
                                </Txt>
                              ) : null}
                            </View>
                          </View>
                          <View style={styles.line}>
                            <View style={[styles.track, { backgroundColor: ui.c.sunken }]}>
                              <View style={[styles.fill, { backgroundColor: tone, width: `${Math.round(ratio * 100)}%` }]} />
                            </View>
                            <Txt v="caption" color={ui.c.text} style={styles.num}>
                              {`${digits(item.value)}/${digits(item.target)}`}
                            </Txt>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            ) : null}

            {/* الشاراتُ تُعرض ولو كان المفتاحُ مطفأً — تقديرٌ نالَه صاحبُه */}
            <Txt v="heading" color={ui.c.text}>
              {tr('شاراتي')}
            </Txt>
            {(data.badges ?? []).length === 0 ? (
              <Txt v="label" color={ui.c.muted} testID="missions-nobadges">
                {tr('لم تُمنح شاراتٍ بعد.')}
              </Txt>
            ) : (
              <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="missions-badges">
                {data.badges.map((row, index) => (
                  <View key={row.badge.id} style={styles.line} testID={`missions-badge-${index}`}>
                    <LineIcon name="check" size={18} color={ui.c.success} />
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong}>
                        {row.badge.label}
                      </Txt>
                      {row.badge.description ? (
                        <Txt v="caption" color={ui.c.muted}>
                          {row.badge.description}
                        </Txt>
                      ) : null}
                    </View>
                    <Txt v="caption" color={ui.c.muted} style={styles.num}>
                      {digits(row.granted_at.slice(0, 10))}
                    </Txt>
                  </View>
                ))}
              </View>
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
  content: { padding: space.page, gap: space.xxl },
  stack: { gap: space.lg },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  dim: { opacity: 0.72 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  level: { borderRadius: radius.card, overflow: 'hidden', padding: space.section, gap: space.xxl },
  medal: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  ladder: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  rung: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 32, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1 },
  locked: { opacity: 0.45 },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
