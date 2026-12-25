// **«الحجوز المضمونة»** (`/guarantees`) بمنطق `screens/t2/GuaranteesT2.tsx` ونصوصِها حرفاً — «القادمة» أوّلاً (فيها ما له أجل: سؤالُ
// «هل أنت في الطريق؟» يُسحب الحجزُ بعده بلا ردّ) ثمّ «عروضٌ تنتظرك».
//
// الأفعالُ أبوابُ الخلفيّة بحرفها ورسائلُها كما ردّتها: قبولٌ سبقه غيرُه (`guarantee_taken`) ومحجوبٌ (`guarantee_banned`) يُغلقان زرَّ البطاقة،
// وتأكيدٌ قبل نافذته برسالة دقائقها — لا نصَّ يُخترع هنا. و«نعم» تعيد الرحلةَ نفسَها فتُسلَّم إلى سياق الرحلة وتُفتح الرئيسيّةُ عليها.
// ورفضُ كلِّ بطاقةٍ تحتها لا في رأس الصفحة. ولا مالَ يُحسب هنا: التقديرُ ورسمُ الضمان كما وصلا ولا يُجمعان.

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, LineIcon, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { acceptGuarantee, confirmGuarantee, listGuaranteeOffers, listMyGuarantees, withdrawGuarantee } from '@/api/endpoints';
import type { GuaranteeOffer } from '@/api/types';
import { useGuarantees } from '@/lib/guarantees';
import { tr } from '@/lib/i18n';
import { useRide } from '@/lib/ride';
import { CATEGORY_LABEL } from '@/lib/rideFormat';
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from '@/lib/utils';

import { Board, BoardCard, Empty, Hint, Lede, MoneyLines, Note, Section, Waiting, boardStyles } from './parts';

/** رفضٌ يُغلق البطاقةَ لا يُعاد بضغطةٍ ثانية — سبقه كابتنٌ آخر، أو هو محجوب */
const FINAL_CODES = new Set(['guarantee_taken', 'guarantee_banned']);

/** «اليوم 18:30» · «غداً 09:15» · «الخميس 12 أكتوبر 07:00» — الساعةُ بخاناتٍ لاتينيّة، واليومُ أوّلاً */
function slot(iso: string): { day: string; time: string } {
  const at = new Date(iso);
  const time = digits(at.toLocaleTimeString(DISPLAY_LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (at.toDateString() === today.toDateString()) return { day: tr('اليوم'), time };
  if (at.toDateString() === tomorrow.toDateString()) return { day: tr('غداً'), time };
  return { day: digits(at.toLocaleDateString(DISPLAY_LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })), time };
}

interface Lists {
  offers: GuaranteeOffer[];
  mine: GuaranteeOffer[];
}

type CardError = { message: string; final: boolean };

export function Guarantees({ onBack, onHome }: { onBack: () => void; onHome: () => void }) {
  const enabled = useGuarantees();
  const { setRide } = useRide();
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cardError, setCardError] = useState<Record<string, CardError>>({});

  const load = useCallback(async () => {
    const [offers, mine] = await Promise.all([listGuaranteeOffers(), listMyGuarantees()]);
    setLists({ offers, mine });
  }, []);

  const leave = useRef(onBack);
  leave.current = onBack;
  useEffect(() => {
    // مطفأةً لا تُرسم ولا يُسأل باب — يعود إلى حيث كان (كما يحوّل الأصلُ إلى الرئيسيّة)
    if (!enabled) {
      leave.current();
      return;
    }
    load().catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الحجوز المضمونة')));
  }, [enabled, load]);

  if (!enabled) return null;

  async function act(bookingId: string, action: () => Promise<string | null>) {
    // ضغطةٌ ثانيةٌ والأولى في الطريق لا تُرسل شيئاً
    if (busy !== null) return;
    setBusy(bookingId);
    setDone(null);
    setCardError((current) => {
      const next = { ...current };
      delete next[bookingId];
      return next;
    });
    try {
      const message = await action();
      if (message !== null) {
        setDone(message);
        await load();
      }
    } catch (caught) {
      setCardError((current) => ({
        ...current,
        [bookingId]: {
          message: caught instanceof ApiError ? caught.message : tr('تعذّر الإرسال — حاول ثانية'),
          final: caught instanceof ApiError && FINAL_CODES.has(caught.code),
        },
      }));
    } finally {
      setBusy(null);
    }
  }

  const accept = (booking: GuaranteeOffer) =>
    void act(booking.id, async () => {
      await acceptGuarantee(booking.id);
      return tr('قبلتَ الحجز — تجده في «القادمة»، ونسألك قبل موعده: هل أنت في الطريق؟');
    });

  const withdraw = (booking: GuaranteeOffer) =>
    void act(booking.id, async () => {
      await withdrawGuarantee(booking.id);
      return tr('اعتذرتَ عن الحجز قبل تأكيده — عاد لغيرك، بلا أثرٍ عليك.');
    });

  // «نعم» تعيد الرحلةَ نفسَها: تُسلَّم إلى سياق الرحلة وتُفتح الرئيسيّةُ عليها — والقائمةُ لا تُعاد قراءتُها
  const confirm = (booking: GuaranteeOffer) =>
    void act(booking.id, async () => {
      setRide(await confirmGuarantee(booking.id));
      onHome();
      return null;
    });

  return (
    <Board testID="captain-guarantees" title={tr('الحجوز المضمونة')} onBack={onBack}>
      <Lede before={tr('تقبل رحلةً مجدولةً قبل موعدها، وتؤكّد قبله بساعة.')} strong={tr('ورسمُ الضمان لك كاملاً')} after={` ${tr('حين تتمّ الرحلةُ معك في وقتها.')}`} />

      {error ? <Note tone="danger" text={error} testID="guarantees-error" /> : null}
      {done ? <Note tone="ok" text={done} testID="guarantees-done" /> : null}

      {lists === null ? (
        error ? null : (
          <Waiting testID="guarantees-loading" />
        )
      ) : (
        <>
          {lists.mine.length > 0 ? (
            <>
              <Section title={tr('القادمة')} count={lists.mine.length} />
              {lists.mine.map((booking) => (
                <GuaranteeCard key={booking.id} booking={booking} error={cardError[booking.id]}>
                  <Upcoming booking={booking} busy={busy === booking.id} locked={busy !== null} onConfirm={() => confirm(booking)} onWithdraw={() => withdraw(booking)} />
                </GuaranteeCard>
              ))}
            </>
          ) : null}

          <Section title={tr('عروضٌ تنتظرك')} />
          {lists.offers.length === 0 ? (
            // الفراغُ يقول أسبابَه كلَّها — الخلفيّةُ تردّ فارغةً لمن حُجب أو بلا اشتراك أيضاً
            <Empty testID="guarantees-empty" text={tr('لا عروضَ الآن. تظهر هنا الحجوزُ المضمونةُ في فئة مركبتك قبل موعدها بيومٍ تقريباً.')} />
          ) : (
            lists.offers.map((booking) => {
              const failed = cardError[booking.id];
              return (
                <GuaranteeCard key={booking.id} booking={booking} error={failed}>
                  <Button
                    testID={`guarantee-${booking.id}-accept`}
                    label={busy === booking.id ? tr('نرسل…') : tr('اقبل الحجز')}
                    onPress={() => accept(booking)}
                    disabled={busy !== null || failed?.final === true}
                    busy={busy === booking.id}
                  />
                </GuaranteeCard>
              );
            })
          )}
        </>
      )}
    </Board>
  );
}

