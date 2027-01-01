// **سؤالٌ واحدٌ بضغطة** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، ١): «لماذا؟» بعد رفضٍ أو إلغاء، و«هل سمعت صوت الطلب؟» لمن فاته — يُتخطّى، ولا أثرَ له على حسابه.
// لا يظهر فوق طلبٍ ولا رحلةٍ ولا لعبة (`calm`)، وطلبٌ جديدٌ يطويه بلا أن يُحسب تخطّياً.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { radius, space } from '@taxo/core';
import { Button, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { type OfferQuestionData, type OfferWhy, alreadySaid, answerOffer, listenWhy, readQuestion } from './log';

export function useWhyTexts(): { why: OfferWhy; text: string }[] {
  const ui = useUi();
  return [
    { why: 'far', text: ui.pick('الراكب بعيد', 'Client trop loin') },
    { why: 'low_fare', text: ui.pick('الأجرة قليلة', 'Tarif trop bas') },
    { why: 'destination', text: ui.pick('الوجهة لا تناسبني', 'Destination peu pratique') },
    { why: 'busy', text: ui.pick('مشغول الآن', 'Occupé pour le moment') },
    { why: 'other', text: ui.pick('سبب آخر', 'Autre raison') },
  ];
}

export function OfferQuestion({ calm }: { calm: boolean }) {
  const ui = useUi();
  const texts = useWhyTexts();
  const [question, setQuestion] = useState<OfferQuestionData | null>(null);
  const done = useRef(new Set<string>());

  useEffect(
    () =>
      listenWhy((next) => {
        if (!done.current.has(next.rideId)) setQuestion(next);
      }),
    [],
  );
  // **عند فتح التطبيق والعودة إليه** — ما رُفض من بطاقة أندرويد خارجَ التطبيق، وما فات وقتُه
  useEffect(() => {
    if (!calm) {
      // طلبٌ أو رحلةٌ أو صفحة ⇒ يُطوى السؤال، ويُقرأ من الخادم حين تهدأ — عن آخر عرضٍ وحدَه لا عمّا مضى
      setQuestion(null);
      return undefined;
    }
    let live = true;
    const read = () => {
      readQuestion()
        .then((next) => {
          if (live && next && !done.current.has(next.rideId) && !alreadySaid(next.rideId)) setQuestion((now) => now ?? next);
        })
        .catch(() => undefined);
    };
    const timer = setTimeout(read, 1500);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') read();
    });
    return () => {
      live = false;
      clearTimeout(timer);
      sub.remove();
    };
  }, [calm]);

  const answer = useCallback(
    (value: { reason?: OfferWhy; heard?: boolean }) => {
      if (!question) return;
      done.current.add(question.rideId);
      void answerOffer(question.rideId, value);
      setQuestion(null);
    },
    [question],
  );

  const heard = question?.kind === 'heard';
  const title = heard
    ? ui.pick('فاتك طلب. هل سمعت صوته؟', 'Une demande vous a échappé. L’avez-vous entendue ?')
    : question?.cancelled
      ? ui.pick('لماذا ألغيت؟', 'Pourquoi avez-vous annulé ?')
      : ui.pick('لماذا رفضت الطلب؟', 'Pourquoi avoir refusé ?');
  return (
    <Sheet open={question !== null && calm} onClose={() => answer({})} title={title} testID="offer-question">
      <View style={styles.body}>
        {heard ? (
          <View style={styles.pair}>
            <View style={styles.grow}>
              <Button testID="offer-heard-yes" label={ui.pick('نعم', 'Oui')} size="md" onPress={() => answer({ heard: true })} />
            </View>
            <View style={styles.grow}>
              <Button testID="offer-heard-no" label={ui.pick('لا', 'Non')} kind="ink" size="md" onPress={() => answer({ heard: false })} />
            </View>
          </View>
        ) : (
          <View style={styles.list}>
            {texts.map(({ why, text }) => (
              <Press key={why} testID={`offer-why-${why}`} label={text} onPress={() => answer({ reason: why })} style={[styles.reason, { backgroundColor: ui.c.sunken }]}>
                <Txt style={styles.text}>{text}</Txt>
              </Press>
            ))}
          </View>
        )}
        <Txt v="caption" color={ui.c.muted} style={styles.note}>
          {ui.pick('جوابك لا يؤثر على حسابك.', 'Votre réponse n’affecte pas votre compte.')}
        </Txt>
        <Button testID="offer-question-skip" label={ui.pick('تخطَّ', 'Ignorer')} kind="ghost" size="md" onPress={() => answer({})} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingBottom: space.md },
  pair: { flexDirection: 'row', gap: space.sm },
  grow: { flex: 1 },
  list: { gap: space.sm },
  reason: { minHeight: 52, borderRadius: radius.button, paddingHorizontal: space.lg, justifyContent: 'center' },
  text: { fontSize: 16, lineHeight: 24 },
  note: { textAlign: 'center' },
});
