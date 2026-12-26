// **شاشةُ مكالمة الرحلة وشريطُها المصغَّر** — رسمُ `CallScreenT2` و`CallStripT2` الحاليَّين بلغة هذه النسخة. لا حالَ هنا ولا نداء:
// الأطوارُ والنصوصُ والأفعالُ ممّن يستعمله (`calls/Calls.tsx` في كلِّ تطبيق، فوق `lib/comms` المنقول).

import type { ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, space } from '@taxo/core';

import { LineIcon, type LineName } from './Icon';
import { PageTexture } from './PageTexture';
import { Button, Press, Txt } from './primitives';
import { useUi } from './theme';

export interface CallAction {
  key: string;
  label: string;
  icon: LineName;
  tone: 'plain' | 'on' | 'go' | 'end';
  disabled?: boolean;
  onPress: () => void;
}

interface Props {
  open: boolean;
  name: string;
  /** المركبةُ ولوحتُها — عند الراكب وحدَه */
  meta: string | null;
  line: string;
  alert: boolean;
  /** «مسجَّلة» أو تنبيهُ التسجيل قبل الرنين */
  note: string | null;
  actions: readonly CallAction[];
  buttons: readonly { key: string; label: string; primary?: boolean; onPress: () => void }[];
  minimizeLabel: string;
  /** يُطوى إلى الشريط — `null` حيث لا يُطوى */
  onMinimize: (() => void) | null;
  onBack: () => void;
}

export function CallPanel({ open, name, meta, line, alert, note, actions, buttons, minimizeLabel, onMinimize, onBack }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  if (!open) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onBack}>
      <View
        testID="call-screen"
        style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction, paddingTop: insets.top + space.lg, paddingBottom: Math.max(insets.bottom, space.xxl) + space.xxl }]}
      >
        <PageTexture />
        <View style={styles.top}>
          {onMinimize ? (
            <Press testID="call-minimize" onPress={onMinimize} label={minimizeLabel} style={[styles.round, { backgroundColor: ui.c.surface }]}>
              <View style={styles.down}>
                <LineIcon name="forward" size={20} />
              </View>
            </Press>
          ) : (
            <View style={styles.round} />
          )}
        </View>
        <View style={styles.who}>
          <View style={[styles.face, { backgroundColor: ui.c.accent }]}>
            <Txt color={ui.c.onAccent} style={styles.faceText}>
              {name.trim().charAt(0)}
            </Txt>
          </View>
          <Txt numberOfLines={1} style={styles.name} testID="call-name">
            {name}
          </Txt>
          {meta ? (
            <Txt color={ui.c.muted} numberOfLines={1} style={styles.meta}>
              {meta}
            </Txt>
          ) : null}
          <View accessibilityRole={alert ? 'alert' : 'text'} accessibilityLiveRegion="polite">
            <Txt color={alert ? ui.c.danger : ui.c.muted} style={styles.line} testID="call-line">
              {line}
            </Txt>
          </View>
          {note ? (
            <Txt color={ui.c.muted} style={styles.note} testID="call-note">
              {note}
            </Txt>
          ) : null}
        </View>
        {actions.length > 0 ? (
          <View style={styles.actions}>
            {actions.map((action) => {
              const back = action.tone === 'end' ? ui.c.danger : action.tone === 'go' ? ui.c.success : action.tone === 'on' ? ui.c.text : ui.c.surface;
              const ink = action.tone === 'end' || action.tone === 'go' ? '#FFFFFF' : action.tone === 'on' ? ui.c.ground : ui.c.text;
              return (
                <View key={action.key} style={styles.action}>
                  <Press
                    testID={`call-${action.key}`}
                    disabled={action.disabled}
                    selected={action.tone === 'on'}
                    onPress={action.onPress}
                    label={action.label}
                    style={[styles.big, { backgroundColor: back, elevation: elevation.card, opacity: action.disabled ? 0.45 : 1 }]}
                  >
                    <View style={action.tone === 'end' ? styles.hang : null}>
                      <LineIcon name={action.icon} size={27} color={ink} />
                    </View>
                  </Press>
                  <Txt style={styles.actionText}>{action.label}</Txt>
                </View>
              );
            })}
          </View>
        ) : null}
        {buttons.length > 0 ? (
          <View style={styles.buttons}>
            {buttons.map((button) => (
              <Button key={button.key} testID={`call-${button.key}`} label={button.label} kind={button.primary ? 'primary' : 'ghost'} size="md" onPress={button.onPress} />
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** الشريطُ المصغَّر أعلى الشاشة — المدّةُ وزرُّ الإنهاء، ولمسُه يعيد الشاشةَ الكاملة */
export function CallStrip({ line, name, endLabel, onOpen, onEnd }: { line: string; name: string; endLabel: string; onOpen: () => void; onEnd: () => void }): ReactNode {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.strip, { top: insets.top + 6, backgroundColor: ui.c.success, elevation: elevation.floating, direction: ui.direction }]} testID="call-strip">
      <Press testID="call-strip-open" onPress={onOpen} label={`${name} — ${line}`} outerStyle={styles.grow} style={styles.stripOpen}>
        <LineIcon name="phone" size={17} color="#FFFFFF" />
        <Txt color="#FFFFFF" numberOfLines={1} style={styles.stripText}>
          {`${name} · ${line}`}
        </Txt>
      </Press>
      <Press testID="call-strip-end" onPress={onEnd} label={endLabel} style={styles.stripEnd}>
        <LineIcon name="close" size={18} color="#FFFFFF" />
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space.page },
  grow: { flex: 1 },
  top: { flexDirection: 'row' },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  down: { transform: [{ rotate: '90deg' }] },
  who: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  face: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  faceText: { fontFamily: fonts.bold, fontSize: 42, lineHeight: 56 },
  name: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 34 },
  meta: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  line: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  note: { marginTop: 8, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 30, marginBottom: 24 },
  action: { alignItems: 'center', gap: 7, minWidth: 74 },
  big: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  hang: { transform: [{ rotate: '135deg' }] },
  actionText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  buttons: { gap: space.md },
  strip: { position: 'absolute', left: space.page, right: space.page, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', zIndex: 80 },
  stripOpen: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  stripText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  stripEnd: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
