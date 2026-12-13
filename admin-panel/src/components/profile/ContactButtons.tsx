/** **زرّا «اتصال» و«واتساب» في ملفّ المستخدم** (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣) — `lib/contact-apps.ts` يقرّر، وهذا يرسم.
 *
 * في تطبيق المشرف: «افتح بأي واتساب؟» بالمثبَّت وحدَه، و«الاتصال من أي شريحة؟» حين تكون أكثرَ من واحدة، ومعهما «تذكّر اختياري».
 * وفي المتصفّح أو غلافٍ أقدم: الرابطان كما كانا (`tel:` و`wa.me`). **ولا يُرسل شيءٌ آليّاً.**
 */
import { useState } from "react";

import { Sheet, SheetRow } from "@/components/ui/Sheet";
import {
  choose,
  hasNative,
  openWhatsapp,
  phoneDigits,
  placeCall,
  remember,
  remembered,
  simOptions,
  whatsappOptions,
  type ContactKind,
  type ContactOption,
} from "@/lib/contact-apps";
import { Icon } from "@/taxo2";

interface Asking {
  kind: ContactKind;
  options: ContactOption[];
}

export function ContactButtons({ phone }: { phone: string }) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [keep, setKeep] = useState(false);
  const telHref = `tel:${phone.replace(/\s+/g, "")}`;
  const waHref = `https://wa.me/${phoneDigits(phone)}`;

  async function go(kind: ContactKind, option: ContactOption | null) {
    if (kind === "whatsapp") {
      if (option && (await openWhatsapp(option.id, phone))) return;
      window.open(waHref, "_blank", "noopener,noreferrer");
      return;
    }
    if (await placeCall(phone, option?.id)) return;
    window.location.href = telHref;
  }

  async function start(kind: ContactKind) {
    const options = kind === "whatsapp" ? await whatsappOptions() : await simOptions();
    const choice = choose(options ?? [], remembered(kind));
    if (choice.kind === "ask") {
      setKeep(false);
      setAsking({ kind, options: choice.options });
      return;
    }
    await go(kind, choice.kind === "direct" ? choice.option : null);
  }

  function pick(option: ContactOption) {
    if (!asking) return;
    const kind = asking.kind;
    if (keep) remember(kind, option.id);
    setAsking(null);
    void go(kind, option);
  }

  const native = hasNative();
  return (
    <>
      {native ? (
        <button type="button" className="ad-pf-contact" onClick={() => void start("sim")}>
          <Icon name="smartphone" /> اتصال
        </button>
      ) : (
        <a className="ad-pf-contact" href={telHref}>
          <Icon name="smartphone" /> اتصال
        </a>
      )}
      {native ? (
        <button type="button" className="ad-pf-contact" onClick={() => void start("whatsapp")}>
          <Icon name="forum" /> واتساب
        </button>
      ) : (
        <a className="ad-pf-contact" href={waHref} target="_blank" rel="noopener noreferrer">
          <Icon name="forum" /> واتساب
        </a>
      )}
      {asking ? (
        <Sheet title={asking.kind === "whatsapp" ? "افتح بأي واتساب؟" : "الاتصال من أي شريحة؟"} onClose={() => setAsking(null)}>
          {asking.options.map((option) => (
            <SheetRow key={option.id} onClick={() => pick(option)}>
              <Icon name={asking.kind === "whatsapp" ? "forum" : "smartphone"} />
              <span>{option.label}</span>
            </SheetRow>
          ))}
          <label className="ad-contact-keep">
            <input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} />
            <span>تذكّر اختياري</span>
          </label>
          <p className="ad-contact-note">يُغيَّر من «الأمان ← التواصل من الهاتف».</p>
        </Sheet>
      ) : null}
    </>
  );
}
