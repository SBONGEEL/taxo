/** **شريطُ الاتصال العائم** (أمرُ المالك ٢٠٢٦-١١-٠٦، البند ٥) — يظهر فوق كلِّ شاشةٍ حين لا يكون الاتصالُ سليماً، ويختفي وحدَه.
 *
 * **ويعيد المحاولةَ فعلاً** كما يَعِد نصُّه: كلَّ عشر ثوانٍ نداءٌ خفيفٌ لـ`/config` بلا مفتاح — فإن أجاب الخادمُ عاد الحالُ `ok`
 * (يضعه `api/client.ts` على كلِّ جواب) واختفى الشريط. **ولا يحاول وهو `offline`**: لا شبكةَ تُجرَّب، والعودةُ يقولها حدثُ `online`.
 */

import { useEffect } from "react";

import { api } from "@/api/client";
import { tr } from "@/lib/i18n";
import { useConnection } from "@/lib/connection";

const RETRY_MS = 10_000;

export function ConnectionBanner() {
  const state = useConnection();

  useEffect(() => {
    if (state === "ok" || state === "offline") return;
    const timer = window.setInterval(() => {
      api.get("/config", { anonymous: true }).catch(() => undefined);
    }, RETRY_MS);
    return () => window.clearInterval(timer);
  }, [state]);

  if (state === "ok") return null;

  const text =
    state === "offline"
      ? tr("لا يوجد اتصال بالإنترنت")
      : state === "down"
        ? tr("الخدمة متوقفة مؤقتاً، نعمل على إصلاحها")
        : tr("اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً");

  // **شريطٌ رفيعٌ بسطرٍ واحد لا صندوق** (أمرُ المالك ٢٠٢٦-١٢-١٨: «رسائل الموقع والإشارة: سطر صغير أنيق أو شريط رفيع، لا صندوق
  // كبير») — كان صندوقاً بسطرين يغطّي رأسَ الرئيسيّة كلَّه على S21. **والنصُّ كاملاً مع النصيحة لقارئ الشاشة** (`aria-label`)
  const hint = state === "weak" ? tr("جرّب التبديل بين Wi-Fi وبيانات الهاتف") : null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={hint ? `${text} — ${hint}` : text}
      style={{
        position: "fixed",
        insetInline: "0",
        top: "calc(6px + env(safe-area-inset-top, 0px))",
        zIndex: 1000,
        display: "flex",
        justifyContent: "center",
        paddingInline: "12px",
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          maxWidth: "100%",
          minHeight: "28px",
          padding: "4px 12px",
          borderRadius: "999px",
          background: state === "down" ? "#7a2e14" : "rgba(29,34,48,0.92)",
          color: "#fff",
          fontSize: "12px",
          fontWeight: 600,
          lineHeight: 1.5,
          boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
        }}
      >
        <span
          aria-hidden="true"
          style={{ flex: "none", width: "7px", height: "7px", borderRadius: "50%", background: state === "down" ? "#ffb4a1" : "#ffb020" }}
        />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span>
      </span>
    </div>
  );
}
