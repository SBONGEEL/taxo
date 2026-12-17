/** **بطاقةُ الهديّة عند فتح التطبيق** (أمرُ المالك ٢٠٢٦-١٢-١٧ السابع، «ثالثاً» — لوحةُ Claude Design «بطاقة الهدية»).
 *
 * تأثيرٌ أو سيارةٌ أهدتها الإدارةُ لهذا الكابتن أو لمجموعته: **«ركّبه الآن»** يستلمها ويركّبها في اللحظة نفسِها، و**«استلم»** يضعها في
 * «مركباتي» وحدَها. **وتُعرض واحدةً واحدة** إن وصلت أكثرُ من هديّة («١ من ٢»)، ولا تُغلق بالنقر على الظلّ — هديّةٌ تُستلم بيدٍ قاصدة.
 *
 * **والمدّةُ تبدأ من الاستلام** وتُقال قبل الضغط، وعند انتهائها تعود السيارةُ إلى ما كانت عليه (الخلفيّةُ تفعل ذلك — لا شيءَ هنا).
 * **ولا مالَ في البابين**. وتُرسم في فرع «معتمد» وحدَه بعد ورقة الاحتفال، كأخواتها (`App.tsx`).
 */

import { useCallback, useEffect, useState } from "react";

import { claimGift, getPendingGifts } from "@/api/endpoints";
import type { PendingGift } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { countOf, DAYS } from "@/lib/arabic-count";
import { useBackLayer } from "@/lib/back-layers";
import { useGarage } from "@/lib/garage";
import { tr } from "@/lib/i18n";
import { skinAssetUrl } from "@/lib/skins";
import { carTopSrc } from "@/taxo2/cars";
import { FxSwatch } from "@/taxo2/Fx";

function durationLine(days: number | null): string {
  if (days === null) return tr("هديّةٌ دائمة — تبقى لك");
  if (days === 7) return tr("لمدّة أسبوع من الاستلام — ثمّ تعود سيارتُك كما كانت");
  if (days === 30) return tr("لمدّة شهر من الاستلام — ثمّ تعود سيارتُك كما كانت");
  return tr("لمدّة {0} من الاستلام — ثمّ تعود سيارتُك كما كانت", { 0: countOf(days, DAYS) });
}

export function GiftCardSheet() {
  const { enabled, activeSkin, refresh } = useGarage();
  const [gifts, setGifts] = useState<PendingGift[]>([]);
  const [busy, setBusy] = useState<"claim" | "equip" | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setGifts((await getPendingGifts()).items.filter((gift) => gift.status === "pending"));
    } catch {
      // **تعذّرُ السؤال لا يرسم شيئاً** — الهديّةُ باقيةٌ في الخلفيّة وتظهر في الفتحة التالية
      setGifts([]);
    }
  }, []);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const gift = gifts[0] ?? null;
  // **والرجوعُ يؤجّلها لا يرفضها** (كـ«لاحقاً» في بطاقة المؤسِّس): تُخفى في هذه الجلسة وتبقى «معلّقةً» في الخلفيّة فتعود في الفتحة التالية —
  // الظلُّ لا يغلقها، والرجوعُ لا يُحبس خلفها (`tests/overlays-back.test.ts`)
  const [later, setLater] = useState(false);
  useBackLayer(Boolean(gift) && !later, () => setLater(true));
  if (!gift || later) return null;

  async function take(equip: boolean) {
    if (!gift) return;
    setBusy(equip ? "equip" : "claim");
    setFailed(false);
    try {
      await claimGift(gift.id, equip);
      setGifts((rest) => rest.slice(1));
      await refresh().catch(() => undefined);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  const effect = gift.skin.kind === "effect";
  const carSrc = activeSkin?.map_image_url ? skinAssetUrl(activeSkin.map_image_url) : carTopSrc();

  return (
    <div className="absolute inset-0 z-50 animate-fadein-fast bg-dim" data-testid="gift-card">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gift-card-title"
        className="absolute inset-x-0 bottom-0 flex animate-slideup flex-col items-center gap-12 rounded-t-24 border-t border-line bg-surface px-18 pb-24 pt-20 text-center"
      >
        <span className="rounded-full border border-brand-brd bg-brand-soft px-12 py-4 text-11.5 font-semibold text-ink">
          {gifts.length > 1 ? tr("هديّة من TAXO · {0} من {1}", { 0: 1, 1: gifts.length }) : tr("هديّة من TAXO")}
        </span>

        <div className="grid h-150 w-150 place-items-center overflow-hidden rounded-24 bg-surface-2">
          {effect && gift.skin.map_effect ? (
            <FxSwatch effect={gift.skin.map_effect} carSrc={carSrc} size={150} />
          ) : gift.skin.store_image_url ? (
            <img src={skinAssetUrl(gift.skin.store_image_url)} alt={gift.skin.name} className="h-full w-full object-contain" />
          ) : null}
        </div>

        <div>
          <h2 id="gift-card-title" className="text-20 font-bold text-ink">
            {gift.skin.name}
          </h2>
          {gift.skin.perk ? <p className="mt-2 text-12.5 leading-note text-muted">{gift.skin.perk}</p> : null}
        </div>

        {gift.message ? (
          <div className="w-full rounded-16 bg-surface-2 px-14 py-12 text-start text-13 leading-note text-ink">
            «{gift.message}»
            <div className="mt-2 text-11.5 text-muted">{tr("من إدارة TAXO")}</div>
          </div>
        ) : null}

        <p className="text-12 font-semibold text-warn">{durationLine(gift.duration_days)}</p>
        {failed ? <p className="text-12 font-semibold text-danger">{tr("تعذّر الاستلام — حاول مرّةً أخرى")}</p> : null}

        <div className="flex w-full gap-10">
          <Button className="flex-1" size="md" loading={busy === "equip"} disabled={busy !== null} onClick={() => void take(true)}>
            {tr("ركّبه الآن")}
          </Button>
          <Button className="flex-1" size="md" variant="secondary" loading={busy === "claim"} disabled={busy !== null} onClick={() => void take(false)}>
            {tr("استلم")}
          </Button>
        </div>
      </div>
    </div>
  );
}
