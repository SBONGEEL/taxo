// **«هذه وثيقتك — أتُرسلها؟»** (أمرُ المالك ٣١/١٢، وثائقُ PDF، البند ٥) — يراها الكابتنُ كما سيراها من يراجعها قبل أن تُرسل: صورةً كانت أو PDF بصفحاته.
// وما لا يُرسل يُقال لماذا وماذا يفعل: كبيرٌ، أو محميٌّ بكلمة مرور، أو تالف، أو من نوعٍ آخر — **قبل الرفع لا بعد رفضٍ لا يُفهم**.
//
// PDF يُرسم في متصفّحٍ داخليّ بلا شبكة (`packages/core/pdf`)، فالوثيقةُ لا تغادر الهاتفَ قبل «أرسل».

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { fonts, radius, space } from '@taxo/core';
import { Button, Sheet, Txt, useUi } from '@taxo/ui';

import { digits } from '@/lib/utils';

import { type PickedFile, RECEIPT_TYPES } from './files';

/** حدُّ الخادم لملفّ PDF (`document_pdf_max_bytes`) — والصورةُ تُصغَّر قبل الرفع فلا حدَّ لها هنا */
const PDF_MAX = 8 * 1024 * 1024;
const PART = 400_000;
/** **هاتفٌ بطيءٌ لا يحبس الوثيقة** (قِيس على هاتفٍ افتراضيّ ٣١/١٢): بعدها يُقال إن العرضَ تأخّر ويُفتح «أرسل» — وإن وصلت الصفحاتُ بعدها عُرضت */
const SLOW_MS = 12_000;

type Problem = 'type' | 'size' | 'password' | 'broken' | 'failed';

async function readBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(blob);
  });
}

