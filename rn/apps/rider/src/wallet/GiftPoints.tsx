// **«نقاط الهدايا» ومتجرُها** (`/gift-points`) بمنطق `t2/GiftPointsT2.tsx` ونصوصِها حرفاً — **نسخةُ الراكب**: أصلُها في التطبيق الحاليّ
// يطابق أصلَ الكابتن إلا في الدور (`rider`) وأسطرِ «كيف تُكسب» والدعوة، فأُخذت شاشةُ الكابتن المبنيّةُ هنا وبُدّلت تلك المواضعُ وحدَها.
//
// **بطاقةُ الرصيد ظاهرةٌ دائماً** (الرصيد، وكم ينقص لأقرب هديّة، وما هو قيدَ الانتظار، ورابطُ «سجلّ النقاط»)، ثمّ ثلاثةُ ألسنة:
// **«المتجر»** (رقاقاتُ الأقسام، وشريطُ البطاقات، وشبكةُ المنتجات بحالةٍ **واحدة** لكلٍّ)، و**«هداياي»**، و**«نقاطي»** (كيف تُكسب،
// والدعوة، والسجلّ). وصفحةُ منتجٍ بمعرض صورٍ وتكبيرٍ ووصفٍ وزرِّ الاستبدال أو حالِه، ثمّ ورقةُ تأكيد.
// **لا حسابَ هنا** — كلُّ رقمٍ وحالٍ من الخادم، ولا تتغيّر أسعارُ النقاط ولا قواعدُ الكسب.

import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, type LayoutChangeEvent, Modal, PanResponder, ScrollView, Share, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { fonts, radius, setGiftGoal, space, useGiftGoal } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Press, Skeleton, StateView, Txt, useUi } from '@taxo/ui';

import { API_PREFIX, API_URL } from '@/api/client';
import { chargeGiftCard, getGiftCardCode, getGiftStanding, getGiftStore, listGiftHistory, listMyGifts, redeemGift } from '@/api/endpoints';
import type { GiftCardCode, GiftHistoryRow, GiftItem, GiftOrderRow, GiftRole, GiftStanding, GiftStore } from '@/api/types';
import { POINTS, countOf } from '@/lib/arabic-count';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from '@/lib/utils';

import { useAppState } from '../state';

const ROLE: GiftRole = 'rider';

type Tab = 'store' | 'mine' | 'points';

const STATUS: Record<GiftOrderRow['status'], string> = {
  preparing: 'قيد التجهيز',
  ready: 'جاهزة للاستلام',
  collected: 'استُلمت',
  delivered: 'وصلت',
  cancelled: 'أُلغيت',
};

const KIND: Record<string, string> = {
  ride: 'رحلةٌ مكتملة',
  welcome: 'نقاطُ فتح الحساب',
  referral: 'دعوةُ صديق',
  package: 'باقة',
  redeem: 'استبدالُ هديّة',
  refund: 'استرجاعُ نقاط هديّةٍ أُلغيت',
  merge_loyalty: 'نقاطُ الولاء المدموجة',
  expire: 'انتهاءُ نقاطٍ بلا رحلات',
};

const when = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' });
/** **رقمٌ بفواصل الآلاف** — ‎15,000 لا ‎15000 (أرقامٌ لاتينيّة) */
const num = (value: number) => digits(value.toLocaleString('en-US'));
/** رابطُ صورة المنتج — الخادمُ يعيده كاملاً، والنسبيُّ (`/api/v1/…`) يُبنى على أصل الخادم */
const imageSrc = (url: string) => (/^https?:\/\//.test(url) ? url : `${API_URL.slice(0, API_URL.length - API_PREFIX.length)}${url}`);
/** **بطاقةٌ لا منتجٌ عينيّ** — بطاقةُ TAXO (رصيدٌ للرحلات) وبطاقةُ اشتراك الكابتن: تُرسم بشكل بطاقةٍ لا بصورةٍ «قريباً» */
const isCard = (item: GiftItem) => item.kind === 'taxo_card' || item.kind === 'sub_card';
/** **«بقي N» حين تقلّ الكميّة** — حافزٌ لا رقمٌ جافّ */
const FEW = 5;

type GlyphKind = 'smartphone' | 'headphones' | 'directions_car' | 'credit_card' | 'redeem';

/** **أيقونةُ القسم** — من اسمه كما يكتبه المالك، و«هديّة» لما لا يُعرف (المفردُ والجمعُ كلاهما) */
function categoryIcon(name: string): GlyphKind {
  if (/هاتف|هوات|جوّال|جوال|موبايل/.test(name)) return 'smartphone';
  if (/سماع|إكسسوار|اكسسوار/.test(name)) return 'headphones';
  if (/سيار|أدوات/.test(name)) return 'directions_car';
  if (/بطاق/.test(name)) return 'credit_card';
  return 'redeem';
}

/** **رسمُ القسم** على شبكة ٢٤ وخطِّ ١٫٨ — كما رُسم في الحاليّ */
function CategoryGlyph({ kind, size, color }: { kind: GlyphKind; size: number; color: string }) {
  const stroke = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {kind === 'smartphone' ? (
        <>
          <Rect x={6.5} y={2.5} width={11} height={19} rx={3} {...stroke} />
          <Path d="M10.5 18.5h3" {...stroke} />
        </>
      ) : kind === 'headphones' ? (
        <>
          <Path d="M4 17v-4a8 8 0 0 1 16 0v4" {...stroke} />
          <Rect x={3.5} y={13.5} width={4.5} height={7} rx={2} {...stroke} />
          <Rect x={16} y={13.5} width={4.5} height={7} rx={2} {...stroke} />
        </>
      ) : kind === 'directions_car' ? (
        <>
          <Path d="M4 12.5l1.8-5A2 2 0 0 1 7.7 6h8.6a2 2 0 0 1 1.9 1.5l1.8 5v5.5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 12.5h16" {...stroke} />
          <Circle cx={7.5} cy={15} r={1} fill={color} />
          <Circle cx={16.5} cy={15} r={1} fill={color} />
        </>
      ) : kind === 'credit_card' ? (
        <>
          <Rect x={2.5} y={5} width={19} height={14} rx={2} {...stroke} />
          <Path d="M2.5 10h19M6 15h4.5" {...stroke} />
        </>
      ) : (
        <>
          <Path d="M5 12h14v8.5H5z" {...stroke} />
          <Rect x={3} y={8} width={18} height={4} rx={1.5} {...stroke} />
          <Path d="M12 8v12.5M12 8C10.5 4.5 7 4.5 7 6.5S10 8 12 8zM12 8c1.5-3.5 5-3.5 5-1.5S14 8 12 8z" {...stroke} />
        </>
      )}
    </Svg>
  );
}

