// **«مشاويرُ ثابتة»** (`/commutes`) بمنطق `screens/t2/CommutesT2.tsx` ونصوصِها حرفاً — أختُ «الحجوز المضمونة» بعُدّتها نفسِها.
// «مشاويرُك» أوّلاً وتُقرأ ولو أُطفئت الخدمة (ما اعتمده قائمٌ يكمل شهرَه)، والعروضُ بعدها خلف المفتاح — بلا اسم الراكب ولا رقمه كما
// تنشره الخلفيّة. والأفعالُ ورسائلُها من `useCommuteBoard` المنقول: اعتمادٌ سبقه غيرُه (٤٠٩) يُغلق زرَّه.
// ولا مالَ يُحسب هنا: سعرُ الرحلة المجمَّدُ وعددُها كما وصلا، ولا يُضربان.

import type { ReactNode } from 'react';
import { Button } from '@taxo/ui';

import type { CommuteOffer } from '@/api/types';
import { useCommuteBoard } from '@/lib/guarantees';
import { tr } from '@/lib/i18n';
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount } from '@/lib/utils';
import { countRides } from '@/screens/t2/count';

import { Board, BoardCard, Empty, Lede, MoneyLines, Note, Section, Waiting } from './parts';

/** أيّامُ الأسبوع الأحدُ أوّلاً وبتُّ كلٍّ في قناع الخلفيّة (الإثنين 1 … الأحد 64) */
const DAYS: ReadonlyArray<{ bit: number; name: string }> = [
  { bit: 64, name: tr('الأحد') },
  { bit: 1, name: tr('الاثنين') },
  { bit: 2, name: tr('الثلاثاء') },
  { bit: 4, name: tr('الأربعاء') },
  { bit: 8, name: tr('الخميس') },
  { bit: 16, name: tr('الجمعة') },
  { bit: 32, name: tr('السبت') },
];

/** «الأحد · الثلاثاء · الخميس» — والمتتاليةُ مدًى «الأحد إلى الخميس»، و«كلَّ يوم» للسبعة — قاعدةُ تطبيق الراكب نفسُها */
function daysText(mask: number): string {
  const picked = DAYS.filter((day) => (mask & day.bit) !== 0);
  const head = picked[0];
  const tail = picked[picked.length - 1];
  if (!head || !tail) return '';
  if (picked.length === DAYS.length) return tr('كلَّ يوم');
  const first = DAYS.indexOf(head);
  const run = picked.length >= 3 && picked.every((day, index) => DAYS[first + index] === day);
  return run ? tr('{0} إلى {1}', { 0: head.name, 1: tail.name }) : picked.map((day) => day.name).join(' · ');
}

/** «8 أكتوبر» — يومٌ محلّيٌّ لا لحظةٌ بتوقيتٍ عالميّ */
function dayShort(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return digits(new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).toLocaleDateString(DISPLAY_LOCALE, { day: 'numeric', month: 'long' }));
}

export function Commutes({ onBack }: { onBack: () => void }) {
  const { enabled, lists, error, busy, notes, approve, release } = useCommuteBoard();

  return (
    <Board testID="captain-commutes" title={tr('مشاويرُ ثابتة')} onBack={onBack}>
      <Lede
        before={tr('مشوارٌ يوميٌّ دفعه راكبُه مقدّماً لشهر. اعتمده فتصلك رحلاتُه قبل غيرك حين تكون متصلاً ومتاحاً —')}
        strong={tr('وأجرتُها تُقيَّد في محفظتك من اشتراكه')}
        after={tr('، فلا تستلم من الراكب شيئاً.')}
      />

      {error ? <Note tone="danger" text={error} testID="commutes-error" /> : null}

      {lists === null ? (
        error ? null : (
          <Waiting testID="commutes-loading" />
        )
      ) : (
        <>
          {lists.mine.length > 0 ? (
            <>
              <Section title={tr('مشاويرُك')} count={lists.mine.length} />
              {lists.mine.map((row) => (
                <CommuteCard key={row.id} row={row} mine note={notes[row.id]}>
                  <Button
                    testID={`commute-${row.id}-release`}
                    kind="soft"
                    label={busy === row.id ? tr('نرسل…') : tr('اعتذر عن المشوار')}
                    onPress={() => {
                      if (busy === null) release(row);
                    }}
                    disabled={busy !== null}
                    busy={busy === row.id}
                    size="md"
                  />
                </CommuteCard>
              ))}
            </>
          ) : null}

          {/* العروضُ خلف المفتاح — ومطفأً لا قسمَ يقول «لا عروض» عن خدمةٍ لا تعمل */}
          {enabled ? (
            <>
              <Section title={tr('مشاويرُ تنتظر كابتناً')} />
              {lists.offers.length === 0 ? (
                <Empty testID="commutes-empty" text={tr('لا مشاويرَ تنتظر الآن. تظهر هنا اشتراكاتُ الركّاب في سوقك حين لا يعتمدها أحد.')} />
              ) : (
                lists.offers.map((row) => {
                  const note = notes[row.id];
                  return (
                    <CommuteCard key={row.id} row={row} note={note}>
                      <Button
                        testID={`commute-${row.id}-approve`}
                        label={busy === row.id ? tr('نرسل…') : tr('اعتمد المشوار')}
                        onPress={() => {
                          if (busy === null) approve(row);
                        }}
                        disabled={busy !== null || note?.final === true}
                        busy={busy === row.id}
                        size="md"
                      />
                    </CommuteCard>
                  );
                })
              )}
            </>
          ) : lists.mine.length === 0 ? (
            <Empty testID="commutes-none" text={tr('لا مشاويرَ معتمدةً لك.')} />
          ) : null}
        </>
      )}
    </Board>
  );
}

/** بطاقةُ المشوار — الأيّامُ والمدّة، والمسارُ بنقطتيه، والوقتان، والمالُ سطران: سعرُ الرحلة المجمَّدُ وعددُها — ولا يُضرب السعرُ في العدد */
function CommuteCard({ row, mine = false, note, children }: { row: CommuteOffer; mine?: boolean; note?: { tone: 'ok' | 'danger'; text: string }; children: ReactNode }) {
  const cur = currencyLabel(row.currency);
  const times = `${tr('ذهاب')} ${row.go_time.slice(0, 5)}${row.return_time ? ` ${tr('· عودة')} ${row.return_time.slice(0, 5)}` : ''}`;
  return (
    <BoardCard
      testID={`commute-${row.id}`}
      icon="calendar"
      when={daysText(row.weekdays)}
      chip={`${dayShort(row.starts_on)} — ${dayShort(row.ends_on)}`}
      from={row.pickup_address}
      to={row.dropoff_address}
      lit={mine}
    >
      <MoneyLines first={times} second={`${formatAmount(row.price_per_ride, row.currency)} ${cur} ${tr('للرحلة ·')} ${countRides(row.rides_total)}`} />
      {children}
      {note ? <Note tone={note.tone} text={note.text} testID={`commute-${row.id}-note`} /> : null}
    </BoardCard>
  );
}
