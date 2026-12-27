// **معرضُ نظام التصميم** — شاشةُ قياسٍ لا شاشةُ منتَج: كلُّ لبنةٍ في الفاتح والداكن والعربيّة والفرنسيّة على الهاتف نفسِه،
// قبل أن تُبنى منها الشاشات. تُفتح من لوحة الأساس في التطبيقَين.

import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';

import { Glyph, LineIcon } from './Icon';
import { type BarTab, FloatBar, useBarClearance } from './bar';
import { OrangeHeader, Sheet } from './chrome';
import { Field, Toggle } from './controls';
import { Button, Card, Chip, IconButton, Row, Txt } from './primitives';
import { OfflineBanner, SkeletonList, StateView } from './states';
import { type ThemeMode, UiProvider, useUi } from './theme';

interface Props {
  app: 'rider' | 'captain';
  onClose: () => void;
}

export function Gallery({ app, onClose }: Props) {
  const outer = useUi();
  const [mode, setMode] = useState<ThemeMode>('system');
  return (
    <UiProvider mode={mode} direction={outer.direction} french={outer.french}>
      <Body app={app} mode={mode} setMode={setMode} onClose={onClose} />
    </UiProvider>
  );
}

function Body({ app, mode, setMode, onClose }: Props & { mode: ThemeMode; setMode: (mode: ThemeMode) => void }) {
  const ui = useUi();
  const t = ui.pick;
  const clearance = useBarClearance();
  const [tab, setTab] = useState('home');
  const [state, setState] = useState<'content' | 'loading' | 'empty' | 'error' | 'offline'>('content');
  const [sheet, setSheet] = useState(false);
  const [on, setOn] = useState(true);
  // الكابتنُ المتّصل: الشريطُ بحركته الهادئة (أمرُ المالك ٢٤/١٢) — يُجرَّب هنا حتى تُبنى رئيسيّتُه
  const [online, setOnline] = useState(false);
  const [name, setName] = useState('');

  const tabs: readonly BarTab[] =
    app === 'rider'
      ? [
          { key: 'rides', label: t('رحلاتي', 'Courses'), icon: 'rides' },
          { key: 'wallet', label: t('المحفظة', 'Portefeuille'), icon: 'wallet' },
          { key: 'home', label: t('الرئيسيّة', 'Accueil'), icon: 'home', home: true },
          { key: 'offers', label: t('عروضي', 'Offres'), icon: 'offers' },
          { key: 'account', label: t('حسابي', 'Compte'), icon: 'account' },
        ]
      : [
          { key: 'earnings', label: t('الأرباح', 'Gains'), icon: 'earnings' },
          { key: 'rides', label: t('رحلاتي', 'Courses'), icon: 'rides' },
          { key: 'home', label: t('الرئيسيّة', 'Accueil'), icon: 'home', home: true },
          { key: 'level', label: t('المستوى', 'Niveau'), icon: 'level' },
          { key: 'account', label: t('حسابي', 'Compte'), icon: 'account' },
        ];

  // ضغطةٌ تأخذ وقتاً — لقياس أن الزرَّ يُظهر دوّارتَه ولا يُنفَّذ مرّتين
  const slow = () => new Promise<void>((resolve) => setTimeout(resolve, 1200));

  return (
    <View testID="design-gallery" style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: clearance }} stickyHeaderIndices={[0]}>
        <OrangeHeader testID="ds-header">
          <View style={styles.headRow}>
            <IconButton testID="ds-close" icon="close" label={t('إغلاق', 'Fermer')} onPress={onClose} onHeader />
            <Txt v="title" color={ui.c.onHeader} style={styles.grow}>
              {t('نظام التصميم', 'Système de design')}
            </Txt>
            <IconButton icon="search" label={t('بحث', 'Rechercher')} onHeader />
          </View>
          <Txt v="display" color={ui.c.onHeader}>
            {t('أهلاً، عمر', 'Bonjour, Omar')}
          </Txt>
          <Txt v="label" color={ui.c.onHeader}>
            {t('نصٌّ صغيرٌ فوق البرتقاليّ — يُقرأ تحت الشمس', 'Petit texte sur l’orange — lisible au soleil')}
          </Txt>
        </OrangeHeader>

        <View style={styles.page}>
          <View style={styles.wrap}>
            {(['system', 'light', 'dark'] as const).map((m) => (
              <Chip
                key={m}
                testID={`ds-mode-${m}`}
                label={m === 'system' ? t('النظام', 'Système') : m === 'light' ? t('فاتح', 'Clair') : t('داكن', 'Sombre')}
                selected={mode === m}
                onPress={() => setMode(m)}
              />
            ))}
          </View>

          <Card>
            <Txt v="heading">{t('الخطّ', 'Typographie')}</Txt>
            <Txt v="display">{t('إلى أين؟', 'Où allez-vous ?')}</Txt>
            <Txt v="title">{t('عنوانُ شاشة', 'Titre d’écran')}</Txt>
            <Txt v="body">{t('نصٌّ أساسيٌّ يُقرأ بسهولةٍ في الفاتح والداكن.', 'Texte courant, lisible en clair et en sombre.')}</Txt>
            <Txt v="caption" color={ui.c.muted}>
              {t('حاشيةٌ ثانويّة', 'Légende secondaire')}
            </Txt>
            <View style={styles.price}>
              <Txt v="numLg">2.750</Txt>
              <Txt v="label" color={ui.c.muted}>
                {t('د.أ', 'JOD')}
              </Txt>
              <Txt v="num" color={ui.c.accentText}>
                4 min
              </Txt>
            </View>
          </Card>

          <Card>
            <Txt v="heading">{t('الأزرار', 'Boutons')}</Txt>
            <Button testID="ds-primary" label={t('اطلب الآن', 'Commander')} onPress={slow} />
            <Button label={t('متابعة', 'Continuer')} kind="ink" size="md" icon="forward" />
            <View style={styles.wrap}>
              <Button label={t('لاحقاً', 'Plus tard')} kind="soft" size="sm" />
              <Button label={t('تفاصيل', 'Détails')} kind="ghost" size="sm" />
              <Button label={t('إلغاء الرحلة', 'Annuler')} kind="danger" size="sm" />
              <Button label={t('معطَّل', 'Désactivé')} kind="primary" size="sm" disabled />
            </View>
          </Card>

          <Card>
            <Txt v="heading">{t('القوائم والأيقونات', 'Listes et icônes')}</Txt>
            <Row leading={<Glyph name="home" />} title={t('البيت', 'Maison')} subtitle={t('شارع زهران، عمّان', 'Rue Zahran, Amman')} onPress={() => undefined} divider />
            <Row leading={<Glyph name="account_balance_wallet" />} title={t('المحفظة', 'Portefeuille')} value="12.500" onPress={() => undefined} divider />
            <Row leading={<Glyph name="local_taxi" />} title={t('اقتصاديّ', 'Économique')} subtitle={t('أربعةُ مقاعد', 'Quatre places')} value="2.750" divider />
            <Row
              leading={<LineIcon name="account" />}
              title={t('الإشعارات', 'Notifications')}
              subtitle={on ? t('مشغَّلة', 'Activées') : t('مطفأة', 'Désactivées')}
            />
            <Toggle testID="ds-toggle" label={t('الإشعارات', 'Notifications')} value={on} onChange={setOn} />
            {app === 'captain' ? (
              <Toggle
                testID="ds-online"
                label={t('متّصل — حركةُ الشريط أهدأ', 'En ligne — barre plus calme')}
                value={online}
                onChange={setOnline}
              />
            ) : null}
            <Field
              testID="ds-field"
              label={t('الاسم', 'Nom')}
              value={name}
              onChangeText={setName}
              placeholder={t('اكتب اسمك', 'Votre nom')}
              error={name.length === 1 ? t('الاسمُ حرفان على الأقلّ', 'Deux lettres au minimum') : undefined}
              hint={t('كما يراه الكابتن', 'Tel que le chauffeur le voit')}
            />
          </Card>

          <Card>
            <Txt v="heading">{t('حالاتُ الشاشة', 'États d’écran')}</Txt>
            <View style={styles.wrap}>
              {(['content', 'loading', 'empty', 'error', 'offline'] as const).map((s) => (
                <Chip
                  key={s}
                  testID={`ds-state-${s}`}
                  selected={state === s}
                  onPress={() => setState(s)}
                  label={
                    s === 'content'
                      ? t('محتوى', 'Contenu')
                      : s === 'loading'
                        ? t('تحميل', 'Chargement')
                        : s === 'empty'
                          ? t('فراغ', 'Vide')
                          : s === 'error'
                            ? t('خطأ', 'Erreur')
                            : t('انقطاع', 'Hors ligne')
                  }
                />
              ))}
            </View>
            {state === 'offline' ? <OfflineBanner testID="ds-offline" onRetry={() => setState('content')} /> : null}
            {state === 'loading' ? <SkeletonList rows={3} /> : null}
            {state === 'empty' ? (
              <StateView
                testID="ds-empty"
                kind="empty"
                title={t('لا رحلاتَ بعد', 'Aucune course pour l’instant')}
                body={t('حين تطلب رحلتَك الأولى تظهر هنا.', 'Votre première course apparaîtra ici.')}
                action={{ label: t('اطلب رحلة', 'Commander une course'), onPress: () => setState('content') }}
              />
            ) : null}
            {state === 'error' ? (
              <StateView
                testID="ds-error"
                kind="error"
                title={t('تعذّر تحميلُ الرحلات', 'Impossible de charger les courses')}
                body={t('لم يصل ردٌّ من الخادم. حاول مرّةً أخرى.', 'Le serveur n’a pas répondu. Réessayez.')}
                action={{ label: t('أعد المحاولة', 'Réessayer'), onPress: () => setState('content') }}
                secondary={{ label: t('رجوع', 'Retour'), onPress: () => setState('content') }}
              />
            ) : null}
            {state === 'content' || state === 'offline' ? (
              <Row leading={<Glyph name="receipt_long" />} title={t('رحلةُ الأمس', 'Course d’hier')} subtitle={t('من البيت إلى العمل', 'Maison → travail')} value="3.100" />
            ) : null}
          </Card>

          <Button testID="ds-open-sheet" label={t('افتح لوحاً صاعداً', 'Ouvrir un panneau')} kind="soft" size="md" onPress={() => setSheet(true)} />
        </View>
      </ScrollView>

      <FloatBar tabs={tabs} active={tab} onSelect={setTab} lab calm={app === 'captain' && online} />

      <Sheet testID="ds-sheet" open={sheet} onClose={() => setSheet(false)} title={t('طريقةُ الدفع', 'Mode de paiement')}>
        <Row leading={<Glyph name="payments" />} title={t('نقداً', 'Espèces')} onPress={() => setSheet(false)} divider />
        <Row leading={<Glyph name="account_balance_wallet" />} title={t('المحفظة', 'Portefeuille')} value="12.500" onPress={() => setSheet(false)} divider />
        <Row leading={<Glyph name="credit_card" />} title={t('بطاقة', 'Carte')} onPress={() => setSheet(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  grow: { flex: 1 },
  page: { padding: space.page, gap: space.xl },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
});
