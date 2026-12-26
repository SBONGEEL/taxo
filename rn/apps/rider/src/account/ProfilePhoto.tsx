// **صورتي** — `components/ProfilePhoto.tsx` الحاليّ: اختيارٌ من الهاتف ورفعٌ وحذفٌ بتأكيد، وتظهر فور رفعها.
// **بلا محرّرِ قصٍّ هنا**: الصورةُ تُرفع كما اختيرت وتُعرض في دائرةٍ تملؤها — والتقاطُها بكاميرا الهاتف ثمّ اختيارُها (لا إذنَ كاميرا في التطبيق).

import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { fonts, space } from '@taxo/core';
import { Button, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { clearMyPhoto, getMyPhoto, setMyPhoto } from '@/api/endpoints';
import { tr } from '@/lib/i18n';
import { useSession } from '@/lib/session';

import { IMAGE_TYPES, asUpload, pickFile } from '../files';

export function ProfilePhoto({ initial }: { initial: string }) {
  const ui = useUi();
  const { refreshUser } = useSession();
  const [uri, setUri] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(() => {
    getMyPhoto()
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => setUri(typeof reader.result === 'string' ? reader.result : null);
        reader.readAsDataURL(blob);
      })
      // ٤٠٤: لا صورةَ بعد — يبقى الحرف
      .catch(() => setUri(null));
  }, []);
  useEffect(read, [read]);

  const run = async (work: () => Promise<boolean>, fallback: string) => {
    setError(null);
    try {
      if (!(await work())) return;
      setOpen(false);
      setRemoving(false);
      await refreshUser().catch(() => undefined);
      read();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : fallback);
    }
  };

  return (
    <>
      <Press testID="profile-photo-circle" label={tr('صورة الملف')} onPress={() => setOpen(true)} style={[styles.circle, { backgroundColor: ui.c.accent }]}>
        {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Txt style={[styles.letter, { color: ui.c.onAccent }]}>{initial}</Txt>}
      </Press>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          setRemoving(false);
        }}
        title={tr('صورة الملف')}
        testID="profile-photo-sheet"
      >
        <View style={styles.sheet}>
          {removing ? (
            <>
              <Txt>{tr('ستُحذف صورتك، ويظهر حرفُ اسمك بدلاً منها.')}</Txt>
              <Button
                testID="profile-photo-remove-yes"
                label={tr('نعم، احذفها')}
                kind="danger"
                size="md"
                onPress={() =>
                  run(async () => {
                    await clearMyPhoto();
                    return true;
                  }, tr('تعذّر حذف الصورة'))
                }
              />
              <Button testID="profile-photo-remove-no" label={tr('تراجع')} kind="ghost" size="md" onPress={() => setRemoving(false)} />
            </>
          ) : (
            <>
              <Button
                testID="profile-photo-pick"
                label={tr('اختيار من المعرض')}
                kind="primary"
                size="md"
                onPress={() =>
                  run(async () => {
                    const file = await pickFile(IMAGE_TYPES);
                    if (!file) return false;
                    await setMyPhoto(asUpload(file));
                    return true;
                  }, tr('تعذّرت قراءة الصورة — اختر صورةً أخرى'))
                }
              />
              {uri ? <Button testID="profile-photo-remove" label={tr('حذف')} kind="ghost" size="md" onPress={() => setRemoving(true)} /> : null}
            </>
          )}
          {error ? (
            <Txt color={ui.c.danger} testID="profile-photo-error">
              {error}
            </Txt>
          ) : null}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  circle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: 72, height: 72 },
  letter: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 42 },
  sheet: { gap: space.md, paddingBottom: space.md },
});
