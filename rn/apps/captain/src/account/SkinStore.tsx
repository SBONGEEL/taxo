// **«متجر المركبات»** (`/account/garage/store`) بمنطق `screens/SkinStore.tsx` و`t2/SkinStoreT2.tsx` ونصوصِهما حرفاً.
//
// **المالُ يمرّ بخطواته الثلاث نفسِها**: ورقةُ المنتج ⇐ ورقةُ التأكيد (السعرُ ورصيدُك الآن و«لا استرداد») ⇐ طلبُ الشراء —
// والرصيدُ بعده يأتي من الخادم لا مطروحاً في الشاشة. **ولا تفعيلَ تلقائيّ**: الشراءُ فعل، و«فعّلها الآن» فعلٌ ثانٍ صريح.
//
// **الضغطُ على بطاقةٍ يختارها ولا يدفع**: تُرسم في المعاينة أعلى الشاشة على الخريطة الحقيقيّة، والمعاينةُ تفتح ورقةَ المنتج.
// **«مملوكة» تقرأ الكراجَ لا صفحةَ المتجر** — المتجرُ يُحمَّل صفحاتٍ ويُسقط ما لا يُباع. وقسمان: المركبات والتأثيرات، وكلٌّ خلف
// مفتاح دولته (مطفأً يقول «قريباً»).

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space } from '@taxo/core';
import { Button, FxSwatch, IconButton, LineIcon, LiveMap, OrangeHeader, Press, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { buySkin, getSkinStore } from '@/api/endpoints';
import type { Currency, Rarity, SkinStore as SkinStorePayload, VehicleSkin } from '@/api/types';
import { useGarage } from '@/lib/garage';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import { CURRENCY_LABEL } from '@/lib/rideFormat';
import { useSession } from '@/lib/session';
import { BLOCKED_LABEL, RARITY_LABEL, RARITY_NOTE, TIER_COLOR, TIER_EFFECT, TIER_LABEL, skinAssetUrl, visibilityNote } from '@/lib/skins';
import { DISPLAY_LOCALE, digits, formatAmount } from '@/lib/utils';

import { Line, PREVIEW_CENTER, SkinArt, SkinMarker, rarityColors, stockLine } from './Garage';

/** صفحةُ المتجر — كما في الحاليّ */
const PAGE = 48;

/** **صنفُ العرض**: فئةُ مجموعة ٢٠٢٦ إن كانت (نادرة · ممتازة · ذهبية)، وإلا الندرة — فمرشِّحٌ واحدٌ باسمٍ واحد */
type Kind = Rarity | 'excellent' | 'golden';
type Filter = 'all' | 'owned' | Kind;
type Section = 'cars' | 'effects';

const KIND_LABEL: Record<Kind, string> = { ...RARITY_LABEL, excellent: TIER_LABEL.excellent, golden: TIER_LABEL.golden };
const KIND_ORDER: Kind[] = ['common', 'premium', 'rare', 'excellent', 'golden', 'legendary'];

function kindOf(skin: VehicleSkin): Kind {
  const tier = skin.collection_tier;
  return tier === 'rare' || tier === 'excellent' || tier === 'golden' ? tier : skin.rarity;
}

/** **أين تُرى وكيف تتحرّك** — من `visible_before_accept` و`map_rotates` لا من الندرة */
function seenLine(skin: VehicleSkin): string {
  const where = skin.visible_before_accept ? tr('تظهر للراكب') : tr('تظهر لراكبك بعد قبول الرحلة');
  return `${KIND_LABEL[kindOf(skin)]} · ${where}${skin.map_rotates ? tr(' وتتحرك مع اتجاهك') : ''}`;
}

/** يُشترى أم لا — **الشرطُ نفسُه الذي يُظهر زرَّ «شراء» في ورقة المنتج** */
function buyable(skin: VehicleSkin): boolean {
  return !(skin.owned || skin.blocked_reason || !skin.price);
}

function Notice({ tone, text, testID }: { tone: 'danger' | 'success'; text: string; testID: string }) {
  const ui = useUi();
  const danger = tone === 'danger';
  return (
    <View style={[styles.alert, { backgroundColor: danger ? ui.c.dangerSoft : ui.c.successSoft }]} accessibilityRole={danger ? 'alert' : undefined} testID={testID}>
      <LineIcon name={danger ? 'alert' : 'check'} size={18} color={danger ? ui.c.danger : ui.c.success} />
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

function Price({ amount, currency, big }: { amount: string; currency: Currency; big?: boolean }) {
  const ui = useUi();
  return (
    <View style={styles.price}>
      <Txt v={big ? 'title' : 'label'} color={ui.c.text} style={styles.strong}>
        {formatAmount(amount, currency)}
      </Txt>
      <Txt v="caption" color={ui.c.muted}>
        {CURRENCY_LABEL[currency]}
      </Txt>
    </View>
  );
}

/** ورقةُ المنتج في المتجر — الشراءُ منها، وبلا تفعيل (التفعيلُ من الشريط ومن «مركباتي») */
function ProductSheet({ skin, open, busy, country, onBuy, onClose }: { skin: VehicleSkin | null; open: boolean; busy: boolean; country: string | null; onBuy: (() => void) | null; onClose: () => void }) {
  const ui = useUi();
  const tone = skin ? rarityColors(skin.rarity, ui.scheme === 'dark', ui) : null;
  return (
    <Sheet open={open} onClose={onClose} title={skin?.name} testID="store-sheet" scroll>
      {skin && tone ? (
        <View style={styles.stack}>
          <View style={[styles.rarity, { backgroundColor: tone.bg, borderColor: tone.line }]} testID="store-sheet-rarity">
            <Txt v="caption" color={tone.text} style={styles.strong}>
              {/* صنفُ البطاقة نفسُه: جُرّب 2122 فقالت البطاقةُ «ممتازة» والورقةُ «نادرة» للسيارة نفسِها (وهكذا الأصل) */}
              {KIND_LABEL[kindOf(skin)]}
            </Txt>
          </View>
          <SkinArt skin={skin} height={150} testID="store-sheet-art" />
          <Txt v="caption" color={ui.c.muted} style={styles.strong}>
            {tr('كما يراها الراكب على الخريطة')}
          </Txt>
          <View style={[styles.sheetMap, { borderColor: ui.c.line, backgroundColor: ui.c.sunken }]} testID="store-sheet-map">
            <LiveMap buildStyle={buildOpenStyle} center={PREVIEW_CENTER[country ?? ''] ?? PREVIEW_CENTER.JO!} zoom={16} cars={[]} still />
            <View style={styles.cover} pointerEvents="none">
              <SkinMarker skin={skin} />
            </View>
          </View>
          <View style={[styles.note, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}>
            <Txt v="label" color={ui.c.text} testID="store-sheet-note">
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
          {onBuy && skin.price && skin.currency ? (
            <Button
              testID="store-sheet-buy"
              label={`${tr('شراء بـ')} ${formatAmount(skin.price, skin.currency)} ${CURRENCY_LABEL[skin.currency]}`}
              kind="primary"
              size="lg"
              disabled={busy}
              onPress={onBuy}
            />
          ) : (
            <View style={[styles.note, styles.centerBox, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]} testID="store-sheet-state">
              <Txt v="label" color={ui.c.muted} style={styles.strong}>
                {skin.blocked_reason ? BLOCKED_LABEL[skin.blocked_reason] : tr('قريباً للبيع')}
              </Txt>
            </View>
          )}
          <Button testID="store-sheet-close" label={tr('إغلاق')} kind="ghost" size="md" onPress={onClose} />
        </View>
      ) : null}
    </Sheet>
  );
}

/** ورقةُ التأكيد — **«لا استرداد» تُقرأ قبل الدفع لا بعده** (قرارُ المالك) */
function ConfirmSheet({ skin, balance, currency, busy, error, onConfirm, onClose }: { skin: VehicleSkin | null; balance: string; currency: Currency; busy: boolean; error: string | null; onConfirm: () => void; onClose: () => void }) {
  const ui = useUi();
  return (
    <Sheet open={skin !== null} onClose={onClose} title={skin ? `${tr('تأكيد شراء')} ${skin.name}` : undefined} testID="store-confirm">
      {skin ? (
        <View style={styles.stack}>
          <Txt v="label" color={ui.c.muted}>
            {tr('يُخصم المبلغ من رصيد محفظتك فوراً، وتصير المركبة في كراجك.')}
          </Txt>
          <View style={[styles.note, styles.lines, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}>
            <View style={styles.between}>
              <Txt v="label" color={ui.c.muted}>
                {tr('السعر')}
              </Txt>
              <View testID="store-confirm-price">{skin.price && skin.currency ? <Price amount={skin.price} currency={skin.currency} big /> : null}</View>
            </View>
            <View style={styles.between}>
              <Txt v="caption" color={ui.c.muted}>
                {tr('رصيدك الآن')}
              </Txt>
              <View testID="store-confirm-balance">
                <Price amount={balance} currency={currency} />
              </View>
            </View>
          </View>
          <View style={[styles.note, { backgroundColor: ui.c.warningSoft, borderColor: ui.c.line }]}>
            <Txt v="label" color={ui.c.text} testID="store-confirm-terms">
              {tr('لا استرداد بعد الشراء. وإن أُخفيت المركبة من المتجر لاحقاً فهي تبقى في كراجك، ولا يُستردّ ثمنها.')}
            </Txt>
          </View>
          {error ? <Notice tone="danger" text={error} testID="store-confirm-error" /> : null}
          <Button testID="store-confirm-go" label={tr('خصم من المحفظة')} kind="primary" size="lg" busy={busy} disabled={busy} onPress={onConfirm} />
          <Button testID="store-confirm-back" label={tr('تراجع')} kind="ghost" size="md" onPress={onClose} />
        </View>
      ) : null}
    </Sheet>
  );
}

export function SkinStore({ onBack, onGarage, onWallet }: { onBack: () => void; onGarage: () => void; onWallet: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const g = useGarage();
  const { enabled, refresh: refreshGarage, activate, removeEffect, activeSkin } = g;
  const [store, setStore] = useState<SkinStorePayload | null>(null);
  const [skins, setSkins] = useState<VehicleSkin[]>([]);
  const [paging, setPaging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<VehicleSkin | null>(null);
  const [confirming, setConfirming] = useState<VehicleSkin | null>(null);
  const [busy, setBusy] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // **ما اشتُري للتوّ ولم يُفعَّل بعد** — زرُّ «فعّلها الآن» يظهر به ويختفي بتفعيله
  const [bought, setBought] = useState<VehicleSkin | null>(null);
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // **«مملوكة» مرشِّحٌ فوق الندرة لا بدلٌ منها**
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [section, setSection] = useState<Section>('cars');
  // **أزرارُ الفئات لا تنقص**: ما ظهر من الفئات يبقى زرّاً لكلِّ قسمٍ حتى يُغلق المتجر
  const seenKinds = useRef<Record<Section, Set<Kind>>>({ cars: new Set(), effects: new Set() });
  const view = useRef({ height: 0, content: 0, offset: 0 });

  const load = useCallback(async () => {
    const first = await getSkinStore(PAGE, 0);
    setStore(first);
    setSkins(first.skins);
  }, []);

  // **الصفحةُ التالية** — وتعثّرُها لا يُصاح: التمريرُ يعيد المحاولة
  const more = useCallback(async () => {
    if (paging || !store || skins.length >= store.total) return;
    setPaging(true);
    try {
      const next = await getSkinStore(PAGE, skins.length);
      setSkins((current) => [...current, ...next.skins]);
    } catch {
      // يُعاد عند التمرير التالي
    } finally {
      setPaging(false);
    }
  }, [paging, store, skins.length]);

  useEffect(() => {
    load()
      .catch((caught) => setFailed(caught instanceof ApiError ? caught.message : tr('تعذّر فتح المتجر')))
      .finally(() => setLoading(false));
  }, [load]);

  // **مطفأً: رجوعٌ لا رسالةُ خطأ**
  useEffect(() => {
    if (!enabled) onBack();
  }, [enabled, onBack]);

  // **حارسُ القاع**: اقترب آخرُ المحتوى من أسفل الشاشة ⇐ الصفحةُ التالية — ويُفحص عند التمرير وعند تغيّر المقاس («مملوكة» تقصّر الشبكة)
  const nearEnd = useCallback(() => {
    const { height, content, offset } = view.current;
    if (height > 0 && content - (offset + height) < 600) void more();
  }, [more]);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      view.current.offset = event.nativeEvent.contentOffset.y;
      nearEnd();
    },
    [nearEnd],
  );

  const confirm = useCallback(async () => {
    const skin = confirming;
    if (!skin) return;
    setBusy(true);
    setBuyError(null);
    try {
      const result = await buySkin(skin.id);
      setConfirming(null);
      setOpen(null);
      setDone(
        tr('صارت «{0}» في كراجك — رصيدك {1} {2}', { 0: result.skin.name, 1: formatAmount(result.balance_after, result.currency), 2: CURRENCY_LABEL[result.currency] }),
      );
      setBought(result.skin);
      setActivateError(null);
      await Promise.all([load(), refreshGarage()]);
    } catch (caught) {
      setBuyError(caught instanceof ApiError ? caught.message : tr('تعذّر إتمام الشراء'));
    } finally {
      setBusy(false);
    }
  }, [confirming, load, refreshGarage]);

  const activateBought = useCallback(async () => {
    const skin = bought;
    if (!skin) return;
    setActivating(true);
    setActivateError(null);
    try {
      await activate(skin.id);
      setBought(null);
      setDone(tr('صارت «{0}» مركبتَك على الخريطة', { 0: skin.name }));
    } catch (caught) {
      setActivateError(caught instanceof ApiError ? caught.message : tr('تعذّر التفعيل'));
    } finally {
      setActivating(false);
    }
  }, [activate, bought]);

  /** تركيبُ تأثيرٍ يملكه، أو نزعُه (`null`) — والمتجرُ يُعاد ليعرف أيُّها مركَّب */
  const equipEffect = useCallback(
    async (skin: VehicleSkin | null) => {
      setActivating(true);
      setActivateError(null);
      try {
        if (skin) await activate(skin.id);
        else await removeEffect();
        await load();
        // ما رُكِّب للتوّ لا يبقى زرُّه «ركّبه الآن» — وما اشتُري غيرُه يبقى زرُّه
        if (skin) setBought((was) => (was?.id === skin.id ? null : was));
        setDone(skin ? tr('ركّبتَ «{0}» على سيارتك — يراه راكبك بعد قبول الرحلة', { 0: skin.name }) : tr('نزعتَ التأثير — وما زال في كراجك'));
      } catch (caught) {
        setActivateError(caught instanceof ApiError ? caught.message : tr('تعذّر التفعيل'));
      } finally {
        setActivating(false);
      }
    },
    [activate, load, removeEffect],
  );

  const switchTo = useCallback(
    async (run: () => Promise<void>) => {
      setSwitching(true);
      setSwitchError(null);
      try {
        await run();
        await load();
      } catch (caught) {
        setSwitchError(caught instanceof Error ? caught.message : tr('تعذّر التفعيل — حاول مرّةً أخرى'));
      } finally {
        setSwitching(false);
      }
    },
    [load],
  );

  const effectsTab = section === 'effects';
  // **كلُّ قسمٍ خلف مفتاح دولته** — وغيابُ الحقل (خادمٌ أقدم) يُقرأ «قريباً»
  const effectsSoon = store?.effects_soon !== false;
  const collectionSoon = store?.collection_soon !== false;
  const list = skins.filter((skin) => (skin.kind === 'effect') === effectsTab);
  // **ما يملكه في هذا القسم** — من الكراج كلِّه، وإلى أن يصل الكراجُ فما في الصفحة المحمَّلة
  const ownedList = g.garage ? g.garage.skins.filter((skin) => (skin.kind === 'effect') === effectsTab) : list.filter((skin) => skin.owned);
  // **سيارتُه في وسط كلِّ معاينة تأثير** — صورتُها من فوق كما تُرى على الخريطة
  const carTop = activeSkin && activeSkin.kind !== 'effect' ? { uri: skinAssetUrl(activeSkin.map_image_url) } : null;
  const present = seenKinds.current[section];
  for (const skin of list) present.add(kindOf(skin));
  for (const skin of ownedList) present.add(kindOf(skin));
  const rarities = KIND_ORDER.filter((kind) => present.has(kind));
  const shown = (ownedOnly ? ownedList : list).filter((skin) => filter === 'all' || filter === 'owned' || kindOf(skin) === filter);
  // **المختارةُ من الظاهر وحدَه**، والمفعَّلةُ أوّلاً — فالمعاينةُ تقول «هكذا يراك الراكب» صدقاً
  const selected = shown.find((skin) => skin.id === picked) ?? shown.find((skin) => skin.active) ?? shown[0] ?? null;
  // **السيارةُ الأصليّةُ دائماً في «مملوكة»** — مفعّلةٌ حين لا مركبةَ مفعّلة، وإلا زرُّ «تفعيل» يعيدها
  const originalOn = effectsTab ? !g.garage?.active_effect_id : !g.garage?.active_skin_id;
  const country = user?.country_code ?? null;

  const barSub = !selected
    ? ''
    : selected.owned && selected.expires_at
      ? tr('هديّةٌ حتى {0}', { 0: digits(new Date(selected.expires_at).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' })) })
      : buyable(selected)
        ? tr('تُخصم من محفظتك · تملكها دائماً')
        : selected.owned && selected.kind === 'effect'
          ? selected.active
            ? tr('مركَّبٌ على سيارتك')
            : tr('في كراجك — ركّبه متى شئت')
          : selected.owned
            ? selected.active
              ? tr('مفعّلة — هكذا يراك الراكب')
              : tr('في كراجك — فعّلها متى شئت')
            : selected.blocked_reason
              ? BLOCKED_LABEL[selected.blocked_reason]
              : tr('قريباً للبيع');
  const priced = selected !== null && Boolean(selected.price) && selected.currency !== null && !selected.owned;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-store">
      <OrangeHeader testID="store-header">
        <View style={styles.head}>
          <IconButton testID="store-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="store-title">
            {tr('متجر المركبات')}
          </Txt>
          {store ? (
            <View style={[styles.wallet, { backgroundColor: ui.c.headerChip }]} accessibilityLabel={tr('رصيد محفظتك')} testID="store-balance">
              <LineIcon name="wallet" size={16} color={ui.c.onHeader} />
              <Txt v="label" color={ui.c.onHeader} style={styles.strong}>
                {formatAmount(store.balance, store.currency)}
              </Txt>
              <Txt v="caption" color={ui.c.onHeader}>
                {CURRENCY_LABEL[store.currency]}
              </Txt>
            </View>
          ) : null}
        </View>
      </OrangeHeader>

      {loading ? (
        <View style={styles.content} testID="store-loading" accessibilityLabel={tr('جارٍ التحميل')}>
          <Skeleton height={44} round={radius.card} />
          <Skeleton height={190} round={radius.card} />
          <Skeleton height={320} round={radius.card} />
        </View>
      ) : (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.grow}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={120}
            onScroll={onScroll}
            onLayout={(event) => {
              view.current.height = event.nativeEvent.layout.height;
              nearEnd();
            }}
            onContentSizeChange={(_, height) => {
              view.current.content = height;
              nearEnd();
            }}
          >
            {/* ── القسمان ── */}
            <View style={styles.sections} accessibilityRole="tablist" accessibilityLabel={tr('أقسام المتجر')}>
              {(['cars', 'effects'] as Section[]).map((key) => {
                const on = section === key;
                return (
                  <Press
                    key={key}
                    testID={`store-section-${key}`}
                    label={key === 'cars' ? tr('المركبات') : tr('التأثيرات')}
                    role="tab"
                    selected={on}
                    onPress={() => {
                      setSection(key);
                      setFilter('all');
                      setPicked(null);
                    }}
                    outerStyle={styles.grow}
                    style={[styles.section, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                  >
                    <LineIcon name={key === 'cars' ? 'garage' : 'star'} size={18} color={on ? ui.c.onAccent : ui.c.muted} />
                    <Txt v="label" color={on ? ui.c.onAccent : ui.c.text} style={styles.strong}>
                      {key === 'cars' ? tr('المركبات') : tr('التأثيرات')}
                    </Txt>
                    {key === 'effects' && effectsSoon ? (
                      <View style={[styles.soon, { backgroundColor: ui.c.sunken }]}>
                        <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                          {tr('قريباً')}
                        </Txt>
                      </View>
                    ) : null}
                  </Press>
                );
              })}
            </View>

            {effectsTab && effectsSoon ? (
              <View style={[styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="store-effects-soon">
                <FxSwatch effect="halo" car={carTop} size={112} />
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('التأثيرات — قريباً')}
                </Txt>
                <Txt v="label" color={ui.c.muted} style={styles.centerText}>
                  {tr('تأثيراتٌ تركّبها على سيارتك ويراها راكبك بعد قبول الرحلة. تصل إلى بلدك قريباً.')}
                </Txt>
              </View>
            ) : null}

            {!effectsTab && collectionSoon ? (
              <View style={[styles.soonNote, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="store-collection-soon">
                <View style={[styles.soon, { backgroundColor: ui.c.sunken }]}>
                  <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                    {tr('قريباً')}
                  </Txt>
                </View>
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {tr('مجموعة 2026 — سياراتٌ نادرة وممتازة وذهبية بتأثيراتها')}
                </Txt>
              </View>
            ) : null}

            {/* ── المعاينة: التأثيرُ حول سيارته، أو المركبةُ على الخريطة الحقيقيّة ── */}
            {selected && effectsTab && !effectsSoon ? (
              <View style={[styles.fxPreview, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="store-fx-preview">
                <FxSwatch effect={selected.map_effect} car={carTop} size={150} />
                <View style={[styles.seen, { backgroundColor: ui.c.sunken }]}>
                  <LineIcon name="check" size={14} color={ui.c.accentText} />
                  <Txt v="caption" color={ui.c.text} style={styles.strong}>
                    {tr('يراه راكبك بعد قبول الرحلة')}
                  </Txt>
                </View>
                <Txt v="label" color={ui.c.text} style={styles.strong} testID="store-preview-name">
                  {selected.name}
                </Txt>
                <Txt v="caption" color={ui.c.muted} style={styles.centerText}>
                  {selected.perk ?? KIND_LABEL[kindOf(selected)]}
                </Txt>
              </View>
            ) : null}
            {selected && !effectsTab ? (
              <View style={[styles.preview, { borderColor: ui.c.line, backgroundColor: ui.c.sunken }]}>
                <LiveMap buildStyle={buildOpenStyle} center={PREVIEW_CENTER[country ?? ''] ?? PREVIEW_CENTER.JO!} zoom={16} cars={[]} still />
                <View style={styles.cover} pointerEvents="none">
                  <SkinMarker skin={selected} />
                </View>
                <View style={[styles.seen, styles.seenTop, { backgroundColor: ui.c.glass }]} pointerEvents="none">
                  <LineIcon name="check" size={14} color={ui.c.accentText} />
                  <Txt v="caption" color={ui.c.text} style={styles.strong}>
                    {tr('هكذا يراك الراكب')}
                  </Txt>
                </View>
                <View style={[styles.info, { backgroundColor: ui.c.glass }]} pointerEvents="none">
                  <Txt v="label" color={ui.c.text} numberOfLines={1} style={styles.strong} testID="store-preview-name">
                    {selected.name}
                  </Txt>
                  <Txt v="caption" color={ui.c.muted} numberOfLines={2} testID="store-preview-sub">
                    {seenLine(selected)}
                  </Txt>
                </View>
                {/* المعاينةُ نفسُها تفتح ورقةَ المنتج — للمملوكة والمقفولة أيضاً */}
                <Press testID="store-preview" label={tr('تفاصيل {0}', { 0: selected.name })} onPress={() => setOpen(selected)} outerStyle={styles.coverPress} style={styles.grow}>
                  <View style={styles.grow} />
                </Press>
              </View>
            ) : null}

            {/* ── المرشِّحات: الندرةُ بأسمائها و«مملوكة» ── */}
            {(list.length > 0 || ownedList.length > 0) && !(effectsTab && effectsSoon) ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist" accessibilityLabel={tr('المركبات')}>
                {(['all', ...rarities, 'owned'] as Filter[]).map((key) => {
                  const on = key === 'owned' ? ownedOnly : filter === key;
                  const dot = key === 'excellent' || key === 'golden' || key === 'rare' ? TIER_COLOR[key] : key === 'all' || key === 'owned' ? null : on ? ui.c.onAccent : ui.c.muted;
                  return (
                    <Press
                      key={key}
                      testID={`store-chip-${key}`}
                      label={key === 'all' ? tr('الكل') : key === 'owned' ? tr('مملوكة') : KIND_LABEL[key]}
                      role="tab"
                      selected={on}
                      onPress={() => {
                        setPicked(null);
                        if (key === 'owned') setOwnedOnly((was) => !was);
                        else setFilter(key);
                      }}
                      style={[styles.chip, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
                    >
                      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
                      <Txt v="label" color={on ? ui.c.onAccent : ui.c.text} style={styles.strong}>
                        {key === 'all' ? tr('الكل') : key === 'owned' ? tr('مملوكة') : KIND_LABEL[key]}
                      </Txt>
                    </Press>
                  );
                })}
              </ScrollView>
            ) : null}

            {failed ? <Notice tone="danger" text={failed} testID="store-failed" /> : null}
            {done ? <Notice tone="success" text={done} testID="store-done" /> : null}
            {bought && bought.kind === 'effect' ? (
              <Button testID="store-equip-bought" label={tr('ركّبه الآن')} kind="soft" size="md" icon="star" busy={activating} disabled={activating} onPress={() => void equipEffect(bought)} />
            ) : bought ? (
              <Button testID="store-activate-bought" label={tr('فعّلها الآن')} kind="soft" size="md" icon="power" busy={activating} disabled={activating} onPress={() => void activateBought()} />
            ) : null}
            {activateError ? <Notice tone="danger" text={activateError} testID="store-activate-error" /> : null}

            {list.length === 0 && !failed && !(effectsTab && effectsSoon) ? (
              <View style={[styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="store-none">
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {tr('لا مركبات معروضةً الآن')}
                </Txt>
                <Txt v="label" color={ui.c.muted} style={styles.centerText}>
                  {tr('يُضاف إلى المتجر من وقتٍ لآخر — عُد لاحقاً.')}
                </Txt>
              </View>
            ) : null}

            {/* **وصفُ الندرة بنصّه** — يظهر حين يُختار مرشِّحُها */}
            {filter === 'excellent' || filter === 'golden' ? (
              <Txt v="label" color={ui.c.muted} testID="store-kind-note">
                {TIER_EFFECT[filter]}
              </Txt>
            ) : filter !== 'all' && filter !== 'owned' ? (
              <Txt v="label" color={ui.c.muted} testID="store-kind-note">
                {RARITY_NOTE[filter]}
              </Txt>
            ) : null}

            {switchError ? <Notice tone="danger" text={switchError} testID="store-switch-error" /> : null}

            {ownedOnly && shown.length === 0 && !(effectsTab && effectsSoon) ? (
              <View style={[styles.empty, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID="store-owned-none">
                <Txt v="label" color={ui.c.text} style={styles.strong}>
                  {filter !== 'all' ? tr('لا تملك من هذه الفئة') : effectsTab ? tr('لا تملك تأثيراً آخر بعد') : tr('لا تملك مركبةً أخرى بعد')}
                </Txt>
                <Txt v="label" color={ui.c.muted} style={styles.centerText}>
                  {effectsTab ? tr('ما تقتنيه من التأثيرات يظهر هنا، وتركّبه على سيارتك متى شئت.') : tr('ما تقتنيه من المركبات يظهر هنا، وتفعّلها من هنا متى شئت.')}
                </Txt>
                <Button
                  testID="store-browse"
                  label={tr('تصفّح المتجر')}
                  kind="soft"
                  size="md"
                  onPress={() => {
                    setOwnedOnly(false);
                    setFilter('all');
                  }}
                />
              </View>
            ) : null}

            {/* ── الشبكة ── */}
            {effectsTab && effectsSoon ? null : (
              <View style={styles.grid}>
                {ownedOnly && filter === 'all' ? (
                  <View style={styles.cell}>
                    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: originalOn ? ui.c.accent : ui.c.line, borderWidth: originalOn ? 2 : 1 }]} testID="store-original">
                      <View style={[styles.well, { backgroundColor: ui.c.sunken }]}>{effectsTab ? <FxSwatch effect="" car={carTop} size={72} /> : <LineIcon name="rides" size={34} color={ui.c.muted} />}</View>
                      <View style={styles.cardText}>
                        <Txt v="label" color={ui.c.text} numberOfLines={1} style={styles.strong}>
                          {effectsTab ? tr('بلا تأثير') : tr('سيارتك الأصليّة')}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                          {effectsTab ? tr('سيارتك كما هي') : tr('سيارةُ هويّتك')}
                        </Txt>
                      </View>
                      {originalOn ? (
                        <View style={[styles.tag, { backgroundColor: ui.c.successSoft }]} testID="store-original-on">
                          <Txt v="caption" color={ui.c.success} style={styles.strong}>
                            {effectsTab ? tr('مركَّب') : tr('مفعّلة')}
                          </Txt>
                        </View>
                      ) : (
                        <Press
                          testID="store-original-activate"
                          label={tr('تفعيل')}
                          disabled={switching}
                          onPress={() => void switchTo(effectsTab ? g.removeEffect : g.resetSkin)}
                          style={[styles.tag, { backgroundColor: ui.c.accent }]}
                        >
                          <Txt v="caption" color={ui.c.onAccent} style={styles.strong}>
                            {tr('تفعيل')}
                          </Txt>
                        </Press>
                      )}
                    </View>
                  </View>
                ) : null}
                {shown.map((skin) => {
                  const on = selected?.id === skin.id;
                  const locked = !skin.owned && skin.blocked_reason !== null;
                  const stock = stockLine(skin);
                  const tier = skin.collection_tier ?? null;
                  return (
                    <Press
                      key={skin.id}
                      testID={`store-skin-${skin.id}`}
                      label={skin.name}
                      selected={on}
                      onPress={() => setPicked(skin.id)}
                      outerStyle={styles.cell}
                      style={[
                        styles.card,
                        { backgroundColor: ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line, borderWidth: on ? 2 : 1, opacity: locked ? 0.72 : 1 },
                        tier ? { borderTopColor: TIER_COLOR[tier], borderTopWidth: 3 } : null,
                      ]}
                    >
                      {skin.kind === 'effect' ? (
                        <View style={[styles.well, { backgroundColor: ui.c.sunken }]}>
                          <FxSwatch effect={skin.map_effect} car={carTop} size={72} />
                        </View>
                      ) : (
                        <SkinArt skin={skin} height={72} />
                      )}
                      <View style={styles.cardText}>
                        <Txt v="label" color={ui.c.text} numberOfLines={1} style={styles.strong}>
                          {skin.name}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                          {KIND_LABEL[kindOf(skin)]}
                        </Txt>
                      </View>
                      {skin.perk ? (
                        // الفئةُ مكتوبةٌ فوقها — فتُحذف من أوّل السطر، وكان يُقطع بها («ممتازة — توهّجٌ بنفسج…»)
                        <Txt v="caption" color={ui.c.accentText} numberOfLines={3} style={styles.centerText}>
                          {skin.perk.split(' — ').slice(-1)[0]}
                        </Txt>
                      ) : null}
                      {skin.active ? (
                        <View style={[styles.tag, { backgroundColor: ui.c.successSoft }]}>
                          <Txt v="caption" color={ui.c.success} style={styles.strong}>
                            {skin.kind === 'effect' ? tr('مركَّب') : tr('مفعّلة')}
                          </Txt>
                        </View>
                      ) : skin.owned ? (
                        <View style={[styles.tag, { backgroundColor: ui.c.sunken }]}>
                          <Txt v="caption" color={ui.c.muted} style={styles.strong}>
                            {ownedOnly ? tr('مملوكة · فعّلها') : tr('مملوكة')}
                          </Txt>
                        </View>
                      ) : skin.price && skin.currency ? (
                        <>
                          <Price amount={skin.price} currency={skin.currency} />
                          {skin.blocked_reason && skin.blocked_reason !== 'not_for_sale' ? (
                            <View style={styles.why}>
                              <LineIcon name="lock" size={12} color={ui.c.warning} />
                              <Txt v="caption" color={ui.c.warning} numberOfLines={1}>
                                {BLOCKED_LABEL[skin.blocked_reason]}
                              </Txt>
                            </View>
                          ) : null}
                        </>
                      ) : skin.blocked_reason ? (
                        <View style={[styles.tag, styles.why, { backgroundColor: ui.c.warningSoft }]}>
                          <LineIcon name="lock" size={12} color={ui.c.warning} />
                          <Txt v="caption" color={ui.c.warning} numberOfLines={1} style={styles.strong}>
                            {BLOCKED_LABEL[skin.blocked_reason]}
                          </Txt>
                        </View>
                      ) : (
                        <Txt v="caption" color={ui.c.muted}>
                          {tr('قريباً للبيع')}
                        </Txt>
                      )}
                      {stock ? (
                        <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                          {stock}
                        </Txt>
                      ) : null}
                      {on ? (
                        <View style={[styles.check, { backgroundColor: ui.c.accent }]}>
                          <LineIcon name="check" size={12} color={ui.c.onAccent} />
                        </View>
                      ) : null}
                    </Press>
                  );
                })}
              </View>
            )}

            {paging ? (
              <View style={styles.paging} testID="store-paging">
                <ActivityIndicator color={ui.c.accent} />
              </View>
            ) : null}

            <Txt v="caption" color={ui.c.muted} testID="store-fine">
              {effectsTab
                ? tr('التأثيرُ زينةٌ حول سيارتك على خريطة راكبك بعد القبول — لا يغيّر أجرتك ولا أولويتَك في الطلبات.')
                : tr('المركبةُ زينةٌ على الخريطة — لا تغيّر أجرتك ولا فئةَ سيارتك ولا أولويتَك في الطلبات.')}
            </Txt>
          </ScrollView>

          {/* ── الشريطُ السفليّ: سعرُ المختارة وزرُّها، أو سببُ المنع بنصّه ── */}
          {selected && !(effectsTab && effectsSoon) ? (
            <View style={[styles.bar, { backgroundColor: ui.c.surface, borderTopColor: ui.c.line, paddingBottom: insets.bottom + space.lg }]} testID="store-bar">
              <View style={styles.grow}>
                {priced && selected.price && selected.currency ? (
                  <View testID="store-bar-price">
                    <Price amount={selected.price} currency={selected.currency} big />
                  </View>
                ) : (
                  <Txt v="label" color={ui.c.text} numberOfLines={1} style={styles.strong} testID="store-bar-name">
                    {selected.name}
                  </Txt>
                )}
                {/* **اسمُها مع سعرها** — سعرٌ بلا اسمٍ لا يقول لأيِّ مركبةٍ هو */}
                <Txt v="caption" color={ui.c.muted} numberOfLines={2} testID="store-bar-sub">
                  {priced ? `${selected.name} · ${barSub}` : barSub}
                </Txt>
              </View>
              {selected.kind === 'effect' && buyable(selected) ? (
                <Button testID="store-bar-buy" label={tr('شراء')} kind="primary" size="md" icon="card" disabled={busy} onPress={() => setConfirming(selected)} />
              ) : selected.kind === 'effect' && selected.owned ? (
                <Button
                  testID="store-bar-equip"
                  label={selected.active ? tr('انزعه') : tr('ركّبه')}
                  kind="soft"
                  size="md"
                  busy={activating}
                  disabled={activating}
                  onPress={() => void equipEffect(selected.active ? null : selected)}
                />
              ) : buyable(selected) ? (
                <Button testID="store-bar-buy" label={tr('شراء')} kind="primary" size="md" icon="card" disabled={busy} onPress={() => setOpen(selected)} />
              ) : selected.owned && !selected.active ? (
                <Button
                  testID="store-bar-activate"
                  label={tr('تفعيل')}
                  kind="primary"
                  size="md"
                  icon="power"
                  busy={switching}
                  disabled={switching}
                  onPress={() => void switchTo(() => g.activate(selected.id))}
                />
              ) : selected.owned ? (
                <Button testID="store-bar-garage" label={tr('مركباتي')} kind="soft" size="md" onPress={onGarage} />
              ) : selected.blocked_reason === 'insufficient_balance' ? (
                <Button testID="store-bar-topup" label={tr('شحن المحفظة')} kind="soft" size="md" icon="wallet" onPress={onWallet} />
              ) : null}
            </View>
          ) : null}
        </>
      )}

      {/* ── ورقتا المنتج والتأكيد: التأكيدُ فوق المنتج، و«تراجع» يعيد إليه ── */}
      <ProductSheet
        skin={open}
        open={open !== null && confirming === null}
        busy={busy}
        country={country}
        onBuy={open && buyable(open) ? () => setConfirming(open) : null}
        onClose={() => setOpen(null)}
      />
      <ConfirmSheet
        skin={store ? confirming : null}
        balance={store?.balance ?? '0'}
        currency={store?.currency ?? 'JOD'}
        busy={busy}
        error={buyError}
        onConfirm={() => void confirm()}
        onClose={() => {
          setConfirming(null);
          setBuyError(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  stack: { gap: space.lg },
  sections: { flexDirection: 'row', gap: 8 },
  section: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10 },
  soon: { borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 },
  soonNote: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, borderWidth: 1, padding: space.lg },
  empty: { alignItems: 'center', borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.md },
  centerText: { textAlign: 'center' },
  centerBox: { alignItems: 'center' },
  fxPreview: { alignItems: 'center', gap: space.md, borderRadius: radius.card, borderWidth: 1, padding: space.xl },
  preview: { height: 190, borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  sheetMap: { height: 150, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  cover: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  coverPress: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  seen: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  seenTop: { position: 'absolute', top: 10, left: 10 },
  info: { position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 99, borderWidth: 1, paddingHorizontal: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexBasis: '31%', flexGrow: 1, maxWidth: '32.5%' },
  card: { minHeight: 168, borderRadius: 18, padding: 8, gap: 4, alignItems: 'center', justifyContent: 'space-between' },
  well: { alignSelf: 'stretch', height: 72, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cardText: { alignItems: 'center', alignSelf: 'stretch' },
  tag: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  why: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  check: { position: 'absolute', top: 6, left: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  paging: { alignItems: 'center', padding: space.lg },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderTopWidth: 1, paddingHorizontal: space.page, paddingVertical: space.lg },
  rarity: { alignSelf: 'flex-start', borderRadius: 99, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4 },
  note: { borderRadius: 14, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.lg },
  lines: { gap: 7 },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.lg },
  strong: { fontFamily: fonts.bold },
});
