// **الخدمةُ النسائيّة عند الراكبة** — بمنطق `screens/t2/WomenServiceT2.tsx` ونصوصِها حرفاً: بطاقتُها في «حسابي»، وصفحتُها، وورقةُ
// إعلان الجنس لمن لم تُعلنه، وبطاقةُ «كابتنة — قريباً» حيث الخدمةُ لم تبدأ.
//
// **القاعدةُ من `lib/women.ts` المنقولة حرفاً**: مطفأةٌ في السوق ⇒ لا شيء منها (ومن بلغ الصفحةَ يعود إلى «حسابي»)؛ من أعلنت أنها
// أنثى ترى حالَ تفضيلها وتبدّله؛ من أعلن أنه رجل لا تُعرض عليه البطاقة؛ ومن لم يُعلن يُسأل حين يضغط — مرّةً، ولا يُبدَّل بعدها من الهاتف.
//
// **والتفعيلُ هو التفضيلُ الافتراضيُّ القائمُ نفسُه** (`ride_gender_preference` بـ`PATCH /auth/me`) — لا حقلٌ جديدٌ ولا بيانٌ جديد،
// **ولا شيءَ يُكتب إلا بلمستها**. والبطاقةُ في «حسابي» **حالٌ لا زرّ**: تفتح الصفحة، وهناك يُفعَّل ويُوقف.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyRiderOffers, registerWomenInterest, updateMe } from '@/api/endpoints';
import type { GenderPreference, User } from '@/api/types';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useWomenService } from '@/lib/women';

import { Head, Note } from './Commute';

type Gender = NonNullable<User['gender']>;

// ══════════════════════════════════════════════════════════════════ ورقةُ إعلان الجنس

/** السؤالُ نفسُه الذي في التسجيل — **ولا يُكتب شيءٌ قبل «تأكيد»**. أنثى ⇒ `onFemale`؛ رجلٌ ⇒ «الخدمة النسائية للراكبات» في الورقة نفسِها. */
export function DeclareGenderSheet({ open, onClose, onFemale }: { open: boolean; onClose: () => void; onFemale: () => void }) {
  const ui = useUi();
  const { refreshUser } = useSession();
  const [choice, setChoice] = useState<Gender | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declaredMale, setDeclaredMale] = useState(false);

  const close = () => {
    onClose();
    setChoice(null);
    setError(null);
    setDeclaredMale(false);
  };

  const confirm = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateMe({ gender: choice });
      await refreshUser();
      if (choice === 'female') {
        close();
        onFemale();
      } else {
        setDeclaredMale(true);
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر الحفظ'));
      // أُعلن من جهازٍ آخر؟ — الجلسةُ تُقرأ من جديد فلا يبقى السؤالُ معروضاً على ما أُجيب
      await refreshUser().catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const options: { value: Gender; label: string }[] = [
    { value: 'male', label: tr('راكب') },
    { value: 'female', label: tr('راكبة') },
  ];

  return (
    <Sheet open={open} onClose={close} title={tr('الخدمة النسائية')} testID="women-declare-sheet">
      {declaredMale ? (
        <View style={styles.sheet}>
          <Txt v="body" color={ui.c.text} testID="women-declare-male">
            {tr('الخدمة النسائية للراكبات.')}
          </Txt>
          <Button testID="women-declare-ok" label={tr('حسناً')} kind="soft" size="md" onPress={close} />
        </View>
      ) : (
        <View style={styles.sheet}>
          <Txt v="body" color={ui.c.text}>
            {tr('تُعرض الخدمة على من أعلنت أنها أنثى — ولم يُعلَن جنسٌ في حسابك.')}
          </Txt>
          <Txt v="label" color={ui.c.muted}>
            {tr('نخاطبك بصيغة')}
          </Txt>
          <View style={styles.choices}>
            {options.map((option) => {
              const on = choice === option.value;
              return (
                <Press
                  key={option.value}
                  testID={`women-declare-${option.value}`}
                  label={option.label}
                  selected={on}
                  onPress={() => setChoice(option.value)}
                  outerStyle={styles.grow}
                  style={[styles.choice, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1 }]}
                >
                  <Txt v="label" color={ui.c.text} style={on ? styles.strong : undefined}>
                    {option.label}
                  </Txt>
                </Press>
              );
            })}
          </View>
          <Txt v="caption" color={ui.c.muted}>
            {tr('إقرارٌ ذاتيٌّ بلا وثيقة، ولا يظهر لأحد.')}{' '}
            <Txt v="caption" color={ui.c.text} style={styles.strong}>
              {tr('يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.')}
            </Txt>
          </Txt>
          {error ? <Note text={error} tone="danger" testID="women-declare-error" /> : null}
          <Button testID="women-declare-confirm" label={saving ? tr('نحفظ…') : tr('تأكيد')} kind="primary" size="md" busy={saving} disabled={choice === null || saving} onPress={() => void confirm()} />
          <Button testID="women-declare-later" label={tr('ليس الآن')} kind="ghost" size="md" onPress={close} />
        </View>
      )}
    </Sheet>
  );
}

