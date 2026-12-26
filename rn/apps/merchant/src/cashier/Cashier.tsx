// **شاشةُ الكاشير العريضة** — الطلبُ المفتوحُ يميناً والجاريةُ يساراً، وكلُّ زرٍّ يُضغط بإبهامٍ مستعجل.
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { LineIcon, Press, usePending, useUi } from '@taxo/ui';

import { NetworkError, sayError } from '@taxo/delivery/api/client';
import { useAsk } from '@taxo/delivery/kit/Ask';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { Chip, Choice, Field } from '@taxo/delivery/kit/fields';
import { FormScroll } from '@taxo/delivery/kit/FormScroll';
import { amount, clock, ltr, mmss, sign } from '@taxo/delivery/kit/format';
import { Mark, artOf } from '@taxo/delivery/kit/icons';
import { useLook } from '@taxo/delivery/kit/look';
import { Notice } from '@taxo/delivery/kit/Notice';
import { BlackBar, Brand, HeaderGround, Middle } from '@taxo/delivery/kit/parts';
import { N, T } from '@taxo/delivery/kit/text';
import { BigX } from '@taxo/delivery/kit/X';
import { useLeft } from '@taxo/delivery/state/polling';

import * as device from '../api/device';
import type { DeviceOrder, DevicePlace } from '../api/types';
import { stayOn } from '../native/cashier';
import { PAUSES, pauseNote } from '../orders/Pause';
import { DueLine, Lines, OrderCard, PlateTag, PrepTimes, useNow } from '../orders/pieces';
import { complete, goods, useRefusal } from '../orders/Refuse';
import { FILL, PREP, REASONS, WAITING, dueOf, minutes, name, number, readyAt, stageOf } from '../orders/stage';
import { hourText, openUntil } from '../shop/hours';
import { useTry } from '../state/store';
import { Pair } from './Pair';
import { type Paper, useBoard } from './useBoard';

export function Cashier() {
  const [state, setState] = useState<{ paired: boolean; place: DevicePlace | null } | null>(null);
  useEffect(() => {
    stayOn(true);
    void device.loadKey().then((paired) => setState({ paired, place: null }));
    return () => stayOn(false);
  }, []);
  const gone = useCallback(() => {
    void device.dropKey();
    setState({ paired: false, place: null });
  }, []);
  if (state === null) return <Wait />;
  return state.paired ? <Board start={state.place} gone={gone} /> : <Pair done={(place) => setState({ paired: true, place })} />;
}

function Wait() {
  const look = useLook();
  const ui = useUi();
  return (
    <View style={[styles.wait, { backgroundImage: look.header }]}>
      <Brand size={40} />
      <ActivityIndicator color={ui.c.onHeader} />
    </View>
  );
}

type Over = 'refuse' | 'pause' | null;

