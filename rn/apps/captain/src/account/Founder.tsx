// **«كابتن مؤسِّس»** (`/account/founder`) بمنطق `screens/t2/FounderT2.tsx` ونصوصِها حرفاً: رقمُه الدائم، ومفتاحُ الظهور في جدار المؤسّسين،
// والجدارُ نفسُه، وسطرُ السفير؛ وغيرُ المؤسِّس يرى الشرحَ وعدّادَ المقاعد الباقية — ولا شارةَ تُخترع له.
//
// **فرقٌ مكتوب (عالق)**: البطاقةُ والشهادةُ وملصقُ السيارة تُرسم في التطبيق الحاليّ على لوحة رسم المتصفّح (`lib/founder-art.ts`) وتُحفظ
// صورةً وPDF (`lib/media-save.ts`). النسخةُ الجديدةُ لا لوحةَ رسمٍ فيها ولا حفظَ ملفّ بعد ⇒ «حفظ» يقول «قريباً»، و«مشاركة» ترسل **النصَّ
// والرابطَ وحدَهما** بورقة النظام (بلا الصورة). والرقمُ يُعرض على بطاقةٍ بسيطةٍ مكانَ المعاينة.

import { Share } from '@capacitor/share';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IS_TRIAL, fonts, radius, space } from '@taxo/core';
import { Button, IconButton, InkSurface, LineIcon, OrangeHeader, Skeleton, Toggle, Txt, useUi } from '@taxo/ui';

import { getFounderSeats, getFounderWall, getMyFounder, setMyFounderWall } from '@/api/endpoints';
import type { FounderSeats, FounderWallRow, MyFounder } from '@/api/types';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

const DOWNLOAD_URL = 'https://taxo.tajora.ly/download';

