// **«مركباتي»** (`/account/garage`) بمنطق `screens/Garage.tsx` ونصوصِها حرفاً، وفوق مخزنها المنقول كما هو (`lib/garage.tsx`).
//
// **ضغطةٌ تفتح ورقةَ المركبة وفيها «فعّلها»** — والتبديلُ متفائلٌ في المخزن. **المركبةُ للحساب لا للسيارة**، ولا اشتراكَ: يُقال
// ومعه بابُه. والتأثيراتُ ليست هنا (قسمُها في المتجر)، ومركباتُ المجموعات السابقة آخراً وبكلمة «إصدارٌ سابق».
//
// **المعاينةُ على خريطةٍ حقيقيّة بمقاس العلامة الحقيقيّ** — ما يُقتنى علامةٌ على خريطة لا رسمةٌ بعرض الشاشة. الخريطةُ ساكنة
// والعلامةُ فوق مركزها (مركزُ دولة الكابتن)، وزاويتُها ٤٢° لتُظهر أنّ المرسومةَ تدور والواقعيّةَ ثابتة.

import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Fx, IconButton, LineIcon, LiveMap, OrangeHeader, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import type { Rarity, VehicleSkin } from '@/api/types';
import { useGarage } from '@/lib/garage';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import { useSession } from '@/lib/session';
import { RARITY_LABEL, SKIN_MARKER_PX, TIER_LABEL, markerPx, skinAssetUrl, visibilityNote } from '@/lib/skins';
import { DISPLAY_LOCALE, digits } from '@/lib/utils';

/** مركزُ المعاينة — قيمُ `lib/country-center.ts` الحاليّ؛ وعمّانُ احتياطٌ لدولةٍ لا مركزَ لها */
export const PREVIEW_CENTER: Record<string, [number, number]> = {
  JO: [35.9106, 31.9539],
  LY: [13.1913, 32.8872],
  DZ: [3.0588, 36.7538],
};
export const PREVIEW_HEADING = 42;

/** **صنفُ العرض** كما في المتجر: فئةُ مجموعة ٢٠٢٦ إن كانت، وإلا الندرة — جُرّب 2122 فقال المتجرُ «ممتازة» والكراجُ «نادرة» للسيارة نفسِها */
function kindLabel(skin: { rarity: keyof typeof RARITY_LABEL; collection_tier?: string | null }): string {
  const tier = skin.collection_tier;
  return tier === 'rare' || tier === 'excellent' || tier === 'golden' ? TIER_LABEL[tier] : RARITY_LABEL[skin.rarity];
}

/** ألوانُ شارة الندرة — قيمُ `index.css` الحاليّ في الوضعَين (`--rar-*`) */
export function rarityColors(rarity: Rarity, dark: boolean, ui: ReturnType<typeof useUi>): { text: string; bg: string; line: string } {
  if (rarity === 'premium') return dark ? { text: '#7f9cff', bg: '#1a2140', line: '#33407a' } : { text: '#3a4fb8', bg: '#eef1fd', line: '#c3ccf5' };
  if (rarity === 'rare') return dark ? { text: ui.c.warning, bg: '#2a2110', line: '#5c4718' } : { text: ui.c.warning, bg: '#fdf3dd', line: '#e6cf95' };
  if (rarity === 'legendary') return dark ? { text: '#c58bff', bg: '#241a33', line: '#4a3070' } : { text: '#7c3aed', bg: '#f5edff', line: '#d8c2f7' };
  return { text: ui.c.muted, bg: ui.c.sunken, line: ui.c.line };
}

/** **سطرُ البطاقة بنصّه**: المتبقّي حين تكون الكميّةُ محدودة، ومن اقتناها — و`null` بلا حدٍّ فلا سطر. */
export function stockLine(skin: VehicleSkin): string | null {
  if (skin.remaining !== null) {
    return tr('{0} · {1} اقتنوها', {
      0: skin.remaining > 0 ? tr('متبقٍّ {0}', { 0: digits(String(skin.remaining)) }) : tr('نفدت الكمية'),
      1: digits(String(skin.owners_count)),
    });
  }
  return skin.owners_count > 0 ? tr('{0} اقتنوها', { 0: digits(String(skin.owners_count)) }) : null;
}

