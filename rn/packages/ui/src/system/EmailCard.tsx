// **«أضف بريدك وأكّده، لتدخل دائماً بسهولة»** (أمرُ المالك ١/١/٢٠٢٧ ليلاً، ٤، SPEC §١٩٣) — لمن لا بريدَ مؤكّداً له: يصله رمزُ الدخول عليه إن سقط واتساب.
// تُتخطّى، وتعود بعد أسبوع، ولا تظهر إلا والرئيسيّةُ وحدَها أمامه. والأبوابُ يمرّرها كلُّ تطبيق.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';

import { Sheet, sheetsOpen } from './chrome';
import { Field } from './controls';
import { Button, Txt } from './primitives';
import { useUi } from './theme';

const KEY = 'taxo.email.card';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const CALM_MS = 4_000;

export interface EmailDoor {
  state: () => Promise<{ available: boolean; email: string | null }>;
  send: (email: string) => Promise<unknown>;
  confirm: (email: string, code: string) => Promise<unknown>;
  /** نصُّ الخطأ كما كتبه الخادم */
  said: (error: unknown) => string | null;
}

function recent(): boolean {
  return Date.now() - (Number(globalThis.localStorage?.getItem(KEY) ?? 0) || 0) < WEEK_MS;
}

export function EmailCard({ calm, door }: { calm: boolean; door: EmailDoor }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doors = useRef(door);
  doors.current = door;

  useEffect(() => {
    if (!calm || open || recent()) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    // **لا تأتي فوق لوحٍ مفتوح** (دعوةُ صديق، تعريفُ اللعبة) — تنتظر حتى يُغلق
    const look = () => {
      if (sheetsOpen() > 0) {
        timer = setTimeout(look, CALM_MS);
        return;
      }
      doors.current
        .state()
        .then((state) => {
          if (!live || !state.available || sheetsOpen() > 0) return;
          setEmail(state.email ?? '');
          setOpen(true);
        })
        .catch(() => undefined);
    };
    timer = setTimeout(look, CALM_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [calm, open]);

  const close = () => {
    globalThis.localStorage?.setItem(KEY, String(Date.now()));
    setOpen(false);
  };
  const run = async (work: () => Promise<unknown>, next: 'code' | 'done') => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setStep(next);
    } catch (caught) {
      setError(doors.current.said(caught) ?? ui.pick('لم يصل الطلب. جرّب مرة ثانية.', 'Échec de l’envoi. Réessayez.'));
    } finally {
      setBusy(false);
    }
  };
  const address = email.trim();

  return (
    <Sheet open={open && calm} onClose={close} title={step === 'done' ? ui.pick('تم تأكيد بريدك', 'E-mail confirmé') : ui.pick('أضف بريدك وأكّده', 'Ajoutez et confirmez votre e-mail')} testID="email-card">
      <View style={styles.body}>
        <Txt v="body" color={ui.c.muted}>
          {step === 'done'
            ? ui.pick('إذا تعطّل واتساب، يصلك رمز الدخول على بريدك.', 'Si WhatsApp est indisponible, votre code arrive par e-mail.')
            : step === 'code'
              ? ui.pick(`أرسلنا رمزاً إلى ${address}`, `Nous avons envoyé un code à ${address}`)
              : ui.pick('لتدخل دائماً بسهولة، حتى لو تعطّل واتساب.', 'Pour vous connecter facilement, même si WhatsApp est indisponible.')}
        </Txt>
        {step === 'email' ? (
          <Field testID="email-card-address" label={ui.pick('البريد الإلكتروني', 'E-mail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={error ?? undefined} />
        ) : null}
        {step === 'code' ? (
          <Field testID="email-card-code" label={ui.pick('الرمز', 'Code')} value={code} onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" error={error ?? undefined} />
        ) : null}
        {step === 'email' ? (
          <Button testID="email-card-send" label={ui.pick('أرسل الرمز', 'Envoyer le code')} size="md" busy={busy} disabled={!/^\S+@\S+\.\S+$/.test(address)} onPress={() => void run(() => doors.current.send(address), 'code')} />
        ) : null}
        {step === 'code' ? (
          <Button testID="email-card-confirm" label={ui.pick('أكّد', 'Confirmer')} size="md" busy={busy} disabled={code.length < 4} onPress={() => void run(() => doors.current.confirm(address, code), 'done')} />
        ) : null}
        <Button testID="email-card-later" label={step === 'done' ? ui.pick('حسناً', 'D’accord') : ui.pick('لاحقاً', 'Plus tard')} kind="ghost" size="md" onPress={close} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space.md, paddingBottom: space.md } });
