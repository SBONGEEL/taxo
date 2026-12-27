// **«نص كبير» و«تباين عالٍ»** — مقابلُ `lib/display.ts` في التطبيق الحاليّ: اختيارٌ على الجهاز لا الحساب، بأسمائه نفسِها فيبقى بعد الترقية.
// **ومفتاحُ السوق** (`display_accessibility`) يضعه كلُّ تطبيقٍ من إعداد دولته: مطفأً يعود كلُّ شيءٍ كما هو ولو بقي الاختيارُ محفوظاً.
// النظامُ يكبّر الخطَّ أصلاً بإعداد الهاتف؛ و«نص كبير» يبلغ ١٣٠٪ **من مجموعهما** لا فوقهما.

import { useSyncExternalStore } from 'react';
import { PixelRatio } from 'react-native';

const BIG = 'taxo.display.big';
const CONTRAST = 'taxo.display.contrast';
const BIG_SCALE = 1.3;

export interface DisplayChoices {
  allowed: boolean;
  big: boolean;
  contrast: boolean;
}

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

let state: DisplayChoices | null = null;
const listeners = new Set<() => void>();

// يُقرأ عند أوّل استعمالٍ لا عند تحميل الوحدة — نقلُ إعدادات التطبيق الحاليّ يسبق أوّلَ رسم
function current(): DisplayChoices {
  state ??= { allowed: false, big: read(BIG), contrast: read(CONTRAST) };
  return state;
}

function change(next: Partial<DisplayChoices>): void {
  state = { ...current(), ...next };
  for (const listener of listeners) listener();
}

export function setDisplayAllowed(allowed: boolean): void {
  if (current().allowed !== allowed) change({ allowed });
}

export function setDisplayChoice(which: 'big' | 'contrast', on: boolean): void {
  try {
    localStorage.setItem(which === 'big' ? BIG : CONTRAST, on ? '1' : '0');
  } catch {
    // تخزينٌ محجوب — يبقى للجلسة وحدَها
  }
  change({ [which]: on });
}

export function useDisplayChoices(): DisplayChoices {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, current);
}

/** ما يُضرب فيه مقاسُ الخطّ فوق تكبير الهاتف */
export function textScaleOf(choices: DisplayChoices): number {
  return choices.allowed && choices.big ? Math.max(1, BIG_SCALE / PixelRatio.getFontScale()) : 1;
}