/** رسمةُ المركبة — **وتعثّرُ التحميل يُرسم ولا يُترك**: يبقى الإطارُ بمقاسه ويظهر اسمُها */
export function SkinArt({ skin, height, testID }: { skin: VehicleSkin; height: number; testID?: string }) {
  const ui = useUi();
  const [failed, setFailed] = useState(false);
  // يُصفَّر مع تبدّل المركبة — فلا ترث بطاقةٌ فشلَ سابقتها
  useEffect(() => setFailed(false), [skin.id]);
  return (
    <View style={[styles.art, { height, backgroundColor: ui.c.sunken }]} testID={testID}>
      {failed ? (
        <Txt v="caption" color={ui.c.muted} style={styles.center}>
          {skin.name}
        </Txt>
      ) : (
        <Image
          source={{ uri: skinAssetUrl(skin.store_image_url) }}
          accessibilityLabel={skin.name}
          resizeMode="contain"
          onError={() => setFailed(true)}
          style={styles.fill}
        />
      )}
    </View>
  );
}

/** **علامةُ المركبة كما تُرى على الخريطة** — بمقاسها وزاويتها، وتأثيرُها حولها يدور معها (`lib/skin-marker.ts` في الحاليّ) */
export function SkinMarker({ skin }: { skin: VehicleSkin }) {
  const px = markerPx(skin.map_scale_percent, SKIN_MARKER_PX);
  const fx = Math.round(px * 1.7);
  return (
    <View style={{ width: px, height: px, transform: [{ rotate: skin.map_rotates ? `${PREVIEW_HEADING}deg` : '0deg' }] }}>
      <View style={{ position: 'absolute', left: (px - fx) / 2, top: (px - fx) / 2 }}>
        <Fx effect={skin.map_effect} size={fx} />
      </View>
      <Image source={{ uri: skinAssetUrl(skin.map_image_url) }} resizeMode="contain" style={{ width: px, height: px }} />
    </View>
  );
}

export function Line({ term, value }: { term: string; value: string }) {
  const ui = useUi();
  return (
    <View style={styles.between}>
      <Txt v="label" color={ui.c.muted}>
        {term}
      </Txt>
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {value}
      </Txt>
    </View>
  );
}

/** ورقةُ المركبة — في الكراج: «فعّلها» وحدَها (لا شراءَ من هنا) */
function SkinSheet({ skin, busy, country, onActivate, onClose }: { skin: VehicleSkin | null; busy: boolean; country: string | null; onActivate: () => void; onClose: () => void }) {
  const ui = useUi();
  const tone = skin ? rarityColors(skin.rarity, ui.scheme === 'dark', ui) : null;
  return (
    <Sheet open={skin !== null} onClose={onClose} title={skin?.name} testID="garage-sheet" scroll>
      {skin && tone ? (
        <View style={styles.stack}>
          <View style={[styles.chip, { backgroundColor: tone.bg, borderColor: tone.line }]} testID="garage-sheet-rarity">
            <Txt v="caption" color={tone.text} style={styles.strong}>
              {kindLabel(skin)}
            </Txt>
          </View>
          <SkinArt skin={skin} height={150} testID="garage-sheet-art" />
          <Txt v="caption" color={ui.c.muted} style={styles.strong}>
            {tr('كما يراها الراكب على الخريطة')}
          </Txt>
          <View style={[styles.preview, { borderColor: ui.c.line, backgroundColor: ui.c.sunken }]} testID="garage-sheet-map">
            <LiveMap buildStyle={buildOpenStyle} center={PREVIEW_CENTER[country ?? ''] ?? PREVIEW_CENTER.JO!} zoom={16} cars={[]} still />
            <View style={styles.markerHost} pointerEvents="none">
              <SkinMarker skin={skin} />
            </View>
          </View>
          {/* **أين تُرى** — الجملةُ التي يقتني الكابتنُ على أساسها */}
          <View style={[styles.note, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}>
            <Txt v="label" color={ui.c.text} testID="garage-sheet-note">
              {`${visibilityNote(skin)}${skin.map_rotates ? tr(' وتدور مع اتجاه سيرك.') : tr(' وتُعرض ثابتةً بلا دوران.')}`}
            </Txt>
          </View>
          <View style={styles.lines}>
            {skin.remaining !== null ? <Line term={tr('المتبقّي')} value={skin.remaining > 0 ? digits(String(skin.remaining)) : tr('نفدت الكمية')} /> : null}
            <Line term={tr('عددُ من اقتنوها')} value={digits(String(skin.owners_count))} />
            {skin.level_required !== null ? <Line term={tr('المستوى المطلوب')} value={digits(String(skin.level_required))} /> : null}
            {skin.valid_until ? (
              <Line term={tr('حتى')} value={digits(new Date(skin.valid_until).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }))} />
            ) : null}
          </View>
          <Button
            testID="garage-sheet-activate"
            label={skin.active ? tr('مفعَّلة الآن') : tr('فعّلها')}
            kind="primary"
            size="lg"
            busy={busy}
            disabled={busy}
            onPress={onActivate}
          />
          <Button testID="garage-sheet-close" label={tr('إغلاق')} kind="ghost" size="md" onPress={onClose} />
        </View>
      ) : null}
    </Sheet>
  );
}