// ══════════════════════════════════════════════════════════════════ بطاقتُها في «حسابي»

/** **تعكس التفضيلَ ولا تكتبه**: لمستُها تفتح الصفحة — ومن لم تُعلن جنسَها تُسأل أوّلاً. */
export function WomenServiceCard({ onOpen }: { onOpen: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  const women = useWomenService();
  const [asking, setAsking] = useState(false);

  // مطفأةٌ في السوق ⇒ لا شيء — إلا «قريباً» حيث الخدمةُ معلَنةٌ ولم تبدأ؛ ومن أعلن أنه رجل لا بطاقةَ له
  if (!women.enabled) return user?.gender === 'male' ? null : <WomenSoonCard />;
  const on = women.available && women.defaultPreference === 'female';

  return (
    <>
      {user?.gender === 'male' ? null : (
        <Press
          testID="account-women"
          label={women.available ? tr('الخدمة النسائية — {0}', { 0: on ? tr('مفعّلة') : tr('غير مفعّلة') }) : tr('الخدمة النسائية')}
          onPress={() => (user?.gender ? onOpen() : setAsking(true))}
          style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
        >
          <View style={[styles.cardIcon, { backgroundColor: ui.c.sunken }]}>
            <LineIcon name="account" size={20} color={ui.c.accentText} />
          </View>
          <View style={styles.grow}>
            <Txt v="bodyStrong" color={ui.c.text}>
              {tr('الخدمة النسائية')}
            </Txt>
            <Txt v="caption" color={ui.c.muted} testID="account-women-sub">
              {women.available ? tr('نطابقك مع كابتنة فقط') : tr('تُعرض على من أعلنت أنها أنثى')}
            </Txt>
          </View>
          {/* حالٌ لا زرّ — ومن لم تُعلن جنسَها لا حالَ لها: سهمٌ إلى الصفحة */}
          {women.available ? (
            <View style={[styles.state, { backgroundColor: on ? ui.c.successSoft : ui.c.sunken }]} testID="account-women-state">
              <Txt v="caption" color={on ? ui.c.success : ui.c.muted} style={styles.strong}>
                {on ? tr('مفعّلة') : tr('غير مفعّلة')}
              </Txt>
            </View>
          ) : (
            <LineIcon name="forward" size={18} color={ui.c.muted} />
          )}
        </Press>
      )}
      <DeclareGenderSheet open={asking} onClose={() => setAsking(false)} onFemale={onOpen} />
    </>
  );
}

/** **«كابتنة — قريباً»**: تظهر حين الخدمةُ «قريباً» في دولتها وحدَها — والحالُ من الخادم (`GET /rider-offers`). لا طلبَ ممكن ولا ذكرَ لخصم. */
export function WomenSoonCard() {
  const ui = useUi();
  const [state, setState] = useState<{ open: boolean; registered: boolean } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getMyRiderOffers()
      .then((data) => {
        if (live && data.women_service === 'soon') setState({ open: Boolean(data.women_interest_open), registered: Boolean(data.women_interest_registered) });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (state === null) return null;

  const register = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await registerWomenInterest();
      setState((current) => (current ? { ...current, registered: true } : current));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Press testID="women-soon-card" label={tr('كابتنة — قريباً')} onPress={() => setSheet(true)} style={[styles.card, styles.soon, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
        <View style={[styles.cardIcon, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="account" size={20} color={ui.c.muted} />
        </View>
        <View style={styles.grow}>
          <Txt v="bodyStrong" color={ui.c.text}>
            {tr('كابتنة')}
          </Txt>
          <Txt v="caption" color={ui.c.muted} testID="women-soon-sub">
            {state.registered ? tr('سجّلنا اهتمامكِ — نُخبركِ حين تبدأ') : tr('طلبُ كابتنة… قريباً')}
          </Txt>
        </View>
        <View style={[styles.state, { backgroundColor: ui.c.sunken }]}>
          <Txt v="caption" color={ui.c.muted} style={styles.strong}>
            {tr('قريباً')}
          </Txt>
        </View>
      </Press>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={tr('طلبُ كابتنة… قريباً')} testID="women-soon-sheet">
        <View style={styles.sheet}>
          <Txt v="body" color={ui.c.text}>
            {state.open ? tr('نُجهّز الخدمةَ مع أوّل الكابتنات. سجّلي اهتمامكِ ونُخبركِ حين تبدأ.') : tr('نُجهّز الخدمةَ مع أوّل الكابتنات، ونُخبركِ حين تبدأ.')}
          </Txt>
          {state.registered ? <Note text={tr('سجّلنا اهتمامكِ. سنُخبركِ أوّلاً.')} tone="ok" testID="women-soon-ok" /> : null}
          {failed ? <Note text={tr('تعذّر التسجيل — أعيدي المحاولة')} tone="danger" testID="women-soon-error" /> : null}
          {state.open && !state.registered ? (
            <>
              <Button testID="women-soon-register" label={busy ? tr('نحفظ…') : tr('سجّلي اهتمامي')} kind="primary" size="md" busy={busy} disabled={busy} onPress={() => void register()} />
              <Button testID="women-soon-later" label={tr('ليس الآن')} kind="ghost" size="md" onPress={() => setSheet(false)} />
            </>
          ) : (
            <Button testID="women-soon-close" label={tr('حسناً')} kind="soft" size="md" onPress={() => setSheet(false)} />
          )}
        </View>
      </Sheet>
    </>
  );
}

// ══════════════════════════════════════════════════════════════════ صفحتُها

/** ما هي، وما يصدق فيها اليوم، **والتفعيلُ بلمستها** (أو الإيقاف). */
export function WomenServiceScreen({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { user, refreshUser } = useSession();
  const women = useWomenService();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  // حيث الخدمةُ مطفأةٌ لا يظهر شيءٌ منها — ولا صفحةٌ تُبلغ
  const off = user !== null && !women.enabled;
  useEffect(() => {
    if (off) onBack();
  }, [off, onBack]);
  if (!user || off) return null;

  const on = women.available && women.defaultPreference === 'female';

  /** البابُ نفسُه الذي يكتب به «من يقودني افتراضياً» — والمعروضُ بعده من الجلسة لا من حالٍ محلّية. */
  const save = async (next: GenderPreference) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateMe({ ride_gender_preference: next });
      await refreshUser();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر حفظ التفضيل'));
    } finally {
      setSaving(false);
    }
  };

  const points: { icon: 'lock' | 'check'; text: string }[] = [
    { icon: 'lock', text: tr('كل الكابتنات موثّقات الهوية والوثائق.') },
    { icon: 'check', text: tr('إن لم تتوفر كابتنة نخبرك أولاً، ولا نرسل كابتناً دون موافقتك.') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-women">
      <Head title={tr('الخدمة النسائية')} onBack={onBack} testID="women" />
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="women-hero">
          <View style={[styles.heroIcon, { backgroundColor: ui.c.accent }]}>
            <LineIcon name="account" size={26} color={ui.c.onAccent} />
          </View>
          <Txt v="title" color={ui.c.text} testID="women-hero-title">
            {tr('رحلات بين نساء فقط.')}
          </Txt>
          <Txt v="body" color={ui.c.muted}>
            {tr('كابتنة لراكبة، في كل رحلة تطلبينها من هذه الخدمة.')}
          </Txt>
        </View>

        <View style={styles.points}>
          {points.map((point) => (
            <View key={point.text} style={styles.point}>
              <LineIcon name={point.icon} size={18} color={ui.c.accentText} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {point.text}
              </Txt>
            </View>
          ))}
        </View>

        {women.available ? (
          <>
            {on ? <Note text={tr('الخدمة مفعّلة في حسابك')} tone="ok" testID="women-state" /> : null}
            {on ? (
              <Button testID="women-stop" label={saving ? tr('نحفظ…') : tr('إيقاف الخدمة — أقبل أي كابتن')} kind="soft" size="md" busy={saving} disabled={saving} onPress={() => void save('any')} />
            ) : (
              <Button testID="women-activate" label={saving ? tr('نحفظ…') : tr('تفعيل الخدمة النسائية')} kind="primary" size="lg" busy={saving} disabled={saving} onPress={() => void save('female')} />
            )}
            <Txt v="caption" color={ui.c.muted} testID="women-fine">
              {tr('تسري على كل طلبٍ لا تختارين فيه غيرها، ولكِ تغييرها لرحلةٍ واحدة من شاشة الطلب.')}
            </Txt>
          </>
        ) : user.gender === 'male' ? (
          <View style={[styles.plain, { backgroundColor: ui.c.sunken }]} testID="women-male">
            <Txt v="label" color={ui.c.text}>
              {tr('الخدمة النسائية للراكبات.')}
            </Txt>
          </View>
        ) : (
          // الإعلانُ من هنا مرّةً — والدعمُ لتغييره بعدها
          <View style={[styles.callout, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="women-undeclared">
            <Txt v="bodyStrong" color={ui.c.text}>
              {tr('لم يُعلَن جنسٌ في حسابك')}
            </Txt>
            <Txt v="label" color={ui.c.muted}>
              {tr('تُعرض الخدمة على من أعلنت أنها أنثى. يُعلَن مرّةً، وتغييرُه بعدها عبر الدعم.')}
            </Txt>
            <Button testID="women-declare" label={tr('إعلان الجنس')} kind="soft" size="md" onPress={() => setAsking(true)} />
          </View>
        )}
        {/* أنثى ⇒ تبقى هنا — الجلسةُ حُدِّثت فتصير الصفحةُ صفحةَ التفعيل نفسَها */}
        <DeclareGenderSheet open={asking} onClose={() => setAsking(false)} onFemale={() => undefined} />

        {error ? <Note text={error} tone="danger" testID="women-error" /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  content: { padding: space.page, paddingBottom: space.section * 2, gap: space.xl },
  sheet: { gap: space.lg, paddingBottom: space.md },
  choices: { flexDirection: 'row', gap: space.md },
  choice: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field, borderWidth: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.xl, borderRadius: radius.card, borderWidth: 1 },
  soon: { borderStyle: 'dashed' },
  cardIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  state: { paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill },
  hero: { gap: space.md, padding: space.section, borderRadius: radius.card, borderWidth: 1, alignItems: 'flex-start' },
  heroIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  points: { gap: space.lg },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  plain: { padding: space.xl, borderRadius: radius.field },
  callout: { gap: space.md, padding: space.xl, borderRadius: radius.card, borderWidth: 1 },
});
