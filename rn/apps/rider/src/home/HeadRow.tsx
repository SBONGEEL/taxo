// **صفُّ الرأس** — العلامة، شريحةُ المدينة، تبديلُ المظهر، الجرس، صاحبُ الحساب. واحدٌ للرئيسيّة ولشاشات الرحلة: في لوحة ج
// يبقى هذا الصفُّ كما هو في كلِّ حالة (`confirm` · `ask` · `search` · `found`) والبطلُ تحته هو الذي يُطوى.

import { StyleSheet, View } from 'react-native';
import { elevation, fonts, space } from '@taxo/core';
import { HomeMark, LineIcon, PointsPill, Press, Txt, useUi } from '@taxo/ui';

import { useAppearance } from '../appearance';
import { useAppState } from '../state';

interface Props {
  /** رصيدُ نقاط الهدايا — وغيابُه لا عدّاد */
  gift?: { points: number; gained: number } | null;
  onGifts?: () => void;
  /** اسمُ المدينة من الخادم — وما لم يُعرف لا تُرسم شريحتُه */
  city: string | null;
  unread: number;
  onBell: () => void;
  onMe: () => void;
}

export function HeadRow({ city, unread, gift = null, onGifts, onBell, onMe }: Props) {
  const ui = useUi();
  const app = useAppState();
  const appearance = useAppearance();
  const initial = (app.user?.name ?? '').trim().charAt(0);
  return (
    <View style={styles.top}>
      <HomeMark />
      {/* العدّادُ والمدينةُ لا يتّسع لهما السطرُ معاً على 360 ⇐ من له طريقُ هديّةٍ يرى عدّادَه */}
      {gift !== null && onGifts ? (
        <PointsPill points={gift.points} gained={gift.gained} label={ui.pick(`نقاط الهدايا: ${gift.points}`, `Points cadeaux : ${gift.points}`)} onPress={onGifts} />
      ) : city ? (
        <View style={[styles.city, { backgroundColor: ui.c.headerChip }]} testID="home-city">
          <LineIcon name="pin" size={15} color={ui.c.onHeader} />
          <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.cityText}>
            {city}
          </Txt>
        </View>
      ) : null}
      <View style={styles.grow} />
      {/* تبديلُ المظهر — في اللوحة وفي التطبيق الحاليّ؛ يُحفظ بمفتاحه نفسِه */}
      <Press
        testID="home-theme"
        onPress={() => appearance.setChoice(ui.scheme === 'dark' ? 'light' : 'dark')}
        label={ui.scheme === 'dark' ? ui.pick('المظهر الفاتح', 'Thème clair') : ui.pick('المظهر الداكن', 'Thème sombre')}
        style={[styles.headButton, { backgroundColor: ui.c.headerChip }]}
      >
        <LineIcon name={ui.scheme === 'dark' ? 'sun' : 'moon'} size={19} color={ui.c.onHeader} />
      </Press>
      <Press
        testID="home-bell"
        onPress={onBell}
        label={unread > 0 ? ui.pick(`الإشعارات، ${unread} غير مقروءة`, `Notifications, ${unread} non lues`) : ui.pick('الإشعارات', 'Notifications')}
        style={[styles.headButton, { backgroundColor: ui.c.headerChip }]}
      >
        <LineIcon name="bell" size={19} color={ui.c.onHeader} />
        {unread > 0 ? <View style={[styles.unread, { backgroundColor: ui.c.headerInk, borderColor: ui.c.header[1] }]} testID="home-bell-dot" /> : null}
      </Press>
      <Press testID="home-me" onPress={onMe} label={ui.pick('حسابي', 'Mon compte')} style={[styles.headButton, { backgroundColor: ui.c.headerInk, elevation: elevation.card }]}>
        <Txt color={ui.c.inkAccent} style={styles.initial}>
          {initial}
        </Txt>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  top: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
  city: { height: 36, paddingHorizontal: 11, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 150, flexShrink: 1 },
  cityText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  headButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 9, end: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  initial: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 32 },
});