function itemName(item: GiftItem, store: GiftStore): string {
  return item.kind === 'taxo_card' && item.card_amount ? `${tr('بطاقة TAXO')} ${formatAmount(item.card_amount, store.currency)} ${currencyLabel(store.currency)}` : item.name;
}

/** **نصُّ الحالة** — ذاتُ الكميّة المحدّدة «نفدت» حين تنفد فعلاً وحدَها (قرارُ المالك ٢٠/١٢)، والتي بلا كميّةٍ «نفدت لهذا الشهر» */
function stateText(item: GiftItem): string {
  if (item.state === 'soon') return tr('قريباً');
  if (item.state === 'sold_out') return item.limited ? tr('نفدت') : tr('نفدت لهذا الشهر');
  return tr('غير متاحة لك');
}

function Bar({ ratio, small }: { ratio: number; small?: boolean }) {
  const ui = useUi();
  return (
    <View style={[styles.bar, small ? styles.barSmall : null, { backgroundColor: ui.c.sunken }]}>
      <View style={[styles.barFill, { backgroundColor: ui.c.accent, width: `${Math.max(0, Math.min(ratio, 1)) * 100}%` }]} />
    </View>
  );
}

function Hint({ children, testID }: { children: string; testID?: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.muted} testID={testID}>
      {children}
    </Txt>
  );
}

function Label({ children }: { children: string }) {
  const ui = useUi();
  return (
    <Txt v="label" color={ui.c.text} style={styles.strong}>
      {children}
    </Txt>
  );
}

function Box({ children, testID, alert }: { children: React.ReactNode; testID?: string; alert?: boolean }) {
  const ui = useUi();
  return (
    <View style={[styles.box, { backgroundColor: alert ? ui.c.warningSoft : ui.c.surface, borderColor: ui.c.line }]} testID={testID} accessibilityRole={alert ? 'alert' : undefined}>
      {children}
    </View>
  );
}

function PointsLine({ points, color }: { points: number; color: string }) {
  return (
    <View style={styles.points}>
      <Txt v="label" color={color} style={styles.strong}>
        {num(points)}
      </Txt>
      <Txt v="caption" color={color}>
        {tr('نقطة')}
      </Txt>
    </View>
  );
}

