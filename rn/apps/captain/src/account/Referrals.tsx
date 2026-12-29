// **«ادعُ واربح»** (`/account/referrals`) بمنطق `screens/Referrals.tsx` ونصوصِها حرفاً وبترتيب لوحتها: رابطُ الكابتن وQR على الجمر وزرُّ المشاركة ·
// طريقةُ الدعوة بسطرين · ملصقُ السيارة · النقاطُ عن كلِّ زبونٍ وشرطُها وسقفُها **من الإعدادات كما هي** · العدّادات · دعوةُ الكباتن النقديّة
// حين يدفع برنامجُها · ومن دعاهم وحالُهم.
//
// **وقواعدُها الأربع باقيةٌ**: الرمزُ لاتينيٌّ بلا تحويل خانات · لا يُذكر مبلغٌ ولا نقاطٌ حيث لم تُحدَّد أو لم تُشعَل · البرنامجان يُشرحان معاً ·
// والسقفُ يُعلن قبل أن يدعو.
//
// والملصقُ PDF من الخادم وصورةٌ تُرسم في الجهاز بقالب `lib/invite-sticker.ts` نفسِه. و«انسخ» بحافظة النظام (`copyText`) كما في الأصل: الرابطُ إن
// وُجد وإلا الرمز، ونسخٌ فاشلٌ لا يُبلَّغ خطأً — الرمزُ معروضٌ أمامه ويُنسخ بالضغط المطوّل.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Share } from '@capacitor/share';
import { copyText, drawSticker, fonts, radius, registerPlugin, saveDrawn, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Qr, Skeleton, Txt, qrCells, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getMyCaptainOffers, getMyInvite, getMyReferrals, getMyStickerPdf } from '@/api/endpoints';
import type { MyInvite, MyReferrals, ReferralStage } from '@/api/types';
import { POINTS, RIDES, countOf } from '@/lib/arabic-count';
import { useCountryConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { currencyLabel, digits, formatAmount } from '@/lib/utils';

type Tone = 'ok' | 'muted' | 'warn' | '';

/** أوّلُ شرطٍ ناقصٍ هو الجواب — لدعوة **كابتنٍ** (البرنامجُ النقديّ). والركّابُ حالُهم من «ادعُ واربح» نفسِها. */
function stageOf(row: ReferralStage): { text: string; tone: Tone } {
  if (row.rewarded) return { text: tr('وصلت المكافأة'), tone: 'ok' };
  if (!row.driver_approved) return { text: tr('حسابه قيد المراجعة'), tone: 'muted' };
  if (!row.has_subscription) return { text: tr('لم يشترِ اشتراكاً بعد'), tone: 'muted' };
  if (row.rides_done < row.rides_required) {
    return {
      text: tr('أكمل {0} من {1}', { 0: digits(String(row.rides_done)), 1: countOf(row.rides_required, RIDES, true) }),
      tone: 'muted',
    };
  }
  if (row.over_monthly_cap) return { text: tr('فوق سقف هذا الشهر — لن تُدفع'), tone: 'warn' };
  return { text: tr('استحقّت — المكافأة في الطريق'), tone: '' };
}

interface ReferralsProps {
  onBack: () => void;
}

/** حفظُ الملفّ في «التنزيلات» — ملحقُ التطبيق الحاليّ نفسُه (`MediaSavePlugin.java`)، وبلا إذنِ تخزين */
const mediaSave = registerPlugin<{ save(options: { data: string; fileName: string; mime: string }): Promise<{ saved: boolean; folder: string }> }>('MediaSave');

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(blob);
  });
}

