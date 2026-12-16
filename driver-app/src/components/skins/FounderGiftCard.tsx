/** **بطاقةُ هديّة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثالثاً/٤») — لوحةُ Claude Design «بطاقة هدية المؤسسين»
 *  (https://claude.ai/artifact/YZwt3HGz4kB6vSAHuHPEBy).
 *
 * **تُسأل عند فتح الرئيسيّة** (`GET /vehicle-skins/founder-car`)، **وتُرسم حين** يقول الخادم `available` ولم يُستلم شيءٌ بعد.
 * والخادمُ وحدَه يقرّر الأهليّة: مفتاحُ الدولة `car_gift_mode` (مطفأٌ افتراضاً · حساباتُ التجربة · كلُّ المؤسِّسين بيد المالك) —
 * **فلا شرطَ هنا يفترق عنه**، والتطبيقُ لا يعرف من هو المؤسِّس.
 *
 * «لاحقاً» تُخفيها **لهذه الجلسة** وحدَها (`sessionStorage`) — فتعود في الفتح التالي حتى يستلم. **ولا رسالةَ ولا إشعار**: بطاقةٌ تُرسم فقط.
 * والاستلامُ لونٌ واحدٌ مرّةً، ويُفعَّل فوراً (الخادم)، ويُبدَّل من «مركباتي».
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { claimFounderCar, getFounderCar } from "@/api/endpoints";
import type { FounderCar } from "@/api/types";
import { useBackLayer } from "@/lib/back-layers";
import { tr } from "@/lib/i18n";
import { skinAssetUrl } from "@/lib/skins";
import { digits } from "@/lib/utils";
import { Icon } from "@/taxo2";

const LATER_KEY = "taxo.founderCar.later";

function laterThisSession(): boolean {
  try {
    return sessionStorage.getItem(LATER_KEY) === "1";
  } catch {
    return false;
  }
}

export function FounderGiftCard({ calm }: { calm: boolean }) {
  const navigate = useNavigate();
  const [car, setCar] = useState<FounderCar | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hidden, setHidden] = useState(laterThisSession);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);

  useEffect(() => {
    let live = true;
    getFounderCar()
      .then((value) => {
        if (!live) return;
        setCar(value);
        setPicked(value.colours[0]?.skin_id ?? null);
      })
      .catch(() => {
        // **صمتٌ بقصد**: بطاقةٌ زينةٌ لا تعطّل الرئيسيّة — تُسأل ثانيةً في الفتح التالي
      });
    return () => {
      live = false;
    };
  }, []);

  const later = () => {
    try {
      sessionStorage.setItem(LATER_KEY, "1");
    } catch {
      // لا تخزينَ متاحاً — تُخفى للحظة وحدَها
    }
    setHidden(true);
  };

  const open = calm && !hidden && !!car && car.available && car.colours.length > 0 && !(car.claimed_skin_id && !claimed);
  // **زرُّ الرجوع يغلقها كـ«لاحقاً»** — لا طبقةَ يبقى الكابتنُ حبيسَها
  useBackLayer(open, later);

  if (!open || !car) return null;

  const colour = car.colours.find((item) => item.skin_id === picked) ?? car.colours[0];
  const number = car.number === null ? tr("تجربة") : `#${digits(String(car.number).padStart(3, "0"))}`;

  const claim = async () => {
    if (!colour || busy) return;
    setBusy(true);
    setError(null);
    try {
      setCar(await claimFounderCar(colour.skin_id));
      setClaimed(true);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : tr("تعذّر الاستلام الآن — حاول بعد قليل."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="t2-fgift-scrim" role="dialog" aria-modal="true" aria-labelledby="t2-fgift-title">
      <div className="t2-fgift">
        <div className="t2-fgift-hero">
          <span className="t2-fgift-pill">{tr("هديّةُ المؤسِّسين")}</span>
          <h2 id="t2-fgift-title" className="t2-fgift-title">
            {claimed ? tr("سيّارتُك الآن على الطريق") : tr("سيّارتُك المرقّمة وصلت")}
          </h2>
          <div className="t2-fgift-art">
            <img src={skinAssetUrl(colour.store_image_url)} alt={colour.name} />
            <span className="t2-fgift-number" dir="ltr">
              {number}
            </span>
          </div>
        </div>
        <div className="t2-fgift-body">
          <p className="t2-fgift-text">
            {claimed
              ? tr("فعّلناها لك. يراها راكبُك على الخريطة بعد قبول الرحلة، وتبدّلها متى شئت من «مركباتي».")
              : tr("شكراً لأنّك من أوائل كباتن TAXO. رقمُك لا يتكرّر، ويراه الراكبُ على سيّارتك بعد قبول الرحلة.")}
          </p>
          {claimed ? null : (
            <div className="t2-fgift-colours">
              <span className="t2-fgift-label">{tr("اختر اللون")}</span>
              <div className="t2-fgift-swatches" role="radiogroup" aria-label={tr("اختر اللون")}>
                {car.colours.map((item) => (
                  <button
                    key={item.skin_id}
                    type="button"
                    role="radio"
                    aria-checked={item.skin_id === colour.skin_id}
                    aria-label={item.name}
                    className={item.skin_id === colour.skin_id ? "t2-fgift-swatch on" : "t2-fgift-swatch"}
                    onClick={() => setPicked(item.skin_id)}
                  >
                    <img src={skinAssetUrl(item.map_image_url)} alt="" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {error ? (
            <p className="t2-note danger" role="alert">
              <Icon name="error" />
              {error}
            </p>
          ) : null}
          {claimed ? (
            <>
              <button type="button" className="t2-fgift-cta" onClick={() => setHidden(true)}>
                {tr("رائع")}
              </button>
              <button type="button" className="t2-fgift-later" onClick={() => navigate("/account/garage")}>
                {tr("مركباتي")}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="t2-fgift-cta" disabled={busy} onClick={() => void claim()}>
                <Icon name="redeem" fill />
                {tr("استلم سيّارتك")}
              </button>
              <button type="button" className="t2-fgift-later" onClick={later}>
                {tr("لاحقاً")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
