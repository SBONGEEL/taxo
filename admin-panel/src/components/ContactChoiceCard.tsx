/** **«التواصل من الهاتف»** (أمرُ المالك ٢٠٢٦-١٢-١٣، المهمّة ٣) — في «الأمان» بجانب قفل التطبيق، لأنه «ما يخصّ جهازي»: النسخةُ المتذكَّرة
 * من واتساب والشريحةُ المتذكَّرة للاتصال، وزرٌّ لنسيان كلٍّ فيُسأل في المرّة القادمة. **لا يُرسم في المتصفّح** (لا اختيارَ هناك). */
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { hasNative, remember, remembered, WHATSAPP_LABEL } from "@/lib/contact-apps";

export function ContactChoiceCard() {
  const [whatsapp, setWhatsapp] = useState(() => remembered("whatsapp"));
  const [sim, setSim] = useState(() => remembered("sim"));
  if (!hasNative()) return null;
  return (
    <section className="mt-24 rounded-16 border border-line bg-surface p-16" data-testid="contact-choice">
      <h2 className="text-15 font-bold text-ink">التواصل من الهاتف</h2>
      <p className="mt-4 text-12.5 leading-note text-muted">
        زرّا «واتساب» و«اتصال» في ملفّ المستخدم يسألانك حين يوجد أكثرُ من واتساب أو أكثرُ من شريحة. ما اخترتَ تذكّرَه يظهر هنا.
      </p>
      <div className="mt-12 flex flex-col gap-8">
        <div className="flex items-center justify-between gap-8">
          <span className="text-13">واتساب: {whatsapp ? (WHATSAPP_LABEL[whatsapp] ?? whatsapp) : "يسألني في كلِّ مرّة"}</span>
          {whatsapp ? (
            <Button size="sm" variant="secondary" onClick={() => { remember("whatsapp", null); setWhatsapp(null); }}>
              اسألني في كلِّ مرّة
            </Button>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-8">
          <span className="text-13">شريحةُ الاتصال: {sim ? "محفوظة" : "يسألني في كلِّ مرّة"}</span>
          {sim ? (
            <Button size="sm" variant="secondary" onClick={() => { remember("sim", null); setSim(null); }}>
              اسألني في كلِّ مرّة
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