export function Referrals({ onBack }: ReferralsProps) {
  const ui = useUi();
  const { user } = useSession();
  const code = useCountryConfig(user?.country_code)?.currency;
  const currency = currencyLabel(code);
  const [data, setData] = useState<MyReferrals | null>(null);
  const [invite, setInvite] = useState<MyInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteRules, setInviteRules] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState<'pdf' | 'png' | null>(null);
  /** ملصقُ السيارة: PDF يُرسم في الخادم إلى التنزيلات، والصورةُ تُرسم في الجهاز إلى المعرض */
  const sticker = async (kind: 'pdf' | 'png', inviteCode: string, url: string) => {
    setBusy(kind);
    setSaved(null);
    setError(null);
    const name = `taxo-sticker-${inviteCode}.${kind}`;
    try {
      if (kind === 'pdf') {
        const { folder } = await mediaSave.save({ data: await base64(await getMyStickerPdf(ui.scheme)), fileName: name, mime: 'application/pdf' });
        setSaved(folder);
      } else {
        await drawSticker({ name: user?.name ?? '', code: inviteCode, url, country: user?.country_code ?? 'JO' }, qrCells(url), name);
        setSaved(await saveDrawn(name, 'image/png'));
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر تنزيل الملصق'));
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    getMyCaptainOffers()
      .then((mine) => setInviteRules(mine.offers.find((offer) => offer.key === 'invite_captain')?.rules ?? null))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    getMyReferrals()
      .then(setData)
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر قراءة الدعوات')));
    getMyInvite()
      .then(setInvite)
      .catch(() => undefined);
  }, []);

  const paying = (data?.programs ?? []).filter((program) => program.enabled && Number(program.reward_amount) > 0);
  const pays = paying.length > 0;
  const cap = paying
    .map((program) => program.monthly_cap)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b)[0];
  const left = cap === undefined ? null : Math.max(0, cap - (data?.paid_this_month ?? 0));
  const link = invite?.url ?? null;
  const myCode = invite?.code || data?.code || '';
  const points = invite?.points_enabled ? invite.referral_points : 0;

  async function share() {
    if (!myCode) return;
    // TAXO باللاتينية، والرابطُ معه فيفتح تطبيقَ الراكب أو متجرَه والرمزُ مكتوب
    const text = link ? tr('نزّل TAXO وسجّل بكودي {0} — مشوارك الجاي معي: {1}', { 0: myCode, 1: link }) : tr('سجّل في TAXO برمزي {0}', { 0: myCode });
    try {
      await Share.share({ text, dialogTitle: tr('شارك الرابط') });
    } catch {
      // أُلغيت المشاركة — لا شيء يُقال
    }
  }

  const captains = (data?.referrals ?? []).filter((row) => row.referral_type === 'driver');
  const riders = invite?.friends ?? [];
  const box = [styles.card, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];
  const inkOf = (tone: Tone) => (tone === 'ok' ? ui.c.success : tone === 'warn' ? ui.c.warning : tone === 'muted' ? ui.c.muted : ui.c.text);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-referrals">
      <OrangeHeader testID="referrals-header">
        <View style={styles.head}>
          <IconButton testID="referrals-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="referrals-title">
            {tr('ادعُ واربح')}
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

        {data === null && invite === null ? (
          error ? null : (
            <View style={styles.stack} testID="referrals-loading">
              <Skeleton height={176} round={radius.card} />
              <Skeleton height={120} round={radius.card} />
              <Skeleton height={96} round={radius.card} />
            </View>
          )
        ) : (
          <>
            {/* الرابطُ وQR على الجمر — والنصُّ فوقه حبرٌ داكن */}
            <View style={[styles.hero, { backgroundColor: ui.c.accent }]} testID="referrals-card">
              {link ? <Qr testID="referrals-qr" value={link} size={132} label={tr('كود QR لرابطك')} /> : null}
              <View style={styles.heroMain}>
                <Txt v="caption" color={ui.c.headerInk}>
                  {tr('كودك لدعوة الركّاب والكباتن')}
                </Txt>
                {/* الرمزُ لاتينيٌّ بلا تحويلِ خانات — ويُنسخ بالضغط المطوّل */}
                <Txt v="title" color={ui.c.headerInk} numberOfLines={1} adjustsFontSizeToFit style={styles.code} selectable testID="referrals-code">
                  {myCode}
                </Txt>
                <Button testID="referrals-share" kind="ink" size="md" icon="share" label={tr('شارك الرابط')} onPress={share} />
                <Button
                  testID="referrals-copy"
                  kind="soft"
                  size="sm"
                  icon={copied ? 'check' : 'note'}
                  label={copied ? tr('نُسخ') : tr('انسخ')}
                  onPress={() => {
                    const text = link ?? myCode;
                    if (!text || !copyText(text)) return;
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                />
              </View>
            </View>

            {/* طريقةُ الدعوة بسطرين */}
            <View style={box} testID="referrals-how">
              <Txt v="heading" color={ui.c.text}>
                {tr('كيف تدعو')}
              </Txt>
              <Step n="1" text={tr('شارك رابطك، أو خلّي زبونك يمسح الكود من ملصق سيارتك.')} />
              <Step
                n="2"
                text={points > 0 ? tr('لمّا يسجّل ويكمّل أوّل مشوار مدفوع، بتاخذ {0}.', { 0: countOf(points, POINTS, true) }) : tr('لمّا يسجّل بكودك، بتنحسب الدعوة إلك هون.')}
              />
            </View>

            {/* ملصقُ السيارة */}
            {invite?.url ? (
              <View style={box} testID="referrals-sticker">
                <Txt v="heading" color={ui.c.text}>
                  {tr('ملصق سيارتك')}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {tr('اطبعه A5 والزقه على الشبّاك — فيه كودك واسمك.')}
                </Txt>
                <View style={styles.stickerRow}>
                  <Button testID="referrals-sticker-pdf" kind="soft" size="md" label={tr('نزّل PDF')} busy={busy === 'pdf'} disabled={busy !== null} onPress={() => void sticker('pdf', invite.code, invite.url ?? '')} style={styles.grow} />
                  <Button testID="referrals-sticker-png" kind="soft" size="md" label={tr('نزّل صورة')} busy={busy === 'png'} disabled={busy !== null} onPress={() => void sticker('png', invite.code, invite.url ?? '')} style={styles.grow} />
                </View>
                {saved ? (
                  <Txt v="label" color={ui.c.success} testID="referrals-sticker-saved">
                    {tr('حُفظ الملصق في {0}', { 0: saved })}
                  </Txt>
                ) : null}
              </View>
            ) : null}

            {/* النقاطُ عن كلِّ زبون — القيمةُ والسقفُ من إعدادات النقاط كما هي، ولا رقمَ حيث لم تُشعَل */}
            {points > 0 && invite ? (
              <View style={box} testID="referrals-points">
                <View style={styles.line}>
                  <Txt v="title" color={ui.c.accent} style={styles.num} testID="referrals-points-num">
                    {digits(String(points))}
                  </Txt>
                  <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                    {tr('نقطة عن كل زبون')}
                  </Txt>
                </View>
                <Txt v="label" color={ui.c.muted}>
                  {tr('بعد أوّل مشوار مدفوع له، {1} كم أو أكثر، من جوّال غير جوّالك، وبحدّ {0} بالشهر.', {
                    0: digits(String(invite.monthly_referral_cap)),
                    1: digits(invite.min_ride_km),
                  })}
                </Txt>
              </View>
            ) : null}

            {invite ? (
              <View style={styles.stats} testID="referrals-stats">
                <Stat testID="referrals-registered" value={digits(String(invite.registered))} label={tr('سجّلوا بكودك')} />
                <Stat testID="referrals-first-ride" value={digits(String(invite.first_ride))} label={tr('كمّلوا أوّل مشوار')} />
                <Stat testID="referrals-my-points" value={digits(String(invite.points))} label={tr('نقاطك من الدعوات')} />
              </View>
            ) : null}

            {/* دعوةُ الكباتن النقديّة كما كانت — حين يدفع برنامجُها، والسقفُ قبل أن يدعو */}
            {pays && data ? (
              <>
                <Txt v="heading" color={ui.c.text}>
                  {tr('ولدعوة الكباتن مكافأة')}
                </Txt>
                <View style={box} testID="referrals-programs">
                  {data.programs
                    .filter((program) => program.referral_type === 'driver')
                    .map((program) => (
                      <View key={program.referral_type} style={styles.line}>
                        <Tile icon="rides" />
                        <View style={styles.grow}>
                          <Txt v="label" color={ui.c.text} style={styles.strong}>
                            {tr('سجّل كابتناً')}
                          </Txt>
                          <Txt v="caption" color={ui.c.muted}>
                            {tr('يُعتمد حسابه ويشتري اشتراكاً ويُكمل {0}', { 0: countOf(program.required_rides, RIDES, true) })}
                          </Txt>
                          {Number(program.female_bonus_amount) > 0 ? (
                            <Txt v="caption" color={ui.c.muted}>
                              {`${tr('وإن كانت سائقةً موثَّقة:')} ${formatAmount(program.female_total_amount, code)} ${currency} ${tr('— الأساسُ وعلاوتُه معاً')}`}
                            </Txt>
                          ) : null}
                        </View>
                        {program.enabled && Number(program.reward_amount) > 0 ? (
                          <Amount value={formatAmount(program.reward_amount, code)} currency={currency} />
                        ) : (
                          <Txt v="label" color={ui.c.muted}>
                            —
                          </Txt>
                        )}
                      </View>
                    ))}
                  {cap !== undefined ? (
                    <Txt v="caption" color={left === 0 ? ui.c.warning : ui.c.muted} testID="referrals-cap">
                      {left === 0
                        ? tr('بلغتَ سقفَ هذا الشهر ({0}). ما يُسجَّل بعده يبقى منسوباً لك ولا يُدفع حتى الشهر القادم.', { 0: digits(String(cap)) })
                        : tr('سقفُ هذا الشهر {0} إحالات — بقي لك {1}.', { 0: digits(String(cap)), 1: digits(String(left)) })}
                    </Txt>
                  ) : null}
                  <Txt v="caption" color={ui.c.muted} testID="referrals-total">
                    {`${tr('مجموع ما وصلك:')} ${formatAmount(data.total_rewarded, code)} ${currency}`}
                  </Txt>
                </View>
              </>
            ) : inviteRules ? (
              <View style={box} testID="referrals-rules">
                <Txt v="heading" color={ui.c.text}>
                  {tr('ولدعوة الكباتن')}
                </Txt>
                <Txt v="label" color={ui.c.muted}>
                  {inviteRules}
                </Txt>
              </View>
            ) : null}

            {/* من دعوتَهم وحالُهم — الركّابُ بالاسم الأوّل وحدَه، والكباتنُ بمرحلتهم */}
            <Txt v="heading" color={ui.c.text}>
              {tr('من دعوتَهم')}
            </Txt>
            {riders.length === 0 && captains.length === 0 ? (
              <Txt v="label" color={ui.c.muted} testID="referrals-none">
                {tr('لم يسجّل أحدٌ بكودك بعد.')}
              </Txt>
            ) : (
              <View style={box} testID="referrals-rows">
                {riders.map((friend, index) => (
                  <View key={`r${index}`} style={styles.line} testID={`referrals-rider-${index}`}>
                    <Tile icon="account" />
                    <View style={styles.grow}>
                      <Txt v="label" color={ui.c.text} style={styles.strong} numberOfLines={1}>
                        {friend.name || tr('راكب')}
                      </Txt>
                      <Txt v="caption" color={ui.c.muted}>
                        {tr('راكب')}
                      </Txt>
                    </View>
                    <View style={[styles.chip, { backgroundColor: friend.state === 'first_ride' ? ui.c.successSoft : ui.c.sunken }]}>
                      <Txt v="caption" color={friend.state === 'first_ride' ? ui.c.success : ui.c.muted} style={styles.strong}>
                        {friend.state === 'first_ride'
                          ? friend.points > 0
                            ? tr('كمّل أوّل مشوار · +{0}', { 0: digits(String(friend.points)) })
                            : tr('كمّل أوّل مشوار')
                          : tr('سجّل')}
                      </Txt>
                    </View>
                  </View>
                ))}
                {captains.map((row) => {
                  const where = stageOf(row);
                  return (
                    <View key={row.id} style={styles.line} testID={`referrals-captain-${row.id}`}>
                      <Tile icon="rides" />
                      <View style={styles.grow}>
                        <Txt v="label" color={inkOf(where.tone)} style={styles.strong}>
                          {where.text}
                        </Txt>
                        <Txt v="caption" color={ui.c.muted}>
                          {tr('كابتن')}
                        </Txt>
                      </View>
                      {row.rewarded && row.reward_amount ? (
                        <Amount value={formatAmount(row.reward_amount, code)} currency={row.reward_currency ? currencyLabel(row.reward_currency) : currency} />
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

function Step({ n, text }: { n: string; text: string }) {
  const ui = useUi();
  return (
    <View style={styles.step}>
      <View style={[styles.stepN, { backgroundColor: ui.c.sunken }]}>
        <Txt v="caption" color={ui.c.text} style={styles.num}>
          {n}
        </Txt>
      </View>
      <Txt v="label" color={ui.c.text} style={styles.grow}>
        {text}
      </Txt>
    </View>
  );
}

function Stat({ testID, value, label }: { testID: string; value: string; label: string }) {
  const ui = useUi();
  return (
    <View style={[styles.stat, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} testID={testID}>
      <Txt v="heading" color={ui.c.text} style={styles.num}>
        {value}
      </Txt>
      <Txt v="caption" color={ui.c.muted} center>
        {label}
      </Txt>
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
  stickerRow: { flexDirection: 'row', gap: space.lg },
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.xxl },
  card: { borderRadius: radius.card, borderWidth: 1, padding: space.xxl, gap: space.lg },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.xxl, borderRadius: radius.card, padding: space.xxl },
  heroMain: { flex: 1, minWidth: 0, gap: space.md },
  code: { fontFamily: fonts.num, writingDirection: 'ltr', letterSpacing: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  pair: { flexDirection: 'row', gap: space.md },
  strong: { fontFamily: fonts.bold },
  num: { fontFamily: fonts.num },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, borderRadius: radius.field, padding: space.lg },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  stepN: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, alignItems: 'center', gap: space.sm, borderRadius: radius.card, borderWidth: 1, paddingVertical: space.xxl, paddingHorizontal: space.md },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: 4 },
  amount: { alignItems: 'flex-end' },
});
