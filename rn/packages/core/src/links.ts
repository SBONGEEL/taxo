// **الروابطُ من خارج التطبيق** — رابطٌ يفتح شاشةً بمسارها في التطبيق الحاليّ (`/redeem#…` · `/rate` · `/rides/…`).
//
// المخطَّطُ التجريبيُّ لكلِّ تطبيقٍ في `app.config.ts` (`taxo-rider-rn` · `taxo-driver-rn`) — **غيرُ مخطَّطِ التطبيقين المنشورين**، فلا
// يخطف رابطاً لهما وهما على الهاتف نفسِه. وروابطُ `https` تُضاف يومَ يحمل التطبيقُ معرّفَه الأخير (تحتاج ملفَّ توثيقٍ على الموقع).

import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';

/** لاحقةُ مخطَّط هذه القناة (`app.config.ts`): `-rn` للتجريبيّ، وفارغةٌ يومَ يحمل التطبيقُ معرّفَه الأخير */
export const SCHEME_SUFFIX = process.env.EXPO_PUBLIC_TAXO_SCHEME_SUFFIX ?? '-rn';

export interface AppLink {
  /** المسارُ كما في التطبيق الحاليّ، ببادئته ومعاملاته */
  path: string;
  /** ما بعد `#` — لا يبلغ خادماً */
  hash: string;
}

/** `null` لما ليس رابطَ شاشة (فتحٌ عاديّ، أو نصٌّ لا يُقرأ) */
export function parseLink(url: string | null | undefined): AppLink | null {
  const found = /^([a-z][a-z0-9+.-]*):\/\/([^#]*)(?:#(.*))?$/i.exec(url ?? '');
  if (!found) return null;
  const scheme = (found[1] ?? '').toLowerCase();
  const rest = found[2] ?? '';
  // في `https` أوّلُ ما بعد `//` اسمُ الموقع؛ وفي مخطَّطنا هو أوّلُ المسار نفسِه
  const at = scheme === 'https' || scheme === 'http' ? rest.replace(/^[^/?]*/, '') : rest;
  const path = `/${at.replace(/^\/+/, '')}`.replace(/(.)\/+(?=$|\?)/, '$1');
  return path === '/' ? null : { path, hash: found[3] ?? '' };
}

/** **رمزُ بطاقة TAXO من رابطها** (`/redeem#<الرمز>`) — ستّةَ عشرَ حرفاً ورقماً، وما عداها يُسقط */
export function redeemCodeOf(link: AppLink): string {
  return link.hash
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

/** يُنادى بكلِّ رابطٍ يفتح التطبيق — **ومنه الذي أقلعه** */
export function useLinks(onLink: (link: AppLink) => void): void {
  const latest = useRef(onLink);
  latest.current = onLink;
  useEffect(() => {
    let live = true;
    const go = (url: string | null | undefined) => {
      const link = parseLink(url);
      if (live && link) latest.current(link);
    };
    Linking.getInitialURL().then(go, () => undefined);
    const sub = Linking.addEventListener('url', (event) => go(event.url));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
}
