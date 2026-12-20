import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { taxoPublicVersion } from "./src/taxo2/public-version/plugin";
import { taxoSplash } from "./src/taxo2/splash/plugin";

// خادم التطوير على 5173 — وهو أحد أصول CORS المسموح بها في الخلفية
// (`settings.cors_origins`)، وعنوانُ العودة من صفحة الدفع المستضافة
// (`settings.card_return_url`) يشير إلى `/payments/card/return` عليه.
export default defineConfig({
  // **الافتتاحيّةُ في أوّل إطار** (`taxo2/splash/plugin.ts`، قرارُ المالك ٢٠٢٦-١٢-١٠)
  // **وبصمةُ `public/`** لروابط الصور والأصوات (`taxo2/public-version/plugin.ts`، أمرُ المالك ٢٠/١٢ أ٦)
  plugins: [react(), taxoSplash(), taxoPublicVersion(path.resolve(__dirname, "public"))],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  server: {
    host: true,
    port: 5173,
    // **أسماءُ النفق مسموحٌ بها صراحةً** (المرحلة 13): Vite يردّ 403 على أيِّ
    // `Host` لا يعرفه — فبلا هذا السطر يفتح الهاتفُ النطاقَ فيجد
    // «Blocked request» لا صفحةً. وهو غيرُ ضارٍّ محلياً: قائمةٌ تُضاف لا تُستبدل.
    allowedHosts: [".tajora.ly"],
  },
  build: {
    rollupOptions: {
      output: {
        // `mapbox-gl` وحده أكبر من بقية التطبيق مجتمعاً، ولا تحتاجه شاشة
        // الدخول ولا المحفظة ولا سجل الرحلات. فصلُه يعني أن أول شاشةٍ يراها
        // من لم يسجّل دخوله لا تنتظر تحميل محرّك خرائط. (وFirebase مفصولٌ
        // أصلاً بالاستيراد الكسول في `lib/firebase.ts`.)
        manualChunks: { mapbox: ["mapbox-gl"] },
      },
    },
  },
});