function Board({ start, gone }: { start: DevicePlace | null; gone: () => void }) {
  const board = useBoard(start, gone);
  const { place, here, error, orders, paper, refresh } = board;
  const [chosen, setChosen] = useState<string | null>(null);
  const [over, setOver] = useState<Over>(null);
  /** «انتهى الورق» رآها ويريد الطلب */
  const [passed, setPassed] = useState<Paper | null>(null);
  useEffect(() => setPassed((was) => (was === paper ? was : null)), [paper]);
  const cut = error instanceof NetworkError;
  if (place === null)
    return error === null ? (
      <Wait />
    ) : (
      <Middle>
        <Notice mark="wifi" cut title={cut ? 'انقطع الإنترنت' : 'لم نستطع فتح المتجر'} body={sayError(error)} action={{ label: 'أعد المحاولة', onPress: refresh }} />
      </Middle>
    );
  const order = here.find((row) => row.id === chosen) ?? here[0] ?? null;
  const waiting = here.find((row) => row.needs_print);
  const jam = waiting !== undefined && (paper === 'empty' || paper === 'bad') && passed !== paper;
  const close = () => setOver(null);
  let main: ReactNode;
  if (over === 'pause') main = <PauseBoard place={place} done={board.setPlace} close={close} />;
  else if (over === 'refuse' && order) main = <RefuseBoard key={order.id} order={order} learn={board.learn} close={close} />;
  else if (jam)
    main = (
      <Middle>
        <Notice
          mark={paper === 'empty' ? 'paper' : 'print'}
          cut
          title={paper === 'empty' ? 'انتهى الورق' : 'الطابعة لا تعمل'}
          body={`${paper === 'empty' ? 'بدّل اللفافة' : 'افتح غطاءها ثم أغلقه'}، ويُطبع ${number(waiting)} وحده. والطلب باقٍ على الشاشة.`}
          action={{ label: 'افتح الطلب', onPress: () => setPassed(paper) }}
        />
      </Middle>
    );
  else if (order)
    main = (
      <Detail
        key={`${order.id}-${order.status}`}
        order={order}
        place={place}
        learn={board.learn}
        again={board.again}
        refuse={() => {
          setChosen(order.id);
          setOver('refuse');
        }}
      />
    );
  else if (cut)
    main = (
      <Middle>
        <Notice mark="wifi" cut title="انقطع الإنترنت" body="لا يصل طلب جديد حتى يعود. الطلبات الجارية محفوظة هنا." action={{ label: 'أعد المحاولة', onPress: refresh }} />
      </Middle>
    );
  else main = orders === null ? <Wait /> : <Idle place={place} />;
  return (
    <View style={styles.board}>
      <View style={styles.main}>{main}</View>
      <Side
        place={place}
        here={here}
        order={over === 'pause' ? null : order}
        cut={cut}
        paper={paper}
        pick={(id) => {
          setChosen(id);
          setOver(null);
        }}
        pause={() => setOver('pause')}
        done={board.setPlace}
      />
    </View>
  );
}

// ------------------------------------------------------------------ القائمة

function Side({ place, here, order, cut, paper, pick, pause, done }: { place: DevicePlace; here: DeviceOrder[]; order: DeviceOrder | null; cut: boolean; paper: Paper; pick: (id: string) => void; pause: () => void; done: (place: DevicePlace) => void }) {
  const ui = useUi();
  const look = useLook();
  const attempt = useTry();
  const branch = place.branch;
  const active = branch.status === 'active';
  const until = openUntil(branch.opening_hours);
  const title = !active ? (branch.paused_until ? `متوقف حتى ${ltr(clock(branch.paused_until))}` : 'الطلبات متوقفة') : branch.is_open_now ? 'المتجر مفتوح' : 'المتجر مغلق الآن';
  const note = !active ? 'الجاري يكمل' : branch.is_open_now ? (until ? `حتى ${hourText(until)}` : 'طول اليوم') : 'خارج أوقات العمل';
  const [busy, resume] = usePending(() => attempt(async () => done(await device.setState('active', null)), 'عاد المتجر، ويراك الزبائن').then(() => undefined));
  const lamp = (mark: 'wifi' | 'print', bad: boolean, label: string) => (
    <View accessible accessibilityLabel={label} style={[styles.lamp, { backgroundColor: bad ? ui.c.danger : ui.c.surface, boxShadow: look.lowShadow }]}>
      <Mark name={mark} size={21} color={bad ? '#FFFFFF' : ui.c.text} />
    </View>
  );
  return (
    <View style={styles.side}>
      <View style={styles.sideTop}>
        <View style={styles.grow}>
          <T as="group" numberOfLines={1}>
            {place.store_name}
          </T>
        </View>
        {lamp('wifi', cut, cut ? 'الإنترنت مقطوع' : 'الإنترنت يعمل')}
        {lamp('print', paper !== 'ok', paper === 'ok' ? 'الطابعة تعمل' : paper === 'none' ? 'لا طابعة موصولة' : 'الطابعة لا تعمل')}
      </View>
      <ScrollView contentContainerStyle={styles.cards} showsVerticalScrollIndicator={false}>
        {here.length === 0 ? (
          <T center color={ui.c.muted} style={styles.empty}>
            لا طلبات جارية
          </T>
        ) : (
          here.map((row) => <OrderCard key={row.id} big order={row} uri={null} art={artOf(place.category)} on={row.id === order?.id} onPress={() => pick(row.id)} />)
        )}
      </ScrollView>
      <BlackBar float={false} style={styles.sideBar}>
        <View style={styles.grow}>
          <T as="store" color={look.onBar} numberOfLines={1}>
            {title}
          </T>
          <T as="tiny" color={look.onBarSoft} numberOfLines={1}>
            {note}
          </T>
        </View>
        {active && !branch.is_open_now ? null : (
          <Press label={active ? 'أوقف الطلبات الجديدة' : 'أعد استقبال الطلبات'} disabled={busy} onPress={active ? pause : resume} style={[styles.sideButton, { backgroundColor: active ? look.barSoft : '#F05A28' }]}>
            {active ? <Mark name="pause" size={20} color={look.onBar} /> : null}
            <T as="store" color={active ? look.onBar : '#14161A'}>
              {active ? 'أوقف' : 'أعده'}
            </T>
          </Press>
        )}
      </BlackBar>
    </View>
  );
}

