// **بديلُ `@aparajita/capacitor-biometric-auth`** — نافذةُ البصمة في النظام عبر `expo-local-authentication`.
//
// **القويّةُ وحدَها** (Class 3) كما في التطبيق الحاليّ: بصمةُ الوجه في أجهزة سامسونج لا تفتح هذه الميزة (نصُّ الإعدادات يقولها)، **ولا بديلَ
// بقفل الجهاز** (قرارُ المالك: لا بابَ ثانياً). وهاتفٌ بلا بصمةٍ مسجَّلةٍ ⇒ `isAvailable: false` فلا زرَّ ولا مفتاح.
// **والإذنان `USE_BIOMETRIC` و`USE_FINGERPRINT` في التطبيقين المنشورَين** (قِيسا على S21 ٢٠٢٦-١٢-٢٧) — ليسا جديدَين.
// (انظر `bridge/README.md`.)

import { AuthenticationType, SecurityLevel, authenticateAsync, getEnrolledLevelAsync, supportedAuthenticationTypesAsync } from 'expo-local-authentication';
import { Platform } from 'react-native';

import { tr } from '@/lib/i18n';

export enum BiometryType {
  none = 0,
  touchId = 1,
  faceId = 2,
  fingerprintAuthentication = 3,
  faceAuthentication = 4,
  irisAuthentication = 5,
}

interface CheckResult {
  isAvailable: boolean;
  strongBiometryIsAvailable: boolean;
  biometryType: BiometryType;
  biometryTypes: BiometryType[];
  deviceIsSecure: boolean;
  reason?: string;
  code?: string;
}

function typeOf(type: AuthenticationType): BiometryType {
  const ios = Platform.OS === 'ios';
  if (type === AuthenticationType.FINGERPRINT) return ios ? BiometryType.touchId : BiometryType.fingerprintAuthentication;
  if (type === AuthenticationType.FACIAL_RECOGNITION) return ios ? BiometryType.faceId : BiometryType.faceAuthentication;
  return BiometryType.irisAuthentication;
}

export const BiometricAuth = {
  async checkBiometry(): Promise<CheckResult> {
    const level = await getEnrolledLevelAsync();
    // الإصبعُ أوّلاً حيث يملك الهاتفُ أكثرَ من نوع: هو القويُّ على أندرويد
    const types = (await supportedAuthenticationTypesAsync()).map(typeOf).sort((a, b) => a - b);
    const strong = level === SecurityLevel.BIOMETRIC_STRONG;
    return {
      isAvailable: strong,
      strongBiometryIsAvailable: strong,
      biometryType: strong ? (types[0] ?? BiometryType.none) : BiometryType.none,
      biometryTypes: types,
      deviceIsSecure: level !== SecurityLevel.NONE,
      ...(strong ? null : { reason: `level ${level}`, code: 'biometryNotEnrolled' }),
    };
  },
  async authenticate(options: { reason: string; cancelTitle: string; allowDeviceCredential: boolean }): Promise<void> {
    const result = await authenticateAsync({
      promptMessage: options.reason,
      cancelLabel: options.cancelTitle,
      disableDeviceFallback: !options.allowDeviceCredential,
      biometricsSecurityLevel: 'strong',
      fallbackLabel: '',
    });
    if (!result.success) throw new Error(tr('تعذّر الدخول بالبصمة'));
  },
};
