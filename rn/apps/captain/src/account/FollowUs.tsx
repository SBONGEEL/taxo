// **«تابعنا»** — حساباتُ TAXO الرسميّة لدولة صاحب الحساب، صفٌّ صغيرٌ أسفل «حسابي» (`components/FollowUs.tsx` وبحكمه):
// القائمةُ من الخادم، ودولةٌ بلا حسابٍ مضبوطٍ لها لا يظهر فيها شيءٌ ولا العنوان. والنقرُ يفتح تطبيقَ المنصّة أو المتصفّح.

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { space } from '@taxo/core';
import { Press, SocialGlyph, Txt, isSocialNetwork, useUi } from '@taxo/ui';

import { type PublicSocialLink, socialLinks } from '@/api/endpoints';
import type { CountryCode } from '@/api/types';
import { tr } from '@/lib/i18n';

export function FollowUs({ country, app }: { country: CountryCode | null | undefined; app: 'rider' | 'captain' }) {
  const ui = useUi();
  const [links, setLinks] = useState<PublicSocialLink[]>([]);
  useEffect(() => {
    if (!country) return undefined;
    let live = true;
    socialLinks(country, app)
      .then((body) => {
        if (live) setLinks(body.links.filter((link) => isSocialNetwork(link.network) && link.url.startsWith('https://')));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [country, app]);

  if (links.length === 0) return null;
  return (
    <View style={styles.wrap} testID="account-follow">
      <Txt v="label" color={ui.c.muted} center>
        {tr('تابعنا')}
      </Txt>
      <View style={styles.row}>
        {links.map((link) => (
          <Press
            key={link.url}
            testID={`account-follow-${link.network}`}
            label={`TAXO — ${link.network}`}
            onPress={() => void Linking.openURL(link.url).catch(() => undefined)}
            style={[styles.button, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}
          >
            {isSocialNetwork(link.network) ? <SocialGlyph name={link.network} size={20} color={ui.c.text} /> : null}
          </Press>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md, alignItems: 'center' },
  row: { flexDirection: 'row', gap: space.lg },
  button: { width: 46, height: 46, borderRadius: 23, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
