/** **«افتح بأي واتساب؟» و«الاتصال من أي شريحة؟»** (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣) — مرآةُ `ContactAppsPlugin.java`.
 *
 * زرّا «واتساب» و«اتصال» في ملفّ المستخدم، في تطبيق المشرف وفي اللوحة على الهاتف:
 * * **واتساب**: المثبَّتُ وحدَه من النسختين — واحدةٌ ⇐ تُفتح مباشرةً؛ أكثرُ ⇐ «افتح بأي واتساب؟» ومعه «تذكّر اختياري».
 * * **اتصال**: شريحةٌ واحدة ⇐ اتصالٌ مباشر؛ أكثرُ ⇐ «الاتصال من أي شريحة؟» بالتذكّر نفسِه.
 * * **والتذكّرُ على هذا الجهاز وحدَه** (لا في الخادم)، ويُغيَّر أو يُنسى من «الأمان ← التواصل من الهاتف».
 *
 * **وفي المتصفّح أو غلافٍ أقدمَ بلا الملحق**: كما كان — `wa.me` ورابطُ `tel:`. **ولا يُرسَل شيءٌ آليّاً**: تُفتح المحادثةُ أو المتّصل،
 * والكتابةُ والإرسالُ بيد الموظّف.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

import { phoneDigits, type ContactOption } from "@/lib/contact-choice";

export { choose, phoneDigits, type Choice, type ContactOption } from "@/lib/contact-choice";

interface ContactAppsNative {
  whatsapps(): Promise<{ apps: { pkg: string; label: string }[] }>;
  openWhatsapp(options: { pkg: string; number: string }): Promise<void>;
  sims(): Promise<{ sims: ContactOption[]; denied?: boolean }>;
  call(options: { number: string; sim?: string }): Promise<void>;
}

const native = Capacitor.isNativePlatform() ? registerPlugin<ContactAppsNative>("ContactApps") : null;

export type ContactKind = "whatsapp" | "sim";
const KEY: Record<ContactKind, string> = { whatsapp: "taxo.contact.whatsapp", sim: "taxo.contact.sim" };

export function remembered(kind: ContactKind): string | null {
  try {
    return window.localStorage.getItem(KEY[kind]);
  } catch {
    return null;
  }
}

export function remember(kind: ContactKind, id: string | null): void {
  try {
    if (id) window.localStorage.setItem(KEY[kind], id);
    else window.localStorage.removeItem(KEY[kind]);
  } catch {
    // تخزينٌ ممنوعٌ في هذا المتصفّح — يُسأل في كلِّ مرّة
  }
}

/** **هل الملحقُ هنا؟** — غلافٌ أقدمُ من هذه الحزمة لا يعرفه، فيبقى الطريقُ القديم. */
export function hasNative(): boolean {
  return native !== null;
}

export async function whatsappOptions(): Promise<ContactOption[] | null> {
  if (!native) return null;
  try {
    const { apps } = await native.whatsapps();
    return apps.map((app) => ({ id: app.pkg, label: app.label }));
  } catch {
    return null;
  }
}

export async function simOptions(): Promise<ContactOption[] | null> {
  if (!native) return null;
  try {
    const { sims } = await native.sims();
    return sims;
  } catch {
    return null;
  }
}

export async function openWhatsapp(pkg: string, phone: string): Promise<boolean> {
  if (!native) return false;
  try {
    await native.openWhatsapp({ pkg, number: phoneDigits(phone) });
    return true;
  } catch {
    return false;
  }
}

export async function placeCall(phone: string, sim?: string): Promise<boolean> {
  if (!native) return false;
  try {
    await native.call({ number: phoneDigits(phone), sim });
    return true;
  } catch {
    return false;
  }
}

export const WHATSAPP_LABEL: Record<string, string> = { "com.whatsapp": "واتساب", "com.whatsapp.w4b": "واتساب للأعمال" };
