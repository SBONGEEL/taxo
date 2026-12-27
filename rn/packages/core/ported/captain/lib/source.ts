/** **رمزُ رابط التتبّع** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثاني، SPEC §١٤١): من أين جاء الكابتن — يُرسل مع التسجيل مرّةً ثم يُنسى.
 *
 * يصل من بابين: **مُحيلُ التثبيت** (`taxo_src` — الرابطُ `https://taxo.tajora.ly/k/<الرمز>` يحوّل إلى المتجر والرمزُ فيه)،
 * **و`?src=`** لمن فتح التطبيقَ على الويب. **ولا يُعرض ولا يُكتب باليد**، والخلفيّةُ تُهمل ما لا تعرفه ولا ترفض التسجيل.
 * والمُحيلُ يحتاج ملحقَ `InstallReferrer` في الغلاف — **وغلافٌ أقدمُ بلا الملحق يُتخطّى بصمت** حتى إصدارِ المتجر التالي.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

const KEY = "taxo.source";
const REFERRER_READ = "taxo.source.referrer-read";

/** أبجديةُ رموز الإحالة في الخلفية (`referrals.ALPHABET`) وطولُ الحقل — **ما خالفها لا يُحفظ**. */
function clean(raw: string | null | undefined): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  return /^[A-Z0-9]{4,16}$/.test(code) ? code : null;
}

function remember(raw: string | null | undefined): void {
  const code = clean(raw);
  if (!code) return;
  try {
    if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, code);
  } catch {
    /* مخزنٌ مقفل — يضيع المصدرُ ولا يضيع التسجيل */
  }
}

export function pendingSource(): string | undefined {
  try {
    return clean(localStorage.getItem(KEY)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function forgetSource(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* لا شيء */
  }
}

type ReferrerPlugin = { get(): Promise<{ referrer: string }> };
const installReferrer = registerPlugin<ReferrerPlugin>("InstallReferrer");

/** **يُسجَّل مرّةً عند الإقلاع**، **والمُحيلُ يُسأل مرّةً في عمر التثبيت** (ثابتٌ لا يتغيّر). */
export function listenForSource(): void {
  try {
    remember(new URLSearchParams(window.location.search).get("src"));
  } catch {
    /* لا شيء */
  }
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("InstallReferrer")) return;
  try {
    if (localStorage.getItem(REFERRER_READ)) return;
  } catch {
    return;
  }
  void installReferrer
    .get()
    .then(({ referrer }) => {
      remember(new URLSearchParams(referrer ?? "").get("taxo_src"));
      localStorage.setItem(REFERRER_READ, "1");
    })
    .catch(() => undefined);
}
