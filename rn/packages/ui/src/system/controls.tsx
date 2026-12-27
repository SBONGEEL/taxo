// **الخانةُ والمفتاح** — ما يكتب فيه المستخدمُ وما يقلبه.

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { fonts, motion, radius, space, touch, typeScale } from '@taxo/core';

import { Press, Txt } from './primitives';
import { useUi } from './theme';

interface FieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /** رسالةُ خطأٍ تحت الخانة — بكلامٍ بسيط */
  error?: string;
  hint?: string;
}

/** خانةُ كتابة: تسميتُها فوقها دائماً (لا تختفي حين يكتب)، وحدُّها برتقاليٌّ حين تُمسك، وأحمرُ حين تخطئ */
export function Field({ label, error, hint, onFocus, onBlur, ...input }: FieldProps) {
  const ui = useUi();
  const [focused, setFocused] = useState(false);
  const border = error ? ui.c.danger : focused ? ui.c.accent : 'transparent';
  return (
    <View style={styles.field}>
      {/* الجهةُ من لغة الواجهة لا من الصفّ — خانةُ الرقم في صفٍّ يسارُه أوّلُه فيُدفع اسمُها إلى غير موضعه */}
      <Txt v="label" color={ui.c.muted} style={{ textAlign: ui.direction === 'rtl' ? 'right' : 'left' }}>
        {label}
      </Txt>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={ui.c.muted}
        cursorColor={ui.c.accent}
        selectionColor={ui.c.accent}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          {
            backgroundColor: ui.c.sunken,
            color: ui.c.text,
            borderColor: border,
            fontFamily: fonts.medium,
            fontSize: typeScale.body.size + 1.5,
            textAlign: ui.direction === 'rtl' ? 'right' : 'left',
          },
          // خانةُ السطور (ملاحظة، بلاغ): ارتفاعُ الزرّ يقصّ سطرَها الثاني — تطول بما يُكتب وتبدأ من أعلاها
          input.multiline ? styles.inputLines : null,
        ]}
      />
      {error ? (
        <Txt v="caption" color={ui.c.danger} accessibilityRole="alert">
          {error}
        </Txt>
      ) : hint ? (
        <Txt v="caption" color={ui.c.muted}>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

interface ToggleProps {
  value: boolean;
  onChange: (next: boolean) => void | Promise<void>;
  label: string;
  disabled?: boolean;
  testID?: string;
}

const TRACK_W = 54;
const TRACK_H = 32;
const KNOB = 26;

/** مفتاح — هدفُ لمسه بارتفاع السطر، وحالُه تُقرأ لقارئ الشاشة */
export function Toggle({ value, onChange, label, disabled, testID }: ToggleProps) {
  const ui = useUi();
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(at, {
      toValue: value ? 1 : 0,
      duration: motion.fast,
      easing: Easing.bezier(...motion.ease),
      useNativeDriver: true,
    }).start();
  }, [at, value]);
  const travel = TRACK_W - KNOB - 6;
  // المفتاحُ يتحرّك نحو نهاية السطر حين يشتعل — يميناً في الفرنسيّة ويساراً في العربيّة
  const sign = ui.direction === 'rtl' ? -1 : 1;
  return (
    <Press
      testID={testID}
      role="switch"
      checked={value}
      label={label}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={styles.toggleHit}
    >
      <View style={[styles.track, { backgroundColor: value ? ui.c.accent : ui.c.sunken, borderColor: value ? ui.c.accent : ui.c.line }]}>
        <Animated.View
          style={[
            styles.knob,
            { backgroundColor: value ? ui.c.onAccent : ui.c.surface },
            { transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, sign * travel] }) }] },
          ]}
        />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  input: { height: touch.button, borderRadius: radius.field, paddingHorizontal: space.xxl, borderWidth: 1.5 },
  inputLines: { height: undefined, minHeight: 96, maxHeight: 180, paddingVertical: space.lg, textAlignVertical: 'top', fontSize: typeScale.body.size },
  toggleHit: { minHeight: touch.min, justifyContent: 'center' },
  track: { width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 2 },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, elevation: 2 },
});
