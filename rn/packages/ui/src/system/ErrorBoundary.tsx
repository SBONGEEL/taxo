// **حدُّ الخطأ** — بديلٌ يقول ويُسجَّل، بدل شاشةٍ فارغةٍ أو تطبيقٍ يُغلق (`components/ui/ErrorBoundary.tsx` في التطبيق الحاليّ وبأبوابه الثلاثة):
// **أعد المحاولة** (تُبنى الشاشاتُ من جديد من الرئيسيّة)، و**أرسل تقريراً** بجملةٍ من صاحبه، والتقريرُ التلقائيُّ يخرج بلا سؤال.
// ولا يَعِد بما لا يملك: يقول إن المشكلةَ في العرض وحدَه. **والنصوصُ من التطبيق** (بلغته) لا من هنا.

import { Component, type ErrorInfo, type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@taxo/core';

import { Field } from './controls';
import { LineIcon } from './Icon';
import { Button, Txt } from './primitives';
import { useUi } from './theme';

export interface ErrorTexts {
  title: string;
  body: string;
  retry: string;
  report: string;
  question: string;
  warning: string;
  send: string;
  sending: string;
  sent: string;
  queued: string;
}

interface Props {
  texts: ErrorTexts;
  /** يُسجَّل لحظةَ وقوعه — ولا يُنتظر */
  onCaught: (error: Error, componentStack: string | null) => void;
  /** «أرسل تقريراً» — ويعيد أوصل أم انتظر الشبكة */
  onSend: (error: Error, componentStack: string | null, note: string) => Promise<boolean>;
  children: ReactNode;
}

interface State {
  error: Error | null;
  stack: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, stack: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({ stack: info.componentStack ?? null });
    this.props.onCaught(error, info.componentStack ?? null);
  }

  render(): ReactNode {
    const { error, stack } = this.state;
    if (!error) return this.props.children;
    return <ErrorScreen texts={this.props.texts} onRetry={() => this.setState({ error: null, stack: null })} onSend={(note) => this.props.onSend(error, stack, note)} />;
  }
}

/** **ما ليس لازماً لا يُسقط ما هو لازم** — الافتتاحيةُ إن أخطأت تختفي وحدَها ويبقى التطبيق، والخطأُ يُبلَّغ */
export class QuietBoundary extends Component<{ children: ReactNode; onCaught: Props['onCaught'] }, { down: boolean }> {
  state = { down: false };

  static getDerivedStateFromError() {
    return { down: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onCaught(error, info.componentStack ?? null);
  }

  render(): ReactNode {
    return this.state.down ? null : this.props.children;
  }
}

function ErrorScreen({ texts, onRetry, onSend }: { texts: ErrorTexts; onRetry: () => void; onSend: (note: string) => Promise<boolean> }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'queued'>('idle');
  const send = () => {
    setState('sending');
    onSend(note).then(
      (reached) => setState(reached ? 'sent' : 'queued'),
      () => setState('queued'),
    );
  };
  return (
    <ScrollView
      testID="error-screen"
      style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.mark, { backgroundColor: ui.c.warningSoft }]}>
        <LineIcon name="alert" size={30} color={ui.c.warning} />
      </View>
      <Txt v="title" center>
        {texts.title}
      </Txt>
      <Txt color={ui.c.muted} center>
        {texts.body}
      </Txt>
      <View style={styles.actions}>
        <Button testID="error-retry" label={texts.retry} kind="primary" size="lg" onPress={onRetry} />
        {!open && (state === 'idle' || state === 'sending') ? <Button testID="error-report" label={texts.report} kind="soft" size="md" onPress={() => setOpen(true)} /> : null}
        {open && (state === 'idle' || state === 'sending') ? (
          <>
            <Field testID="error-note" label={texts.question} value={note} onChangeText={setNote} maxLength={500} multiline />
            <Txt v="label" color={ui.c.muted}>
              {texts.warning}
            </Txt>
            <Button testID="error-send" label={state === 'sending' ? texts.sending : texts.send} kind="soft" size="md" disabled={state === 'sending'} onPress={send} />
          </>
        ) : null}
        {state === 'sent' || state === 'queued' ? (
          <Txt color={ui.c.muted} center testID="error-sent">
            {state === 'sent' ? texts.sent : texts.queued}
          </Txt>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.page, gap: space.lg },
  mark: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  actions: { alignSelf: 'stretch', gap: space.md, marginTop: space.lg },
});
