// **«بياناتي»** (`/account/profile`) بمنطق `screens/Profile.tsx` ونصوصِها: بطاقةُ الصورة، وتنبيهُ «رقمك غير مُثبَت»، والجنسُ (يُعرض ولا
// يُبدَّل — إقرارٌ أُعطي عند التسجيل)، و«من يقودني افتراضياً» بخياراته الثلاثة عبر `PATCH /auth/me`، وملاحظةُ «الخصوصية»، والخروج.
// **والشروطُ شروطُ الأصل**: الجنسُ بمفتاح الخدمة النسائيّة، والتفضيلُ بالمفتاح مع الإقرار (`lib/women.ts`)، والخصوصيّةُ بالإقرار وحدَه.
//
// **ما لم يُبنَ بعدُ ويُقال**: رفعُ الصورة وتغييرُها وحذفُها، وخطوةُ إثبات الرقم بالرمز.

import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, IconButton, LineIcon, OrangeHeader, Press, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { updateMe } from '@/api/endpoints';
import type { GenderPreference } from '@/api/types';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useWomenService } from '@/lib/women';

/** التفضيلُ بخياراته الثلاثة كما في الأصل */
const PREFERENCES: { value: GenderPreference; label: string }[] = [
  { value: 'female', label: tr('إناث') },
  { value: 'male', label: tr('ذكور') },
  { value: 'any', label: tr('الجميع') },
];

export interface ProfileProps {
  onBack: () => void;
  onUnbuilt: (title: string) => void;
}

