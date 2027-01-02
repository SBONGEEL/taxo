// **«كابتن مؤسِّس»** (`/account/founder`) بمنطق `screens/t2/FounderT2.tsx` ونصوصِها حرفاً: رقمُه الدائم، ومفتاحُ الظهور في جدار المؤسّسين،
// والجدارُ نفسُه، وسطرُ السفير؛ وغيرُ المؤسِّس يرى الشرحَ وعدّادَ المقاعد الباقية — ولا شارةَ تُخترع له.
//
// **والمعاينةُ واحدةٌ تُسحب** (البطاقة · الشهادة · الملصق) **وتحتها زرّان**: «حفظ» و«مشاركة» للشريحة الظاهرة. القوالبُ هي قوالبُ
// `lib/founder-art.ts` نفسُها، تُرسم على لوحة رسمٍ في الجهاز (`modules/taxo-files`): البطاقةُ والملصقُ صورةً إلى المعرض، والشهادةُ
// والملصقُ PDF إلى التنزيلات — كما في التطبيق السابق.

import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { type FounderInput, drawFounder, fonts, radius, saveDrawn, shareDrawn, space } from '@taxo/core';
import { Button, IconButton, LineIcon, OrangeHeader, Press, Skeleton, Toggle, Txt, qrCells, useUi } from '@taxo/ui';

import { getFounderSeats, getFounderSignature, getFounderWall, getMyFounder, getMyLivePhoto, setMyFounderWall } from '@/api/endpoints';
import type { FounderSeats, FounderWallRow, MyFounder } from '@/api/types';
import { useDriver } from '@/lib/driver';
import { tr } from '@/lib/i18n';
import { digits } from '@/lib/utils';

// أندرويد إلى Google Play والآيفونُ إلى نسخته — يقرّره الرابطُ نفسُه
const DOWNLOAD_URL = 'https://driver.tajora.ly';
const VERIFY_BASE = 'https://taxo.tajora.ly/verify/';

type FileKind = { template: string; ext: 'png' | 'pdf' };
/** **الشرائحُ الثلاث** — ما يُرى، وما يُحفظ (بترتيبه)، وما يُشارك؛ والنسبةُ عرضٌ إلى ارتفاع */
const SLIDES: { id: string; title: string; ratio: number; preview: string; save: FileKind[]; share: FileKind }[] = [
  { id: 'card', title: 'البطاقة', ratio: 1080 / 640, preview: 'profile_card', save: [{ template: 'profile_card', ext: 'png' }], share: { template: 'profile_card', ext: 'png' } },
  {
    id: 'certificate',
    title: 'الشهادة',
    ratio: 2480 / 1754,
    preview: 'certificate_png',
    save: [
      { template: 'certificate_pdf', ext: 'pdf' },
      { template: 'certificate_png', ext: 'png' },
    ],
    share: { template: 'certificate_png', ext: 'png' },
  },
  {
    id: 'sticker',
    title: 'ملصق السيارة',
    ratio: 50 / 17,
    preview: 'sticker_png',
    save: [
      { template: 'sticker_large_pdf', ext: 'pdf' },
      { template: 'sticker_png', ext: 'png' },
    ],
    share: { template: 'sticker_png', ext: 'png' },
  },
];
const MIME = { png: 'image/png', pdf: 'application/pdf' } as const;
/** أسماءُ الملفّات — `fileName` في `lib/founder-art.ts` */
const fileName = (kind: FileKind, number: number) => `taxo-founder-${number}-${kind.template}.${kind.ext}`;

function dataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export function Founder({ onBack }: { onBack: () => void }) {
  const ui = useUi();
  const { profile, error: profileError, loading: profileLoading, retry: retryProfile } = useDriver();
  const [mine, setMine] = useState<MyFounder | null>(null);
  const [seats, setSeats] = useState<FounderSeats | null>(null);
  const [wall, setWall] = useState<FounderWallRow[]>([]);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [art, setArt] = useState<FounderInput | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [undrawn, setUndrawn] = useState(false);
  const [index, setIndex] = useState(0);
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const width = Math.min(useWindowDimensions().width, 560) - space.page * 2;

  useEffect(() => {
    getMyFounder()
      .then(setMine)
      .catch(() => setMine({ founder: false, wall_opt_in: false, ambassador: false }));
  }, []);
  // **مقاعدُ دولته وجدارُها** (§١٤٤-ب) — لكلِّ دولةٍ ترقيمُها
  const country = profile?.user.country_code ?? null;
  useEffect(() => {
    if (!country) return;
    getFounderSeats(country)
      .then(setSeats)
      .catch(() => setSeats(null));
    getFounderWall(country)
      .then(setWall)
      .catch(() => setWall([]));
  }, [country]);

  const toggleWall = async () => {
    if (!mine) return;
    const answer = await setMyFounderWall(!mine.wall_opt_in).catch(() => null);
    if (answer) {
      setMine({ ...mine, wall_opt_in: answer.wall_opt_in });
      // الجدارُ يُعاد قراءتُه: من اختار يظهر فيه، ومن تراجع يغيب
      if (country)
        getFounderWall(country)
          .then(setWall)
          .catch(() => undefined);
    }
  };

  // **بياناتُ القوالب مرّةً واحدة** — الصورةُ المعتمدةُ وحدَها، والتوقيعُ إن رُفع؛ ثمّ المعايناتُ الثلاث بالترتيب
  useEffect(() => {
    if (!profile || !mine?.founder || mine.number == null || !mine.founded_at) return undefined;
    let alive = true;
    const { number, founded_at: foundedAt } = mine;
    const code = mine.certificate_code ?? null;
    void (async () => {
      const [photo, signature] = await Promise.all([
        getMyLivePhoto().then(dataUrl).catch(() => null),
        mine.has_signature ? getFounderSignature().then(dataUrl).catch(() => null) : Promise.resolve(null),
      ]);
      const next: FounderInput = {
        art: { name: profile.user.name, number, country: mine.country_code ?? profile.user.country_code, foundedAt, code },
        photo,
        signature,
        qr: code ? qrCells(VERIFY_BASE + code) : [],
      };
      if (!alive) return;
      setArt(next);
      for (const slide of SLIDES) {
        const uri = await drawFounder(next, slide.preview, `preview-${number}-${slide.id}.png`, 1200);
        if (!alive) return;
        // العنوانُ نفسُه في فتحةٍ ثانية — فيُقرأ الملفُّ الجديدُ لا نسختُه في الذاكرة
        setPreviews((current) => ({ ...current, [slide.id]: `${uri}?t=${Date.now()}` }));
      }
    })().catch(() => {
      if (alive) setUndrawn(true);
    });
    return () => {
      alive = false;
    };
  }, [profile, mine]);

  const act = async (how: 'save' | 'share') => {
    const slide = SLIDES[index];
    if (!art || !slide) return;
    const { number } = art.art;
    setBusy(how);
    setNote(null);
    try {
      if (how === 'save') {
        const folders: string[] = [];
        for (const kind of slide.save) {
          await drawFounder(art, kind.template, fileName(kind, number));
          const folder = await saveDrawn(fileName(kind, number), MIME[kind.ext]);
          if (!folders.includes(folder)) folders.push(folder);
        }
        setNote(tr('حُفظ في {0}', { 0: folders.join(' · ') }));
      } else {
        await drawFounder(art, slide.share.template, fileName(slide.share, number));
        await shareDrawn(fileName(slide.share, number), MIME[slide.share.ext], `${tr('أنا كابتن مؤسِّس #{0} في TAXO', { 0: digits(String(number)) })}\n${DOWNLOAD_URL}`);
      }
    } catch {
      setNote(how === 'save' ? tr('تعذّر الحفظ — حاول مرّةً أخرى') : null);
    } finally {
      setBusy(null);
    }
  };

  const failed = !profile && profileError && !profileLoading;
  const loading = !failed && (!profile || mine === null);
  const founder = mine && mine.founder && mine.number != null && mine.founded_at ? { ...mine, number: mine.number } : null;

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-founder">
      <OrangeHeader testID="founder-header">
        <View style={styles.head}>
          <IconButton testID="founder-back" icon="back" label={tr('رجوع')} onPress={onBack} onHeader />
          <Txt v="title" color={ui.c.onHeader} numberOfLines={1} style={styles.grow} testID="founder-title">
            {tr('كابتن مؤسِّس')}
          </Txt>
        </View>
      </OrangeHeader>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.grow} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {failed ? (
          <View style={[styles.note, { backgroundColor: ui.c.dangerSoft }]} accessibilityRole="alert" testID="founder-error">
            <LineIcon name="alert" size={18} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.grow}>
              {profileError}
            </Txt>
            <Button testID="founder-retry" label={tr('أعد المحاولة')} kind="soft" size="sm" onPress={retryProfile} />
          </View>
        ) : loading ? (
          <View style={styles.stack} testID="founder-loading" accessibilityLabel={tr('جارٍ التحميل')}>
            <Skeleton height={200} round={radius.card} />
            <Skeleton height={64} round={radius.card} />
          </View>
        ) : founder ? (
          <>
            <View accessibilityLabel={tr('كابتن مؤسِّس #{0}', { 0: digits(String(founder.number)) })} testID="founder-card">
              <ScrollView
                ref={track}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                style={{ width, height: width / SLIDES[0]!.ratio, direction: 'ltr' }}
                onMomentumScrollEnd={(event) => setIndex(Math.max(0, Math.min(SLIDES.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))}
              >
                {SLIDES.map((slide) => (
                  <View key={slide.id} style={[styles.slide, { width, height: width / SLIDES[0]!.ratio }]} testID={`founder-slide-${slide.id}`}>
                    {previews[slide.id] ? (
                      <Image source={{ uri: previews[slide.id] }} accessibilityLabel={tr(slide.title)} resizeMode="contain" style={{ width, height: width / slide.ratio }} />
                    ) : undrawn ? (
                      <Txt v="label" color={ui.c.muted}>
                        {`#${digits(String(founder.number))}`}
                      </Txt>
                    ) : (
                      <Skeleton height={width / slide.ratio} round={radius.card} />
                    )}
                  </View>
                ))}
              </ScrollView>
              <View style={styles.dots} accessibilityRole="tablist">
                {SLIDES.map((slide, at) => (
                  <Press
                    key={slide.id}
                    testID={`founder-tab-${slide.id}`}
                    label={tr(slide.title)}
                    selected={at === index}
                    onPress={() => {
                      setIndex(at);
                      track.current?.scrollTo({ x: at * width, animated: true });
                    }}
                    style={[styles.dot, { backgroundColor: at === index ? ui.c.accent : ui.c.sunken }]}
                  >
                    <Txt v="caption" color={at === index ? ui.c.onAccent : ui.c.text} style={styles.strong}>
                      {tr(slide.title)}
                    </Txt>
                  </Press>
                ))}
              </View>
            </View>

            {founder.ambassador ? (
              <View style={[styles.note, { backgroundColor: ui.c.successSoft }]} testID="founder-ambassador">
                <LineIcon name="star" size={18} color={ui.c.success} />
                <Txt v="label" color={ui.c.text} style={styles.grow}>
                  {tr('أنت سفيرُ المؤسّسين هذا الأسبوع — جئتَ بأكثر كباتن اعتُمدوا.')}
                </Txt>
              </View>
            ) : null}

            <View style={styles.actions}>
              {/* الزرُّ يأخذ عرضَ محتواه — فالنصفان بحاويتَين (ظهرا قصيرَين على S21، 2113) */}
              <View style={styles.grow}>
                <Button testID="founder-save" label={tr('حفظ')} kind="primary" size="lg" busy={busy === 'save'} disabled={!art || busy !== null} onPress={() => void act('save')} />
              </View>
              <View style={styles.grow}>
                <Button testID="founder-share" label={tr('مشاركة')} kind="soft" size="lg" icon="share" busy={busy === 'share'} disabled={!art || busy !== null} onPress={() => void act('share')} />
              </View>
            </View>
            {note ? (
              <Txt v="label" color={ui.c.text} center testID="founder-note">
                {note}
              </Txt>
            ) : null}

            <View style={[styles.wallrow, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
              <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                {tr('اظهر في جدار المؤسّسين')}
              </Txt>
              <Toggle testID="founder-wall-toggle" label={tr('اظهر في جدار المؤسّسين')} value={founder.wall_opt_in} onChange={() => void toggleWall()} />
            </View>
            <Wall rows={wall} />
          </>
        ) : (
          <>
            <Txt v="body" color={ui.c.text} testID="founder-text">
              {tr('أوائلُ كباتن TAXO المعتمَدين يحملون رقماً دائماً وشارةً خاصّة — يُعطى الرقمُ لحظةَ اعتماد الحساب.')}
            </Txt>
            {seats && seats.open && seats.remaining !== null ? (
              <View style={[styles.note, { backgroundColor: ui.c.warningSoft }]} testID="founder-seats">
                <LineIcon name="star" size={18} color={ui.c.warning} />
                <Txt v="label" color={ui.c.text} style={[styles.grow, styles.strong]}>
                  {tr('باقي {0} مقعد مؤسِّس', { 0: digits(String(seats.remaining)) })}
                </Txt>
              </View>
            ) : null}
            <Wall rows={wall} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** **جدارُ المؤسّسين** (§١٤٤/١١) — من اختار وحدَه: أوّلُ كلمتين من الاسم والمدينةُ والرقم */
function Wall({ rows }: { rows: FounderWallRow[] }) {
  const ui = useUi();
  if (rows.length === 0) return null;
  return (
    <View style={styles.stack} accessibilityLabel={tr('جدار المؤسّسين')} testID="founder-wall">
      <Txt v="label" color={ui.c.muted} style={styles.strong}>
        {tr('جدار المؤسّسين')}
      </Txt>
      <View style={[styles.list, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]}>
        {rows.map((row, index) => (
          <View key={row.number} testID={`founder-wall-${row.number}`} style={[styles.wallitem, index > 0 ? { borderTopWidth: 1, borderTopColor: ui.c.line } : null]}>
            <Txt v="label" color={ui.c.accentText} style={styles.wallnum}>
              {`#${digits(String(row.number))}`}
            </Txt>
            <Txt v="label" color={ui.c.text} numberOfLines={1} style={[styles.grow, styles.strong]}>
              {row.name}
            </Txt>
            {row.city ? (
              <Txt v="caption" color={ui.c.muted} numberOfLines={1}>
                {row.city}
              </Txt>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  content: { padding: space.page, gap: space.xxl, paddingBottom: space.section },
  stack: { gap: space.lg },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.field, padding: space.lg },
  slide: { alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.md, marginTop: space.lg },
  dot: { borderRadius: 18, minHeight: 36, justifyContent: 'center', paddingHorizontal: space.xl },
  actions: { flexDirection: 'row', gap: space.lg },
  wallrow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.card, borderWidth: 1, padding: space.xxl },
  list: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  wallitem: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.xxl, paddingVertical: space.lg },
  wallnum: { fontFamily: fonts.num, minWidth: 44, writingDirection: 'ltr' },
  strong: { fontFamily: fonts.bold },
});
