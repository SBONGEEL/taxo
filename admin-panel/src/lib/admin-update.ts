/** **تنبيهُ تحديث تطبيق المشرف** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١) — مربوطٌ بصفحة التنزيل المحميّة (`/admin-app`).
 *
 * يقرأ الغلافُ رقمَه المثبَّت ويقارنه بما نشرته `scripts/publish-admin-apk.sh` (`GET /admin/admin-app`)، **مرّةً عند الفتح وكلَّ ست ساعات**
 * لا في كلِّ صفحة. والأعلى ⇐ شريطٌ «إصدارٌ جديد» يفتح الصفحةَ المحميّة، **وهناك زرُّ «حدِّث الآن»**: الحزمةُ تُنزَّل بجلسة الموظّف (فالتنزيلُ
 * مدقَّقٌ باسمه كما هو)، وتُطابَق بصمتُها هنا ثمّ في الغلاف، ثمّ يسأل أندرويد صاحبَ الهاتف «تثبيت».
 *
 * **ولا شيءَ في المتصفّح** — الحاسوبُ ينزّل الحزمةَ بزرّها كما كان. */
import { useEffect, useState } from "react";

import { adminAppApkBytes, getAdminApp } from "@/api/endpoints";
import type { AdminAppInfo } from "@/api/types";
import { installUpdate, installedVersion } from "@/lib/admin-device";

const EVERY_MS = 6 * 3600 * 1000;

export interface UpdateState {
  installed: { code: number; name: string };
  latest: AdminAppInfo;
}

let cached: { at: number; state: UpdateState | null } | null = null;

export async function checkForUpdate(force = false): Promise<UpdateState | null> {
  if (!force && cached && Date.now() - cached.at < EVERY_MS) return cached.state;
  const installed = await installedVersion();
  if (!installed) return null;
  let latest: AdminAppInfo;
  try {
    latest = await getAdminApp();
  } catch {
    return cached?.state ?? null;
  }
  const state =
    latest.available && latest.version_code !== null && latest.version_code > installed.code ? { installed, latest } : null;
  cached = { at: Date.now(), state };
  return state;
}

export function useAdminUpdate(): UpdateState | null {
  const [state, setState] = useState<UpdateState | null>(cached?.state ?? null);
  useEffect(() => {
    let alive = true;
    const look = () => void checkForUpdate().then((next) => alive && setState(next));
    look();
    const onVisible = () => {
      if (document.visibilityState === "visible") look();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return state;
}

const REASON: Record<string, string> = {
  sha256_mismatch: "بصمةُ الحزمة المنزَّلة لا تطابق المنشورة — لم تُثبَّت",
  foreign_package: "الحزمةُ ليست لتطبيق المشرف — لم تُثبَّت",
  not_newer: "المثبَّتُ هو الأحدث",
  foreign_signer: "الحزمةُ موقّعةٌ بغير مفتاح المشرف — لم تُثبَّت",
  install_not_allowed: "اسمح بالتثبيت من هذا التطبيق في الشاشة التي فُتحت، ثم اضغط «حدِّث الآن» ثانيةً",
};

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 0x8000) binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** **نزّل وطابق وسلّم للمثبّت** — يعيد رسالةً للعرض حين يتعذّر، أو `null` حين فتح أندرويد شاشةَ التثبيت */
export async function downloadAndInstall(expected: string): Promise<string | null> {
  const bytes = await adminAppApkBytes();
  if ((await sha256Hex(bytes)) !== expected.toLowerCase()) return REASON.sha256_mismatch;
  try {
    await installUpdate(toBase64(bytes), expected);
    return null;
  } catch (caught) {
    const code = (caught as { message?: string; code?: string })?.message ?? "";
    return REASON[code] ?? "تعذّر بدءُ التثبيت";
  }
}