function Idle({ place }: { place: DevicePlace }) {
  const ui = useUi();
  const look = useLook();
  const paused = place.branch.status !== 'active';
  return (
    <Middle>
      <Notice art="bag" title={paused ? 'الطلبات متوقفة' : 'بانتظار الطلبات'} body={paused ? 'لا يصل طلب جديد حتى تعيدها.' : 'يرنّ الجهاز ويُطبع الطلب لحظة وصوله.'} />
      <View style={[styles.today, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
        <Sum value={String(place.today.orders)} word="طلبات اليوم" />
        <Sum value={amount(place.today.subtotal)} word={sign(place.currency)} />
      </View>
    </Middle>
  );
}

function Sum({ value, word }: { value: string; word: string }) {
  const ui = useUi();
  return (
    <View style={styles.sum}>
      <N size={32}>{value}</N>
      <T color={ui.c.muted}>{word}</T>
    </View>
  );
}

// ------------------------------------------------------------------ الطلب المفتوح

function Detail({ order, place, learn, again, refuse }: { order: DeviceOrder; place: DevicePlace; learn: (order: DeviceOrder) => void; again: (order: DeviceOrder) => Promise<Paper>; refuse: () => void }) {
  const look = useLook();
  const attempt = useTry();
  const ask = useAsk();
  const { say } = useFeedback();
  const now = useNow();
  const stage = stageOf(order);
  const left = useLeft(stage === 'new' ? order.accept_by : null);
  const usual = place.branch.prep_time_default_min;
  const [prep, setPrep] = useState(() => PREP.reduce((best, value) => (Math.abs(value - usual) < Math.abs(best - usual) ? value : best), PREP[0] ?? 15));
  const due = dueOf(order);
  const who = name(order);
  const ready = readyAt(order);
  const since = ready ? minutes(new Date(ready).getTime(), now) : 0;

  const words: Record<string, [string, string]> = {
    new: ['طلب جديد', left > 0 ? `يُلغى بعد ${ltr(mmss(left))}` : 'انتهى وقت القبول'],
    prep: ['يُجهَّز', order.expected_ready_at ? `قبل ${ltr(clock(order.expected_ready_at))}` : 'الآن'],
    wait: ['الطلب جاهز', `${who} في الطريق`],
    late: ['لا كابتن بعد', since > 0 ? `جاهز منذ ${since} د` : 'جاهز الآن'],
    here: ['سلّم الطلب', `${who} عندك الآن`],
  };
  const [title, chip] = words[stage === 'way' ? 'prep' : stage] ?? ['', ''];
  const reprint = async () => {
    const result = await again(order);
    say(result === 'ok' ? 'طُبع ثانيةً' : result === 'none' ? 'لا طابعة موصولة بالجهاز' : result === 'empty' ? 'انتهى الورق' : 'الطابعة لا تعمل');
  };
  const short = async () => {
    if (await ask({ title: 'المبلغ ناقص؟', body: `نخبر ${who} ومشرف TAXO، ويراجعانه معك.`, yes: 'نعم، المبلغ ناقص', no: 'لا، وصلني كاملاً' }))
      await attempt(async () => learn(await device.shortPaid(order.id)), 'وصل البلاغ إلى المشرف');
  };
  const paid = (
    <DueLine
      big
      due={due}
      currency={order.currency}
      title={stage === 'here' ? (due.cash ? 'استلم منه نقداً' : 'لا تأخذ منه شيئاً') : undefined}
      note={stage === 'here' ? (due.cash ? 'تُغلق وحدها حين يؤكد الدفع' : 'مدفوع، ويصلك مع التسوية') : undefined}
    />
  );
  const captain = (
    <>
      <View style={styles.grow}>
        <T as="bar" color={look.onBar} numberOfLines={1}>
          {order.captain ? (order.captain_arrived_at ? `${who} وصل وينتظر` : `${who} في الطريق إليك`) : stage === 'late' ? 'نبحث عن كابتن' : 'نختار أقرب كابتن'}
        </T>
        <T as="small" color={look.onBarSoft} numberOfLines={1}>
          {order.captain ? ([order.captain.vehicle, order.captain.vehicle_color].filter(Boolean).join('، ') || 'كابتن TAXO') : stage === 'late' ? 'لا تفعل شيئاً، أبقِ الطلب ساخناً' : 'يظهر اسمه هنا حين يقبل'}
        </T>
      </View>
      {order.captain?.plate_number ? <PlateTag text={order.captain.plate_number} /> : null}
    </>
  );
  return (
    <View style={styles.grow}>
      <Crown order={order} title={title} chip={chip} art={artOf(place.category)} />
      <BlackBar style={styles.crownBar}>{stage === 'new' || stage === 'here' ? paid : captain}</BlackBar>
      <ScrollView contentContainerStyle={styles.detail} showsVerticalScrollIndicator={false}>
        {stage === 'here' && order.captain ? <Person order={order} /> : null}
        <Lines big order={order} ticks={stage !== 'new'} />
        {stage === 'new' ? (
          <>
            <T as="section" accessibilityRole="header">
              متى يجهز؟
            </T>
            <PrepTimes big value={prep} onChange={setPrep} />
          </>
        ) : null}
      </ScrollView>
      <View style={styles.foot}>
        {stage === 'new' ? (
          <>
            <Side2 label="اعتذر" onPress={refuse} />
            <Main label="اقبل الطلب" disabled={left <= 0} onPress={async () => void (await attempt(async () => learn(await device.accept(order.id, prep)), 'قُبل الطلب، والزبون يعرف'))} />
          </>
        ) : null}
        {stage === 'prep' || stage === 'way' ? (
          <>
            <Side2 icon="print" label="اطبع ثانيةً" onPress={reprint} />
            <Side2 label="لا أستطيع إكماله" onPress={refuse} />
            <Main label="جاهز للاستلام" onPress={async () => void (await attempt(async () => learn(await device.ready(order.id))))} />
          </>
        ) : null}
        {stage === 'wait' || stage === 'late' ? (
          <>
            <Side2 icon="print" label="اطبع ثانيةً" onPress={reprint} />
            <Side2 label="لا أستطيع إكماله" onPress={refuse} />
          </>
        ) : null}
        {stage === 'here' ? (
          <>
            <Side2 icon="print" label="اطبع ثانيةً" onPress={reprint} />
            {due.cash ? order.short_paid_at ? <T style={styles.told}>أبلغت المشرف، ويراجع المبلغ معك</T> : <Side2 label="المبلغ ناقص؟" onPress={short} /> : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

function Crown({ order, title, chip, art }: { order: DeviceOrder; title: string; chip: string; art: ReturnType<typeof artOf> }) {
  const ui = useUi();
  const stage = stageOf(order);
  return (
    <View style={styles.crown}>
      <HeaderGround round={48} />
      <View style={styles.crownClip}>
        <View style={styles.crownWords}>
          <T as="group" color={ui.c.onHeader}>
            {title}
          </T>
          <N size={66} color={ui.c.onHeader}>
            {number(order)}
          </N>
          <View style={styles.chip}>
            <T as="store" color="#14161A">
              {chip}
            </T>
          </View>
        </View>
        <View pointerEvents="none">
          <BigX size={232} store={FILL[stage][0]} captain={FILL[stage][1]} waiting={WAITING[stage]} art={art} />
        </View>
      </View>
    </View>
  );
}

function Person({ order }: { order: DeviceOrder }) {
  const ui = useUi();
  const look = useLook();
  const captain = order.captain;
  if (!captain) return null;
  return (
    <View style={[styles.person, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      <View style={[styles.face, { backgroundColor: ui.c.sunken }]}>
        <T as="group">{captain.name.trim().slice(0, 1)}</T>
      </View>
      <View style={styles.grow}>
        <T as="group" numberOfLines={1}>
          {captain.name}
        </T>
        <T color={ui.c.muted} numberOfLines={1}>
          {[captain.vehicle, captain.vehicle_color].filter(Boolean).join('، ')}
        </T>
      </View>
      {captain.plate_number ? <PlateTag text={captain.plate_number} /> : null}
    </View>
  );
}

function Main({ label, onPress, disabled }: { label: string; onPress: () => Promise<void>; disabled?: boolean }) {
  const ui = useUi();
  const look = useLook();
  const [busy, run] = usePending(onPress);
  return (
    <Press label={label} disabled={disabled || busy} onPress={run} outerStyle={styles.grow} style={[styles.mainButton, { backgroundColor: look.bar, boxShadow: look.barShadow }]}>
      <T as="bar" color={look.onBar} numberOfLines={1} style={[styles.grow, styles.mainText]}>
        {busy ? 'لحظة…' : label}
      </T>
      <View style={[styles.go, { backgroundColor: '#F05A28' }]}>
        <LineIcon name="check" size={30} color={ui.c.onAccent} />
      </View>
    </Press>
  );
}

function Side2({ label, onPress, icon }: { label: string; onPress: () => void | Promise<void>; icon?: 'print' }) {
  const ui = useUi();
  const look = useLook();
  const [busy, run] = usePending(onPress);
  return (
    <Press label={label} disabled={busy} onPress={run} style={[styles.sideMain, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>
      {icon ? <Mark name={icon} size={24} /> : null}
      <T as="bar">{label}</T>
    </Press>
  );
}

// ------------------------------------------------------------------ اعتذارٌ وإيقاف

function Sheet({ title, body, children, foot, close }: { title: string; body: string; children: ReactNode; foot: ReactNode; close: () => void }) {
  const ui = useUi();
  return (
    <View style={styles.grow}>
      <View style={styles.sheetTop}>
        <T as="page" accessibilityRole="header">
          {title}
        </T>
        <T as="store" color={ui.c.muted}>
          {body}
        </T>
      </View>
      <FormScroll docked={false} contentContainerStyle={styles.detail}>
        {children}
      </FormScroll>
      <View style={styles.foot}>
        <Side2 label="ارجع" onPress={close} />
        {foot}
      </View>
    </View>
  );
}

function RefuseBoard({ order, learn, close }: { order: DeviceOrder; learn: (order: DeviceOrder) => void; close: () => void }) {
  const attempt = useTry();
  const form = useRefusal(order);
  const send = async () => {
    const { note, out } = form.sent();
    if (await attempt(async () => learn(await device.refuse(order.id, form.it.reason, note, out)), 'اعتذرت عن الطلب، والزبون يعرف')) close();
  };
  return (
    <Sheet
      title={`اعتذار عن ${number(order)}`}
      body="لا يدفع الزبون شيئاً، ويرى السبب الذي تختاره."
      close={close}
      foot={<Main label="اعتذر عن الطلب" disabled={!complete(form.it, order)} onPress={send} />}
    >
      <Grid>
        {REASONS.map((row) => (
          <Tile key={row.key}>
            <Choice big title={row.title} on={form.it.reason === row.key} onPress={() => form.pick(row.key)} />
          </Tile>
        ))}
      </Grid>
      {form.it.reason === 'other' ? <Field label="السبب كما يراه الزبون" value={form.it.note} onChange={form.write} max={200} /> : null}
      {form.it.reason === 'out_of_stock' && goods(order).length > 0 ? (
        <>
          <T as="section" accessibilityRole="header">
            ما الذي نفد؟
          </T>
          <View style={styles.chips}>
            {goods(order).map((item) => (
              <Chip key={item.id} big text={item.name} on={form.it.out.has(item.id)} onPress={() => form.flip(item.id)} />
            ))}
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

function PauseBoard({ place, done, close }: { place: DevicePlace; done: (place: DevicePlace) => void; close: () => void }) {
  const attempt = useTry();
  const now = useNow();
  const [at, setAt] = useState(1);
  const stop = async () => {
    if (await attempt(async () => done(await device.setState('paused', PAUSES[at]?.minutes ?? null)), 'توقفت الطلبات الجديدة')) close();
  };
  return (
    <Sheet title="أوقف الطلبات الجديدة" body={`الطلبات الجارية في ${place.store_name} تكمل.`} close={close} foot={<Main label="أوقف" onPress={stop} />}>
      <Grid>
        {PAUSES.map((row, i) => (
          <Tile key={row.title}>
            <Choice big title={row.title} note={pauseNote(row.minutes, now)} on={i === at} onPress={() => setAt(i)} />
          </Tile>
        ))}
      </Grid>
    </Sheet>
  );
}

const Grid = ({ children }: { children: ReactNode }) => <View style={styles.grid}>{children}</View>;

function Tile({ children }: { children: ReactNode }) {
  const ui = useUi();
  const look = useLook();
  return (
    <View style={styles.tile}>
      <View style={[styles.tileCard, { backgroundColor: ui.c.surface, boxShadow: look.lowShadow }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  board: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  side: { width: 392, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 22, gap: 14 },
  sideTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lamp: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  cards: { gap: 14, paddingBottom: 8, paddingHorizontal: 3, paddingTop: 3 },
  empty: { paddingTop: 60 },
  sideBar: { height: 72, borderRadius: 36, paddingStart: 26, paddingEnd: 8 },
  sideButton: { height: 56, borderRadius: 28, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 7 },
  today: { alignSelf: 'center', marginTop: 24, borderRadius: 34, paddingVertical: 18, paddingHorizontal: 12, flexDirection: 'row' },
  sum: { minWidth: 170, alignItems: 'center' },
  crown: { height: 234, zIndex: 2 },
  crownClip: { flex: 1, overflow: 'hidden', borderBottomStartRadius: 48, borderBottomEndRadius: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingStart: 40, paddingEnd: 20, paddingBottom: 34 },
  crownWords: { alignItems: 'flex-start', gap: 2 },
  crownBar: { height: 76, borderRadius: 38, marginTop: -46, marginHorizontal: 30, paddingStart: 11, paddingEnd: 28 },
  chip: { height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', paddingHorizontal: 18, justifyContent: 'center' },
  detail: { paddingHorizontal: 30, paddingTop: 18, paddingBottom: 20, gap: 14 },
  person: { minHeight: 92, borderRadius: 32, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 },
  face: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 30, paddingTop: 8, paddingBottom: 22 },
  mainButton: { height: 78, borderRadius: 39, paddingStart: 32, paddingEnd: 9, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mainText: { fontSize: 22, lineHeight: 33 },
  go: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  sideMain: { height: 78, borderRadius: 39, paddingHorizontal: 28, flexDirection: 'row', alignItems: 'center', gap: 9 },
  told: { flex: 1 },
  sheetTop: { paddingHorizontal: 34, paddingTop: 30, paddingBottom: 6, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 12 },
  tile: { width: '50%', paddingHorizontal: 6 },
  tileCard: { borderRadius: 32, paddingHorizontal: 22, minHeight: 84, justifyContent: 'center' },
});
