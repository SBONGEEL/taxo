// **«المساعدة والدعم»** (`/account/help`) بمنطق `screens/t2/HelpT2.tsx` ونصوصِها: بريدُ الدعم والأسئلةُ الشائعةُ من إعدادات الموقع
// (`GET /public/site` — يكتبها المشرف، ولا سؤالَ في الشيفرة)، و«طلباتي» داخل التطبيق، وواتساب دولته إن ضُبط رقمُه.
//
// **ولا شيءَ يُرسم بلا مصدر**: بلا بريدٍ لا بطاقةَ بريد، وبلا أسئلةٍ منشورةٍ لا عنوانَ فوق قائمةٍ فارغة، وسببُ التعثّر يُقال بنصّ الطلب
// نفسِه ومعه «أعد المحاولة». والسؤالُ زرٌّ يفتح جوابَه — واحدٌ في المرّة، والأوّلُ مفتوح.
//
// **ما لم يُبنَ بعدُ ويُقال**: «جولة في التطبيق».

import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, IconButton, LineIcon, type LineName, OrangeHeader, Press, Skeleton, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { getSiteHelp } from '@/api/endpoints';
import type { FaqItem } from '@/api/types';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useSupportWhatsapp } from '@/lib/support';

interface HelpData {
  email: string;
  faq: FaqItem[];
}

/** الترتيبُ من الحقل لا من موضع العنصر، ولا يُرسم سؤالٌ بلا جواب ولا جوابٌ بلا سؤال */
function readable(faq: FaqItem[]): FaqItem[] {
  return faq
    .filter((item) => item.q.trim() && item.a.trim())
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (a.item.order ?? a.index) - (b.item.order ?? b.index) || a.index - b.index)
    .map(({ item }) => item);
}

export interface HelpProps {
  onBack: () => void;
  /** «طلباتي» — محادثاتُه مع الدعم */
  onSupport: () => void;
  onUnbuilt: (title: string) => void;
}

export function Help({ onBack, onSupport, onUnbuilt }: HelpProps) {
  const ui = useUi();
  const [help, setHelp] = useState<HelpData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // سؤالٌ واحدٌ مفتوحٌ في المرّة — والأوّلُ كما رُسم
  const [open, setOpen] = useState<number | null>(0);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getSiteHelp()
      .then((site) => setHelp({ email: site.support_email.trim(), faq: readable(site.faq) }))
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tr('تعذّر تحميل المساعدة')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const mail = help?.email ? `mailto:${help.email}` : null;
  const { user } = useSession();
  // «تواصل معنا» على واتساب — رقمُ دولتك من اللوحة، وبلا رقمٍ لا زرّ
  const whatsapp = useSupportWhatsapp(user?.country_code);
  const list = [styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }];

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-help">
      <OrangeHeader testID="help-header">
        <View style={styles.head}>
          <IconButton testID="help-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="help-title">
            {tr('المساعدة والدعم')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* جولةُ التطبيق تُفتح ثانيةً من هنا — قبل الأسئلة: من يسأل «كيف» يبدأ بها */}
        <View style={list}>
          <Door testID="help-tour" icon="flag" title={tr('جولة في التطبيق')} onPress={() => onUnbuilt(tr('جولة في التطبيق'))} />
        </View>

        {error ? (
          <View style={styles.block} testID="help-error">
            <View style={[styles.alert, { backgroundColor: ui.c.dangerSoft }]}>
              <LineIcon name="alert" size={18} color={ui.c.danger} />
              <Txt v="label" color={ui.c.danger} style={styles.grow}>
                {error}
              </Txt>
            </View>
            <Button testID="help-retry" label={tr('أعد المحاولة')} kind="soft" size="md" disabled={loading} onPress={load} />
          </View>
        ) : null}

        <View style={list}>
          {/* طلباتي — محادثةٌ مع فريق الدعم داخل التطبيق، ومعها المفقوداتُ والشكاوى */}
          <Door testID="help-tickets" icon="chat" title={tr('طلباتي')} sub={tr('محادثاتك مع الدعم والمفقودات والشكاوى')} onPress={onSupport} />
          {whatsapp ? (
            <Door
              testID="help-whatsapp"
              icon="chat"
              title={tr('تواصل معنا على واتساب')}
              sub={tr('فريقُ الدعم يردّ عليك هناك')}
              onPress={() => void Linking.openURL(whatsapp).catch(() => undefined)}
            />
          ) : null}
          {mail && help ? (
            // العنوانُ لاتينيٌّ يُقرأ من اليسار — ويُملى حرفاً بحرف
            <Door testID="help-mail" icon="note" title={tr('راسل فريق الدعم')} sub={help.email} subLtr onPress={() => void Linking.openURL(mail).catch(() => undefined)} />
          ) : null}
        </View>

        {loading && !help ? (
          <View style={styles.block} testID="help-loading">
            <Skeleton height={56} round={radius.card} />
            <Skeleton height={56} round={radius.card} />
          </View>
        ) : null}

        {help && help.faq.length > 0 ? (
          <View style={styles.block}>
            <Txt v="label" color={ui.c.muted} style={styles.strong}>
              {tr('الأسئلة الشائعة')}
            </Txt>
            <View style={list} testID="help-faq">
              {help.faq.map((item, index) => {
                const expanded = open === index;
                return (
                  <View key={`${index}-${item.q}`} style={index > 0 ? [styles.faqItem, { borderTopColor: ui.c.line }] : null}>
                    <Press testID={`help-q-${index}`} label={item.q} selected={expanded} onPress={() => setOpen(expanded ? null : index)} style={styles.faqQ}>
                      <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                        {item.q}
                      </Txt>
                      <View style={expanded ? styles.flipped : null}>
                        <LineIcon name="chevrons" size={16} color={ui.c.muted} />
                      </View>
                    </Press>
                    {expanded ? (
                      <Txt v="label" color={ui.c.muted} style={styles.faqA} testID={`help-a-${index}`}>
                        {item.a}
                      </Txt>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** بابٌ من أبواب المساعدة: أيقونةٌ وعنوانٌ وسطرٌ تحته وسهم */
function Door({ testID, icon, title, sub, subLtr, onPress }: { testID: string; icon: LineName; title: string; sub?: string; subLtr?: boolean; onPress: () => void }) {
  const ui = useUi();
  return (
    <Press testID={testID} label={title} onPress={onPress} style={styles.row}>
      <View style={[styles.tile, { backgroundColor: ui.c.sunken }]}>
        <LineIcon name={icon} size={18} color={ui.c.text} />
      </View>
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {title}
        </Txt>
        {sub ? (
          <Txt v="caption" color={ui.c.muted} style={subLtr ? styles.ltr : null} testID={`${testID}-sub`}>
            {sub}
          </Txt>
        ) : null}
      </View>
      <LineIcon name="forward" size={16} color={ui.c.muted} />
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xl, paddingBottom: space.section },
  block: { gap: space.md },
  strong: { fontFamily: fonts.bold },
  ltr: { textAlign: 'left', writingDirection: 'ltr' },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.card, padding: space.xl },
  faqItem: { borderTopWidth: 1 },
  faqQ: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.xl, minHeight: 56 },
  faqA: { paddingHorizontal: space.xxl, paddingBottom: space.xl },
  flipped: { transform: [{ rotate: '180deg' }] },
});
