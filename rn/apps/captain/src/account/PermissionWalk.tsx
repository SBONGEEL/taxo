// **جولةُ أذونات أوّل فتح** — منطقُ `screens/PermissionsIntro.tsx` الحاليّ ونصوصُه، وخطواتُها من `lib/permission-walk` المنقول:
// الموقع، فالإشعارات، فتوفيرُ الطاقة، فالظهورُ فوق التطبيقات، ثمّ **الإفصاحُ البارز** عن موقع الخلفيّة (شرطُ Google Play) بعد منح
// الموقع العاديّ. **ما مُنح لا يُسأل عنه، ومن اكتملت أذونُه لا يراها**؛ والحالُ تُقرأ من النظام بعد كلِّ طلبٍ وعند كلِّ عودة.
// **ورفضان يقفلان حوارَ النظام** — فالزرُّ بعدهما يقول «فتح الإعدادات». وعلى هاتفٍ مُرقّى تبقى «تمّت» كما كانت (الاسمُ نفسُه).

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, type LineName, PageTexture, Txt, onOpeningPlaying, openingPlaying, useUi } from '@taxo/ui';

import { tr } from '@/lib/i18n';
import { type PermissionStatus, alertsAvailable, openAppSettings, permissionStatus } from '@/lib/offer-alert';
import { BACKGROUND_STEP, REFUSAL_LIMIT, WALK, type WalkStep, markWalkDone, noteRefusal, refusalsOf } from '@/lib/permission-walk';

const STEP_ICON: Record<string, LineName> = {
  location: 'pin',
  notifications: 'bell',
  batteryUnrestricted: 'power',
  overlay: 'grid',
  backgroundLocation: 'locate',
};

export function PermissionWalk({ onDone }: { onDone: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<PermissionStatus | null>(null);
  const [index, setIndex] = useState(0);
  /** مفتاحُ الخطوة التي نفد حوارُها — تُنسب إلى خطوتها لا إلى الشاشة */
  const [blocked, setBlocked] = useState<string | null>(null);
  // لا صفحةَ أذوناتٍ فوق الافتتاحيّة — تنتظرها
  const waiting = useSyncExternalStore(onOpeningPlaying, openingPlaying, openingPlaying);

  const read = useCallback(async () => {
    const next = await permissionStatus();
    setStatus(next);
    return next;
  }, []);
  useEffect(() => {
    void read();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void read();
    });
    return () => sub.remove();
  }, [read]);

  const finish = useCallback(() => {
    markWalkDone();
    onDone();
  }, [onDone]);

  const steps: WalkStep[] = status
    ? [...WALK.filter((step) => !step.read(status)), ...(status.location && !BACKGROUND_STEP.read(status) ? [BACKGROUND_STEP] : [])]
    : [];
  const complete = status !== null && steps.length === 0;
  useEffect(() => {
    if (!alertsAvailable() || complete) finish();
  }, [complete, finish]);

  const at = Math.min(index, steps.length - 1);
  const step = steps[at];
  if (!step || waiting) return null;
  // **بعد رفضين لا حوارَ يفتحه النظام** — فالزرُّ يقول الحقيقةَ ويفتح الإعداد
  const exhausted = blocked === step.key || (step.kind === 'dialog' && refusalsOf(step.key) >= REFUSAL_LIMIT);

  const act = async () => {
    setBlocked(null);
    try {
      await (exhausted ? openAppSettings() : step.request());
      const after = await read();
      if (after && !step.read(after) && step.kind === 'dialog' && noteRefusal(step.key) >= REFUSAL_LIMIT) setBlocked(step.key);
    } catch {
      noteRefusal(step.key);
    }
  };
  const skip = () => {
    if (at + 1 >= steps.length) finish();
    else setIndex(at + 1);
  };

  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={skip}>
      <View
        testID="permission-walk"
        style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction, paddingTop: insets.top + space.section, paddingBottom: Math.max(insets.bottom, space.xxl) }]}
      >
        <PageTexture />
        <Txt v="label" color={ui.c.muted} testID="permission-walk-step">
          {tr('{0} من {1}', { 0: at + 1, 1: steps.length })}
        </Txt>
        <View style={styles.middle}>
          <View style={[styles.mark, { backgroundColor: ui.c.accent }]}>
            <LineIcon name={STEP_ICON[step.key] ?? 'shield'} size={36} color={ui.c.onAccent} />
          </View>
          <Txt center style={styles.title} testID="permission-walk-title">
            {step.title}
          </Txt>
          <Txt center color={ui.c.muted}>
            {step.body}
          </Txt>
          {exhausted ? (
            <View style={[styles.warn, { backgroundColor: ui.c.warningSoft }]} testID="permission-walk-blocked">
              <Txt>{tr('رفضتَ هذا الإذن مرّتين، فلا يعرض النظام نافذته مرّةً أخرى. امنحه من إعدادات التطبيق متى شئت.')}</Txt>
            </View>
          ) : null}
        </View>
        <Button testID="permission-walk-act" label={exhausted ? tr('فتح الإعدادات') : step.cta} kind="primary" size="lg" onPress={act} />
        <Button testID="permission-walk-later" label={at + 1 >= steps.length ? tr('لاحقاً') : tr('ليس الآن')} kind="ghost" size="md" onPress={skip} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space.page, gap: space.md },
  middle: { flex: 1, justifyContent: 'center', gap: space.xl },
  mark: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 34 },
  warn: { borderRadius: radius.card, padding: space.xl },
});
