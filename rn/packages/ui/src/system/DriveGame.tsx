// **لعبةُ القيادة** (أوامرُ المالك ٢٨/١٢ السابعَ عشر والثامنَ عشر، و٢٩/١٢ ليلاً ثالثاً) — تُفتح من سيّارة الرأس، بلا إنترنتٍ ولا مالٍ ولا نقاط.
//
// صفحةٌ واحدةٌ مجموعةٌ في التطبيق (`packages/core/game`) تعمل في متصفّحٍ داخليّ **يُنشأ حين تُفتح ويُهدم حين تُغلق**: لا يمسّ فتحَ التطبيق،
// ولا يبقى منه شيءٌ يعمل بعدها. **وصاحبُ الشاشة يقرّر متى تُغلق** (طلبٌ واردٌ، رحلةٌ، سيّارةٌ تتحرّك)؛ وما يعلوها يوقفها فيُسمع ويُقرأ.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { IS_TRIAL, elevation, space } from '@taxo/core';

import { Button, Press, Txt } from './primitives';
import { useUi } from './theme';

const KEY = 'taxo.drive';
/** رأى الشرحَ أو تخطّاه — أوّلَ مرّةٍ وحدَها */
const COACHED = 'taxo.drive.coached';

interface Props {
  onClose: () => void;
  /** ما يعلو اللعبةَ الآن (قبِل الكابتن، وصل…) — توقف اللعبةُ وتظهر بطاقتُه، وزرُّها يعيد إلى الرحلة */
  interrupt?: { key: string; title: string } | null;
  /** شيءٌ آخرُ فوقها (مكالمة) — توقف وحدَها */
  hold?: boolean;
  /** لم تعمل — سببٌ فنّيٌّ قصيرٌ يُعدّ في «الأعطال»، بلا شيءٍ عن صاحبه */
  onProblem?: (reason: string) => void;
  /** تطبيقُ الكابتن — يقول له الشرحُ إن طلباً حقيقيّاً يغلقها فوراً */
  captain?: boolean;
}

/** ما بعده يُقال «لم تعمل» — أبطأُ هاتفٍ قِيس يجهّزها في ٤ ثوانٍ */
const READY_MS = 15_000;

