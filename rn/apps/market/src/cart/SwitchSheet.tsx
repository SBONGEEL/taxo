// **صنفٌ من متجرٍ آخر لا يمسح السلّة** (المالك ٢٥/١٢): «ابقَ على سلّتي» أو «ابدأ سلّة جديدة» — والإغلاقُ بأيِّ طريقٍ يُبقيها.
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Sheet, useUi } from '@taxo/ui';

import { artOf } from '@taxo/delivery/kit/icons';
import { useLook } from '@taxo/delivery/kit/look';
import { Cta } from '@taxo/delivery/kit/parts';
import { T } from '@taxo/delivery/kit/text';
import { Plate, Ribbon } from '@taxo/delivery/kit/X';
import { useCart } from '../state/cart';

const BOX = { w: 230, h: 150 };

export function SwitchSheet() {
  const ui = useUi();
  const look = useLook();
  const cart = useCart();
  // ما سُئل عنه يبقى مكتوباً حتى تنزل الورقة
  const shown = useRef({ next: cart.asking, now: cart.store });
  if (cart.asking !== null) shown.current = { next: cart.asking, now: cart.store };
  const { next, now } = shown.current;
  const money = cart.priced ? { money: cart.priced.subtotal, currency: cart.priced.currency } : null;
  return (
    <Sheet open={cart.asking !== null} onClose={() => cart.answer(false)} testID="switch-cart">
      <View style={styles.whole}>
        <View pointerEvents="none" style={styles.art}>
          <View style={styles.ltr}>
            <Ribbon box={BOX} width={30} length={180} angle={40} paint={look.cardInk} />
            <Ribbon box={BOX} width={30} length={180} angle={-40} paint={look.cardOrange} />
          </View>
          {now ? <Plate uri={now.cover_url} art={artOf(now.category)} size={100} line={ui.c.line} style={[styles.disc, styles.mine, { borderColor: ui.c.surface }]} /> : null}
          {next ? (
            <Plate uri={next.store.cover_url} art={artOf(next.store.category)} size={100} line={ui.c.line} style={[styles.disc, styles.theirs, { borderColor: ui.c.surface }]} />
          ) : null}
        </View>
        <T as="section" center accessibilityRole="header">
          {`سلتك من ${now?.name ?? 'متجر آخر'}`}
        </T>
        <T center color={ui.c.muted} style={styles.body}>
          {`كلّ طلب من متجر واحد. إن بدأت سلة من ${next?.store.name ?? 'هذا المتجر'} تُفرَغ الحالية.`}
        </T>
        <View style={styles.buttons}>
          <Cta label="ابقَ على سلتي" value={money} onPress={() => cart.answer(false)} testID="switch-stay" />
          <Cta quiet label="ابدأ سلة جديدة" onPress={() => cart.answer(true)} testID="switch-fresh" />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  whole: { alignItems: 'center' },
  art: { width: BOX.w, height: BOX.h, marginBottom: 6 },
  ltr: { ...StyleSheet.absoluteFill, direction: 'ltr' },
  disc: { position: 'absolute', top: 25, borderWidth: 6 },
  mine: { start: 4 },
  theirs: { end: 4 },
  body: { marginTop: 2, marginBottom: 16 },
  buttons: { alignSelf: 'stretch', gap: 10 },
});
