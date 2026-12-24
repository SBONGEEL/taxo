// **بديلُ `@aparajita/capacitor-biometric-auth`** — **الدخولُ بالبصمة لم يُبنَ بعد**.
//
// `checkBiometry` تجيب «غيرُ متاحة» برمزٍ صريح ⇒ `lib/biometric` المنقولُ يعيد `available: false`، **فلا مفتاحَ بصمةٍ في الإعدادات
// ولا زرَّ على شاشة الدخول** (المنقولُ لا يرسمهما لجهازٍ بلا بصمة). و`authenticate` لا تُنادى في هذا الحال؛ وإن نوديت رُفضت صريحاً.
// **وإذنا البصمة محجوبان** في `app.config.ts` حتى تُبنى — يعودان معها.
// (انظر `bridge/README.md`.)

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

export const BiometricAuth = {
  async checkBiometry(): Promise<CheckResult> {
    return {
      isAvailable: false,
      strongBiometryIsAvailable: false,
      biometryType: BiometryType.none,
      biometryTypes: [],
      deviceIsSecure: false,
      reason: 'الدخولُ بالبصمة لم يُبنَ في هذه النسخة بعد',
      code: 'rn_not_built',
    };
  },
  async authenticate(_options: { reason: string; cancelTitle: string; allowDeviceCredential: boolean }): Promise<void> {
    throw new Error('الدخولُ بالبصمة لم يُبنَ في هذه النسخة بعد');
  },
};
