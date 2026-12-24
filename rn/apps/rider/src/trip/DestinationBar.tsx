// **شريطُ الوجهة** — يتدلّى من حافّة الرأس مكانَ «إلى أين؟» في حالات الرحلة كلِّها (لوحة ج `.wr.s`): زرُّ الرجوع، «إلى البيت»
// وتحته «من موقعك · 6.9 كم · 8 د»، ثمّ «تعديل» ما دام الطلبُ لم يُرسل.

import { StyleSheet, View } from 'react-native';
import { elevation, fonts, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

interface Props {
  title: string;
  sub: string | null;
  /** الرجوعُ إلى الرئيسيّة — يغيب بعد الطلب (الرحلةُ تُلغى بزرّها لا بالرجوع) */
  onBack?: () => void;
  /** «تعديل» الوجهة — قبل الطلب وحدَه */
  onEdit?: () => void;
}

export function DestinationBar({ title, sub, onBack, onEdit }: Props) {
  const ui = useUi();
  const arrow = (
    // `LineIcon` يقلب السهمَ إلى «التالي» في اتّجاه القراءة — وهذا «الرجوع»، فيُقلب مرّةً أخرى
    <View style={styles.flip}>
      <LineIcon name="arrow" size={20} color="#FFFFFF" />
    </View>
  );
  return (
    <View style={styles.outer}>
      <View style={[styles.bar, { backgroundColor: ui.scheme === 'dark' ? '#1D2027' : '#14161A', borderColor: ui.c.inkBorder, elevation: elevation.floating }]} testID="trip-destination">
        {onBack ? (
          <Press testID="trip-back" onPress={onBack} label={ui.pick('رجوع', 'Retour')} style={styles.back}>
            {arrow}
          </Press>
        ) : (
          <View style={styles.back}>{arrow}</View>
        )}
        <View style={styles.text}>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.title} testID="trip-destination-title">
            {title}
          </Txt>
          {sub ? (
            <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.sub} testID="trip-destination-sub">
              {sub}
            </Txt>
          ) : null}
        </View>
        {onEdit ? (
          <Press testID="trip-edit" onPress={onEdit} label={ui.pick('تعديل الوجهة', 'Modifier la destination')} style={styles.edit}>
            <Txt color="#FFFFFF" numberOfLines={1} style={styles.editText}>
              {ui.pick('تعديل', 'Modifier')}
            </Txt>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // حافّةُ الرأس تمرّ بمنتصف الشريط — كشريط «إلى أين؟» في الرئيسيّة
  outer: { marginTop: -30, marginHorizontal: space.page, zIndex: 5 },
  bar: { height: 60, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 7 },
  back: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ scaleX: -1 }] },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.bold, fontSize: 16.5, lineHeight: 22 },
  sub: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  edit: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
  editText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
});
