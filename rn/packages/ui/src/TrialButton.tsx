// زرٌّ يفتح شاشةَ تجربةٍ من لوحة الأساس (الخريطة، ثمّ ما يليها) — ليس من التصميم.

import { Pressable, StyleSheet, Text, useColorScheme } from 'react-native';
import { palette } from '@taxo/core';

interface Props {
  label: string;
  testID: string;
  onPress: () => void;
}

export function TrialButton({ label, testID, onPress }: Props) {
  const p = palette(useColorScheme());
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.button, { backgroundColor: p.sunken }]}
    >
      <Text style={[styles.text, { color: p.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'stretch', borderRadius: 16, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  text: { fontSize: 15, fontWeight: '700' },
});
