// **منتقياتُ المركبة** — بمنطق `components/vehicle/VehiclePickers.tsx` و`AuthPlate` (`taxo2/Auth.tsx`) ونصوصِها حرفاً: الشركةُ والطرازُ والسنةُ
// كلٌّ في ورقةٍ ببحثها، «الأكثر شيوعاً» أوّلاً ثمّ الكلُّ بالاسم، و«لم تجد؟ اكتبه» داخلها — **اقتراحٌ لا حصر**: ما في البحث يُستعمل كما هو.
// واللوحةُ أجزاءٌ قصيرةٌ من اليسار بينها «-» وتُحفظ نصّاً واحداً.
//
// **ما لم يُبنَ ويُقال**: فهرسُ الحروف الجانبيّ في ورقة الشركات (القفزُ إلى حرف) — البحثُ يقوم مقامَه.

import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { fonts, radius, space } from '@taxo/core';
import { Button, Chip, Field, LineIcon, type LineName, Press, Sheet, Txt, useUi } from '@taxo/ui';

import type { CatalogMake, CatalogModel } from '@/api/types';
import { language, tr } from '@/lib/i18n';

/** حرفٌ للبحث بلا تشكيلٍ ولا همزاتٍ ولا حالة — «تويوتا» و«TOYOTA» و«toyota» سواء (نسخةُ `fold` في الأصل) */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[-_\s.]/g, '')
    .trim();
}

const primary = (row: CatalogModel) => (language === 'fr' ? (row.name_en ?? row.name_ar) : row.name_ar);
const secondary = (row: CatalogModel) => {
  const other = language === 'fr' ? row.name_ar : row.name_en;
  return other && fold(other) !== fold(primary(row)) ? other : null;
};
const isChosen = (row: CatalogModel, value: string) =>
  Boolean(value.trim()) && [row.name_ar, row.name_en ?? ''].some((name) => Boolean(name) && fold(name) === fold(value));
const matches = (row: CatalogModel, needle: string) => !needle || [row.name_ar, row.name_en ?? ''].some((name) => fold(name).includes(needle));
const byRank = (a: CatalogModel, b: CatalogModel) => (a.popular_rank ?? 0) - (b.popular_rank ?? 0);
function sortByName<T extends CatalogModel>(rows: T[]): T[] {
  return [...rows].sort((a, b) => primary(a).localeCompare(primary(b), language === 'fr' ? 'fr' : 'ar'));
}

/** **الحقل** — زرٌّ بقيمته أو بدعوته، والمختارُ ظاهرُ العلامة */
function PickButton({
  testID,
  icon,
  value,
  placeholder,
  invalid,
  disabled,
  onOpen,
}: {
  testID: string;
  icon: LineName;
  value: string;
  placeholder: string;
  invalid?: boolean;
  disabled?: boolean;
  onOpen: () => void;
}) {
  const ui = useUi();
  return (
    <Press
      testID={testID}
      label={value || placeholder}
      disabled={disabled}
      onPress={onOpen}
      style={[styles.pick, { backgroundColor: ui.c.sunken, borderColor: invalid ? ui.c.danger : 'transparent', opacity: disabled ? 0.55 : 1 }]}
    >
      <LineIcon name={icon} size={20} color={ui.c.muted} />
      <Txt v="body" color={value ? ui.c.text : ui.c.muted} style={styles.grow} numberOfLines={1} testID={`${testID}-value`}>
        {value || placeholder}
      </Txt>
      {value ? <LineIcon name="check" size={16} color={ui.c.accent} /> : <LineIcon name="chevrons" size={16} color={ui.c.muted} />}
    </Press>
  );
}

function Row({ row, value, testID, onPick }: { row: CatalogModel; value: string; testID: string; onPick: (label: string) => void }) {
  const ui = useUi();
  const on = isChosen(row, value);
  const other = secondary(row);
  return (
    <Press
      testID={testID}
      label={primary(row)}
      selected={on}
      onPress={() => onPick(primary(row))}
      style={[styles.row, { borderColor: on ? ui.c.accent : ui.c.line, backgroundColor: ui.c.surface }]}
    >
      <View style={styles.grow}>
        <Txt v="label" color={ui.c.text} style={styles.strong}>
          {primary(row)}
        </Txt>
        {other ? (
          <Txt v="caption" color={ui.c.muted}>
            {other}
          </Txt>
        ) : null}
      </View>
      {on ? <LineIcon name="check" size={18} color={ui.c.accent} /> : null}
    </Press>
  );
}