export function Founder({ onBack, onUnbuilt }: { onBack: () => void; onUnbuilt: (name: string) => void }) {
  const ui = useUi();
  const { profile, error: profileError, loading: profileLoading, retry: retryProfile } = useDriver();
  const [mine, setMine] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  const [wall, setWall] = useState<FounderWallRow[]>([]);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    getMyFounder()
      .then(setMine)
      .catch(() => setMine({ founder: false, wall_opt_in: false, ambassador: false }));
  }, []);
  // **مقاعدُ دولته وجدارُها** (§١٤٤-ب) — لكلِّ دولةٍ ترقيمُها
  const country = profile?.user.country_code ?? null;
  useEffect(() => {
    if (!country) return;
    getFounderSeats(country)
      .then(setSeats)
      .catch(() => setSeats(null));
    getFounderWall(country)
      .then(setWall)
      .catch(() => setWall([]));
  }, [country]);

  const toggleWall = async () => {
    if (!mine) return;
    const answer = await setMyFounderWall(!mine.wall_opt_in).catch(() => null);
    if (answer) {
      setMine({ ...mine, wall_opt_in: answer.wall_opt_in });
      // الجدارُ يُعاد قراءتُه: من اختار يظهر فيه، ومن تراجع يغيب
      if (country)
        getFounderWall(country)
          .then(setWall)
          .catch(() => undefined);
    }
  };

  const share = async (number: number) => {
    setSharing(true);
    try {
      await Share.share({ text: `${tr('أنا كابتن مؤسِّس #{0} في TAXO', { 0: digits(String(number)) })}\n${DOWNLOAD_URL}`, dialogTitle: tr('مشاركة') });
    } catch {
      // أُغلقت الورقةُ بلا اختيار — لا شيءَ يُقال
    } finally {
      setSharing(false);
    }
  };

  const failed = !profile && profileError && !profileLoading;
  const loading = !failed && (!profile || mine === null);
  const founder = mine && mine.founder && mine.number != null && mine.founded_at ? { ...mine, number: mine.number } : null;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-founder">
      <OrangeHeader testID="founder-header">
        <View style={styles.head}>
          <IconButton testID="founder-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="founder-title">
            {tr('كابتن مؤسِّس')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {failed ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="founder-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {profileError}
            </Txt>
            <Button testID="founder-retry" label={tr('أعد المحاولة')} kind="soft" size="sm" onPress={retryProfile} />
          </View>
        ) : loading ? (
          <View style={styles.stack} testID="founder-loading" accessibilityLabel={tr('جارٍ التحميل')}>
            <Skeleton height={200} round={radius.card} />
            <Skeleton height={64} round={radius.card} />
          </View>
        ) : founder ? (
          <>
            <View
              style={[styles.stage, { borderColor: ui.c.inkBorder }]}
              accessibilityLabel={tr('كابتن مؤسِّس #{0}', { 0: digits(String(founder.number)) })}
              testID="founder-card"
            >
              <InkSurface id="taxo-founder-card" />
              <View style={[styles.medal, { backgroundColor: ui.c.accent }]}>
                <LineIcon name="star" size={26} color={ui.c.headerInk} />
              </View>
              <Txt v="title" color={ui.c.onInk} style={styles.number} testID="founder-number">
                {`#${digits(String(founder.number))}`}
              </Txt>
              <Txt v="label" color={ui.c.onInk} center testID="founder-name">
                {profile?.user.name ?? ''}
              </Txt>
            </View>

            {founder.ambassador ? (
              <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="founder-ambassador">
                <LineIcon name="star" size={18} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {tr('أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.')}
                </Txt>
              </View>
            ) : null}

            <View style={styles.actions}>
              {/* الزرُّ يأخذ عرضَ محتواه — فالنصفان بحاويتَين (ظهرا قصيرَين على S21، 2113) */}
              {/* حفظُ البطاقة والشهادة صورةً لم يُبنَ بعد — فلا زرَّ لا يعمل في حزمة الناس */}
              {IS_TRIAL ? (
                <View style={styles.grow}>
                  <Button testID="founder-save" label={tr('حفظ')} kind="primary" size="lg" onPress={() => onUnbuilt(tr('البطاقة والشهادة وملصق السيارة'))} />
                </View>
              ) : null}
              <View style={styles.grow}>
                <Button testID="founder-share" label={tr('مشاركة')} kind="soft" size="lg" icon="share" busy={sharing} onPress={() => void share(founder.number)} />
              </View>
            </View>

            <View style={[styles.wallrow, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('اظهر في جدار المؤسّسين')}
              </Txt>
              <Toggle testID="founder-wall-toggle" label={tr('اظهر في جدار المؤسّسين')} value={founder.wall_opt_in} onChange={() => void toggleWall()} />
            </View>
            <Wall rows={wall} />
          </>
        ) : (
          <>
            <Txt v="body" color={ui.c.text} testID="founder-text">
              {tr('أوائلُ كباتن TAXO المعتمَدين يحملون رقماً دائماً وشارةً خاصّة — يُعطى الرقمُ لحظةَ اعتماد الحساب.')}
            </Txt>
            {seats && seats.open && seats.remaining !== null ? (
              <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="founder-seats">
                <LineIcon name="star" size={18} color={ui.c.warning} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {tr('باقي {0} مقعد مؤسِّس', { 0: digits(String(seats.remaining)) })}
                </Txt>
              </View>
            ) : null}
            <Wall rows={wall} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** **جدارُ المؤسّسين** (§١٤٤/١١) — من اختار وحدَه: أوّلُ كلمتين من الاسم والمدينةُ والرقم */
function Wall({ rows }: { rows: FounderWallRow[] }) {
  const ui = useUi();
  if (rows.length === 0) return null;
  return (
    <View style={styles.stack} accessibilityLabel={tr('جدار المؤسّسين')} testID="founder-wall">
      <Txt v="label" color={ui.c.muted} style={styles.strong}>
        {tr('جدار المؤسّسين')}
      </Txt>
      <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
        {rows.map((row, index) => (
          <View key={row.number} testID={`founder-wall-${row.number}`} style={[styles.wallitem, index > 0 ? { borderTopWidth: 1, borderTopColor: ui.c.line } : null]}>
            <Txt v="label" color={ui.c.accentText} style={styles.wallnum}>
              {`#${digits(String(row.number))}`}
            </Txt>
            <Txt v="label" color={ui.c.text} numberOfLines={1} style={[styles.grow, styles.strong]}>
              {row.name}
            </Txt>
            {row.city ? (
              <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                {row.city}
              </Txt>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  stage: { alignItems: 'center', gap: space.md, borderRadius: radius.card, borderWidth: 1, paddingVertical: space.section, paddingHorizontal: space.xxl, overflow: 'hidden' },
  medal: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: fonts.num, fontSize: 44, lineHeight: 54, writingDirection: 'ltr' },
  actions: { flexDirection: 'row', gap: space.lg },
  wallrow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  wallitem: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg },
  wallnum: { fontFamily: fonts.num, minWidth: 44, writingDirection: 'ltr' },
  strong: { fontFamily: fonts.bold },
});
