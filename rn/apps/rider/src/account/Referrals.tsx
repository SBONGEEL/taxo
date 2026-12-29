// **«ادعُ صديقك»** (`/account/referrals`) بمنطق `screens/Referrals.tsx` ونصوصِها حرفاً: رمزي على بطاقة الحبر بزرَّي «انسخ» و«شارك»،
// ثمّ البرنامجان معاً (راكبٌ وكابتن) حين يدفع أحدُهما، والسقفُ قبل أن يدعو، ومجموعُ ما وصل — وإلا «كيف تعمل» بشروط العرض الحيّة من لوحة
// العروض — ثمّ من سجّل برمزه وأين وصل.
//
// **وقواعدُها الأربع باقية**: الرمزُ لاتينيٌّ بحروفٍ متباعدة · لا يُذكر مبلغٌ حيث لم يُحدَّد (`reward_amount === 0` = «لم يُقرَّر» لا «صفر») ·
// البرنامجان يُشرحان معاً · والسقفُ يُعلن قبل الدعوة، ومن تجاوزه يرى إحالتَه **مسجَّلةً وموسومةً** بأنها فوقه.
//
// **المشاركة** بـ`lib/invite.shareInvite` المنقولةِ حرفاً (رسالةٌ تحمل رابطَ الدعوة عبر ورقة النظام). **و«انسخ»** بحافظة النظام (`copyText`)،
// ونسخٌ فاشلٌ لا يُبلَّغ خطأً: الرمزُ معروضٌ أمامه ويُنسخ بالضغط المطوّل.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { copyText, fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyReferrals, getMyRiderOffers } from '@/api/endpoints';
import type { MyReferrals, ReferralStage } from '@/api/types';
import { RIDES, countOf } from '@/lib/arabic-count';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { shareInvite } from '@/lib/invite';
import { useSession } from '@/lib/session';
import { currencyLabel, formatAmount, formatMoney } from '@/lib/utils';

import { Blank } from './Blank';

type Tone = 'ok' | 'muted' | 'warn' | 'ink';

/** أوّلُ شرطٍ ناقصٍ هو الجواب — وسردُ الثلاثة يخفي المطلوبَ الآن. والنبرةُ معناه: نجاحٌ · انتظار · تنبيه · حبر. */
function stageOf(row: ReferralStage): { text: string; tone: Tone } {
  if (row.rewarded) return { text: tr('وصلت المكافأة'), tone: 'ok' };
  if (row.referral_type === 'driver') {
    if (!row.driver_approved) return { text: tr('حسابه قيد المراجعة'), tone: 'muted' };
    if (!row.has_subscription) return { text: tr('لم يشترِ اشتراكاً بعد'), tone: 'muted' };
  }
  if (row.rides_done < row.rides_required) {
    return { text: tr('أكمل {0} من {1}', { 0: row.rides_done, 1: countOf(row.rides_required, RIDES, true) }), tone: 'muted' };
  }
  // فوق السقف يُقال، لا يُصمت عنه: «مستحقّة ولن تُدفع» حقيقةٌ يملكها صاحبُها
  if (row.over_monthly_cap) return { text: tr('فوق سقف هذا الشهر — لن تُدفع'), tone: 'warn' };
  return { text: tr('استحقّت — المكافأة في الطريق'), tone: 'ink' };
}

