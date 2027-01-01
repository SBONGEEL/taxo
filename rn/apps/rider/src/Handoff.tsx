// **التبديلُ بين تطبيقَي TAXO** — الزرُّ («كن سائقاً» / «التبديل إلى السائق») منطقُه كلُّه في `lib/switch-app` المنقول، والاستقبالُ بمنطق
// `lib/handoff-listener`: رمزٌ قصيرُ العمر لمرّةٍ واحدةٍ يُبادَل بجلسة، ومن لا يملك الدورَ يُفتح دخولُه ورقمُه مكتوب.
// **والفشلُ صامت** (قرارُ المالك): التطبيقُ فُتح — ورمزٌ منتهٍ يتركه يتولّى نفسَه بشاشته. **ولا تُمسّ جلسةٌ قائمة.**

import { useCallback } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { radius, space, useLinks } from '@taxo/core';
import { InkSurface, LineIcon, Press, Txt, useUi } from '@taxo/ui';

import { ApiError, tokens } from '@/api/client';
import { exchangeHandoff } from '@/api/endpoints';
import { rememberAddRole } from '@/lib/add-role';
import { useBecomeDriver } from '@/lib/switch-app';

import { useAppState } from './state';

/** ما استُهلك في هذه العمليّة — رابطُ الإقلاع لا يُمحى بعد استعماله فيُعاد مع كلِّ تركيب */
const consumed = new Set<string>();

export function useHandoff(onAddRole: () => void): void {
  const { reload } = useAppState();
  useLinks(
    useCallback(
      (link) => {
        const found = /^\/handoff\?(?:.*&)?t=([^&]*)/.exec(link.path);
        const token = found?.[1] ? decodeURIComponent(found[1]) : null;
        if (!token || consumed.has(token)) return;
        consumed.add(token);
        void (async () => {
          try {
            const { tokens: pair } = await exchangeHandoff(token);
            await tokens.saveRotated(pair);
            await reload();
          } catch (caught) {
            if (
              caught instanceof ApiError &&
              caught.code === 'handoff_add_role' &&
              typeof caught.extra.phone === 'string' &&
              typeof caught.extra.country_code === 'string' &&
              !tokens.access()
            ) {
              rememberAddRole({ phone: caught.extra.phone, country: caught.extra.country_code });
              onAddRole();
            }
          }
        })();
      },
      [onAddRole, reload],
    ),
  );
}

export function BecomeButton() {
  const ui = useUi();
  const become = useBecomeDriver();
  // **رابطُ الكابتن للآيفون غيرُ منشور** (أمرُ المالك ٣١/١٢ و١/١) — فلا بابَ إليه من نسخة المتصفّح
  if (!become.visible || Platform.OS === 'web') return null;
  return (
    <View style={styles.wrap}>
      <Press testID="account-become" label={become.label} disabled={become.busy} onPress={become.press} style={[styles.row, { borderColor: ui.c.inkBorder }]}>
        <InkSurface id="taxo-become" />
        <View style={[styles.mark, { backgroundColor: ui.c.accent }]}>
          <LineIcon name="rides" size={22} color={ui.c.onAccent} />
        </View>
        <View style={styles.main}>
          <Txt v="bodyStrong" color={ui.c.onInk} numberOfLines={1}>
            {become.label}
          </Txt>
          <Txt v="label" color="rgba(255,255,255,0.72)">
            {become.sub}
          </Txt>
        </View>
        <LineIcon name="forward" size={18} color={ui.c.onInk} />
      </Press>
      {become.blocked ? (
        <Txt v="label" color={ui.c.warning} testID="account-become-blocked">
          {become.blocked}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, overflow: 'hidden' },
  mark: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minWidth: 0 },
});
