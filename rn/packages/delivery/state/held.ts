// ما يبقى على الهاتف بين فتحتين — مفاتيحُه باسم التطبيق: `market.user`، `merchant.store`.
import { app } from '../config';

const nameOf = (key: string) => `${app().app}.${key}`;

export function recall<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(nameOf(key)) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export function remember(key: string, value: unknown): void {
  if (value === null) localStorage.removeItem(nameOf(key));
  else localStorage.setItem(nameOf(key), JSON.stringify(value));
}

/** نصٌّ كما هو بلا ترميز — ما كُتب قبل هذا الملفّ يُقرأ كما كُتب */
export const recallText = (key: string) => localStorage.getItem(nameOf(key));
export const rememberText = (key: string, value: string) => localStorage.setItem(nameOf(key), value);