/** **«لم تجد؟ اكتبه»** — ما في البحث يُستعمل كما هو */
function WriteIt({ query, prompt, testID, onPick }: { query: string; prompt: string; testID: string; onPick: (label: string) => void }) {
  const ui = useUi();
  const typed = query.trim();
  return (
    <View style={[styles.write, { borderColor: ui.c.line }]}>
      <Txt v="label" color={ui.c.text} style={styles.strong}>
        {prompt}
      </Txt>
      {typed ? (
        <Button testID={testID} label={tr('استعمل «{name}»').replace('{name}', typed)} kind="soft" size="md" onPress={() => onPick(typed)} />
      ) : (
        <Txt v="caption" color={ui.c.muted}>
          {tr('اكتب الاسمَ في البحث أعلاه ثمّ اختره.')}
        </Txt>
      )}
    </View>
  );
}

function Head({ text }: { text: string }) {
  const ui = useUi();
  return (
    <Txt v="caption" color={ui.c.muted} style={styles.strong}>
      {text}
    </Txt>
  );
}

export function MakeField({ makes, value, invalid, disabled, onChange }: { makes: CatalogMake[]; value: string; invalid?: boolean; disabled?: boolean; onChange: (make: string) => void }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const needle = fold(query);
  const popular = useMemo(() => makes.filter((m) => m.popular_rank && matches(m, needle)).sort(byRank), [makes, needle]);
  const all = useMemo(() => sortByName(makes.filter((m) => matches(m, needle))), [makes, needle]);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (label: string) => {
    close();
    onChange(label);
  };
  return (
    <>
      <PickButton testID="vehicle-make" icon="garage" value={value} placeholder={tr('اختر الشركة')} invalid={invalid} disabled={disabled} onOpen={() => setOpen(true)} />
      <Sheet open={open} onClose={close} title={tr('الشركة')} testID="vehicle-make-sheet" scroll>
        <View style={styles.stack}>
          <Field testID="vehicle-make-search" label={tr('ابحث عن الشركة')} placeholder={tr('ابحث عن الشركة')} value={query} onChangeText={setQuery} autoCorrect={false} />
          {popular.length > 0 ? (
            <>
              <Head text={tr('الأكثر شيوعاً')} />
              {popular.map((row) => (
                <Row key={`p-${row.id}`} testID={`vehicle-make-top-${row.id}`} row={row} value={value} onPick={pick} />
              ))}
            </>
          ) : null}
          {all.map((row) => (
            <Row key={row.id} testID={`vehicle-make-${row.id}`} row={row} value={value} onPick={pick} />
          ))}
          {all.length === 0 ? (
            <Txt v="label" color={ui.c.muted} testID="vehicle-make-none">
              {tr('لا شركةَ بهذا الاسم')}
            </Txt>
          ) : null}
          <WriteIt testID="vehicle-make-write" query={query} prompt={tr('لم تجد شركتك؟ اكتبها')} onPick={pick} />
        </View>
      </Sheet>
    </>
  );
}

export function ModelField({
  makes,
  make,
  value,
  invalid,
  disabled,
  onChange,
}: {
  makes: CatalogMake[];
  make: string;
  value: string;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (model: string) => void;
}) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const needle = fold(query);
  const models = useMemo(() => makes.find((row) => isChosen(row, make))?.models ?? [], [makes, make]);
  const popular = useMemo(() => models.filter((m) => m.popular_rank && matches(m, needle)).sort(byRank), [models, needle]);
  const rest = useMemo(() => sortByName(models.filter((m) => matches(m, needle))), [models, needle]);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (label: string) => {
    close();
    onChange(label);
  };
  return (
    <>
      <PickButton
        testID="vehicle-model"
        icon="garage"
        value={value}
        placeholder={make.trim() ? tr('اختر الطراز') : tr('اختر الشركة أوّلاً')}
        invalid={invalid}
        disabled={disabled || !make.trim()}
        onOpen={() => setOpen(true)}
      />
      <Sheet open={open} onClose={close} title={tr('الطراز')} testID="vehicle-model-sheet" scroll>
        <View style={styles.stack}>
          <Field testID="vehicle-model-search" label={tr('ابحث عن الطراز')} placeholder={tr('ابحث عن الطراز')} value={query} onChangeText={setQuery} autoCorrect={false} />
          {popular.length > 0 ? (
            <>
              <Head text={tr('الأكثر استخداماً')} />
              {popular.map((row) => (
                <Row key={`p-${row.id}`} testID={`vehicle-model-top-${row.id}`} row={row} value={value} onPick={pick} />
              ))}
            </>
          ) : null}
          {rest.length > 0 ? <Head text={tr('كلُّ الطُّرز')} /> : null}
          {rest.map((row) => (
            <Row key={row.id} testID={`vehicle-model-${row.id}`} row={row} value={value} onPick={pick} />
          ))}
          {rest.length === 0 ? (
            <Txt v="label" color={ui.c.muted} testID="vehicle-model-none">
              {tr('لا طرازَ بهذا الاسم')}
            </Txt>
          ) : null}
          <WriteIt testID="vehicle-model-write" query={query} prompt={tr('لم تجد طرازك؟ اكتبه')} onPick={pick} />
        </View>
      </Sheet>
    </>
  );
}

