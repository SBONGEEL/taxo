// **عميلُ الخادم** — نداءٌ واحدٌ لكلِّ التطبيق: مهلةٌ، وتجديدُ جلسةٍ واحدٌ مهما كثرت النداءات، وخطأٌ يقول صراحةً أوصل الطلبُ أم لا.
//
// **الفرقُ الذي يحمله هذا الملفّ**: `ApiError` = الخادمُ أجاب بالرفض (لم يحدث شيء)، و`NetworkError` = **لا نعلم**. فطلبٌ أُرسل وانقطع
// لا يُقال عنه «لم يصل» — تُعاد محاولتُه بالمفتاح نفسِه.

import { secureRefreshStore } from '@taxo/core';

import { app } from '../config';
import type { Tokens } from './types';

const ROOT = (process.env.EXPO_PUBLIC_DELIVERY_API ?? '').replace(/\/+$/, '');
const API = `${ROOT}/api/v1`;
const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown>,
  ) {
    super(message);
  }
}

export class NetworkError extends Error {}

/** ما يُقال لصاحب الهاتف — ونصُّ الرفض من الخادم حرفاً: لا يُكتب هنا نصٌّ لخطأٍ سمّاه هو */
export function sayError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof NetworkError) return 'الإنترنت لا يصل. تحقّق منه وأعد المحاولة.';
  return 'تعذّر إكمال الطلب. أعد المحاولة.';
}

/** صورةٌ من الخادم بعنوانها الكامل */
export function media(path: string | null | undefined): string | null {
  return path ? (/^https?:/.test(path) ? path : API + path) : null;
}

let access: string | null = null;
let refresh: string | null = null;
let onGone: () => void = () => undefined;

/** يُنادى حين تنتهي الجلسةُ على الخادم — لا حين ينقطع الإنترنت */
export function whenSignedOut(handler: () => void): void {
  onGone = handler;
}

export async function loadSession(): Promise<boolean> {
  refresh = await secureRefreshStore.load(null);
  return refresh !== null;
}

export async function saveSession(tokens: Tokens): Promise<void> {
  access = tokens.access_token;
  refresh = tokens.refresh_token;
  await secureRefreshStore.save(tokens.refresh_token);
}

export async function clearSession(): Promise<void> {
  access = null;
  refresh = null;
  await secureRefreshStore.clear();
}

export function heldRefresh(): string | null {
  return refresh;
}

interface Options {
  /** كائنٌ يُرسل JSON، أو نموذجُ رفعٍ فيه صور */
  body?: unknown;
  /** الرفعُ أبطأ من نداءٍ عاديّ */
  patience?: number;
  /** أبوابُ الدخول بلا جلسة */
  open?: boolean;
  signal?: AbortSignal;
  /** ما يعرّف جهازَ المتجر بدل الجلسة */
  headers?: Record<string, string>;
}

// **أيصلنا الخادمُ الآن؟** — من آخر نداءٍ حقيقيّ لا من حال الشبكة: هاتفٌ موصولٌ بلا إنترنت «موصولٌ» عند أندرويد
let reached = true;
const watchers = new Set<() => void>();
const reach = (now: boolean) => {
  if (reached === now) return;
  reached = now;
  for (const tell of watchers) tell();
};
export const isReached = () => reached;
export function onReach(tell: () => void): () => void {
  watchers.add(tell);
  return () => watchers.delete(tell);
}
export async function probe(): Promise<void> {
  try {
    await fetch(`${ROOT}/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    reach(true);
  } catch {
    reach(false);
  }
}

async function send(method: string, path: string, { body, open, signal, patience, headers }: Options): Promise<Response> {
  const timeout = AbortSignal.timeout(patience ?? TIMEOUT_MS);
  const form = body instanceof FormData;
  try {
    const answer = await fetch(API + path, {
      method,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'ar',
        // نموذجُ الرفع يكتب نوعَه وفاصلَه بنفسه
        ...(body === undefined || form ? null : { 'Content-Type': 'application/json' }),
        ...(open || access === null ? null : { Authorization: `Bearer ${access}` }),
        ...headers,
      },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    reach(true);
    return answer;
  } catch {
    // ما ألغته الشاشةُ بنفسها ليس انقطاعاً
    if (!signal?.aborted) reach(false);
    throw new NetworkError(path);
  }
}

async function read<T>(answer: Response): Promise<T> {
  let body: unknown = null;
  try {
    const text = await answer.text();
    body = text ? JSON.parse(text) : null;
  } catch {
    // ردٌّ مقطوعٌ أو صفحةُ بوّابةٍ بدل الخادم: **لا يُعرف ما حدث**
    if (answer.ok || answer.status >= 500) throw new NetworkError('body');
  }
  if (answer.ok) return body as T;
  const held = (body ?? {}) as Record<string, unknown>;
  // خطأُ البوّابة (502–504) لا يقول إن الخادمَ رفض
  if (answer.status >= 502 && answer.status <= 504 && typeof held.code !== 'string') throw new NetworkError(String(answer.status));
  throw new ApiError(
    answer.status,
    typeof held.code === 'string' ? held.code : `http_${answer.status}`,
    typeof held.message === 'string' ? held.message : 'تعذّر إكمال الطلب. أعد المحاولة.',
    held,
  );
}

let renewing: Promise<boolean> | null = null;

/** تجديدٌ واحدٌ يشترك فيه كلُّ من ينتظر — رمزان يُصرفان معاً يُسقطان الجلسة */
function renew(): Promise<boolean> {
  renewing ??= (async () => {
    const held = refresh;
    if (held === null) return false;
    try {
      await saveSession(await read<Tokens>(await send('POST', '/auth/refresh', { body: { refresh_token: held }, open: true })));
      return true;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500 || error.status === 429) throw error;
      await clearSession();
      onGone();
      return false;
    }
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

/** عنوانُ القناة الحيّة برمزٍ صالح — و`null` حين لا جلسة */
export async function socketUrl(device: string): Promise<string | null> {
  if (access === null && refresh !== null) await renew();
  return access === null ? null : `${API.replace(/^http/, 'ws')}/ws/${app().app}?token=${encodeURIComponent(access)}&device_id=${encodeURIComponent(device)}`;
}

export async function call<T>(method: string, path: string, options: Options = {}): Promise<T> {
  if (!options.open && access === null && refresh !== null) await renew();
  const answer = await send(method, path, options);
  if (answer.status !== 401 || options.open || !(await renew())) return read<T>(answer);
  return read<T>(await send(method, path, options));
}

export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && value !== false)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`);
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}
