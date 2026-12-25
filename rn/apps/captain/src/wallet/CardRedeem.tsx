// **«بطاقة TAXO»** (`/wallet/card`) بمنطق `t2/CardRedeemT2.tsx` ونصوصِها حرفاً — رمزٌ مطبوعٌ يشحن محفظةَ الكابتن مرّةً واحدة.
//
// **ستّةَ عشرَ حرفاً أربعاً أربعاً** — والخادمُ يقبلها بمسافاتٍ وحروفٍ صغيرة. **والرصيدُ لمحفظة الكابتن** (سياقُ الفعل لا دورُ الفاعل).
// **والمحاولاتُ الخاطئةُ مسقوفة** — والخادمُ يقول متى يُعاد، فرسالتُه تُعرض بنصّها. **والرصيدُ الجديد من الخادم** لا محسوباً هنا.
//
// **«امسح رمز QR» ليس هنا بعد**: في الحاليّ يظهر على الجهاز الذي فيه قارئٌ وحدَه («جهازٌ لا يملك القارئ لا يرى الزرّ») — والقارئُ
// هنا يحتاج مكتبةَ كاميرا (إذنٌ جديد ⇒ موافقةُ المالك). وكاميرا الهاتف نفسُها تقرأ الرمزَ وتفتح رابطَه كما كانت.

import { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, IconButton, LineIcon, OrangeHeader, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { redeemTaxoCard } from '@/api/endpoints';
import type { TaxoCardRedeemed } from '@/api/types';
import { tr } from '@/lib/i18n';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { formatAmount } from '@/lib/utils';

/** **الأرقامُ العربيّةُ والفارسيّةُ تُحوَّل لاتينيّةً لا تُمحى** — والمسافاتُ والشرطاتُ تُقبل وتُرتَّب أربعاً أربعاً */
export function groupedCardCode(raw: string): string {
  const latin = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const plain = latin
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return plain.replace(/(.{4})(?=.)/g, '$1-');
}

export function CardRedeem({ onBack, onWallet, initialCode }: { onBack: () => void; onWallet: () => void; initialCode?: string }) {
  const ui = useUi();
  const [code, setCode] = useState(() => groupedCardCode(initialCode ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<TaxoCardRedeemed | null>(null);
  const sending = useRef(false);
  const ready = code.replace(/-/g, '').length === 16;

  async function submit() {
    // **ضغطتان في اللحظة نفسِها نداءٌ واحد** — والخادمُ يقبل البطاقةَ مرّةً واحدةً على كلِّ حال (قِيس ٢٥/١٢: نداءان متزامنان ⇒ نجاحٌ واحد)
    if (sending.current) return;
    sending.current = true;
    // لوحةُ المفاتيح تُغلق مع الضغطة — قِيس على S21 ٢٥/١٢: بقيت مفتوحةً بعد النجاح فذهبت أوّلُ ضغطةٍ على «إلى المحفظة» في إغلاقها
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    try {
      setDone(await redeemTaxoCard(code));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر استعمال البطاقة — أعد المحاولة'));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-card-redeem">
      <OrangeHeader testID="card-redeem-header">
        <View style={styles.head}>
          <IconButton testID="card-redeem-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="card-redeem-title">
            {tr('بطاقة TAXO')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {done ? (
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="card-redeem-done">
            <View style={[styles.badge, { backgroundColor: ui.c.successSoft }]}>
              <LineIcon name="check" size={26} color={ui.c.success} />
            </View>
            <Txt v="title" color={ui.c.text} style={styles.center}>
              {tr('شُحن رصيدك')}
            </Txt>
            <Txt v="label" color={ui.c.muted} style={styles.center} testID="card-redeem-added">
              {`${tr('أُضيف')} ${formatAmount(done.amount, done.currency)} ${CURRENCY_LABEL[done.currency]} ${tr('من البطاقة')} ‪${done.serial}‬.`}
            </Txt>
            {done.balance_after ? (
              <Txt v="label" color={ui.c.text} style={[styles.center, styles.strong]} testID="card-redeem-balance">
                {`${tr('رصيدك الآن:')} ${formatAmount(done.balance_after, done.currency)} ${CURRENCY_LABEL[done.currency]}`}
              </Txt>
            ) : null}
            <Button testID="card-redeem-wallet" label={tr('إلى المحفظة')} kind="primary" size="lg" onPress={onWallet} style={styles.stretch} />
          </View>
        ) : (
          <>
            <Field
              testID="card-redeem-code"
              label={tr('رمز البطاقة')}
              hint={tr('ستّةَ عشرَ حرفاً كما تحت الطبقة الفضيّة')}
              value={code}
              onChangeText={(text) => setCode(groupedCardCode(text))}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              spellCheck={false}
              maxLength={19}
              textAlign="left"
            />
            {error ? (
              <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="card-redeem-error">
                <LineIcon name="alert" size={18} color={ui.c.danger} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {error}
                </Txt>
              </View>
            ) : null}
            <Button testID="card-redeem-go" label={busy ? tr('يُشحن…') : tr('اشحن')} kind="primary" size="lg" busy={busy} disabled={busy || !ready} onPress={submit} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  card: { alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  strong: { fontFamily: fonts.bold },
});