export function YearField({ years, value, invalid, disabled, onChange }: { years: readonly string[]; value: string; invalid?: boolean; disabled?: boolean; onChange: (year: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PickButton testID="vehicle-year" icon="calendar" value={value} placeholder={tr('اختر سنة الصنع')} invalid={invalid} disabled={disabled} onOpen={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={tr('سنة الصنع')} testID="vehicle-year-sheet" scroll>
        <View style={styles.years}>
          {years.map((year) => (
            <Chip
              key={year}
              testID={`vehicle-year-${year}`}
              label={year}
              selected={year === value}
              onPress={() => {
                setOpen(false);
                onChange(year);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}

/** **اللون** — يُكتب، وتحته ألوانٌ شائعةٌ تُلمس (مكانَ `datalist`): اقتراحٌ لا حصر */
export function ColorField({ options, value, error, onChange }: { options: readonly string[]; value: string; error: string | null; onChange: (color: string) => void }) {
  return (
    <View style={styles.block}>
      <Field testID="vehicle-color" label={tr('اللون')} placeholder={tr('مثال: أبيض')} value={value} onChangeText={onChange} error={error ?? undefined} autoCorrect={false} />
      <View style={styles.years}>
        {options.map((option) => (
          <Chip key={option} testID={`vehicle-color-${option}`} label={option} selected={option === value} onPress={() => onChange(option)} />
        ))}
      </View>
    </View>
  );
}

/** أجزاءُ اللوحة لكلِّ دولة — أطوالٌ من اليسار، والنصُّ يُحفظ واحداً بـ«-» */
export const PLATE_PARTS: Record<string, number[]> = { JO: [2, 5], LY: [2, 6], DZ: [6, 3, 2] };

/** **حقلُ اللوحة مقسوماً** (`AuthPlate`): قيمةٌ قديمةٌ بلا «-» تُقرأ في الجزء الأخير كاملةً فلا يضيع منها حرف */
export function PlateField({ value, parts, invalid, onChange }: { value: string; parts: number[]; invalid?: boolean; onChange: (next: string) => void }) {
  const ui = useUi();
  const raw = value.split('-');
  const pieces = raw.length === parts.length ? raw : [...Array<string>(Math.max(0, parts.length - 1)).fill(''), value.replace(/-/g, '')];
  function set(index: number, next: string) {
    const copy = [...pieces];
    copy[index] = next.replace(/[^0-9A-Za-z؀-ۿ]/g, '').slice(0, (parts[index] ?? 0) + 2);
    onChange(copy.every((piece) => piece === '') ? '' : copy.join('-'));
  }
  return (
    <View style={styles.plate} testID="vehicle-plate-field">
      {parts.map((width, index) => (
        <View key={index} style={[styles.platePart, { flex: width }]}>
          {index > 0 ? (
            <Txt v="title" color={ui.c.muted}>
              -
            </Txt>
          ) : null}
          <TextInput
            testID={`vehicle-plate-${index + 1}`}
            accessibilityLabel={tr('رقم اللوحة — الجزء {0} من {1}', { 0: index + 1, 1: parts.length })}
            value={pieces[index] ?? ''}
            autoCapitalize="characters"
            autoCorrect={false}
            onChangeText={(text) => set(index, text)}
            cursorColor={ui.c.accent}
            selectionColor={ui.c.accent}
            style={[styles.plateInput, { backgroundColor: ui.c.sunken, color: ui.c.text, borderColor: invalid ? ui.c.danger : 'transparent', fontFamily: fonts.medium }]}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: fonts.bold },
  stack: { gap: space.lg },
  block: { gap: space.md },
  pick: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, borderRadius: radius.field, borderWidth: 1.5, paddingHorizontal: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 56, borderRadius: radius.field, borderWidth: 1, paddingHorizontal: space.xl, paddingVertical: space.md },
  write: { gap: space.md, borderTopWidth: 1, paddingTop: space.lg },
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  plate: { direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: space.md },
  platePart: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  plateInput: { flex: 1, minHeight: 56, borderRadius: radius.field, borderWidth: 1.5, textAlign: 'center', fontSize: 18 },
});
