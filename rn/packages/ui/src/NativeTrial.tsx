// **تجربةُ الأصليّ المنقول — الثالثةُ من الثلاث** (docs/rn/PLAN.md §٦-ب): أيعمل الزرُّ العائم وبطاقةُ الطلب فوق القفل
// من ملفّات التطبيق الحاليّ **كما هي** داخل نسخة React Native؟
//
// ما يُقاس على الهاتف: حالُ الأذونات كما يقرؤها الملفُّ المنقول · الزرُّ العائم يظهر عند الخروج من التطبيق ويختفي عند العودة ·
// بطاقةُ طلبٍ تظهر بعد مهلةٍ يعدّها الطرفُ الأصليّ: ورقةً أو فقاعةً خارج التطبيق، وملءَ الشاشة فوق القفل.
//
// **ليست تصميماً**: شاشةُ قياسٍ تُفتح من لوحة الأساس. والبطاقةُ هنا **ببياناتِ تجربةٍ مكتوبٍ عليها «تجربة»** — لا طلبَ في الخادم،
// و«اقبل» عليها لا يقبل شيئاً. الطلبُ الحقيقيُّ من الخادم يُقاس مع بناء رحلة الكابتن.

import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { type Direction, palette } from '@taxo/core';

export interface NativeTrialStatus {
  overlay: boolean;
  notifications: boolean;
  fullScreenIntent: boolean;
  offerChannel: boolean;
}

export interface NativeTrialActions {
  /** حالُ الأذونات من الملفّ المنقول (`OfferAlert.status`) */
  status: () => Promise<NativeTrialStatus>;
  /** صفحةُ النظام لإذن «الظهور فوق التطبيقات» (`OfferAlert.requestOverlay`) */
  openOverlaySettings: () => Promise<void>;
  /** مفتاحا الزرّ العائم كما يكتبهما التطبيقُ الحاليّ (`Launcher.setPrefs`) */
  bubble: (on: boolean) => Promise<void>;
  /** بطاقةُ طلبٍ تجريبيّة بعد مهلةٍ يعدّها الطرفُ الأصليّ (`OfferAlert.show`) */
  offerLater: (delaySeconds: number) => void;
  /** طيُّ البطاقة (`OfferAlert.hide`) */
  hideOffer: () => Promise<void>;
}

interface Props {
  actions: NativeTrialActions;
  direction: Direction;
  french: boolean;
  onClose: () => void;
}

const OFFER_DELAY_SECONDS = 8;

export function NativeTrial({ actions, direction, french, onClose }: Props) {
  const p = palette(useColorScheme());
  const pick = (ar: string, fr: string) => (french ? fr : ar);
  const [status, setStatus] = useState<NativeTrialStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [bubbleOn, setBubbleOn] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(() => {
    actions
      .status()
      .then((next) => {
        setStatus(next);
        setFailure(null);
      })
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)));
  }, [actions]);

  // تُقرأ عند الفتح وعند كلِّ عودةٍ إلى التطبيق — الإذنُ يُمنح في صفحة النظام لا هنا
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const yes = pick('نعم', 'oui');
  const no = pick('لا', 'non');
  const say = (value: boolean) => (value ? yes : no);

  const lines = failure
    ? [pick(`الجسر: فشل — ${failure}`, `Pont : échec — ${failure}`)]
    : status === null
      ? [pick('الجسر: يُقرأ…', 'Pont : lecture…')]
      : [
          pick('الجسر: أجاب الملفُّ المنقول', 'Pont : le fichier repris a répondu'),
          pick(`الظهور فوق التطبيقات: ${say(status.overlay)}`, `Affichage par-dessus : ${say(status.overlay)}`),
          pick(`الإشعارات: ${say(status.notifications)}`, `Notifications : ${say(status.notifications)}`),
          pick(`ملء الشاشة فوق القفل: ${say(status.fullScreenIntent)}`, `Plein écran verrouillé : ${say(status.fullScreenIntent)}`),
          pick(`قناة الطلبات: ${say(status.offerChannel)}`, `Canal des demandes : ${say(status.offerChannel)}`),
          pick(`الزرّ العائم: ${bubbleOn ? 'مشغَّل — اخرج من التطبيق لتراه' : 'مطفأ'}`, `Bouton flottant : ${bubbleOn ? 'activé — quittez l’app pour le voir' : 'désactivé'}`),
        ];

  const run = (work: () => Promise<void>) => {
    work()
      .then(refresh)
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)));
  };

  return (
    <View testID="native-trial" style={[styles.root, { backgroundColor: p.bg, direction }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: p.text }]}>
          {pick('تجربة: الزرّ العائم وبطاقة الطلب', 'Essai : bouton flottant et carte de demande')}
        </Text>
        <View testID="native-trial-status" style={styles.lines}>
          {lines.map((line) => (
            <Text key={line} style={[styles.line, { color: p.text }]}>
              {line}
            </Text>
          ))}
          {note ? <Text style={[styles.line, { color: p.muted }]}>{note}</Text> : null}
        </View>

        <Chip
          testID="native-overlay-settings"
          label={pick('افتح إذن «الظهور فوق التطبيقات»', 'Ouvrir l’autorisation « par-dessus »')}
          onPress={() => run(actions.openOverlaySettings)}
        />
        <Chip
          testID="native-notif-request"
          label={pick('اطلب إذن الإشعارات', 'Demander les notifications')}
          onPress={() =>
            run(async () => {
              await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
            })
          }
        />
        <Chip
          testID="native-bubble-toggle"
          strong={bubbleOn}
          label={bubbleOn ? pick('أطفئ الزرّ العائم', 'Désactiver le bouton flottant') : pick('شغّل الزرّ العائم', 'Activer le bouton flottant')}
          onPress={() =>
            run(async () => {
              await actions.bubble(!bubbleOn);
              setBubbleOn(!bubbleOn);
            })
          }
        />
        <Chip
          testID="native-offer-later"
          label={pick(`بطاقة طلب تجريبيّة بعد ${OFFER_DELAY_SECONDS} ثوانٍ`, `Carte d’essai dans ${OFFER_DELAY_SECONDS} s`)}
          onPress={() => {
            try {
              actions.offerLater(OFFER_DELAY_SECONDS);
              setNote(
                pick(
                  'أُرسلت — اخرج من التطبيق أو اقفل الشاشة الآن',
                  'Envoyée — quittez l’app ou verrouillez l’écran maintenant',
                ),
              );
            } catch (error) {
              setFailure(error instanceof Error ? error.message : String(error));
            }
          }}
        />
        <Chip
          testID="native-offer-hide"
          label={pick('اطوِ البطاقة', 'Fermer la carte')}
          onPress={() => run(actions.hideOffer)}
        />
        <Chip testID="native-trial-close" strong label={pick('رجوع', 'Retour')} onPress={onClose} />
      </ScrollView>
    </View>
  );
}

function Chip({ testID, label, onPress, strong }: { testID: string; label: string; onPress: () => void; strong?: boolean }) {
  const p = palette(useColorScheme());
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, { backgroundColor: strong ? p.accent : p.sunken }]}
    >
      <Text style={[styles.chipText, { color: strong ? p.onAccent : p.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingTop: 72, paddingBottom: 40, paddingHorizontal: 24, gap: 12 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  lines: { gap: 6, paddingVertical: 8 },
  line: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  chip: { borderRadius: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chipText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