export function Referrals({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { user } = useSession();
  // عملةُ دولة الحساب من `/config` لا من شرطٍ بدولتين
  const currency = useCountryConfig(user?.country_code)?.currency;
  const [data, setData] = useState<MyReferrals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // شروطُ الدعوة الحيّة من لوحة العروض: «ادعُ صديقاً» كما حرّره المالك — لا نصٌّ مكتوبٌ هنا يبلى حين تتغيّر القيمة
  const [inviteRules, setInviteRules] = useState<string | null>(null);
  useEffect(() => {
    getMyRiderOffers()
      .then((mine) => setInviteRules(mine.offers.find((offer) => offer.key === 'invite_friend')?.rules ?? null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    getMyReferrals()
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الإحالات')));
  }, []);

  // شرطان لا شرط — نفسُ `referrals.policy_for(...).pays` في الخلفيّة
  const paying = (data?.programs ?? []).filter((program) => program.enabled && Number(program.reward_amount) > 0);
  const pays = paying.length > 0;
  // والسقفُ يُقرأ من البرنامج الذي يدفع، وإن دفع الاثنان فأصغرُهما هو القيدُ الفعليّ
  const cap = paying
    .map((program) => program.monthly_cap)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b)[0];
  const left = cap === undefined ? null : Math.max(0, cap - (data?.paid_this_month ?? 0));

  function flash() {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function copy() {
    if (!data) return;
    if (copyText(data.code)) flash();
  }

  async function share() {
    if (!data) return;
    // الرسالةُ تحمل رابطَ الدعوة — يفتح التطبيقَ ورمزُه مكتوب، أو المتجرَ ورمزُه معه
    const outcome = await shareInvite(data.code);
    if (outcome === 'copied') flash();
  }

  const box = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const inkOf = (tone: Tone) => (tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : tone === 'muted' ? ui.c.muted : ui.c.text);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-referrals">
      <OrangeHeader testID="referrals-header">
        <View style={styles.head}>
          <IconButton testID="referrals-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="referrals-title">
            {tr('ادعُ صديقك')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="referrals-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {error}
            </Txt>
          </View>
        ) : null}

        {data === null ? (
          error ? null : (
            <View style={styles.stack} testID="referrals-loading">
              <Skeleton height={168} round={radius.card} />
              <Skeleton height={120} round={radius.card} />
            </View>
          )
        ) : (
          <>
            {/* الرمزُ على بطاقة الحبر — لاتينيٌّ بحروفٍ متباعدة، ويُنسخ بالضغط المطوّل */}
            <View style={[styles.hero, { backgroundColor: ui.c.ink, borderColor: ui.c.inkBorder }]} testID="referrals-card">
              <Txt v="caption" color={ui.c.onInk} style={styles.dim}>
                {tr('رمز الدعوة الخاص بك')}
              </Txt>
              <Txt v="display" color={ui.c.onInk} numberOfLines={1} adjustsFontSizeToFit style={styles.code} selectable testID="referrals-code">
                {data.code}
              </Txt>
              <View style={styles.pair}>
                <View style={styles.grow}>
                  <Button testID="referrals-copy" kind="primary" size="md" icon={copied ? 'check' : 'note'} label={copied ? tr('نُسخ') : tr('انسخ')} onPress={copy} />
                </View>
                <View style={styles.grow}>
                  <Button testID="referrals-share" kind="soft" size="md" icon="share" label={tr('شارك')} onPress={share} />
                </View>
              </View>
            </View>

            {pays ? (
              <>
                <Txt v="label" color={ui.c.muted} style={styles.group}>
                  {tr('رمزك واحدٌ، والمكافأةُ بحسب من يسجّل به')}
                </Txt>
                <View style={box} testID="referrals-programs">
                  {data.programs.map((program) => {
                    const active = program.enabled && Number(program.reward_amount) > 0;
                    const isDriver = program.referral_type === 'driver';
                    return (
                      <View key={program.referral_type} style={styles.line} testID={`referrals-program-${program.referral_type}`}>
                        <Tile icon={isDriver ? 'rides' : 'account'} />
                        <View style={styles.grow}>
                          <Txt v="label" color={ui.c.text} style={styles.strong}>
                            {isDriver ? tr('سجّل كابتناً') : tr('سجّل راكباً')}
                          </Txt>
                          <Txt v="caption" color={ui.c.muted}>
                            {isDriver
                              ? tr('يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}', { 0: countOf(program.required_rides, RIDES, true) })
                              : tr('يُكمل {0}', { 0: countOf(program.required_rides, RIDES, true) })}
                          </Txt>
                          {/* العلاوةُ بجانب الأساس بجملةٍ تقول المُحصَّل */}
                          {isDriver && Number(program.female_bonus_amount) > 0 ? (
                            <Txt v="caption" color={ui.c.muted}>
                              {`${tr('وإن كانت سائقةً موثَّقة:')} ${formatMoney(program.female_total_amount, currency)} ${tr('— الأساسُ وعلاوتُه معاً')}`}
                            </Txt>
                          ) : null}
                        </View>
                        {active ? (
                          <Amount value={formatAmount(program.reward_amount, currency ?? '')} currency={currencyLabel(currency ?? '')} />
                        ) : (
                          <Txt v="label" color={ui.c.muted}>
                            —
                          </Txt>
                        )}
                      </View>
                    );
                  })}
                </View>

                {/* السقفُ قبل أن يدعو */}
                {cap !== undefined ? (
                  <View style={[styles.note, { backgroundColor: left === 0 ? ui.c.warningSoft : ui.c.sunken }]} testID="referrals-cap">
                    <Txt v="label" color={ui.c.text} style={styles.grow}>
                      {left === 0
                        ? tr('بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.', { 0: cap })
                        : tr('سقفُ هذا الشهر {0} دعوات — بقي لك {1}.', { 0: cap, 1: left ?? 0 })}
                    </Txt>
                  </View>
                ) : null}

                <View style={[styles.note, { backgroundColor: ui.c.sunken }]} testID="referrals-total">
                  <Txt v="label" color={ui.c.text} style={styles.grow}>
                    {`${tr('مجموع ما وصلك:')} ${formatMoney(data.total_rewarded, currency)}`}
                  </Txt>
                </View>
              </>
            ) : (
              <>
                <Txt v="label" color={ui.c.muted} style={styles.group}>
                  {tr('كيف تعمل')}
                </Txt>
                <View style={box} testID="referrals-how">
                  <Txt v="label" color={ui.c.text} testID={inviteRules ? 'invite-rules' : 'invite-general'}>
                    {inviteRules ?? tr('شارك رمزك مع من تدعوه، فيكتبه عند التسجيل. وتُسجَّل الدعوةُ في حسابك من الآن — والمكافأةُ تُعلن هنا متى حُدِّدت.')}
                  </Txt>
                </View>
              </>
            )}

            <Txt v="label" color={ui.c.muted} style={styles.group}>
              {tr('من سجّل برمزك')}
            </Txt>
            {data.referrals.length === 0 ? (
              <Blank testID="referrals-none" icon="group" title={tr('لم يسجّل أحدٌ برمزك بعد')} />
            ) : (
              <View style={box} testID="referrals-rows">
                {data.referrals.map((row) => {
                  const where = stageOf(row);
                  return (
                    <View key={row.id} style={styles.line} testID={`referrals-row-${row.id}`}>
                      <Tile icon={row.referral_type === 'driver' ? 'rides' : 'account'} />
                      <View style={styles.grow}>
                        <Txt v="label" color={inkOf(where.tone)} style={styles.strong}>
                          {where.text}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted}>
                          {row.referral_type === 'driver' ? tr('كابتن') : tr('راكب')}
                        </Txt>
                      </View>
                      {row.rewarded && row.reward_amount ? (
                        <Amount
                          value={formatAmount(row.reward_amount, row.reward_currency ?? currency ?? '')}
                          currency={currencyLabel(row.reward_currency ?? currency ?? '')}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Tile({ icon }: { icon: LineName }) {
  const ui = useUi();
  return (
    <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
      <LineIcon name={icon} size={18} color={ui.c.text} />
    </View>
  );
}

/** المبلغُ بخطّين: الرقمُ بخطّ الأرقام، والعملةُ صغيرةً خافتة — والرقمُ من الخلفيّة كما وصل. */
function Amount({ value, currency }: { value: string; currency: string }) {
  const ui = useUi();
  return (
    <View style={styles.amount}>
      <Txt v="label" color={ui.c.text} style={styles.num}>
        {value}
      </Txt>
      <Txt v="caption" color={ui.c.muted}>
        {currency}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.lg, paddingBottom: space.section },
  stack: { gap: space.xxl },
  group: { marginTop: space.lg, fontFamily: fonts.bold },
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: space.xxl, paddingVertical: space.lg, gap: space.lg },
  hero: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  dim: { opacity: 0.8 },
  code: { fontFamily: fonts.num, writingDirection: 'ltr', letterSpacing: 4, textAlign: 'center' },
  pair: { flexDirection: 'row', gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 52 },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  amount: { alignItems: 'flex-end' },
});
