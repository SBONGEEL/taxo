// **«ادعُ 100 صديق» و«ادعُ 20 صديقاً»** — عرضان بشاشةٍ واحدة (أمرُ المالك ٣١/١٢ الأخير): لكلٍّ مفتاحُه وأرقامُه في الخادم.
//
// **«ادعُ 100 صديق»** (أمرُ المالك ٣١/١٢ الثالث، لوحةُ https://claude.ai/artifact/W2B6s62atJE7F2GvKeu8Tr) — بطاقتُه في «عروضي»، وصفحتُه، وبطاقةٌ
// واحدةٌ عند الفتح. **ولا رقمَ هنا**: العددُ والخصمُ والمدّةُ والحالُ كلُّها من `GET /me/invite-goals`، وحيث العرضُ مطفأٌ لا يُرسم شيء.
//
// **بطاقةُ الفتح**: مرّةً في اليوم على الأكثر، وتقف بعد ثلاث إغلاقاتٍ أو حين يبلغ العدد. ولا تظهر إلا والرئيسيّةُ وحدَها أمامه (`calm`) —
// لا أثناء طلبٍ أو رحلةٍ ولا فوق تعريف اللعبة.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, type ImageRequireSource, ScrollView, StyleSheet, View } from 'react-native';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, IconButton, InkSurface, OrangeHeader, Sheet, Skeleton, Txt, useUi } from '@taxo/ui';

import { api } from '@/api/client';
import { shareInvite } from '@/lib/invite';
import { DISPLAY_LOCALE, digits, formatMoney } from '@/lib/utils';

export type InviteOffer = 'big' | 'small';

export interface InviteGoal {
  available: boolean;
  offer: InviteOffer;
  state: 'open' | 'waiting' | 'approved' | 'rejected' | 'used' | 'expired' | null;
  counted: number;
  friends: number;
  left: number;
  percent: string | null;
  max_amount: string | null;
  currency: string | null;
  rides: number;
  valid_days: number;
  rides_left: number;
  expires_at: string | null;
  reason: string | null;
  code: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const GIFT = require('../../../../packages/ui/assets/svc/gift.webp') as ImageRequireSource;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CAR = require('../../../../packages/ui/assets/cars/sedan-side.webp') as ImageRequireSource;

const SHEET_KEY = 'taxo.invite-goal';
export const SHEET_CLOSES = 3;

export interface SheetMemory {
  closed: number;
  day: string;
}

/** أتظهر بطاقةُ الفتح الآن؟ — حسابٌ وحدَه */
export function sheetDue(memory: SheetMemory, today: string, goal: Pick<InviteGoal, 'available' | 'state'>): boolean {
  return goal.available && goal.state === 'open' && memory.closed < SHEET_CLOSES && memory.day !== today;
}

function recall(): SheetMemory {
  try {
    const raw = JSON.parse(localStorage.getItem(SHEET_KEY) ?? '{}') as Partial<SheetMemory>;
    return { closed: Number(raw.closed) || 0, day: typeof raw.day === 'string' ? raw.day : '' };
  } catch {
    return { closed: 0, day: '' };
  }
}

const dayOf = (now: Date) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

const NONE: InviteGoal[] = [];

/** ما يعمل من العرضين لهذا الراكب — ويُقرأ من جديدٍ كلّما عاد إلى مكانه (`on`) */
export function useInviteGoals(on: boolean): InviteGoal[] {
  const [goals, setGoals] = useState<InviteGoal[]>(NONE);
  useEffect(() => {
    if (!on) return undefined;
    let alive = true;
    api
      .get<InviteGoal[]>('/me/invite-goals')
      .then((value) => alive && setGoals(value.filter((goal) => goal.available)))
      // خادمٌ لا يعرفه بعد، أو بلا شبكة: لا عرضَ يُرسم
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [on]);
  return goals;
}

/** «100 صديق» · «20 صديقاً» — المئةُ ومضاعفاتُها تُضيف، وما دونها يُميَّز */
function friends(count: number): string {
  return `${digits(String(count))} ${count % 100 === 0 ? 'صديق' : 'صديقاً'}`;
}

function useWords(goal: InviteGoal) {
  const ui = useUi();
  const n = (value: number) => digits(String(value));
  const percent = digits(String(Number(goal.percent ?? 0)));
  const cap = formatMoney(goal.max_amount ?? '0', goal.currency ?? undefined);
  return {
    title: ui.pick(`ادعُ ${friends(goal.friends)}`, `Invitez ${goal.friends} amis`),
    win: ui.pick(
      `خصم ${percent}% على ${goal.rides === 1 ? 'رحلة واحدة' : `${n(goal.rides)} رحلات`}`,
      `${percent} % de remise sur ${goal.rides === 1 ? 'une course' : `${goal.rides} courses`}`,
    ),
    cap: ui.pick(`حتى ${cap} لكل رحلة`, `jusqu’à ${cap} par course`),
    left: ui.pick(`${n(goal.counted)} من ${n(goal.friends)}، بقي ${n(goal.left)}`, `${goal.counted} sur ${goal.friends}, encore ${goal.left}`),
    share: ui.pick('شارك رابطك', 'Partager mon lien'),
    until: goal.expires_at ? new Date(goal.expires_at).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }) : '',
    state: {
      open: '',
      waiting: ui.pick('اكتمل العدد، ونراجع دعواتك', 'Objectif atteint, vérification en cours'),
      approved: ui.pick('خصمك جاهز', 'Remise prête'),
      rejected: ui.pick('لم تُقبل الدعوات', 'Invitations refusées'),
      used: ui.pick('استعملت خصمك كله', 'Remise utilisée'),
      expired: ui.pick('انتهت مدة الخصم', 'Remise expirée'),
    }[goal.state ?? 'open'],
  };
}

