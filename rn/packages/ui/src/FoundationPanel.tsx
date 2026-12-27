// **لوحةُ قياس الأساس** — تحت بيان البناء في الحزمة التجريبيّة: تبديلُ اللغة، ودخولٌ بحساب تجربة، وخروج.
// **ليست تصميماً ولا شاشةَ الدخول الحقيقيّة** — وسيلةُ قياسٍ تُزال حين تُبنى الشاشاتُ المعتمدة.
// النصُّ على البرتقاليّ داكنٌ دائماً.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import { type Foundation, palette } from '@taxo/core';

const COUNTRIES = ['JO', 'LY', 'DZ'] as const;

export function FoundationPanel({ foundation }: { foundation: Foundation }) {
  const p = palette(useColorScheme());
  const fr = foundation.language === 'fr';
  const align = fr ? 'left' : 'right';
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState<(typeof COUNTRIES)[number]>('JO');
  // **أيصل تقريرُ العطل؟** — ثلاثةُ أعطالٍ مقصودةٍ تُقاس بها أبوابُ الإبلاغ (`core/src/crash.ts`)، في شاشة القياس وحدَها
  const [broken, setBroken] = useState(false);
  if (broken) throw new Error('trial: render');

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        testID="foundation-language"
        onPress={foundation.switchLanguage}
        style={[styles.ghost, { borderColor: p.muted }]}
      >
        <Text style={[styles.ghostText, { color: p.text }]}>{fr ? 'العربية' : 'Français'}</Text>
      </Pressable>

      {foundation.session === 'out' ? (
        <View style={styles.form}>
          <View style={styles.chips}>
            {COUNTRIES.map((code) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityState={{ selected: country === code }}
                testID={`foundation-country-${code}`}
                onPress={() => setCountry(code)}
                style={[styles.chip, { backgroundColor: country === code ? p.accent : p.sunken }]}
              >
                <Text style={[styles.chipText, { color: country === code ? p.onAccent : p.text }]}>{code}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            testID="foundation-phone"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoCapitalize="none"
            autoCorrect={false}
            // **لا يُعرض حفظُه على خدمة كلمات المرور** (قِيس على S21: ظهرت «Save to Samsung Pass?» بعد الدخول) — حسابُ تجربةٍ لا يُحفظ
            autoComplete="off"
            importantForAutofill="no"
            placeholder={fr ? 'Téléphone (compte de test)' : 'الهاتف (حساب تجربة)'}
            placeholderTextColor={p.muted}
            style={[styles.input, { backgroundColor: p.sunken, color: p.text, textAlign: align }]}
          />
          <TextInput
            testID="foundation-password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            placeholder={fr ? 'Mot de passe' : 'كلمة المرور'}
            placeholderTextColor={p.muted}
            style={[styles.input, { backgroundColor: p.sunken, color: p.text, textAlign: align }]}
          />
          <Pressable
            accessibilityRole="button"
            testID="foundation-sign-in"
            disabled={foundation.busy || !phone || !password}
            onPress={() => {
              foundation.signIn(phone, password, country);
              setPassword('');
            }}
            style={[styles.primary, { backgroundColor: p.accent, opacity: foundation.busy || !phone || !password ? 0.5 : 1 }]}
          >
            <Text style={[styles.primaryText, { color: p.onAccent }]}>{fr ? 'Se connecter' : 'دخول'}</Text>
          </Pressable>
        </View>
      ) : null}

      {foundation.session === 'in' ? (
        <Pressable
          accessibilityRole="button"
          testID="foundation-sign-out"
          disabled={foundation.busy}
          onPress={foundation.signOut}
          style={[styles.ghost, { borderColor: p.muted }]}
        >
          <Text style={[styles.ghostText, { color: p.text }]}>{fr ? 'Se déconnecter' : 'خروج'}</Text>
        </Pressable>
      ) : null}

      <View style={styles.chips}>
        {(
          [
            ['render', fr ? 'Erreur : écran' : 'عطل: شاشة', () => setBroken(true)],
            [
              'tap',
              fr ? 'Erreur : bouton' : 'عطل: زرّ',
              () => {
                throw new Error('trial: tap');
              },
            ],
            ['promise', fr ? 'Erreur : promesse' : 'عطل: وعد', () => void Promise.reject(new Error('trial: promise'))],
          ] as const
        ).map(([key, label, onPress]) => (
          <Pressable key={key} accessibilityRole="button" testID={`foundation-crash-${key}`} onPress={onPress} style={[styles.chip, { backgroundColor: p.sunken }]}>
            <Text style={[styles.chipText, { color: p.text }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', gap: 12, marginTop: 6 },
  form: { gap: 10 },
  chips: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  chip: { borderRadius: 14, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '700' },
  input: { borderRadius: 16, minHeight: 50, paddingHorizontal: 16, fontSize: 16 },
  primary: { borderRadius: 18, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '800' },
  ghost: { borderRadius: 18, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  ghostText: { fontSize: 15, fontWeight: '700' },
});
