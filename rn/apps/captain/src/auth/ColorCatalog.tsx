// **لونُ المركبة من كتالوج** — قرارُ المالك ٢٧/١٢ ولوحتُه المعتمدة (`design/OWNER-2026-12-27-COLOR-CATALOG.md`): حقلٌ كإخوته، ولوحٌ فيه سيّارةُ
// TAXO تتلوّن بما يُلمس، ثمّ «اعتماد اللون». **واقتراحٌ لا حصر** كما كان: «لون مركبتي ليس هنا» يفتح خانةَ كتابة، والخادمُ يقبل أيَّ نصّ.

import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Field, LineIcon, PAINTS, type Paint, PaintChip, type PaintKey, PaintStage, Press, Sheet, Txt, useUi } from '@taxo/ui';

import { language, tr } from '@/lib/i18n';

import { colorApply, colorNotHere, colorSheetTitle, colorWrite, paintName } from '../owner-texts';

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .trim();

/** طلاءُ نصٍّ محفوظ — باسمه في إحدى اللغتين؛ وما كُتب بيدٍ ولا يطابق اسماً لا يُخمَّن له لون */
function paintOf(value: string): Paint | null {
  const wanted = plain(value);
  if (!wanted) return null;
  return PAINTS.find((paint) => [paintName(paint.key, 'ar'), paintName(paint.key, 'fr')].some((name) => plain(name) === wanted)) ?? null;
}

const nameOf = (key: PaintKey) => paintName(key, language === 'fr' ? 'fr' : 'ar');

export function ColorField({ value, error, onChange }: { value: string; error: string | null; onChange: (color: string) => void }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PaintKey>('white');
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const saved = paintOf(value);
  const now = PAINTS.find((paint) => paint.key === draft) ?? PAINTS[0]!;

  const show = () => {
    setDraft(saved?.key ?? 'white');
    // لونٌ كتبه بيده من قبل ⇐ يُفتح على ما كتب لا على أبيضَ لم يختره
    setTyping(Boolean(value.trim()) && !saved);
    setTyped(saved ? '' : value);
    setOpen(true);
  };
  const save = (color: string) => {
    setOpen(false);
    onChange(color);
  };

  return (
    <View style={styles.block}>
      <Txt v="label" color={ui.c.muted}>
        {tr('اللون')}
      </Txt>
      <Press
        testID="vehicle-color"
        label={`${tr('اللون')}: ${value || colorSheetTitle()}`}
        onPress={show}
        style={[styles.pick, { backgroundColor: ui.c.sunken, borderColor: error ? ui.c.danger : 'transparent' }]}
      >
        {saved ? <PaintChip hex={saved.hex} size={26} /> : <LineIcon name="drop" size={20} color={ui.c.muted} />}
        <Txt v="body" color={value ? ui.c.text : ui.c.muted} style={styles.grow} numberOfLines={1} testID="vehicle-color-value">
          {value || colorSheetTitle()}
        </Txt>
        {saved ? (
          <Image source={saved.car} style={styles.thumb} resizeMode="contain" fadeDuration={0} />
        ) : (
          <LineIcon name={value ? 'check' : 'chevrons'} size={16} color={value ? ui.c.accent : ui.c.muted} />
        )}
      </Press>
      {error ? (
        <Txt v="caption" color={ui.c.danger} accessibilityRole="alert" testID="vehicle-color-error">
          {error}
        </Txt>
      ) : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={colorSheetTitle()} testID="vehicle-color-sheet">
        {typing ? (
          <View style={styles.write}>
            <Field testID="vehicle-color-text" label={colorWrite()} placeholder={tr('مثال: أبيض')} value={typed} onChangeText={setTyped} autoCorrect={false} autoFocus />
            <Button testID="vehicle-color-save" label={colorApply()} size="md" disabled={!typed.trim()} onPress={() => save(typed.trim())} />
            <Button testID="vehicle-color-back" label={tr('رجوع')} kind="ghost" size="md" onPress={() => setTyping(false)} />
          </View>
        ) : (
          <View>
            <PaintStage paint={now} name={nameOf(now.key)} testID="vehicle-color-stage" />
            <View style={styles.grid}>
              {PAINTS.map((paint) => {
                const on = paint.key === draft;
                return (
                  <Press
                    key={paint.key}
                    testID={`vehicle-color-${paint.key}`}
                    label={nameOf(paint.key)}
                    selected={on}
                    onPress={() => setDraft(paint.key)}
                    outerStyle={styles.cell}
                    style={styles.swatch}
                  >
                    {/* 35 + حلقتُه = 46: يسعها سُبعُ اللوح فلا تُقصّ عند حافّته (ظهر على S21 — 2234) */}
                    <PaintChip hex={paint.hex} selected={on} size={35} />
                    <Txt v="caption" color={on ? ui.c.text : ui.c.muted} style={[styles.name, on ? styles.strong : null]} numberOfLines={1}>
                      {nameOf(paint.key)}
                    </Txt>
                  </Press>
                );
              })}
            </View>
            <Button testID="vehicle-color-save" label={colorApply()} size="md" onPress={() => save(nameOf(draft))} />
            <Press testID="vehicle-color-other" label={colorNotHere()} onPress={() => setTyping(true)} style={styles.other}>
              <Txt v="label" color={ui.c.muted}>
                {colorNotHere()}
              </Txt>
            </Press>
          </View>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl },
  thumb: { width: 94, height: 44 },
  write: { gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, marginTop: space.xl, marginBottom: space.xl },
  // سبعةٌ في الصفّ دائماً — من عرض ٣٢٠ فما فوق
  cell: { width: `${100 / 7}%` },
  swatch: { alignItems: 'center', gap: 4, minHeight: 48 },
  name: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  other: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
});
