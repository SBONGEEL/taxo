// **«أضف ودجت TAXO لشاشتك»** — صفُّ الإعدادات (`components/t2/AddWidgetCard.tsx`، الوجهُ `row`) بمنطق `lib/pin-widget` المنقول:
// يظهر حيث يقبل المشغّلُ التثبيتَ ومفتاحُ الودجات مشتعلٌ لدولته؛ واللمسةُ تطلب من المشغّل، **وهو يسأل صاحبَ الهاتف**.
// **وبطاقتُه في الرئيسيّة لم تُنقل**: الرئيسيّةُ المعتمدةُ بلا مكانٍ لها، والبابُ هنا دائم.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { tr } from '@/lib/i18n';
import { usePinWidget } from '@/lib/pin-widget';

/** `kind`: ‏`request` للراكب و`status` للكابتن */
export function WidgetRow({ kind, enabled, body }: { kind: string; enabled: boolean; body: string }) {
  const ui = useUi();
  const { supported, pin } = usePinWidget(kind, enabled);
  const [refused, setRefused] = useState(false);
  if (!supported) return null;
  const title = tr('أضف ودجت TAXO لشاشتك');
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
      <Press testID="settings-widget" label={title} onPress={() => void pin().then((asked) => setRefused(!asked))} style={styles.row}>
        <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
          <LineIcon name="grid" size={20} />
        </View>
        <View style={styles.main}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {title}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {body}
          </Txt>
        </View>
        <LineIcon name="plus" size={18} color={ui.c.accentText} />
      </Press>
      {refused ? (
        <Txt v="caption" color={ui.c.danger} testID="settings-widget-refused">
          {tr('لم يقبل المشغِّلُ الطلب — أضفها من قائمة الودجات في هاتفك')}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
});
