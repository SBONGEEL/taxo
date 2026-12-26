// **ورقتا الهديّة عند فتح التطبيق** — بمنطق `components/skins/CelebrationSheet.tsx` و`GiftCardSheet.tsx` الحاليَّين ونصوصهما:
//   · **هديّةُ أوّل اشتراك**: تُختم في الخادم أوّلاً ثمّ تُفعَّل — فلا تُعرض مرّتين؛ ولا تُغلق بلمس الستار.
//   · **هديّةُ الإدارة** (تأثيرٌ أو سيارة): «ركّبه الآن» أو «استلم»؛ والرجوعُ يؤجّلها ولا يرفضها. **ولا مالَ في البابين.**
// **ولا تُعرضان فوق عرضٍ أو رحلة** — `active` من الغلاف.

import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, FxSwatch, Sheet, Txt, useUi } from '@taxo/ui';

import { claimGift, getPendingGifts } from '@/api/endpoints';
import type { PendingGift } from '@/api/types';
import { DAYS, countOf } from '@/lib/arabic-count';
import { useGarage } from '@/lib/garage';
import { tr } from '@/lib/i18n';
import { RARITY_LABEL, skinAssetUrl, visibilityNote } from '@/lib/skins';

import { SkinArt } from '../account/Garage';

function durationLine(days: number | null): string {
  if (days === null) return tr('هديّةٌ دائمة — تبقى لك');
  if (days === 7) return tr('لمدّة أسبوع من الاستلام — ثمّ تعود سيارتُك كما كانت');
  if (days === 30) return tr('لمدّة شهر من الاستلام — ثمّ تعود سيارتُك كما كانت');
  return tr('لمدّة {0} من الاستلام — ثمّ تعود سيارتُك كما كانت', { 0: countOf(days, DAYS) });
}

export function GiftSheets({ active, onGarage }: { active: boolean; onGarage: () => void }) {
  const { garage } = useGarage();
  if (!active) return null;
  return garage?.celebrate ? <Celebration onGarage={onGarage} /> : <GiftCard />;
}

function Celebration({ onGarage }: { onGarage: () => void }) {
  const ui = useUi();
  const { garage, activate, celebrated } = useGarage();
  const skin = garage?.celebrate ?? null;
  if (!skin) return null;
  const close = async (andActivate: boolean) => {
    // **الختمُ أوّلاً**: لو خُتم بعد التفعيل لعادت الورقةُ في كلِّ فتحةٍ حتى ينجح
    await celebrated(skin.id);
    if (andActivate) await activate(skin.id).catch(() => undefined);
  };
  return (
    <Sheet open onClose={() => void close(false)} veilCloses={false} testID="celebration-sheet">
      <View style={styles.body}>
        <Txt v="label" color={ui.c.muted}>
          {tr('هديّة أول اشتراك')}
        </Txt>
        <Txt style={styles.title}>{tr('مبروك! سيارتك الجديدة وصلت')}</Txt>
        <SkinArt skin={skin} height={150} testID="celebration-art" />
        <Txt v="bodyStrong">{`${skin.name} · ${RARITY_LABEL[skin.rarity]}`}</Txt>
        <Txt v="label" color={ui.c.muted}>{`${visibilityNote(skin)} ${tr('وتجدها دائماً في «مركباتي».')}`}</Txt>
        <Button testID="celebration-activate" label={tr('فعّلها الآن')} kind="primary" size="md" onPress={() => close(true)} />
        <Button
          testID="celebration-garage"
          label={tr('افتح مركباتي')}
          kind="ghost"
          size="md"
          onPress={async () => {
            await close(false);
            onGarage();
          }}
        />
      </View>
    </Sheet>
  );
}

function GiftCard() {
  const ui = useUi();
  const { enabled, activeSkin, refresh } = useGarage();
  const [gifts, setGifts] = useState<PendingGift[]>([]);
  const [failed, setFailed] = useState(false);
  const [later, setLater] = useState(false);
  const load = useCallback(async () => {
    try {
      setGifts((await getPendingGifts()).items.filter((gift) => gift.status === 'pending'));
    } catch {
      // تعذّرُ السؤال لا يرسم شيئاً — الهديّةُ باقيةٌ في الخادم وتظهر في الفتحة التالية
      setGifts([]);
    }
  }, []);
  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const gift = gifts[0] ?? null;
  if (!gift || later) return null;
  const take = async (equip: boolean) => {
    setFailed(false);
    try {
      await claimGift(gift.id, equip);
      setGifts((rest) => rest.slice(1));
      await refresh().catch(() => undefined);
    } catch {
      setFailed(true);
    }
  };
  const car = activeSkin && activeSkin.kind !== 'effect' && activeSkin.map_image_url ? { uri: skinAssetUrl(activeSkin.map_image_url) } : null;
  return (
    <Sheet open onClose={() => setLater(true)} veilCloses={false} testID="gift-card">
      <View style={styles.body}>
        <Txt v="label" color={ui.c.muted} center>
          {gifts.length > 1 ? tr('هديّة من TAXO · {0} من {1}', { 0: 1, 1: gifts.length }) : tr('هديّة من TAXO')}
        </Txt>
        <View style={[styles.art, { backgroundColor: ui.c.sunken }]}>
          {gift.skin.kind === 'effect' && gift.skin.map_effect ? (
            <FxSwatch effect={gift.skin.map_effect} car={car} size={150} />
          ) : gift.skin.store_image_url ? (
            <Image source={{ uri: skinAssetUrl(gift.skin.store_image_url) }} accessibilityLabel={gift.skin.name} resizeMode="contain" style={styles.image} />
          ) : null}
        </View>
        <Txt center style={styles.title}>
          {gift.skin.name}
        </Txt>
        {gift.skin.perk ? (
          <Txt center color={ui.c.muted}>
            {gift.skin.perk}
          </Txt>
        ) : null}
        {gift.message ? (
          <View style={[styles.message, { backgroundColor: ui.c.sunken }]}>
            <Txt>{`«${gift.message}»`}</Txt>
            <Txt v="caption" color={ui.c.muted}>
              {tr('من إدارة TAXO')}
            </Txt>
          </View>
        ) : null}
        <Txt v="label" center color={ui.c.warning}>
          {durationLine(gift.duration_days)}
        </Txt>
        {failed ? (
          <Txt v="label" center color={ui.c.danger}>
            {tr('تعذّر الاستلام — حاول مرّةً أخرى')}
          </Txt>
        ) : null}
        <View style={styles.row}>
          <Button testID="gift-equip" label={tr('ركّبه الآن')} kind="primary" size="md" style={styles.grow} onPress={() => take(true)} />
          <Button testID="gift-claim" label={tr('استلم')} kind="soft" size="md" style={styles.grow} onPress={() => take(false)} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingTop: space.md },
  title: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 30 },
  art: { width: 150, height: 150, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', overflow: 'hidden' },
  image: { width: 150, height: 150 },
  message: { borderRadius: radius.field, padding: space.lg, gap: 2 },
  row: { flexDirection: 'row', gap: space.md },
  grow: { flex: 1 },
});