/** بطاقةُ الحجز — الموعدُ والفئة، والمسارُ بنقطتيه، والمالُ سطران: تقديرُ الأجرة (لا أجرة) ورسمُ الضمان له كاملاً — ولا يُجمعان */
function GuaranteeCard({ booking, error, children }: { booking: GuaranteeOffer; error?: { message: string }; children: ReactNode }) {
  const when = slot(booking.scheduled_at);
  const cur = currencyLabel(booking.currency);
  return (
    <BoardCard
      testID={`guarantee-${booking.id}`}
      icon="calendar"
      when={when.day}
      time={when.time}
      chip={CATEGORY_LABEL[booking.vehicle_category]}
      from={booking.pickup_address}
      to={booking.dropoff_address}
      lit={booking.confirm_requested}
    >
      <MoneyLines
        first={booking.estimated_fare_at_booking ? `${tr('أجرةٌ تقديراً')} ${formatAmount(booking.estimated_fare_at_booking, booking.currency)} ${cur}` : tr('الأجرةُ تُحسب عند التنفيذ')}
        second={`${tr('+ ضمان')} ${formatAmount(booking.guarantee_fee, booking.currency)} ${cur} ${tr('لك كاملاً')}`}
      />
      {children}
      {error ? <Note tone="danger" text={error.message} testID={`guarantee-${booking.id}-error`} /> : null}
    </BoardCard>
  );
}

/** ما قبله: «أكّد: في الطريق» يُفتح حين يُسأل، و«اعتذر» بلا أثرٍ قبل التأكيد — وثمنُ الاعتذار بعده يُقال هنا قبل «نعم» */
function Upcoming({ booking, busy, locked, onConfirm, onWithdraw }: { booking: GuaranteeOffer; busy: boolean; locked: boolean; onConfirm: () => void; onWithdraw: () => void }) {
  const ui = useUi();
  return (
    <>
      {booking.confirm_requested ? (
        <View style={[styles.ask, { backgroundColor: ui.c.warningSoft }]} accessibilityRole="alert" testID={`guarantee-${booking.id}-ask`}>
          <LineIcon name="history" size={20} color={ui.c.warning} />
          <View style={styles.grow}>
            <Txt v="bodyStrong">{tr('هل أنت في الطريق؟')}</Txt>
            <Txt v="label" color={ui.c.text}>
              {tr('أكّد الآن، وإلا عاد الحجزُ لغيرك بعد دقائق — بلا أثرٍ عليك.')}{' '}
              <Txt v="label" color={ui.c.text} style={styles.strong}>
                {tr('وبعد التأكيد يصير اعتذارُك إلغاءً للرحلة')}
              </Txt>
              {tr(': يُؤخذ منك رسمُ الضمان للراكب ويُسجَّل إنذار.')}
            </Txt>
          </View>
        </View>
      ) : (
        <Hint text={tr('يُفتح التأكيدُ قبل الموعد بساعة — نسألك حينها: هل أنت في الطريق؟')} />
      )}
      <View style={boardStyles.actions}>
        <View style={boardStyles.action}>
          <Button
            testID={`guarantee-${booking.id}-confirm`}
            label={busy ? tr('نرسل…') : tr('أكّد: في الطريق')}
            onPress={onConfirm}
            disabled={!booking.confirm_requested || locked}
            busy={busy}
            size="md"
          />
        </View>
        <View style={boardStyles.action}>
          <Button testID={`guarantee-${booking.id}-withdraw`} label={tr('اعتذر')} kind="soft" onPress={onWithdraw} disabled={locked} size="md" />
        </View>
      </View>
      <Hint center text={tr('«اعتذر» بلا أثرٍ عليك قبل التأكيد.')} />
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  ask: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
});
