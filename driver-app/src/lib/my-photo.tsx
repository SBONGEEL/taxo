/** **صورتي في دائرة الرئيسيّة** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثانياً»: «افحص الشيء نفسه لصورة الكابتن») — كانت دائرةُ رأس الرئيسيّة
 *  ترسم الحرفَ الأوّل دائماً، والصورةُ في «حسابي» وحدَه.
 *
 * **والصورةُ هي ما يراه الركّابُ الآن** (`GET /drivers/me/photo`): المعتمَدة، أو السابقةُ ما دامت الجديدةُ تنتظر المراجعة — فلا تُري
 *  الدائرةُ الكبتنَ صورةً لا يراها راكبُه. **وتُطلب مرّةً وتتشاركها الدوائر**، **وتُعاد** حين يغيّرها في «حسابي» (`bumpMyPhoto` بعد كلِّ
 *  رفعٍ وحذف) وحين يعود التطبيقُ إلى الواجهة (اعتمادُ المشرف يقع وهو خارجه). و٤٠٤ ⇐ الحرفُ كما كان.
 */

import { useEffect, useState } from "react";

import { getMyLivePhoto } from "@/api/endpoints";

let round = 0;
let current: { round: number; url: Promise<string | null> } | null = null;
const listeners = new Set<() => void>();

function urlFor(wanted: number): Promise<string | null> {
  if (current?.round === wanted) return current.url;
  const previous = current;
  const url = getMyLivePhoto()
    .then((blob) => (blob && blob.type.startsWith("image/") ? URL.createObjectURL(blob) : null))
    .catch(() => null);
  current = { round: wanted, url };
  void previous?.url.then((old) => {
    if (old) URL.revokeObjectURL(old);
  });
  return url;
}

/** **بعد كلِّ تغييرٍ في صورته** — تُطلب ثانيةً في كلِّ دائرة. */
export function bumpMyPhoto() {
  round += 1;
  listeners.forEach((listener) => listener());
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") bumpMyPhoto();
  });
}

/** رابطُ صورتي الحاليّة، أو `null` ⇐ يُرسم الحرف. */
export function useMyPhotoUrl(): string | null {
  const [seen, setSeen] = useState(round);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const listener = () => setSeen(round);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  useEffect(() => {
    let alive = true;
    void urlFor(seen).then((value) => {
      if (alive) setUrl(value);
    });
    return () => {
      alive = false;
    };
  }, [seen]);
  return url;
}

/** **ما في الدائرة**: صورتي إن كانت، وإلا الحرف — والدائرةُ نفسُها لصاحب الشاشة. */
export function MyAvatarFace({ initial }: { initial: string }) {
  const url = useMyPhotoUrl();
  return url ? <img className="t2-avatar-photo" src={url} alt="" draggable={false} /> : <>{initial}</>;
}
