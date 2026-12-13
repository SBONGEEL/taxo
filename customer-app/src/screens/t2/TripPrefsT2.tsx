/** **تفضيلاتُ رحلتي** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٦، لوحةُ التصميم 7nQtGephB7z4yH8vzYUXbv) — في «خيارات» ورقة الطلب.
 *
 * بلا كلام · بلا موسيقى · مكيّف · معي أغراض · معي طفل (القائمةُ من اللوحة لكلِّ دولة) وملاحظةٌ قصيرة — **تُحفظ في الحساب** فتُرسل مع كلِّ
 * طلبٍ من الخلفية نفسِها، والكابتنُ يراها قبل القبول وأثناء الرحلة. **ولا تغيّر السعر.** والتسميةُ الفرنسيّةُ من اللوحة حين تكون اللغةُ فرنسيّة.
 */
import { useEffect, useRef, useState } from "react";

import { myTripPreferences, saveTripPreferences, type TripPreferences } from "@/api/endpoints";
import { language, tr } from "@/lib/i18n";

export function TripPrefsT2() {
  const [prefs, setPrefs] = useState<TripPreferences | null>(null);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const saved = useRef("");

  useEffect(() => {
    let alive = true;
    myTripPreferences()
      .then((got) => {
        if (!alive) return;
        setPrefs(got);
        setNote(got.note);
        saved.current = got.note;
      })
      .catch(() => alive && setPrefs(null));
    return () => {
      alive = false;
    };
  }, []);

  if (!prefs || prefs.options.length === 0) return null;

  async function save(keys: string[], nextNote: string) {
    try {
      const got = await saveTripPreferences({ keys, note: nextNote });
      setPrefs(got);
      saved.current = got.note;
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  function toggle(key: string) {
    if (!prefs) return;
    const keys = prefs.keys.includes(key) ? prefs.keys.filter((k) => k !== key) : [...prefs.keys, key];
    setPrefs({ ...prefs, keys });
    void save(keys, note);
  }

  const french = language === "fr";
  return (
    <div className="t2-trip-prefs" data-testid="trip-prefs">
      <div className="t2-trip-prefs-title">
        {tr("تفضيلاتُ رحلتي")} <span>{tr("· محفوظةٌ لكلِّ رحلة")}</span>
      </div>
      <div className="t2-trip-prefs-chips">
        {prefs.options.map((option) => (
          <button
            key={option.key}
            type="button"
            className="t2-trip-pref"
            aria-pressed={prefs.keys.includes(option.key)}
            onClick={() => toggle(option.key)}
          >
            {french && option.label_fr ? option.label_fr : option.label}
          </button>
        ))}
      </div>
      <label className="t2-trip-prefs-note">
        {tr("ملاحظةٌ للكابتن (اختياريّة)")}
        <textarea
          rows={2}
          maxLength={120}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => note !== saved.current && void save(prefs.keys, note)}
        />
      </label>
      {failed ? <p className="t2-sheet-fine">{tr("لم تُحفظ التفضيلات — حاول مرّةً أخرى.")}</p> : null}
    </div>
  );
}
