/** **زرُّ الرجوع الأصليّ في تطبيق المشرف** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ب ٣، SPEC §١٥٠) — **قِيس على S21 فسقط**: لم يكن للتطبيق مستمعٌ
 *  لهذا الزرّ، فكان Capacitor يُسلّمه سلوكَه الافتراضيّ — **ضغطتان على شاشة الدخول لا تفعلان شيئاً، ولا «اضغط مرّةً أخرى للخروج»**.
 *
 *  **والقاعدةُ قاعدةُ التطبيقين** (`customer-app/src/lib/hardware-back.ts`): الطبقةُ العليا (ورقةٌ، درجٌ، عارضُ صور) تُغلق وحدَها، ثمّ
 *  التاريخُ إن كان فيه ما يُرجَع إليه، **ثمّ الخروجُ من الجذر بضغطتين** — الأولى تقول «اضغط مرّةً أخرى للخروج».
 *  **ولا يُستدعى على الويب**: للمتصفّح زرُّه.
 */

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

import { closeTopLayer } from "@/lib/back-layers";

/** مهلةُ الضغطة الثانية — ما يراه أندرويد نفسُه في تطبيقاته. */
const EXIT_WINDOW_MS = 2000;
let lastRootBack = 0;

/** **«اضغط مرّةً أخرى للخروج»** — سطرٌ عائمٌ يختفي وحدَه ولا يأخذ لمسة؛ عقدةٌ لا مكوّن لأنه يُنادى من خارج شجرة React. */
function showExitHint(): void {
  const hint = document.createElement("div");
  hint.setAttribute("role", "status");
  hint.textContent = "اضغط مرّةً أخرى للخروج";
  Object.assign(hint.style, {
    position: "fixed",
    insetInline: "16px",
    bottom: "calc(32px + env(safe-area-inset-bottom))",
    margin: "0 auto",
    width: "fit-content",
    zIndex: "2147483647",
    padding: "10px 18px",
    borderRadius: "999px",
    background: "#14181d",
    color: "#ffffff",
    fontSize: "13.5px",
    fontWeight: "600",
    pointerEvents: "none",
  });
  document.body.appendChild(hint);
  window.setTimeout(() => hint.remove(), EXIT_WINDOW_MS);
}

/** يبدأ الاستماع، ويُعيد دالةَ إيقافٍ للتنظيف. */
export function bindHardwareBack(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;

  const handle = App.addListener("backButton", () => {
    if (closeTopLayer()) return;
    const state = window.history.state as { idx?: number } | null;
    const depth = typeof state?.idx === "number" ? state.idx : 0;
    if (depth > 0) {
      window.history.back();
      return;
    }
    const now = Date.now();
    if (now - lastRootBack < EXIT_WINDOW_MS) {
      void App.exitApp().catch(() => undefined);
      return;
    }
    lastRootBack = now;
    showExitHint();
  }).catch(() => null);

  return () => {
    void handle.then((listener) => listener?.remove());
  };
}
