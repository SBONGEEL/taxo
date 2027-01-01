// الإعدادُ الافتراضيّ لـExpo + شيئان: مخزنُ التحويل يتبع قيمَ البناء المخبوزة (`rn/tools/metro-env-cache.js`)، **ومنصّةُ `web`** (رابطُ الآيفون)
// تأخذ مكانَ المكتبتين الأصليّتين مقابلَيهما في `rn/web/` (وجسرَ الغلاف جوابَ المتصفّح) — ولا أثرَ لهما في بناء أندرويد.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.cacheVersion = require('../../tools/metro-env-cache.js')();

const WEB = {
  '@maplibre/maplibre-react-native': path.resolve(__dirname, '../../web/maplibre.tsx'),
  '@capacitor/core': path.resolve(__dirname, '../../packages/core/bridge/capacitor/core.web.ts'),
  '@capacitor/geolocation': path.resolve(__dirname, '../../packages/core/bridge/capacitor/geolocation.web.ts'),
  'react-native-webview': path.resolve(__dirname, '../../web/webview.tsx'),
};
const inherited = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && WEB[name]) return { type: 'sourceFile', filePath: WEB[name] };
  return (inherited ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
