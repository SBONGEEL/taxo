#!/usr/bin/env node
// حارسُ مهلة إرسال الرمز — **حادثةُ ٢٠٢٦-١٢-٠٩**.
//
// **ما وقع**: بابُ الدخول بالرمز `/auth/login/otp/challenge` (التاسع/A، الرفع ٢٢) أُضيف في الخلفية، وبقي في التطبيقين على
// مهلة التفاعل اللحظيّ (١٥ث) لأن `timeoutFor` كان يعدّ بابَي الرمز بالاسم. فحين أبطأ واتساب قطع التطبيقُ الطلبَ وقال للناس
// «اتصالك بالإنترنت ضعيف» والشبكةُ سليمة — والعطبُ الحقيقيّ (البوّابةُ ترفض) بقي مستوراً خلف رسالةٍ تسمّي غيرَ سببها.
//
// **ما يقيسه، في الاتجاهين:**
//   ١) كلُّ بابٍ في `backend/app/routers` ينادي مُرسِلَ رمز (`verification.challenge` · `otp.issue` · `challenge_email` …)
//      **ينتهي مسارُه بـ`/challenge`** — فلا يولد بابُ رمزٍ باسمٍ لا تعرفه القاعدة.
//   ٢) في كلِّ تطبيق: `timeoutFor` (مُقيَّماً حقّاً لا مقروءاً نصّاً) يعطي **مهلةَ الرمز** لكلِّ بابٍ من (١) ولكلِّ مسارٍ في
//      `endpoints.ts` ينتهي بـ`challenge`.
//
// **وما لا يقيسه — ويُقال**: سرعةَ واتساب نفسِها، ولا أنّ الرمزَ وصل. ذاك للفحص الحيّ بعد الرفع (`scripts/otp-live-check.sh`).
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APPS = ["customer-app", "driver-app"];
const SENDERS = /\b(verification\.challenge|otp\.issue|challenge_email|verification\.challenge_email|_send_to_email)\s*\(/;
const errors = [];

// ── ١) أبوابُ الخلفية التي تُرسل رمزاً
const routersDir = join(ROOT, "backend/app/routers");
const backendPaths = [];
for (const file of readdirSync(routersDir).filter((f) => f.endsWith(".py"))) {
  const src = readFileSync(join(routersDir, file), "utf8");
  const prefix = (src.match(/APIRouter\(\s*prefix\s*=\s*"([^"]*)"/) || [])[1] || "";
  // كلُّ قطعةٍ تبدأ بمُزخرِف بابٍ وتنتهي قبل المُزخرِف التالي — فجسمُ الدالّة كلُّه في قطعتها
  const chunks = src.split(/\n(?=@router\.)/);
  for (const chunk of chunks) {
    const head = chunk.match(/^@router\.(post|put|patch|get)\(\s*"([^"]*)"/);
    if (!head) continue;
    if (!SENDERS.test(chunk)) continue;
    const path = prefix + head[2];
    backendPaths.push(path);
    if (!path.endsWith("/challenge")) {
      errors.push(`backend/app/routers/${file}: بابٌ يُرسل رمزاً ومسارُه لا ينتهي بـ/challenge — ${path}`);
    }
  }
}
if (backendPaths.length === 0) {
  // **حارسٌ لم يجد ما يقيسه لا يُقرأ سليماً**
  errors.push("لم يُعثر على أيِّ بابٍ يُرسل رمزاً في الخلفية — نمطُ المُرسِل تغيّر؟ الحارسُ أعمى، لا أخضر");
}

// ── ٢) مهلةُ كلِّ تطبيق، مُقيَّمةً
function loadTimeoutFor(app) {
  const src = readFileSync(join(ROOT, app, "src/api/client.ts"), "utf8");
  const consts = {};
  for (const m of src.matchAll(/const (TIMEOUT_[A-Z_]+_MS)\s*=\s*([\d_]+);/g)) consts[m[1]] = Number(m[2].replace(/_/g, ""));
  const start = src.indexOf("function timeoutFor(");
  if (start < 0 || !consts.TIMEOUT_OTP_MS) return null;
  let depth = 0;
  let end = src.indexOf("{", start);
  for (let i = end; i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}" && --depth === 0) { end = i + 1; break; }
  }
  const body = src
    .slice(start, end)
    .replace(/\(path:\s*string\):\s*number/, "(path)")
    .replace(/^\s*\/\/.*$/gm, "");
  const fn = new Function(...Object.keys(consts), `${body}; return timeoutFor;`)(...Object.values(consts));
  return { fn, otp: consts.TIMEOUT_OTP_MS };
}

for (const app of APPS) {
  const loaded = loadTimeoutFor(app);
  if (!loaded) {
    errors.push(`${app}: لم تُقرأ timeoutFor أو TIMEOUT_OTP_MS من src/api/client.ts — الحارسُ أعمى`);
    continue;
  }
  const endpoints = readFileSync(join(ROOT, app, "src/api/endpoints.ts"), "utf8");
  const clientPaths = [...endpoints.matchAll(/["`](\/[^"`$]*challenge)["`]/g)].map((m) => m[1]);
  const all = [...new Set([...backendPaths, ...clientPaths])];
  for (const path of all) {
    const got = loaded.fn(path);
    if (got !== loaded.otp) {
      errors.push(`${app}: ${path} يأخذ مهلة ${got}ms لا مهلةَ الرمز ${loaded.otp}ms — انتظارُ واتساب سيُقرأ «اتصالاً ضعيفاً»`);
    }
  }
  // **والاتجاهُ المعاكس**: بابٌ لحظيٌّ لا يأخذ مهلةَ الرمز بالخطأ
  if (loaded.fn("/auth/me") === loaded.otp) errors.push(`${app}: /auth/me يأخذ مهلةَ الرمز — القاعدةُ أوسعُ من بابها`);
  console.log(`· ${app}: ${all.length} بابَ رمزٍ على مهلة ${loaded.otp}ms`);
}

console.log(`· أبوابُ الخلفية التي تُرسل رمزاً: ${backendPaths.join(" · ")}`);
if (errors.length) {
  for (const e of errors) console.error(`✗ ${e}`);
  process.exit(1);
}
console.log("✓ check:otp-timeout — كلُّ بابٍ يُرسل رمزاً على مهلة الرمز في التطبيقين");