export function Profile({ onBack, onUnbuilt }: ProfileProps) {
  const ui = useUi();
  const { user, signOut, refreshUser } = useSession();
  // `enabled` يفتح عرضَ الجنس، و`available` (المفتاحُ مع الإقرار) يفتح ما يَعِد بمطابقة
  const { enabled, available, defaultPreference } = useWomenService();
  const [savingPreference, setSavingPreference] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;
  // ملاحظةُ الخصوصيّة بالإقرار وحدَه — حقيقةٌ عن بياناتها تسري والخدمةُ مطفأة
  const privacyNote = user.gender === 'female';

  async function savePreference(next: GenderPreference) {
    setSavingPreference(true);
    setError(null);
    try {
      await updateMe({ ride_gender_preference: next });
      await refreshUser();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ التفضيل'));
    } finally {
      setSavingPreference(false);
    }
  }

  const card = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const initial = (user.name ?? '').trim().charAt(0) || tr('؟');

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-profile">
      <OrangeHeader testID="profile-header">
        <View style={styles.head}>
          <IconButton testID="profile-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="profile-title">
            {tr('بياناتي')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* الصورةُ بجوار بياناته: اختياريّةٌ، ويراها كابتنُ رحلته بعد القبول وحدَه */}
        <View style={[card, styles.idcard]} testID="profile-photo">
          <Press testID="profile-photo-circle" label={tr('صورتي')} onPress={() => onUnbuilt(tr('صورتي'))} style={[styles.avatar, { backgroundColor: ui.c.accent }]}>
            <Txt style={[styles.avatarLetter, { color: ui.c.onAccent }]}>{initial}</Txt>
          </Press>
          <View style={styles.grow}>
            <Txt v="heading" color={ui.c.text} numberOfLines={1} testID="profile-name">
              {user.name}
            </Txt>
            <Txt v="label" color={ui.c.muted} style={styles.phone} testID="profile-phone">
              {user.phone ?? ''}
            </Txt>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {tr('صورتي')}
            </Txt>
            <Txt v="caption" color={ui.c.muted}>
              {tr('اختياريةٌ، ويراها كابتنُ رحلتك بعد قبوله طلبَك وحده — لا قبله، ولا يراها راكبٌ آخر. وتظهر فور رفعها. المس الدائرةَ لتغييرها أو حذفها.')}
            </Txt>
          </View>
        </View>

        {!user.phone_verified ? (
          <View style={[styles.callout, { backgroundColor: ui.c.warningSoft }]} testID="profile-unverified">
            <LineIcon name="alert" size={20} color={ui.c.warning} />
            <View style={[styles.grow, styles.calloutMain]}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('رقمك غير مُثبَت')}
              </Txt>
              <Txt v="caption" color={ui.c.text}>
                {tr('أثبت ملكية رقمك لتأمين حسابك — يُطلب مرةً واحدة.')}
              </Txt>
              <Button testID="profile-verify" label={tr('أثبت رقمي الآن')} kind="ink" size="md" onPress={() => onUnbuilt(tr('أثبت رقمي الآن'))} />
            </View>
          </View>
        ) : null}

        {/* الجنسُ يُعرض ولا يُبدَّل من هنا؛ والتفضيلُ الافتراضيُّ يُنسخ إلى كلِّ طلبٍ لا تختار فيه شيئاً */}
        {(enabled && user.gender) || available ? (
          <View style={card} testID="profile-gender-card">
            {enabled && user.gender ? (
              <View style={styles.srow} testID="profile-gender">
                <LineIcon name="account" size={20} color={ui.c.text} />
                <View style={styles.grow}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('الجنس')}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {tr('إقرارٌ ذاتيّ أعطيتَه عند التسجيل — لا نطلب وثيقة، ولا يظهر لأي مستخدمٍ آخر. عليه تُبنى مطابقةُ تفضيلات الرحلات، ولتعديله راجع الدعم.')}
                  </Txt>
                </View>
                <Txt v="label" color={ui.c.text} style={styles.strong} testID="profile-gender-value">
                  {user.gender === 'female' ? tr('أنثى') : tr('ذكر')}
                </Txt>
              </View>
            ) : null}
            {available ? (
              <View style={styles.srow} testID="profile-preference">
                <LineIcon name="rides" size={20} color={ui.c.text} />
                <View style={[styles.grow, styles.calloutMain]}>
                  <Txt v="label" color={ui.c.text} style={styles.strong}>
                    {tr('من يقودني افتراضياً')}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted}>
                    {tr('يسري على كل طلبٍ لا تختارين فيه غيره — ولك تغييره لرحلةٍ واحدة من شاشة الطلب.')}
                  </Txt>
                  {/* لا حفظان معاً */}
                  <View style={styles.choices} accessibilityLabel={tr('من يقودني افتراضياً')}>
                    {PREFERENCES.map((option) => (
                      <Chip
                        key={option.value}
                        testID={`profile-preference-${option.value}`}
                        label={option.label}
                        selected={defaultPreference === option.value}
                        onPress={() => {
                          if (!savingPreference) void savePreference(option.value);
                        }}
                      />
                    ))}
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {privacyNote ? (
          <View style={[card, styles.privacy]} testID="profile-privacy">
            <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="lock" size={18} color={ui.c.text} />
            </View>
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('الخصوصية')}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {tr('جنسُكِ لا يُعرض لأي كابتن — لا قبل القبول ولا بعده. وخريطةُ السيارات القريبة تعرض موقعاً واتجاهاً وفئةَ مركبةٍ فقط، بلا اسمٍ ولا لوحةٍ ولا أي معرّفٍ يُتابَع بين الجلسات.')}
              </Txt>
            </View>
          </View>
        ) : null}

        {error ? (
          <Txt v="label" color={ui.c.danger} testID="profile-error">
            {error}
          </Txt>
        ) : null}

        <Button testID="profile-signout" label={tr('تسجيل الخروج')} kind="soft" size="md" onPress={() => void signOut()} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  strong: { fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  idcard: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xxl, padding: space.xxl },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 38 },
  phone: { fontFamily: fonts.num, textAlign: 'left', writingDirection: 'ltr', marginBottom: space.md },
  callout: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg, borderRadius: radius.card, padding: space.xxl },
  calloutMain: { gap: space.md },
  srow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg, padding: space.xxl },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg, padding: space.xxl },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
