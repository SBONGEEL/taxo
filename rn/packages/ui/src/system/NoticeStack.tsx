// **بلاغٌ صغيرٌ أعلى الشاشة** — «الكابتن في طريقه إليك»، «رسالةٌ جديدة»: يُقرأ ثمّ يُطوى بلمسة، ولا يحجب ما تحته. نصُّه وعمرُه من صاحبه.

import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { elevation, fonts, space } from '@taxo/core';

import { LineIcon } from './Icon';
import { Press, Txt } from './primitives';
import { useUi } from './theme';

interface Notice {
  id: number;
  title: string;
  body?: string;
  /** صورةُ الحملة — رابطٌ عامّ؛ وما لم يصل منها لا يترك فراغاً */
  image?: string;
}

export function NoticeStack({ notices, dismissLabel, onDismiss }: { notices: readonly Notice[]; dismissLabel: string; onDismiss: (id: number) => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  if (notices.length === 0) return null;
  return (
    <View style={[styles.root, { top: insets.top + 6, direction: ui.direction }]} pointerEvents="box-none" testID="notices">
      {/* الأحدثان وحدَهما — كومةٌ أطولُ تغطّي الشاشة */}
      {notices.slice(-2).map((notice) => (
        <Press
          key={notice.id}
          testID="notice"
          onPress={() => onDismiss(notice.id)}
          label={`${notice.title}${notice.body ? ` — ${notice.body}` : ''} — ${dismissLabel}`}
          style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line, elevation: elevation.floating }]}
        >
          {notice.image ? <Image source={{ uri: notice.image }} style={styles.image} resizeMode="cover" testID="notice-image" accessibilityIgnoresInvertColors /> : <LineIcon name="bell" size={18} color={ui.c.accent} />}
          <View style={styles.text}>
            <Txt numberOfLines={2} style={styles.title}>
              {notice.title}
            </Txt>
            {notice.body ? (
              <Txt color={ui.c.muted} numberOfLines={2} style={styles.body}>
                {notice.body}
              </Txt>
            ) : null}
          </View>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: space.page, right: space.page, gap: 8, zIndex: 70, elevation: 70 },
  card: { minHeight: 54, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 14 },
  image: { width: 104, height: 58, borderRadius: 12 },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 20 },
  body: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
});