export function DriveGame({ onClose, interrupt = null, hold = false, onProblem, captain = false }: Props) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  /** **كلُّ ضغطةٍ لها جواب** (أمرُ المالك ٣١/١٢): ما فشل يُعاد مرّةً وحدَه، ثمّ يُقال — كان يُغلقها بصمتٍ فتُقرأ الضغطةُ «لا تعمل» */
  const [turn, setTurn] = useState(0);
  const [failed, setFailed] = useState(false);
  const problem = useRef(onProblem);
  problem.current = onProblem;
  const spent = useRef(-1);
  const fail = useCallback(
    (reason: string) => {
      // المحاولةُ الواحدةُ قد تقول فشلَها مرّتين (خطأُ الصفحة ثمّ سقوطُ العمليّة)
      if (spent.current === turn) return;
      spent.current = turn;
      problem.current?.(`${reason}_${Math.min(turn, 9)}`);
      setReady(false);
      if (turn % 2 === 0) setTurn(turn + 1);
      else setFailed(true);
    },
    [turn],
  );
  useEffect(() => {
    if (ready || failed) return undefined;
    const timer = setTimeout(() => fail('timeout'), READY_MS);
    return () => clearTimeout(timer);
  }, [ready, failed, fail]);
  /** بطاقةٌ أُغلقت بـ«أكمل اللعب» — لا تعود هي نفسُها؛ وما كان معروفاً لحظةَ فتح اللعبة لا يقطعها */
  const [passed, setPassed] = useState<string | null>(interrupt?.key ?? null);
  const [away, setAway] = useState(false);
  const shown = interrupt && interrupt.key !== passed ? interrupt : null;

  const html = useMemo(() => {
    // **الصفحةُ تُقرأ حين تُفتح اللعبةُ لا حين يُفتح التطبيق**
    const { GAME_HTML } = require('@taxo/core/game/html') as { GAME_HTML: string };
    let saved = '{}';
    // **الشرحُ لمن لم يلعب قطّ** — ومن أكمل توصيلةً قبل أن يوجد الشرحُ يعرف ما فيه
    let coach = false;
    try {
      const kept = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as { done?: number };
      saved = JSON.stringify(kept);
      coach = !kept.done && !globalThis.localStorage?.getItem(COACHED);
    } catch {
      saved = '{}';
    }
    return GAME_HTML.replace('/*TAXO_GAME*/', () => `window.TAXO_GAME={saved:${saved.replace(/</g, '\\u003c')},top:${Math.round(insets.top)},bottom:${Math.round(insets.bottom)},lang:'${ui.french ? 'fr' : 'ar'}',captain:${captain ? 'true' : 'false'},coach:${coach ? 'true' : 'false'}};`);
    // الحشوةُ والمحفوظُ كما كانا لحظةَ الفتح
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const still = away || hold || shown !== null;
  useEffect(() => {
    if (ready) web.current?.injectJavaScript(`window.taxoGame&&taxoGame.hold(${still ? 'true' : 'false'});true;`);
  }, [ready, still]);

  // **نسخةُ التجربة وحدَها**: لوحُ «لم تعمل» يُرى على هاتفٍ تعمل فيه — فشلٌ يُطلب من خارج التطبيق
  useEffect(() => {
    if (!IS_TRIAL) return undefined;
    const broken = () => fail('trial');
    globalThis.addEventListener('taxo-trial-gamefail', broken);
    return () => globalThis.removeEventListener('taxo-trial-gamefail', broken);
  }, [fail]);

  // **نسخةُ التجربة وحدَها**: القائدُ الآليُّ في اللعبة نفسِها — رحلةٌ كاملةٌ على الهاتف بلا يدٍ على المقود
  useEffect(() => {
    if (!IS_TRIAL || !ready) return undefined;
    const drive = () => web.current?.injectJavaScript("window.taxoGame&&taxoGame.auto(true);document.querySelector('.bub button')?.click();true;");
    globalThis.addEventListener('taxo-trial-drive', drive);
    return () => globalThis.removeEventListener('taxo-trial-drive', drive);
  }, [ready]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setAway(next !== 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let message: { type?: string; saved?: unknown; reason?: unknown };
      try {
        message = JSON.parse(event.nativeEvent.data) as typeof message;
      } catch {
        return;
      }
      if (message.type === 'close') onClose();
      else if (message.type === 'ready') setReady(true);
      else if (message.type === 'failed') fail(typeof message.reason === 'string' ? message.reason : 'page');
      else if (message.type === 'coached') {
        try {
          globalThis.localStorage?.setItem(COACHED, '1');
        } catch {
          // لم يُحفظ — يراه مرّةً أخرى
        }
      } else if (message.type === 'saved') {
        try {
          globalThis.localStorage?.setItem(KEY, JSON.stringify(message.saved));
        } catch {
          // نجومٌ لم تُحفظ — واللعبةُ تمضي
        }
      }
    },
    [onClose, fail],
  );

  return (
    <View style={styles.root} testID="drive-game">
      {failed ? null : (
      <WebView<object>
        key={turn}
        ref={web}
        source={{ html }}
        style={styles.web}
        onMessage={onMessage}
        originWhitelist={['about:blank']}
        // لا بابَ منها إلى أيِّ مكان
        onShouldStartLoadWithRequest={(request) => request.url === 'about:blank' || request.url.startsWith('data:')}
        setSupportMultipleWindows={false}
        javaScriptCanOpenWindowsAutomatically={false}
        cacheEnabled={false}
        geolocationEnabled={false}
        allowFileAccess={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        textZoom={100}
        mediaPlaybackRequiresUserAction={false}
        onRenderProcessGone={(event) => fail(event.nativeEvent.didCrash ? 'crash' : 'memory')}
        onError={() => fail('load')}
      />
      )}
      {failed ? (
        <View style={styles.loading} testID="drive-game-failed" accessibilityRole="alert">
          <Txt v="title" color="#14161A" center>
            {ui.pick('اللعبة لم تعمل على هاتفك الآن', 'Le jeu n’a pas pu s’ouvrir')}
          </Txt>
          <Txt v="body" color="#3C4350" center>
            {ui.pick('أغلق التطبيقات المفتوحة الأخرى ثم جرّب مرة ثانية.', 'Fermez les autres applications ouvertes, puis réessayez.')}
          </Txt>
          <Button
            testID="drive-game-retry"
            label={ui.pick('جرّب مرة ثانية', 'Réessayer')}
            kind="ink"
            size="md"
            onPress={() => {
              setFailed(false);
              setTurn(turn + 1);
            }}
          />
          <Button testID="drive-game-failed-close" label={ui.pick('إغلاق', 'Fermer')} kind="ghost" size="md" onPress={onClose} />
        </View>
      ) : !ready ? (
        <View style={styles.loading} testID="drive-game-loading">
          <Txt v="title" color="#14161A">
            {ui.pick('نجهّز الشوارع…', 'On prépare les rues…')}
          </Txt>
          <Button testID="drive-game-leave" label={ui.pick('إغلاق', 'Fermer')} kind="ink" size="md" onPress={onClose} />
        </View>
      ) : null}
      {/* تحت بلاغَي النظام لا خلفهما — «قبِل كابتنٌ رحلتك» يعلوها ستَّ ثوانٍ */}
      {shown ? (
        <View style={[styles.interrupt, { top: insets.top + 132, backgroundColor: ui.c.surface, borderColor: ui.c.accent, elevation: elevation.floating }]} accessibilityRole="alert" testID="drive-game-interrupt">
          <Txt v="title">{shown.title}</Txt>
          <Button testID="drive-game-to-ride" label={ui.pick('إلى رحلتي', 'Vers ma course')} kind="primary" size="lg" onPress={onClose} />
          <Press testID="drive-game-continue" onPress={() => setPassed(shown.key)} label={ui.pick('أكمل اللعب', 'Continuer à jouer')} style={styles.continue}>
            <Txt v="bodyStrong" color={ui.c.muted}>
              {ui.pick('أكمل اللعب', 'Continuer à jouer')}
            </Txt>
          </Press>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // تحت البلاغات والمكالمة (٧٠)، وفوق الشريط
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 55, elevation: 55, backgroundColor: '#CFE2EF' },
  web: { flex: 1, backgroundColor: '#CFE2EF' },
  loading: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: space.xxl, paddingHorizontal: space.section, backgroundColor: '#CFE2EF' },
  interrupt: { position: 'absolute', left: space.page, right: space.page, borderRadius: 28, borderWidth: 2, padding: space.xxl, gap: space.lg },
  continue: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