export function Garage({ onBack, onStore, onSubscribe }: { onBack: () => void; onStore: () => void; onSubscribe: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  const { enabled, garage, loading, refresh, activate } = useGarage();
  const [open, setOpen] = useState<VehicleSkin | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // **تُقرأ عند كلِّ فتحٍ للشاشة**: مركبةٌ اقتُنيت قبل ثانيةٍ لا تظهر في كراجٍ قُرئ عند الإقلاع
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // **مطفأً: رجوعٌ لا رسالةُ خطأ** — الصفُّ محجوبٌ في «حسابي» أصلاً، وهذا لمن وصل برابطٍ قديم
  useEffect(() => {
    if (!enabled) onBack();
  }, [enabled, onBack]);

  const choose = useCallback(
    async (skin: VehicleSkin) => {
      setBusy(true);
      setError(null);
      try {
        await activate(skin.id);
        setOpen(null);
      } catch (caught) {
        setOpen(null);
        setError(caught instanceof ApiError ? caught.message : tr('تعذّر تفعيل المركبة'));
      } finally {
        setBusy(false);
      }
    },
    [activate],
  );

  const skins = (garage?.skins ?? []).filter((skin) => skin.kind !== 'effect').sort((a, b) => Number(Boolean(a.retired)) - Number(Boolean(b.retired)));

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-garage">
      <OrangeHeader testID="garage-header">
        <View style={styles.head}>
          <IconButton testID="garage-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="garage-title">
            {tr('مركباتي')}
          </Txt>
        </View>
      </OrangeHeader>

      {loading && !garage ? (
        <View style={styles.content} testID="garage-loading" accessibilityLabel={tr('جارٍ التحميل')}>
          <Skeleton height={76} round={radius.card} />
          <Skeleton height={320} round={radius.card} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* **زرُّ المتجر بارزٌ في الأعلى**: الكراجُ يمتلئ من المتجر */}
          <Press testID="garage-store" label={tr('متجر المركبات')} onPress={onStore} style={[styles.door, { backgroundColor: ui.c.surface, borderColor: ui.c.accent }]}>
            <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
              <LineIcon name="garage" size={22} color={ui.c.accentText} />
            </View>
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('متجر المركبات')}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {tr('مركباتٌ مميزةٌ ونادرةٌ وأسطورية')}
              </Txt>
            </View>
            <LineIcon name="forward" size={18} color={ui.c.muted} />
          </Press>

          {/* **العلّةُ ومعها بابُها** */}
          {garage && !garage.has_subscription ? (
            <Press testID="garage-nosub" label={tr('مركبتك لا تظهر على الخريطة')} onPress={onSubscribe} style={[styles.door, { backgroundColor: ui.c.dangerSoft, borderColor: ui.c.danger }]}>
              <View style={[styles.tile, { backgroundColor: ui.c.surface }]}>
                <LineIcon name="alert" size={22} color={ui.c.danger} />
              </View>
              <View style={styles.grow}>
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('مركبتك لا تظهر على الخريطة')}
                </Txt>
                <Txt v="caption" color={ui.c.text}>
                  {tr('بلا اشتراكٍ ساري لا تصلك طلبات ولا يراك أحد. اشترك لتستقبل الطلبات.')}
                </Txt>
              </View>
              <Txt v="label" color={ui.c.danger} style={styles.strong}>
                {tr('اشترك')}
              </Txt>
            </Press>
          ) : null}

          {error ? (
            <View style={[styles.alert, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="garage-error">
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.text} style={styles.grow}>
                {error}
              </Txt>
            </View>
          ) : null}

          {skins.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="garage-none">
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('لا مركبة في كراجك بعد')}
              </Txt>
              <Txt v="label" color={ui.c.muted}>
                {tr('أول اشتراكٍ يهديك واحدة، والمتجر فيه غيرها.')}
              </Txt>
            </View>
          ) : (
            <>
              <Txt v="label" color={ui.c.muted} testID="garage-lede">
                {tr('المفعَّلةُ وحدَها تظهر على الخريطة — اضغط أيَّ مركبةٍ لتفعيلها.')}
              </Txt>
              <View style={styles.grid}>
                {skins.map((skin) => {
                  const stock = stockLine(skin);
                  return (
                    <Press
                      key={skin.id}
                      testID={`garage-skin-${skin.id}`}
                      label={skin.name}
                      onPress={() => setOpen(skin)}
                      outerStyle={styles.cell}
                      style={[styles.card, { backgroundColor: ui.c.surface, borderColor: skin.active ? ui.c.accent : ui.c.line, borderWidth: skin.active ? 2 : 1 }]}
                    >
                      <SkinArt skin={skin} height={72} />
                      <View style={styles.cardText}>
                        <Txt v="label" color={ui.c.text} numberOfLines={1} style={styles.strong}>
                          {skin.name}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                          {skin.retired ? `${kindLabel(skin)} · ${tr('إصدارٌ سابق')}` : kindLabel(skin)}
                        </Txt>
                      </View>
                      {/* **المفعَّلةُ معلَّمةٌ بعلامتين لا بواحدة**: الإطارُ **والكلمة** */}
                      <View style={[styles.tag, { backgroundColor: skin.active ? ui.c.successSoft : ui.c.sunken }]} testID={skin.active ? 'garage-active-tag' : undefined}>
                        <Txt v="caption" color={skin.active ? ui.c.success : ui.c.muted} style={styles.strong}>
                          {skin.active ? tr('مفعّلة') : tr('في كراجك')}
                        </Txt>
                      </View>
                      {stock ? (
                        <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                          {stock}
                        </Txt>
                      ) : null}
                      {skin.active ? (
                        <View style={[styles.check, { backgroundColor: ui.c.accent }]}>
                          <LineIcon name="check" size={12} color={ui.c.onAccent} />
                        </View>
                      ) : null}
                    </Press>
                  );
                })}
              </View>
              <Txt v="caption" color={ui.c.muted} testID="garage-fine">
                {`${tr('مركبتك واحدةٌ لحسابك كلِّه — تظهر مهما كانت السيارة التي تقودها اليوم. وأنواعُها:')} ${Object.values(RARITY_LABEL).join(' · ')}.`}
              </Txt>
            </>
          )}
        </ScrollView>
      )}

      <SkinSheet skin={open} busy={busy} country={user?.country_code ?? null} onActivate={() => (open ? void choose(open) : undefined)} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.lg },
  door: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xl },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  empty: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexBasis: '31%', flexGrow: 1, maxWidth: '32.5%' },
  card: { minHeight: 150, borderRadius: 18, padding: 8, gap: 4, alignItems: 'center', justifyContent: 'space-between' },
  cardText: { alignItems: 'center', alignSelf: 'stretch' },
  tag: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  check: { position: 'absolute', top: 6, left: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  art: { alignSelf: 'stretch', borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 6 },
  fill: { width: '100%', height: '100%' },
  center: { textAlign: 'center' },
  chip: { alignSelf: 'flex-start', borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  preview: { height: 150, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  markerHost: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: 14, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.lg },
  lines: { gap: 7 },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.lg },
  strong: { fontFamily: fonts.bold },
});
