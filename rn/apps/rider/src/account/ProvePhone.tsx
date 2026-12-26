// **«أثبت رقمي الآن»** — خطوةُ الرمز نفسُها التي في التسجيل، ثمّ `POST /auth/me/verify-phone` (كما في `screens/Profile.tsx` الحاليّة).
// **ولا رمزَ يُرسل قبل أن يفتحها صاحبُها.**

import { useCallback, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@taxo/core';
import { PageTexture, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { startChallenge, verifyMyPhone } from '@/api/endpoints';
import type { OtpChannel } from '@/api/types';
import { useConfig } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';

import { VerifyCode } from '../auth/VerifyCode';

export function ProvePhone({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useSession();
  const { config } = useConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = user?.phone ?? '';
  const country = user?.country_code ?? 'JO';
  const entry = config?.countries.find((item) => item.country_code === country);
  const requestChallenge = useCallback((channel?: OtpChannel) => startChallenge(phone, country, channel), [phone, country]);
  if (!phone) return null;
  const prove = async (token: string) => {
    setBusy(true);
    setError(null);
    try {
      await verifyMyPhone(token);
      await refreshUser();
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr('تعذّر إثبات الرقم'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: ui.c.ground, direction: ui.direction, paddingTop: insets.top + space.xxl, paddingBottom: Math.max(insets.bottom, space.xxl) }]}>
        <PageTexture />
        <VerifyCode
          phone={phone}
          method={entry?.verification ?? config?.auth.verification ?? 'none'}
          otpLength={entry?.otp_length ?? null}
          requestChallenge={requestChallenge}
          onProven={(token) => void prove(token)}
          onBack={onClose}
          outerError={error}
          busy={busy}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, paddingHorizontal: space.page } });
