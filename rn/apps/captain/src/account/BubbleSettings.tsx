// **إعداداتُ الزرّ العائم** — `components/t2/BubbleSettingsT2.tsx` الحاليّ بنصوصه ومخزنه نفسِه (`lib/bubble-bridge`): الحجمُ والشفافيّةُ
// والالتصاقُ وهدفُ اليوم و«قبول ورفض بالصوت». كلُّ بندٍ خلف مفتاحه لدولته، ولا بندَ ⇐ لا قسم. وما غيّره في التطبيق الحاليّ يبقى بعد
// الترقية: المفتاحُ في التخزين واحد.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fonts, space } from '@taxo/core';
import { Chip, Field, Toggle, Txt, useUi } from '@taxo/ui';

import { type BubbleAlpha, type BubbleSettings as Values, type BubbleSize, readSettings, saveSettings } from '@/lib/bubble-bridge';
import { tr } from '@/lib/i18n';

const SIZES: readonly { value: BubbleSize; label: string }[] = [
  { value: 's', label: tr('صغيرة') },
  { value: 'm', label: tr('متوسّطة') },
  { value: 'l', label: tr('كبيرة') },
];
const ALPHAS: readonly { value: BubbleAlpha; label: string }[] = [
  { value: '100', label: tr('واضحة') },
  { value: '80', label: '80%' },
  { value: '60', label: '60%' },
];

export function BubbleSettings({ radial, goalOn, voiceOn }: { radial: boolean; goalOn: boolean; voiceOn: boolean }) {
  const [settings, setSettings] = useState<Values>(readSettings);
  const [goal, setGoal] = useState(settings.goal);
  const update = (patch: Partial<Values>) => setSettings(saveSettings({ ...settings, ...patch }));
  return (
    <View style={styles.root} testID="settings-bubble">
      {radial ? (
        <>
          <Choice name="size" label={tr('الحجم')} value={settings.size} options={SIZES} onPick={(size) => update({ size })} />
          <Choice name="alpha" label={tr('الشفافيّة')} value={settings.alpha} options={ALPHAS} onPick={(alpha) => update({ alpha })} />
          <Row
            testID="settings-bubble-snap"
            title={tr('التصاق بالحافة')}
            hint={tr('تعود الفقاعةُ إلى أقرب حافّةٍ حين تتركها. ولإخفائها اسحبها إلى ✕ أسفل الشاشة.')}
            on={settings.snap}
            onToggle={() => update({ snap: !settings.snap })}
          />
        </>
      ) : null}
      {goalOn ? (
        <Field
          testID="settings-bubble-goal"
          label={tr('هدف اليوم')}
          value={goal}
          placeholder="—"
          hint={tr('حلقةٌ حول الفقاعة تمتلئ بصافي اليوم — للعرض وحدَه.')}
          keyboardType="decimal-pad"
          onChangeText={setGoal}
          onBlur={() => {
            const saved = saveSettings({ ...settings, goal });
            setSettings(saved);
            setGoal(saved.goal);
          }}
        />
      ) : null}
      {voiceOn ? (
        <Row
          testID="settings-bubble-voice"
          title={tr('قبول ورفض بالصوت')}
          hint={tr('قل «قبول» أو «رفض» وطلبُ الرحلة ظاهر — يستمع الهاتفُ أثناء العرض وحدَه، ونغمةٌ قصيرةٌ حين يفهم.')}
          on={settings.voice}
          onToggle={() => update({ voice: !settings.voice })}
        />
      ) : null}
    </View>
  );
}

function Choice<T extends string>({ name, label, value, options, onPick }: { name: string; label: string; value: T; options: readonly { value: T; label: string }[]; onPick: (value: T) => void }) {
  return (
    <View style={styles.choice}>
      <Txt style={styles.title}>{label}</Txt>
      <View style={styles.chips}>
        {options.map((option) => (
          <Chip key={option.value} testID={`settings-bubble-${name}-${option.value}`} label={option.label} selected={option.value === value} onPress={() => onPick(option.value)} />
        ))}
      </View>
    </View>
  );
}

function Row({ title, hint, on, onToggle, testID }: { title: string; hint: string; on: boolean; onToggle: () => void; testID: string }) {
  const ui = useUi();
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Txt style={styles.title}>{title}</Txt>
        <Txt color={ui.c.muted} style={styles.hint}>
          {hint}
        </Txt>
      </View>
      <Toggle testID={testID} value={on} onChange={onToggle} label={title} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg, paddingVertical: space.md },
  grow: { flex: 1, minWidth: 0 },
  choice: { gap: space.sm },
  chips: { flexDirection: 'row', gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  title: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  hint: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
});
