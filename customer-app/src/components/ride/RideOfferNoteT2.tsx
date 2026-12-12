/** **ما يُقال للراكب عن خصم مشواره** (لوحةُ العروض، أمرُ المالك ٢٠٢٦-١٢-١٢، البند ٤) — **لا وعدَ قبل القبول**.
 *
 *  قبل قبول كابتنٍ مؤهَّل: «الخصم يُطبَّق عند قبول كابتنٍ مشارك». والخادمُ وحدَه يقول إن كان الخصمُ معلَّقاً أو مؤكَّداً
 *  (`GET /rider-offers/ride/{id}`)، ولا شيءَ يُرسم لمشوارٍ بلا عرضٍ من اللوحة.
 */
import { useEffect, useState } from "react";

import { getRideOfferNote } from "@/api/endpoints";
import type { RideOfferNote } from "@/api/types";
import { tr } from "@/lib/i18n";
import { formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";

export function RideOfferNoteT2({ rideId, status }: { rideId: string; status: string }) {
  const [note, setNote] = useState<RideOfferNote | null>(null);
  useEffect(() => {
    let alive = true;
    getRideOfferNote(rideId)
      .then((res) => alive && setNote(res.note))
      .catch(() => alive && setNote(null));
    return () => {
      alive = false;
    };
  }, [rideId, status]);
  if (!note) return null;
  return (
    <span className="t2-srch-chip" data-testid="ride-offer-note">
      <Icon name="sell" />
      {note.confirmed
        ? tr("«{0}» مطبَّق — نحو {1}", { 0: note.title, 1: formatAmount(note.estimate, null) })
        : note.pending_until_accept
          ? tr("«{0}»: الخصم يُطبَّق عند قبول كابتنٍ مشارك", { 0: note.title })
          : tr("«{0}» مطبَّق على مشوارك", { 0: note.title })}
    </span>
  );
}