/** **بطاقةُ الرصيد** — فوق الألسنة دائماً: الرقم، وأقربُ هديّةٍ وكم ينقص لها، وما هو قيدَ الانتظار، ورابطُ السجلّ */
function Balance({ standing, available, onHistory }: { standing: GiftStanding; available: number; onHistory: () => void }) {
  const ui = useUi();
  const goal = standing.next_gift && standing.next_gift_points ? standing.next_gift_points : null;
  const short = goal !== null ? Math.max(goal - available, 0) : 0;
  const ratio = goal ? Math.min(available / goal, 1) : 0;
  return (
    <View style={[styles.hero, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]} accessibilityLabel={tr('رصيدُ نقاطك')} testID="gifts-balance">
      <View style={styles.between}>
        <View>
          <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
            {tr('رصيدُ نقاطك')}
          </Txt>
          <Txt v="title" color={ui.c.onInk} style={styles.big} testID="gifts-balance-value">
            {num(available)}
          </Txt>
        </View>
        <Press testID="gifts-history-link" label={tr('سجلّ النقاط')} onPress={onHistory} style={styles.heroLink}>
          <Txt v="label" color={ui.c.accent} style={styles.strong}>
            {tr('سجلّ النقاط')}
          </Txt>
          <LineIcon name="forward" size={16} color={ui.c.accent} />
        </Press>
      </View>
      {goal !== null && standing.next_gift ? (
        <View style={styles.gap6}>
          <Txt v="label" color={ui.c.onInk} testID="gifts-goal">
            {short > 0 ? tr('ينقصك {0} لتصل إلى «{1}»', { 0: countOf(short, POINTS), 1: standing.next_gift }) : tr('رصيدُك يكفي «{0}»', { 0: standing.next_gift })}
          </Txt>
          <View style={[styles.bar, { backgroundColor: ui.c.inkDeep }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}>
            <View style={[styles.barFill, { backgroundColor: ui.c.accent, width: `${ratio * 100}%` }]} />
          </View>
        </View>
      ) : null}
      {standing.pending > 0 ? (
        <View style={styles.rowTop}>
          <LineIcon name="history" size={16} color={ui.c.onInk} />
          <Txt v="caption" color={ui.c.onInk} style={styles.grow} testID="gifts-pending">
            {tr('قيدَ الانتظار {0} — تصبح جاهزةً بعد {1} أيّام من رحلتها', { 0: countOf(standing.pending, POINTS), 1: digits(String(standing.hold_days)) })}
          </Txt>
        </View>
      ) : null}
      {standing.frozen ? (
        <Txt v="label" color={ui.c.warning} style={styles.strong} testID="gifts-frozen">
          {tr('نقاطُك موقوفةٌ مؤقّتاً — تواصل مع الدعم')}
        </Txt>
      ) : null}
    </View>
  );
}

/** **صورةُ المنتج الافتراضيّة** — أيقونةُ قسمه وعلامةُ TAXO و«الصورةُ قريباً» */
function DefaultImage({ icon }: { icon: GlyphKind }) {
  const ui = useUi();
  return (
    <View style={[styles.fill, styles.centerBox, { backgroundColor: ui.c.sunken }]}>
      <CategoryGlyph kind={icon} size={34} color={ui.c.muted} />
      <Txt v="caption" color={ui.c.muted}>
        {tr('الصورةُ قريباً')}
      </Txt>
      <Txt v="caption" color={ui.c.accentText} style={styles.brand}>
        TAXO
      </Txt>
    </View>
  );
}

/** **الصورةُ الكبيرةُ على بطاقة المنتج** — الأولى من صوره، أو الافتراضيّة؛ وعدّادُ الصور إن كانت أكثر من واحدة */
function Thumb({ item, icon }: { item: GiftItem; icon: GlyphKind }) {
  const ui = useUi();
  const [broken, setBroken] = useState(false);
  const main = item.images[0];
  return (
    <View style={[styles.thumb, { backgroundColor: ui.c.sunken }]}>
      {main && !broken ? <Image source={{ uri: imageSrc(main) }} resizeMode="cover" onError={() => setBroken(true)} style={styles.fill} /> : <DefaultImage icon={icon} />}
      {item.images.length > 1 && !broken ? (
        <View style={[styles.count, { backgroundColor: ui.c.glass }]}>
          <Txt v="caption" color={ui.c.text}>
            {digits(`1/${Math.min(item.images.length, 6)}`)}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

/** **حالةٌ واحدةٌ في كلِّ بطاقة** — «استبدل»، أو «ينقصك …» بشريط، أو «قريباً»/«نفدت»/«غير متاحة» */
function ItemState({ item, available, onPick }: { item: GiftItem; available: number; onPick: (item: GiftItem) => void }) {
  const ui = useUi();
  if (item.state === 'available' && item.points !== null) {
    const short = Math.max(item.points - available, 0);
    if (short === 0) return <Button testID={`gifts-redeem-${item.id}`} label={tr('استبدل')} kind="primary" size="sm" onPress={() => onPick(item)} style={styles.stretch} />;
    return (
      <View style={styles.gap4}>
        <Txt v="caption" color={ui.c.muted}>
          {tr('ينقصك {0}', { 0: num(short) })}
        </Txt>
        <Bar ratio={available / item.points} small />
      </View>
    );
  }
  return (
    <View style={[styles.off, { backgroundColor: ui.c.sunken }]}>
      <Txt v="caption" color={ui.c.muted} style={styles.strong}>
        {stateText(item)}
      </Txt>
    </View>
  );
}

/** **«هديتي القادمة»** — تُختار هدفاً لطريق الهدية في الرئيسيّة، وتُلغى بضغطةٍ ثانية. الاختيارُ على هاتفه وحدَه */
function GoalToggle({ item }: { item: GiftItem }) {
  const ui = useUi();
  const userId = useAppState().user?.id;
  const goal = useGiftGoal(userId);
  if (!userId || item.state !== 'available' || item.points === null) return null;
  const on = goal === item.id;
  return (
    <Press
      testID={`gifts-goal-${item.id}`}
      label={on ? ui.pick('هديتك القادمة', 'Votre prochain cadeau') : ui.pick('اجعلها هديتي القادمة', 'En faire mon prochain cadeau')}
      selected={on}
      onPress={() => setGiftGoal(userId, on ? null : item.id)}
      style={[styles.goal, { backgroundColor: on ? ui.c.accent : 'transparent', borderColor: on ? ui.c.accent : ui.c.line }]}
    >
      <LineIcon name={on ? 'check' : 'pin'} size={14} color={on ? ui.c.onAccent : ui.c.text} />
      <Txt v="caption" color={on ? ui.c.onAccent : ui.c.text} numberOfLines={1} style={styles.strong}>
        {on ? ui.pick('هديتك القادمة', 'Mon prochain') : ui.pick('اخترها هدفاً', 'Choisir')}
      </Txt>
    </Press>
  );
}

function FewLeft({ item }: { item: GiftItem }) {
  const ui = useUi();
  if (!item.limited || item.state !== 'available' || item.left <= 0 || item.left > FEW) return null;
  return (
    <Txt v="caption" color={ui.c.danger} style={styles.strong}>
      {item.left === 1 ? tr('آخرُ قطعة!') : tr('بقي {0} فقط', { 0: num(item.left) })}
    </Txt>
  );
}

function ProductCard({ item, store, icon, wide, onPick, onView }: { item: GiftItem; store: GiftStore; icon: GlyphKind; wide: boolean; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  const ui = useUi();
  return (
    <View style={[styles.card, wide ? styles.cardWide : styles.cardHalf, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`gifts-item-${item.id}`}>
      <Press testID={`gifts-open-${item.id}`} label={itemName(item, store)} onPress={() => onView(item)} style={styles.gap6}>
        <Thumb item={item} icon={icon} />
        <Txt v="label" color={ui.c.text} numberOfLines={2} style={styles.strong}>
          {itemName(item, store)}
        </Txt>
        {item.points !== null ? <PointsLine points={item.points} color={ui.c.accentText} /> : null}
        <FewLeft item={item} />
      </Press>
      <ItemState item={item} available={store.available} onPick={onPick} />
      <GoalToggle item={item} />
    </View>
  );
}

/** **وجهُ البطاقة**: العلامةُ ونوعُها وقيمتُها — في شريط البطاقات وفي معرض صفحة المنتج */
function CardFace({ item, store }: { item: GiftItem; store: GiftStore }) {
  const ui = useUi();
  return (
    <View style={[styles.face, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]}>
      <View style={styles.between}>
        <Txt v="label" color={ui.c.accent} style={styles.brand}>
          TAXO
        </Txt>
        <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
          {item.kind === 'sub_card' ? tr('اشتراك الكابتن') : tr('رصيدٌ للرحلات')}
        </Txt>
      </View>
      <Txt v="title" color={ui.c.onInk} numberOfLines={2}>
        {item.kind === 'taxo_card' && item.card_amount ? `${formatAmount(item.card_amount, store.currency)} ${currencyLabel(store.currency)}` : item.name}
      </Txt>
    </View>
  );
}

function CardTile({ item, store, onPick, onView }: { item: GiftItem; store: GiftStore; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  const ui = useUi();
  return (
    <View style={[styles.card, styles.tile, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`gifts-item-${item.id}`}>
      <Press testID={`gifts-open-${item.id}`} label={itemName(item, store)} onPress={() => onView(item)} style={styles.gap6}>
        <CardFace item={item} store={store} />
        {item.points !== null ? <PointsLine points={item.points} color={ui.c.accentText} /> : null}
        <FewLeft item={item} />
      </Press>
      <ItemState item={item} available={store.available} onPick={onPick} />
      <GoalToggle item={item} />
    </View>
  );
}

function SoonBox({ icon, text, testID }: { icon: GlyphKind; text: string; testID?: string }) {
  const ui = useUi();
  return (
    <View style={[styles.box, styles.centerBox, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={testID}>
      <CategoryGlyph kind={icon} size={30} color={ui.c.muted} />
      <Txt v="label" color={ui.c.muted}>
        {text}
      </Txt>
    </View>
  );
}

function StoreTab({ store, onPick, onView }: { store: GiftStore; onPick: (item: GiftItem) => void; onView: (item: GiftItem) => void }) {
  const ui = useUi();
  const [only, setOnly] = useState<string | null>(null);
  const categories = store.categories;
  const shown = only ? categories.filter((category) => category.id === only) : categories;
  if (categories.length === 0) return <SoonBox icon="redeem" text={tr('لا هدايا في متجر بلدك بعد')} testID="gifts-store-none" />;
  return (
    <>
      {categories.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityLabel={tr('أقسام المتجر')}>
          {[{ id: null as string | null, name: tr('الكل') }, ...categories.map((category) => ({ id: category.id as string | null, name: category.name }))].map((chip) => {
            const on = only === chip.id;
            return (
              <Press
                key={chip.id ?? 'all'}
                testID={`gifts-chip-${chip.id ?? 'all'}`}
                label={chip.name}
                selected={on}
                onPress={() => setOnly(chip.id)}
                style={[styles.chip, { backgroundColor: on ? ui.c.accent : ui.c.surface, borderColor: on ? ui.c.accent : ui.c.line }]}
              >
                <Txt v="label" color={on ? ui.c.onAccent : ui.c.text} style={styles.strong}>
                  {chip.name}
                </Txt>
              </Press>
            );
          })}
        </ScrollView>
      ) : null}
      {shown.map((category) => {
        const icon = categoryIcon(category.name);
        const cards = category.products.filter(isCard);
        const items = category.products.filter((item) => !isCard(item));
        return (
          <View key={category.id} style={styles.gap10} accessibilityLabel={category.name} testID={`gifts-section-${category.id}`}>
            <Txt v="heading" color={ui.c.text}>
              {category.name}
            </Txt>
            {category.products.length === 0 ? <SoonBox icon={icon} text={tr('هدايا هذا القسم قريباً')} /> : null}
            {cards.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {cards.map((item) => (
                  <CardTile key={item.id} item={item} store={store} onPick={onPick} onView={onView} />
                ))}
              </ScrollView>
            ) : null}
            {items.length ? (
              <View style={styles.grid}>
                {items.map((item) => (
                  <ProductCard key={item.id} item={item} store={store} icon={icon} wide={items.length === 1} onPick={onPick} onView={onView} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

/** **عارضُ التقريب** — بإصبعين يُقرَّب حتى ٤ أضعاف، وبإصبعٍ يُسحب المقرَّب، ونقرتان تقرّبان وتعيدان. يُغلق بزرّه وبزرّ الرجوع. */
function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const now = useRef(view);
  now.current = view;
  const start = useRef<{ count: number; dist: number; scale: number; x: number; y: number; dx: number; dy: number } | null>(null);
  const lastTap = useRef(0);
  const responder = useMemo(() => {
    const spread = (touches: readonly { pageX: number; pageY: number }[]) => {
      const [a, b] = touches;
      return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        const touches = event.nativeEvent.touches;
        start.current = { count: touches.length, dist: spread(touches), scale: now.current.scale, x: now.current.x, y: now.current.y, dx: 0, dy: 0 };
        if (touches.length === 1) {
          const at = Date.now();
          if (at - lastTap.current < 320) setView((v) => (v.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: 2.5, x: 0, y: 0 }));
          lastTap.current = at;
        }
      },
      onPanResponderMove: (event, gesture) => {
        const touches = event.nativeEvent.touches;
        let from = start.current;
        // تغيّر عددُ الأصابع ⇐ تبدأ الحركةُ من حيث هي الآن، فلا تقفز الصورة
        if (!from || from.count !== touches.length) {
          from = { count: touches.length, dist: spread(touches), scale: now.current.scale, x: now.current.x, y: now.current.y, dx: gesture.dx, dy: gesture.dy };
          start.current = from;
          return;
        }
        if (touches.length >= 2 && from.dist > 0) {
          const scale = Math.min(4, Math.max(1, (from.scale * spread(touches)) / from.dist));
          setView((v) => ({ ...v, scale, ...(scale === 1 ? { x: 0, y: 0 } : {}) }));
        } else if (now.current.scale > 1) {
          const base = from;
          setView((v) => ({ ...v, x: base.x + (gesture.dx - base.dx), y: base.y + (gesture.dy - base.dy) }));
        }
      },
      onPanResponderRelease: () => {
        start.current = null;
      },
      onPanResponderTerminate: () => {
        start.current = null;
      },
    });
  }, []);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.zoom} accessibilityLabel={tr('الصورة مكبّرة')} testID="gifts-zoom" {...responder.panHandlers}>
        <Image source={{ uri: src }} resizeMode="contain" style={[styles.fill, { transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.scale }] }]} />
      </View>
      <View style={styles.zoomClose}>
        <IconButton testID="gifts-zoom-close" icon="close" label={tr('إغلاق')} onPress={onClose} onHeader />
      </View>
    </Modal>
  );
}

/** **صفحةُ المنتج** — معرضٌ بسحبٍ بين الصور (حتى ستّ) ومصغّراتٍ تحته ولمسةٍ تكبّر؛ ثمّ القسمُ والاسمُ والنقاطُ وما تعنيه لرصيدك،
 * والوصف، وزرُّ الاستبدال أو حالُه. */
function ProductView({ item, store, onPick }: { item: GiftItem; store: GiftStore; onPick: (item: GiftItem) => void }) {
  const ui = useUi();
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const slides = useRef<ComponentRef<typeof ScrollView>>(null);
  const images = item.images.slice(0, 6);
  const category = store.categories.find((c) => c.products.some((p) => p.id === item.id));
  const icon = categoryIcon(category?.name ?? '');
  const goTo = (i: number) => {
    slides.current?.scrollTo({ x: i * width, animated: true });
    setIndex(i);
  };
  const enough = item.points !== null && item.points <= store.available;
  return (
    <>
      {/* المعرضُ من اليسار إلى اليمين دائماً — فرقمُ الصورة يُحسب من موضع السحب بلا التباس */}
      <View style={[styles.gallery, { backgroundColor: ui.c.sunken }]} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} testID="gifts-gallery">
        {images.length ? (
          <>
            <ScrollView
              ref={slides}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={64}
              onScroll={(event) => setIndex(Math.round(Math.abs(event.nativeEvent.contentOffset.x) / Math.max(width, 1)))}
              style={styles.ltr}
            >
              {images.map((url, i) => (
                <Press key={`${url}-${i}`} testID={`gifts-slide-${i}`} label={tr('كبّر الصورة {0}', { 0: digits(String(i + 1)) })} onPress={() => setZoomed(imageSrc(url))} style={{ width, height: '100%' }}>
                  <Image source={{ uri: imageSrc(url) }} resizeMode="contain" style={styles.fill} />
                </Press>
              ))}
            </ScrollView>
            {images.length > 1 ? (
              <>
                <View style={[styles.count, { backgroundColor: ui.c.glass }]}>
                  <Txt v="caption" color={ui.c.text} testID="gifts-gallery-count">
                    {digits(`${index + 1} / ${images.length}`)}
                  </Txt>
                </View>
                <View style={styles.dots} pointerEvents="none">
                  {images.map((url, i) => (
                    <View key={`${url}-${i}`} style={[styles.dot, { backgroundColor: i === index ? ui.c.accent : ui.c.line }]} />
                  ))}
                </View>
              </>
            ) : null}
          </>
        ) : isCard(item) ? (
          <View style={[styles.fill, styles.heroCard]}>
            <CardFace item={item} store={store} />
          </View>
        ) : (
          <DefaultImage icon={icon} />
        )}
      </View>
      {images.length > 1 ? (
        <View style={[styles.thumbs, styles.ltr]}>
          {images.map((url, i) => (
            <Press
              key={`${url}-${i}`}
              testID={`gifts-mini-${i}`}
              label={tr('الصورة {0}', { 0: digits(String(i + 1)) })}
              selected={i === index}
              onPress={() => goTo(i)}
              style={[styles.mini, { borderColor: i === index ? ui.c.accent : ui.c.line, backgroundColor: ui.c.sunken }]}
            >
              <Image source={{ uri: imageSrc(url) }} resizeMode="cover" style={styles.fill} />
            </Press>
          ))}
        </View>
      ) : null}
      <View style={styles.gap4}>
        {category ? (
          <Txt v="caption" color={ui.c.muted}>
            {category.name}
          </Txt>
        ) : null}
        <Txt v="title" color={ui.c.text} testID="gifts-product-name">
          {itemName(item, store)}
        </Txt>
        {item.points !== null ? <PointsLine points={item.points} color={ui.c.accentText} /> : null}
      </View>
      {item.state === 'available' && item.points !== null ? (
        <Box testID="gifts-product-balance">
          <View style={styles.between}>
            <Hint>{tr('رصيدك')}</Hint>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {num(store.available)}
            </Txt>
          </View>
          <Bar ratio={store.available / Math.max(item.points, 1)} small />
          <Txt v="label" color={enough ? ui.c.success : ui.c.muted}>
            {enough ? tr('يكفي رصيدُك — يبقى لك {0} بعد الاستبدال', { 0: countOf(store.available - item.points, POINTS) }) : tr('ينقصك {0}', { 0: num(item.points - store.available) })}
          </Txt>
        </Box>
      ) : null}
      {item.description ? (
        <View style={styles.gap4}>
          <Label>{tr('الوصف')}</Label>
          <Txt v="label" color={ui.c.text}>
            {item.description}
          </Txt>
        </View>
      ) : null}
      {/* **السببُ لشرط التقييم وحدَه** — «نفدت لهذا الشهر» يقولها زرُّ الحالة، فلا تتكرّر */}
      {item.reason && item.state === 'not_eligible' ? <Hint>{item.reason}</Hint> : null}
      <Box>
        {item.state === 'available' && item.limited && item.left > 0 ? (
          <View style={styles.between}>
            <Txt v="label" color={ui.c.text}>
              {tr('المتبقّي هذا الشهر')}
            </Txt>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {num(item.left)}
            </Txt>
          </View>
        ) : null}
        {/* **لكلِّ نوعٍ نصُّه** — بطاقةُ الاشتراك لا تُستلم من مكتب */}
        <Hint testID="gifts-product-fact">
          {item.kind === 'taxo_card'
            ? tr('رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».')
            : item.kind === 'sub_card'
              ? tr('يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.')
              : tr('تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.')}
        </Hint>
      </Box>
      <GoalToggle item={item} />
      {item.state === 'available' && enough && item.points !== null ? (
        <Button testID="gifts-product-redeem" label={tr('استبدل بـ{0}', { 0: countOf(item.points, POINTS, true) })} kind="primary" size="lg" onPress={() => onPick(item)} />
      ) : (
        <View style={[styles.off, styles.offBig, { backgroundColor: ui.c.sunken }]} testID="gifts-product-state">
          <Txt v="label" color={ui.c.muted} style={styles.strong}>
            {item.state === 'available' && item.points !== null ? tr('ينقصك {0}', { 0: num(item.points - store.available) }) : stateText(item)}
          </Txt>
        </View>
      )}
      {zoomed ? <Zoom src={zoomed} onClose={() => setZoomed(null)} /> : null}
    </>
  );
}

function Confirm({ item, store, onCancel, onDone }: { item: GiftItem; store: GiftStore; onCancel: () => void; onDone: () => void }) {
  const ui = useUi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await redeemGift(ROLE, item.id);
      onDone();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const after = Math.max(store.available - (item.points ?? 0), 0);
  return (
    <Box testID="gifts-confirm">
      <Label>{tr('تأكيد الاستبدال')}</Label>
      <Txt v="title" color={ui.c.text} testID="gifts-confirm-name">
        {itemName(item, store)}
      </Txt>
      <Hint testID="gifts-confirm-points">{tr('تُخصم {0}، ويبقى لك {1}', { 0: countOf(item.points ?? 0, POINTS), 1: countOf(after, POINTS) })}</Hint>
      {item.kind === 'taxo_card' ? <Hint>{tr('رصيدُ البطاقة للرحلات فقط، ولا يُسحب نقداً. تجد رمزَها في «هداياي».')}</Hint> : null}
      {item.kind === 'item' ? <Hint>{tr('تستلمها من مكتب TAXO أو وكيلها — نُجهّزها ونخبرك حين تصبح جاهزةً للاستلام.')}</Hint> : null}
      {item.kind === 'sub_card' ? <Hint>{tr('يُضاف الاشتراكُ فوراً بعد اشتراكك الحاليّ، بلا دفع.')}</Hint> : null}
      {error ? (
        <Txt v="label" color={ui.c.danger} style={styles.strong} accessibilityRole="alert" testID="gifts-confirm-error">
          {error}
        </Txt>
      ) : null}
      <Button testID="gifts-confirm-go" label={tr('تأكيد')} kind="primary" size="lg" busy={busy} disabled={busy} onPress={() => void go()} />
      <Button testID="gifts-confirm-back" label={tr('رجوع')} kind="ghost" size="md" onPress={onCancel} />
    </Box>
  );
}

function GiftRow({ order, onChanged }: { order: GiftOrderRow; onChanged: () => void }) {
  const ui = useUi();
  const [code, setCode] = useState<GiftCardCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const reveal = async (): Promise<GiftCardCode | null> => {
    if (code) return code;
    try {
      const found = await getGiftCardCode(order.id);
      setCode(found);
      return found;
    } catch (cause) {
      setNote((cause as Error).message);
      return null;
    }
  };
  const charge = async () => {
    setBusy(true);
    setNote(null);
    try {
      const done = await chargeGiftCard(order.id);
      setNote(tr('شُحنت محفظتك بـ{0} {1}', { 0: formatAmount(done.amount, done.currency), 1: currencyLabel(done.currency) }));
      setCode(null);
      onChanged();
    } catch (cause) {
      setNote((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    const found = await reveal();
    if (!found) return;
    const text = tr('هديةٌ لك من TAXO: بطاقةٌ بـ{0} {1} — رمزُها {2}. اشحنها من المحفظة ← بطاقة TAXO.', {
      0: formatAmount(found.amount, found.currency),
      1: currencyLabel(found.currency),
      2: found.code,
    });
    try {
      await Share.share({ message: text });
    } catch {
      // أغلق المستخدمُ نافذةَ المشاركة
    }
  };
  const cancelled = order.status === 'cancelled';
  return (
    <Box testID={`gifts-order-${order.id}`}>
      <View style={styles.between}>
        <Txt v="label" color={ui.c.text} style={[styles.strong, styles.grow]}>
          {order.product_name}
        </Txt>
        <View style={[styles.off, { backgroundColor: cancelled ? ui.c.sunken : ui.c.successSoft }]}>
          <Txt v="caption" color={cancelled ? ui.c.muted : ui.c.success} style={styles.strong}>
            {tr(STATUS[order.status])}
          </Txt>
        </View>
      </View>
      <Hint>{`${countOf(order.points, POINTS)} · ${when(order.created_at)}`}</Hint>
      {order.product_kind === 'taxo_card' && order.card_usable ? (
        <>
          {code ? (
            <View style={[styles.code, { backgroundColor: ui.c.sunken, borderColor: ui.c.line }]}>
              <Txt v="title" color={ui.c.text} selectable testID={`gifts-code-${order.id}`}>
                {`‪${code.code}‬`}
              </Txt>
            </View>
          ) : (
            <Button testID={`gifts-reveal-${order.id}`} label={tr('أظهر الرمز')} kind="ghost" size="md" onPress={() => void reveal()} />
          )}
          <Button testID={`gifts-charge-${order.id}`} label={tr('اشحن محفظتي الآن')} kind="primary" size="lg" busy={busy} disabled={busy} onPress={() => void charge()} />
          <Button testID={`gifts-share-${order.id}`} label={tr('أرسلها هديةً لصديق')} kind="soft" size="md" onPress={() => void share()} />
        </>
      ) : null}
      {order.product_kind === 'taxo_card' && !order.card_usable && !cancelled ? <Hint>{tr('استُعملت هذه البطاقة')}</Hint> : null}
      {note ? <Hint testID={`gifts-note-${order.id}`}>{note}</Hint> : null}
    </Box>
  );
}

function PointsTab({ standing, history, onStore, onReferrals, onLog }: { standing: GiftStanding; history: GiftHistoryRow[] | null; onStore: () => void; onReferrals: () => void; onLog: (event: LayoutChangeEvent) => void }) {
  const ui = useUi();
  return (
    <>
      {standing.expires_at && standing.expiring_points > 0 ? (
        <Box alert testID="gifts-expiring">
          <Label>{tr('تنبيه')}</Label>
          <Hint>{tr('{0} تنتهي في {1} إن لم تقم برحلة — رحلةٌ واحدةٌ تحفظها كلَّها', { 0: countOf(standing.expiring_points, POINTS), 1: when(standing.expires_at) })}</Hint>
        </Box>
      ) : null}
      <Box testID="gifts-how">
        <Label>{tr('كيف تكسب النقاط')}</Label>
        <Hint>{tr('{0} عن كلِّ رحلةٍ مكتملةٍ مدفوعة', { 0: countOf(standing.rider_points_per_ride, POINTS) })}</Hint>
        {standing.welcome_points && !standing.welcome_earned ? <Hint>{tr('{0} هديّةُ حسابك الجديد بعد أوّل رحلةٍ مدفوعة', { 0: countOf(standing.welcome_points, POINTS) })}</Hint> : null}
        <Hint>{tr('{0} حين يُكمل صديقٌ دعوتَه أوّلَ رحلةٍ ناجحة', { 0: countOf(standing.referral_points, POINTS) })}</Hint>
        <Hint>{tr('{0} عن كلِّ باقةٍ تشتريها', { 0: countOf(standing.package_points, POINTS) })}</Hint>
        <Hint>{tr('النقاطُ لا تنتهي ما دمت تستعمل TAXO؛ تنتهي بعد {0} شهراً بلا رحلات', { 0: digits(String(standing.inactivity_months)) })}</Hint>
        <Button testID="gifts-browse" label={tr('تصفّح متجر الهدايا')} kind="soft" size="md" onPress={onStore} />
      </Box>
      {standing.commitment_points !== null ? (
        <Box testID="gifts-commitment">
          <Label>{tr('نقاط الالتزام')}</Label>
          <Txt v="title" color={ui.c.text}>
            {digits(String(standing.commitment_points))}
          </Txt>
          <Hint>{tr('تبقى كما هي: تُحوَّل رصيداً لاشتراكك من صفحة الالتزام')}</Hint>
        </Box>
      ) : null}
      {/* **قائمةُ الأصدقاء في «ادعُ صديقك» وحدَها** (قرارُ المالك ٢٢/١٢: مدخلٌ واحدٌ للدعوة) — هنا رابطٌ إليها لا قائمةٌ ثانية */}
      <Box testID="gifts-invite">
        <Label>{tr('ادعُ صديقك')}</Label>
        <Hint>{standing.friends.length === 0 ? tr('لم يقبل أحدٌ دعوتك بعد') : tr('دعوتَ {0} — شوفهم وحالَهم', { 0: digits(String(standing.friends.length)) })}</Hint>
        <Button testID="gifts-open-referrals" label={tr('افتح صفحة الدعوة')} kind="soft" size="md" onPress={onReferrals} />
      </Box>
      <View style={[styles.box, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={tr('سجلّ النقاط')} onLayout={onLog} testID="gifts-log">
        <Label>{tr('سجلّ النقاط')}</Label>
        {history === null ? <Hint>{tr('جارٍ التحميل…')}</Hint> : null}
        {history && history.length === 0 ? <Hint testID="gifts-log-none">{tr('لا قيودَ في سجلّك بعد')}</Hint> : null}
        {(history ?? []).map((row) => (
          <View key={row.id} style={[styles.between, styles.logRow, { borderTopColor: ui.c.line }]} testID={`gifts-log-${row.id}`}>
            <View style={styles.grow}>
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr(KIND[row.kind] ?? 'تصحيح')}
              </Txt>
              <Txt v="caption" color={ui.c.muted}>
                {`${when(row.created_at)}${row.pending ? ` · ${tr('جاهزةٌ في {0}', { 0: when(row.available_at) })}` : ''}`}
              </Txt>
            </View>
            <Txt v="label" color={row.points < 0 ? ui.c.danger : row.pending ? ui.c.muted : ui.c.success} style={styles.strong}>
              {`‪${row.points > 0 ? '+' : '−'}${num(Math.abs(row.points))}‬`}
            </Txt>
          </View>
        ))}
      </View>
    </>
  );
}

export function GiftPoints({ onBack, onReferrals }: { onBack: () => void; onReferrals: () => void }) {
  const ui = useUi();
  const [tab, setTab] = useState<Tab>('store');
  const [standing, setStanding] = useState<GiftStanding | null>(null);
  const [store, setStore] = useState<GiftStore | null>(null);
  const [orders, setOrders] = useState<GiftOrderRow[]>([]);
  const [history, setHistory] = useState<GiftHistoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<GiftItem | null>(null);
  const [viewing, setViewing] = useState<GiftItem | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const logY = useRef<number | null>(null);
  const wantLog = useRef(false);

  const load = useCallback(() => {
    setError(null);
    Promise.all([getGiftStanding(ROLE), getGiftStore(ROLE), listMyGifts()])
      .then(([s, st, o]) => {
        setStanding(s);
        setStore(st);
        setOrders(o);
      })
      .catch((cause: Error) => setError(cause.message));
    // **السجلُّ لا يحجب المتجر** — إن تعذّر بقي المتجرُ وظهر في «نقاطي» سطرٌ يقول ذلك
    listGiftHistory()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);
  useEffect(load, [load]);

  const inside = Boolean(picked || viewing);
  const available = store?.available ?? standing?.available ?? 0;
  const closeInside = useCallback(() => {
    setPicked(null);
    setViewing(null);
  }, []);

  // **زرُّ الرجوع في الهاتف يغلق ما فُتح داخل الصفحة أوّلاً** (صفحةُ المنتج وورقةُ التأكيد) — ثمّ الصفحةَ نفسَها
  useEffect(() => {
    if (!inside) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (picked) setPicked(null);
      else setViewing(null);
      return true;
    });
    return () => sub.remove();
  }, [inside, picked]);

  // فتحُ منتجٍ أو تأكيدٍ يبدأ من أعلى الصفحة
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [picked, viewing]);

  const toLog = () => {
    if (tab === 'points' && logY.current !== null) {
      scroll.current?.scrollTo({ y: logY.current, animated: true });
      return;
    }
    wantLog.current = true;
    setTab('points');
  };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-gifts">
      <OrangeHeader testID="gifts-header">
        <View style={styles.head}>
          <IconButton testID="gifts-back" icon="back" label={tr('رجوع')} onPress={inside ? closeInside : onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="gifts-title">
            {inside ? tr('متجر الهدايا') : tr('نقاط الهدايا')}
          </Txt>
          {inside ? (
            <View style={[styles.headChip, { backgroundColor: ui.c.headerChip }]} testID="gifts-head-points">
              <Txt v="label" color={ui.c.onHeader} style={styles.strong}>
                {num(available)}
              </Txt>
              <Txt v="caption" color={ui.c.onHeader}>
                {tr('نقطة')}
              </Txt>
            </View>
          ) : null}
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" ref={scroll} style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <Box alert testID="gifts-error">
            <Hint>{error}</Hint>
            <Button testID="gifts-retry" label={tr('أعد المحاولة')} kind="soft" size="md" icon="retry" onPress={load} />
          </Box>
        ) : null}
        {!error && (!standing || !store) ? (
          <View style={styles.gap10} accessibilityLabel={tr('جارٍ التحميل…')} testID="gifts-loading">
            <Skeleton height={120} round={radius.card} />
            <Skeleton height={44} round={radius.field} />
            <Skeleton height={260} round={radius.card} />
          </View>
        ) : null}
        {standing && !standing.enabled ? <StateView testID="gifts-off" kind="empty" title={tr('نقاط الهدايا غير متاحة في بلدك حالياً.')} action={{ label: tr('رجوع'), onPress: onBack }} /> : null}
        {standing && standing.enabled && !inside ? <Balance standing={standing} available={available} onHistory={toLog} /> : null}
        {standing && standing.enabled && !inside ? (
          <View style={[styles.tabs, { backgroundColor: ui.c.sunken }]} accessibilityRole="tablist">
            {(['store', 'mine', 'points'] as Tab[]).map((key) => {
              const on = tab === key;
              const label = tr(key === 'store' ? 'المتجر' : key === 'mine' ? 'هداياي' : 'نقاطي');
              return (
                <Press key={key} testID={`gifts-tab-${key}`} label={label} role="tab" selected={on} onPress={() => setTab(key)} outerStyle={styles.grow} style={[styles.tab, on ? { backgroundColor: ui.c.surface } : null]}>
                  <Txt v="label" color={on ? ui.c.text : ui.c.muted} style={styles.strong}>
                    {label}
                  </Txt>
                </Press>
              );
            })}
          </View>
        ) : null}
        {store && store.enabled && tab === 'store' && !inside ? <StoreTab store={store} onPick={setPicked} onView={setViewing} /> : null}
        {store && viewing && !picked ? (
          <ProductView
            item={viewing}
            store={store}
            onPick={(item) => {
              setViewing(null);
              setPicked(item);
            }}
          />
        ) : null}
        {store && picked ? (
          <Confirm
            item={picked}
            store={store}
            onCancel={() => setPicked(null)}
            onDone={() => {
              setPicked(null);
              setTab('mine');
              load();
            }}
          />
        ) : null}
        {tab === 'mine' && !inside && standing?.enabled ? (
          orders.length === 0 ? (
            <Hint testID="gifts-mine-none">{tr('لم تستبدل هديةً بعد.')}</Hint>
          ) : (
            orders.map((order) => <GiftRow key={order.id} order={order} onChanged={load} />)
          )
        ) : null}
        {tab === 'points' && !inside && standing?.enabled ? (
          <PointsTab
            standing={standing}
            history={history}
            onStore={() => setTab('store')}
            onReferrals={onReferrals}
            onLog={(event) => {
              logY.current = event.nativeEvent.layout.y;
              if (wantLog.current) {
                wantLog.current = false;
                scroll.current?.scrollTo({ y: logY.current, animated: true });
              }
            }}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  fill: { width: '100%', height: '100%' },
  ltr: { direction: 'ltr' },
  stretch: { alignSelf: 'stretch' },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  headChip: { flexDirection: 'row', alignItems: 'baseline', gap: 4, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  gap4: { gap: 4 },
  gap6: { gap: 6 },
  gap10: { gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  hero: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.lg },
  heroLink: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 36 },
  big: { fontSize: 34, lineHeight: 42 },
  dim: { opacity: 0.75 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barSmall: { height: 5 },
  barFill: { height: '100%', borderRadius: 4 },
  tabs: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  tab: { minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: radius.card, borderWidth: 1, padding: space.xl, gap: space.md },
  centerBox: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { minHeight: 36, justifyContent: 'center', borderRadius: 99, borderWidth: 1, paddingHorizontal: 14 },
  strip: { gap: 10, paddingVertical: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { borderRadius: 18, borderWidth: 1, padding: 10, gap: 8, justifyContent: 'space-between' },
  cardHalf: { flexBasis: '47%', flexGrow: 1, maxWidth: '48.6%' },
  cardWide: { flexBasis: '100%' },
  tile: { width: 210 },
  thumb: { aspectRatio: 1, borderRadius: 12, overflow: 'hidden' },
  count: { position: 'absolute', top: 8, left: 8, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  points: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  off: { alignItems: 'center', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5 },
  offBig: { borderRadius: 14, paddingVertical: 14 },
  face: { minHeight: 104, borderRadius: 14, borderWidth: 1, padding: 12, justifyContent: 'space-between', gap: 10 },
  brand: { fontFamily: fonts.brand, letterSpacing: 1 },
  gallery: { height: 300, borderRadius: radius.card, overflow: 'hidden' },
  heroCard: { justifyContent: 'center', padding: space.xxl },
  dots: { position: 'absolute', bottom: 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  thumbs: { flexDirection: 'row', gap: 8 },
  mini: { width: 52, height: 52, borderRadius: 10, borderWidth: 2, overflow: 'hidden' },
  code: { alignItems: 'center', borderRadius: 14, borderWidth: 1, padding: space.lg },
  logRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md },
  zoom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  zoomClose: { position: 'absolute', top: 40, right: 16 },
  goal: { minHeight: 36, borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  strong: { fontFamily: fonts.bold },
});