export function CheckFile({ file, title, onSend, onAgain, onClose }: { file: PickedFile | null; title: string; onSend: (file: PickedFile) => void; onAgain: () => void; onClose: () => void }) {
  const ui = useUi();
  // الورقةُ تنزل بحركتها وما فيها باقٍ
  const last = useRef<PickedFile | null>(file);
  if (file) last.current = file;
  const shown = last.current;
  const pdf = shown?.type === 'application/pdf';
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [seen, setSeen] = useState(false);
  const [slow, setSlow] = useState(false);
  const web = useRef<WebView<object>>(null);
  const uri = file?.uri ?? null;

  useEffect(() => {
    if (!file) return;
    setPages(null);
    setSeen(false);
    setSlow(false);
    if (!RECEIPT_TYPES.includes(file.type)) setProblem('type');
    else if (file.type === 'application/pdf' && (file.size ?? 0) > PDF_MAX) setProblem('size');
    else setProblem(null);
    // الملفُّ هو المفتاح
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const onMessage = (event: WebViewMessageEvent) => {
    let said: { up?: boolean; ok?: boolean; pages?: number; error?: Problem };
    try {
      said = JSON.parse(event.nativeEvent.data) as typeof said;
    } catch {
      return;
    }
    if (said.up && shown) {
      readBase64(shown.uri)
        .then((data) => {
          // **على دفعات** — نصٌّ بثمانية ميجا في نداءٍ واحدٍ يسقط على هاتفٍ صغير
          for (let at = 0; at < data.length; at += PART) web.current?.injectJavaScript(`taxoPart(${JSON.stringify(data.slice(at, at + PART))});true;`);
          web.current?.injectJavaScript('taxoOpen();true;');
        })
        .catch(() => setProblem('broken'));
    } else if (said.ok) {
      setPages(said.pages ?? 1);
      setSeen(true);
    } else if (said.error) setProblem(said.error);
  };

  const why: Record<Problem, string> = {
    type: ui.pick('هذا النوع من الملفات غير مدعوم. أرسل صورة للوثيقة أو ملف PDF.', 'Ce type de fichier n’est pas accepté. Envoyez une photo ou un PDF.'),
    size: ui.pick('الملف كبير، والحد 8 ميغابايت. صوّر الوثيقة بكاميرا هاتفك وأرسل الصورة.', 'Fichier trop lourd (8 Mo maximum). Prenez le document en photo et envoyez la photo.'),
    password: ui.pick('الملف محمي بكلمة مرور. احفظه بلا كلمة مرور، أو صوّر الوثيقة وأرسل الصورة.', 'Le fichier est protégé par mot de passe. Enregistrez-le sans mot de passe, ou envoyez une photo.'),
    broken: ui.pick('الملف تالف ولا يُفتح. اختر ملفاً آخر، أو صوّر الوثيقة وأرسل الصورة.', 'Le fichier est endommagé. Choisissez-en un autre, ou envoyez une photo.'),
    // هاتفٌ قديمٌ لا يرسم PDF — الملفُّ قد يكون سليماً فلا يُمنع
    failed: ui.pick('لم نستطع عرض الملف على هاتفك. إن كنت متأكداً منه فأرسله.', 'Impossible d’afficher le fichier sur ce téléphone. Si vous en êtes sûr, envoyez-le.'),
  };
  const stops = problem !== null && problem !== 'failed';
  const waiting = pdf && !seen && problem === null;
  useEffect(() => {
    if (!waiting || uri === null) return undefined;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [waiting, uri]);

  return (
    <Sheet open={file !== null} onClose={onClose} title={title} testID="check-file" scroll={false}>
      <View style={styles.gap}>
        {problem !== null ? (
          <View style={[styles.note, { backgroundColor: stops ? ui.c.dangerSoft : ui.c.warningSoft }]}>
            <Txt color={stops ? ui.c.danger : ui.c.warning} style={styles.text} testID={`check-file-${problem}`}>
              {why[problem]}
            </Txt>
          </View>
        ) : null}
        {shown && !stops && problem !== 'failed' ? (
          <View style={[styles.frame, { backgroundColor: ui.c.sunken }]}>
            {pdf ? (
              <WebView
                key={shown.uri}
                ref={web}
                testID="check-file-pdf"
                // ميجا ونصفٌ من الشيفرة لا تُقرأ إلا لمن اختار PDF
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                source={{ html: (require('../../../packages/core/pdf/html') as { PDF_HTML: string }).PDF_HTML, baseUrl: 'https://localhost' }}
                originWhitelist={['*']}
                onMessage={onMessage}
                onError={() => setProblem('failed')}
                onRenderProcessGone={() => setProblem('failed')}
                setBuiltInZoomControls
                setDisplayZoomControls={false}
                style={styles.web}
              />
            ) : (
              <Image source={{ uri: shown.uri }} resizeMode="contain" style={styles.web} onError={() => setProblem('broken')} testID="check-file-image" />
            )}
            {waiting ? (
              <View style={styles.wait} pointerEvents="none">
                <ActivityIndicator color={ui.c.accent} />
              </View>
            ) : null}
          </View>
        ) : null}
        {waiting && slow ? (
          <Txt color={ui.c.muted} center style={styles.text} testID="check-file-slow">
            {ui.pick('العرض يتأخر على هاتفك. انتظر قليلاً، أو أرسل الملف إن كنت متأكداً منه.', 'L’affichage est lent sur ce téléphone. Patientez, ou envoyez le fichier si vous en êtes sûr.')}
          </Txt>
        ) : null}
        {pages !== null && pages > 1 ? (
          <Txt color={ui.c.muted} center style={styles.text} testID="check-file-pages">
            {ui.pick(`${digits(String(pages))} صفحات`, `${pages} pages`)}
          </Txt>
        ) : null}
        {stops ? null : <Button testID="check-file-send" label={ui.pick('أرسل', 'Envoyer')} kind="primary" size="lg" disabled={waiting && !slow} onPress={() => (shown ? onSend(shown) : undefined)} />}
        <Button testID="check-file-again" label={ui.pick('اختر ملفاً آخر', 'Choisir un autre fichier')} kind={stops ? 'primary' : 'soft'} size="lg" onPress={onAgain} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  frame: { height: 380, borderRadius: radius.card, overflow: 'hidden' },
  web: { flex: 1, width: '100%', backgroundColor: 'transparent' },
  wait: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: radius.card, padding: space.lg },
  text: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 22 },
});
