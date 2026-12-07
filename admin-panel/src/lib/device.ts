/** `device_id` للوحة — عقدُ تسجيل الأجهزة في SPEC القسم 10، بمفتاحٍ خاصٍّ بها.
 *
 * **ومفتاحٌ ثالثٌ لا مشترك**: `taxo.driver.device_id` و`taxo.device_id`
 * قائمان في التطبيقين، **والأصلُ واحدٌ حين يُثبَّت غلافان على هاتفٍ واحد**
 * (`androidScheme: "https"` يجعل الأصلَ نطاقاً، والنطاقان مختلفان — لكنّ
 * المتصفحَ على سطح المكتب أصلٌ واحدٌ لمن يفتح اللوحةَ والتطبيقَ من نطاقين
 * مختلفين، فالفصلُ بالمفتاح أرخصُ من الاعتماد على عزل الأصل).
 *
 * **ويعيش في `localStorage` لا في الحالة**: مسحُه عند الخروج يخلق جهازاً
 * جديداً في كلِّ جلسة، فتتراكم رموزٌ ميتةٌ على حسابٍ واحد.
 */

import { Capacitor } from "@capacitor/core";

const KEY = "taxo.admin.device_id";

export function deviceId(): string {
  let value = localStorage.getItem(KEY);
  if (!value) {
    value =
      globalThis.crypto?.randomUUID?.() ??
      `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(KEY, value);
  }
  return value;
}

/** المنصة كما تفهمها الخلفية — **تُقرأ من المنصّة لا تُكتب ثابتة**.
 *
 * **والدرسُ منقولٌ من `driver-app/src/lib/device.ts`**: كانت `"web"` ثابتةً
 * بتعليقٍ يقول «وتغليفُ Capacitor لاحقاً يجعله `android`» — **وجاء اللاحقُ
 * ولم يتغيّر السطر**، فصار كلُّ جهازٍ يُسجَّل «ويب» وهو أندرويد. فهنا تُقرأ
 * من اليوم الأول.
 */
export function platform(): "ios" | "android" | "web" {
  const name = Capacitor.getPlatform();
  return name === "android" || name === "ios" ? name : "web";
}

/** **اسمُ الجهاز للجلسة** (تطبيقُ المشرف ٠٧/١٢، البند ٥ — «أجهزةُ الموظّفين»): ما بين قوسَي User-Agent الأوّلين بلا `Build/…` —
 *  «Android 14; SM-N986B» على الهاتف، «Windows NT 10.0; Win64; x64 · Chrome» على الحاسوب. **وصفٌ يقرؤه المشرف لا هويّة**. */
export function deviceLabel(): string {
  const agent = navigator.userAgent || "";
  const inner = /\(([^)]*)\)/.exec(agent)?.[1] ?? "";
  const parts = inner
    .split(";")
    .map((part) => part.trim().replace(/\s*Build\/.*$/, ""))
    .filter((part) => part && part !== "Linux" && part !== "U" && part !== "wv" && part !== "K");
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "";
  const label = [parts.join("; "), platform() === "web" ? browser : ""].filter(Boolean).join(" · ");
  return label.replace(/[^\x20-\x7e]/g, "").slice(0, 120);
}

/** **أيُّ بابٍ فتح الجلسة** — الغلافُ أم المتصفّح (رأسُ `X-Client-App`) */
export function clientApp(): "admin-app" | "admin-web" {
  return platform() === "web" ? "admin-web" : "admin-app";
}