function Bar({ goal }: { goal: InviteGoal }) {
  const ui = useUi();
  const share = Math.min(100, Math.round((goal.counted / Math.max(1, goal.friends)) * 100));
  return (
    <View style={[styles.track, { backgroundColor: ui.c.sunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: goal.friends, now: Math.min(goal.counted, goal.friends) }}>
      <View style={[styles.fill, { backgroundColor: ui.c.accent, width: `${share}%` }]} />
    </View>
  );
}

/** بطاقتُه في «عروضي» — الشرطُ والتقدّمُ والزرّ */
export function InviteGoalCard({ goal, onOpen }: { goal: InviteGoal; onOpen: () => void }) {
  const ui = useUi();
  const words = useWords(goal);
  const open = goal.state === 'open';
  return (
    <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`invite-goal-card-${goal.offer}`}>
      <View style={styles.row}>
        <Image source={GIFT} style={styles.gift} accessibilityIgnoresInvertColors />
        <View style={styles.grow}>
          <Txt v="label" color={ui.c.text} style={styles.strong}>
            {words.title}
          </Txt>
          <Txt v="caption" color={ui.c.accentText} style={styles.strong}>
            {words.win}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {open ? words.cap : words.state}
          </Txt>
        </View>
      </View>
      {open ? (
        <>
          <Bar goal={goal} />
          <Txt v="caption" color={ui.c.muted} testID="invite-goal-left">
            {words.left}
          </Txt>
        </>
      ) : null}
      <Button testID={`invite-goal-open-${goal.offer}`} kind={open ? 'primary' : 'soft'} size="md" label={open ? words.share : ui.pick('افتح', 'Ouvrir')} onPress={onOpen} />
    </View>
  );
}

