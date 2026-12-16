/** **صورتي في كلِّ دائرة** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني، «ثانياً»): كان الراكبُ يرفع صورتَه في «بياناتي» فتظهر هناك وحدَها، ورأسُ «حسابي»
 *  ودائرةُ الرئيسيّة ورأسُ الخريطة يرسمون الحرفَ الأوّل — **لأنّ لا شيءَ في الجلسة كان يقول إنّ له صورة**.
 *
 * **والآن تقولها الجلسة**: `user.photo_rev` بصمةٌ تتغيّر مع كلِّ رفعٍ وحذف (`UserOut`). **فتُطلب الصورةُ مرّةً لكلِّ بصمة** وتتشاركها الدوائرُ
 *  كلُّها (رابطٌ واحدٌ في الذاكرة لا رابطٌ لكلِّ شاشة)، **وتُعاد حين تتغيّر** — و`ProfilePhoto` ينادي `refreshUser` بعد كلِّ تغيير، فتتبعه
 *  الدوائرُ كلُّها فوراً. **وبلا بصمةٍ** (لا صورة، أو خادمٌ أقدم): الحرفُ كما كان.
 */

import { useEffect, useState } from "react";

import { getMyPhoto } from "@/api/endpoints";
import { useSession } from "@/lib/session";

let current: { rev: string; url: Promise<string | null> } | null = null;

function release(entry: typeof current) {
  void entry?.url.then((url) => {
    if (url) URL.revokeObjectURL(url);
  });
}

function urlFor(rev: string): Promise<string | null> {
  if (current?.rev === rev) return current.url;
  const previous = current;
  const url = getMyPhoto()
    .then((blob) => (blob && blob.type.startsWith("image/") ? URL.createObjectURL(blob) : null))
    .catch(() => null);
  current = { rev, url };
  release(previous);
  return url;
}

/** رابطُ صورتي الحاليّة، أو `null` ⇐ يُرسم الحرف. */
export function useMyPhotoUrl(): string | null {
  const { user } = useSession();
  const rev = user?.photo_rev ?? null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!rev) {
      setUrl(null);
      if (current) {
        release(current);
        current = null;
      }
      return;
    }
    let alive = true;
    void urlFor(rev).then((value) => {
      if (alive) setUrl(value);
    });
    return () => {
      alive = false;
    };
  }, [rev]);
  return url;
}

/** **ما في الدائرة**: صورتي إن كانت، وإلا الحرف — والدائرةُ نفسُها (لونُها وحجمُها وزرُّها) لصاحب الشاشة. */
export function MyAvatarFace({ initial }: { initial: string }) {
  const url = useMyPhotoUrl();
  return url ? <img className="t2-avatar-photo" src={url} alt="" draggable={false} /> : <>{initial}</>;
}