/** الطريقُ إلى الهديّة — السيّارةُ عند ما بلغه */
function Road({ goal }: { goal: InviteGoal }) {
  const ui = useUi();
  const [width, setWidth] = useState(0);
  const share = Math.min(1, goal.counted / Math.max(1, goal.friends));
  const at = 8 + Math.max(0, width - 128) * share;
  return (
    <View style={styles.road} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} importantForAccessibility="no-hide-descendants">
      <View style={styles.lane} />
      <View style={[styles.done, { width: at + 26, backgroundColor: ui.c.brand }]} />
      <Image source={GIFT} style={styles.prize} accessibilityIgnoresInvertColors />
      {width > 0 ? <Image source={CAR} style={[styles.car, { start: at - 8 }, ui.direction === 'ltr' ? styles.flip : null]} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

export function InviteGoalPage({ offer, onBack, onRide }: { offer: InviteOffer; onBack: () => void; onRide: () => void }) {
  const ui = useUi();
  const goals = useInviteGoals(true);
  const goal = goals.find((row) => row.offer === offer) ?? goals[0] ?? null;
  const [copied, setCopied] = useState(false);
  const flash = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="invite-goal-page">
      <OrangeHeader testID="invite-goal-header">
        <View style={styles.head}>
          <IconButton testID="invite-goal-back" icon="back" label={ui.pick('رجوع', 'Retour')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow}>
            {goal ? ui.pick(`ادعُ ${friends(goal.friends)}`, `Invitez ${goal.friends} amis`) : ui.pick('ادعُ أصدقاءك', 'Invitez vos amis')}
          </Txt>
        </View>
      </OrangeHeader>
      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {goal === null ? <Skeleton height={210} round={radius.card} /> : <Body goal={goal} copied={copied} onCopied={flash} onRide={onRide} />}
      </ScrollView>
    </View>
  );
}

function Body({ goal, copied, onCopied, onRide }: { goal: InviteGoal; copied: boolean; onCopied: () => void; onRide: () => void }) {
  const ui = useUi();
  const words = useWords(goal);
  const open = goal.state === 'open';
  const ready = goal.state === 'approved';
  const code = goal.code ?? '';
  const share = () => {
    void shareInvite(code).then((outcome) => {
      if (outcome === 'copied') onCopied();
    });
  };
  const steps = [
    ui.pick('يفتح رابطك أو يكتب رمزك', 'Il ouvre votre lien ou saisit votre code'),
    ui.pick('ينزّل التطبيق ويفتح حساباً جديداً', 'Il installe l’application et crée un compte'),
    ui.pick('يؤكد رقمه، فيزيد عدّادك', 'Il confirme son numéro : +1 pour vous'),
  ];
  return (
    <>
      <View style={[styles.hero, { borderColor: ui.c.inkBorder }]} testID="invite-goal-hero">
        <InkSurface id="taxo-invite-goal" />
        <View style={styles.heroTop}>
          <Txt color="#FFFFFF" style={styles.big} testID="invite-goal-count">
            {digits(String(ready ? goal.rides_left : Math.min(goal.counted, goal.friends)))}
          </Txt>
          <Txt color="rgba(255,255,255,0.82)" style={[styles.unit, styles.grow]}>
            {ready ? ui.pick(goal.rides === 1 ? 'رحلة' : `رحلات من ${digits(String(goal.rides))}`, `courses sur ${goal.rides}`) : ui.pick(`من ${friends(goal.friends)}`, `sur ${goal.friends} amis`)}
          </Txt>
          <View style={styles.pill}>
            <Txt color={open ? ui.c.inkAccentSoft : '#7BE3B0'} style={styles.pillText}>
              {open ? ui.pick(`بقي ${digits(String(goal.left))}`, `Encore ${goal.left}`) : words.state}
            </Txt>
          </View>
        </View>
        <Road goal={goal} />
        <View>
          <Txt color="#FFFFFF" style={styles.win}>
            {words.win}
          </Txt>
          <Txt color="rgba(255,255,255,0.8)" style={styles.unit}>
            {words.cap}
          </Txt>
        </View>
      </View>

      {open ? (
        <>
          <Button testID="invite-goal-share" kind="primary" size="lg" icon="share" label={words.share} onPress={share} />
          <View style={[styles.code, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
            <Txt v="caption" color={ui.c.muted}>
              {ui.pick('رمزك', 'Votre code')}
            </Txt>
            <Txt v="label" color={ui.c.text} selectable style={[styles.grow, styles.codeText]} testID="invite-goal-code">
              {code}
            </Txt>
            <Button testID="invite-goal-copy" kind="soft" size="sm" icon={copied ? 'check' : undefined} label={copied ? ui.pick('نُسخ', 'Copié') : ui.pick('نسخ', 'Copier')} onPress={() => (copyText(code) ? onCopied() : undefined)} />
          </View>
          <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
            <Txt v="label" color={ui.c.text} style={styles.strong}>
              {ui.pick('كيف يُحسب صديقك', 'Quand un ami compte')}
            </Txt>
            {steps.map((step, index) => (
              <View key={step} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: ui.c.sunken }]}>
                  <Txt color={ui.c.accentText} style={styles.dotText}>
                    {digits(String(index + 1))}
                  </Txt>
                </View>
                <Txt v="body" color={ui.c.text} style={styles.grow}>
                  {step}
                </Txt>
              </View>
            ))}
          </View>
          <Txt v="caption" color={ui.c.muted}>
            {ui.pick(
              `الخصم ${digits(String(goal.valid_days))} يوماً من فتحه، ومرة واحدة لكل راكب. لا تُحسب الحسابات القديمة ولا أكثر من حساب للهاتف الواحد. نراجع الدعوات قبل فتح الخصم.`,
              `Remise valable ${goal.valid_days} jours, une seule fois par passager. Les anciens comptes et les comptes multiples sur un même téléphone ne comptent pas. Nous vérifions avant d’ouvrir la remise.`,
            )}
          </Txt>
          <Txt v="caption" color={ui.c.muted}>
            {goal.offer === 'big'
              ? ui.pick('يختلف عن «ادعُ صديقاً»: ذاك هدية عن كل صديق، وهذا هدف واحد كبير.', 'Différent de « Inviter un ami » : là, un cadeau par ami ; ici, un seul grand objectif.')
              : ui.pick('أصدقاؤك أنفسهم يُحسبون لهذا العرض وللعرض الأكبر معاً.', 'Les mêmes amis comptent pour cette offre et pour la grande.')}
          </Txt>
        </>
      ) : (
        <View style={[styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={`invite-goal-${goal.state ?? 'open'}`}>
          <Txt v="body" color={ui.c.text}>
            {goal.state === 'waiting'
              ? ui.pick('نراجع دعواتك الآن، وعادةً خلال يوم واحد. سنرسل لك إشعاراً حين يُفتح الخصم.', 'Nous vérifions vos invitations, en général en une journée. Vous recevrez une notification.')
              : ready
                ? ui.pick(`صالح حتى ${words.until}. الخصم يُطبّق وحده عند الطلب، وما زاد على ${formatMoney(goal.max_amount ?? '0', goal.currency ?? undefined)} تدفعه أنت.`, `Valable jusqu’au ${words.until}. La remise s’applique toute seule ; vous payez le reste.`)
                : goal.state === 'rejected'
                  ? (goal.reason ?? words.state)
                  : words.state}
          </Txt>
          {ready ? <Button testID="invite-goal-ride" kind="primary" size="lg" label={ui.pick('اطلب مشواراً', 'Commander')} onPress={onRide} /> : null}
        </View>
      )}
    </>
  );
}

/** **بطاقةُ الفتح** — `calm`: الرئيسيّةُ وحدَها أمامه ولا بطاقةَ أخرى */
export function InviteGoalSheet({ goal, calm, onOpen }: { goal: InviteGoal | null; calm: boolean; onOpen: () => void }) {
  const [on, setOn] = useState(false);
  const shown = useRef(false);
  useEffect(() => {
    if (!calm || goal === null || shown.current) return undefined;
    const timer = setTimeout(() => {
      const memory = recall();
      const today = dayOf(new Date());
      if (!sheetDue(memory, today, goal)) return;
      shown.current = true;
      localStorage.setItem(SHEET_KEY, JSON.stringify({ ...memory, day: today }));
      setOn(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [calm, goal]);
  const close = useCallback(() => {
    const memory = recall();
    localStorage.setItem(SHEET_KEY, JSON.stringify({ ...memory, closed: memory.closed + 1 }));
    setOn(false);
  }, []);
  if (goal === null) return null;
  return <SheetBody goal={goal} open={on && calm} onClose={close} onOpen={() => (setOn(false), onOpen())} />;
}

function SheetBody({ goal, open, onClose, onOpen }: { goal: InviteGoal; open: boolean; onClose: () => void; onOpen: () => void }) {
  const ui = useUi();
  const words = useWords(goal);
  return (
    <Sheet open={open} onClose={onClose} title={words.title} testID="invite-goal-sheet">
      <View style={styles.stack}>
        <View style={[styles.art, { backgroundColor: ui.c.brand }]}>
          <Image source={CAR} style={styles.artCar} resizeMode="contain" accessibilityIgnoresInvertColors />
          <Image source={GIFT} style={styles.artGift} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <Txt v="body" color={ui.c.text}>
          {`${words.win}، ${words.cap}`}
        </Txt>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Button testID="invite-goal-start" kind="primary" size="lg" label={ui.pick('ابدأ الدعوة', 'Commencer')} onPress={onOpen} />
          </View>
          <Button testID="invite-goal-later" kind="soft" size="lg" label={ui.pick('ليس الآن', 'Plus tard')} onPress={onClose} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section * 2 },
  stack: { gap: space.xl },
  strong: { fontFamily: fonts.bold },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  gift: { width: 54, height: 54 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  hero: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', padding: 20, gap: space.lg },
  heroTop: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  big: { fontFamily: fonts.num, fontSize: 50, lineHeight: 60 },
  unit: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 24 },
  win: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 29 },
  pill: { borderRadius: 14, paddingHorizontal: space.lg, paddingVertical: 4, backgroundColor: 'rgba(255,255,255,0.1)', marginBottom: 6 },
  pillText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20 },
  road: { height: 62 },
  lane: { position: 'absolute', start: 0, end: 0, top: 38, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.13)' },
  done: { position: 'absolute', start: 0, top: 38, height: 16, borderRadius: 8 },
  prize: { position: 'absolute', end: -4, top: 6, width: 50, height: 50 },
  car: { position: 'absolute', top: 4, width: 84, height: 50 },
  flip: { transform: [{ scaleX: -1 }] },
  code: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.button, borderWidth: 1, paddingVertical: space.md, paddingHorizontal: space.xxl },
  codeText: { fontFamily: fonts.num, textAlign: 'center', writingDirection: 'ltr', letterSpacing: 1 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontFamily: fonts.num, fontSize: 13, lineHeight: 18 },
  art: { height: 170, borderRadius: 24, overflow: 'hidden' },
  artCar: { position: 'absolute', start: 14, bottom: 10, width: 250, height: 130 },
  artGift: { position: 'absolute', end: 14, top: 14, width: 76, height: 76 },
});
