// **أبوابُ الحساب** — الدخولُ والخروج، والإشعارات، وتسجيلُ الهاتف لها. واحدةٌ للزبون والمتجر، والفرقُ نوعُ الحساب.
import { COUNTRY, app } from '../config';
import { call, query } from './client';
import type { Challenge, Session, User, UserNotice } from './types';

const who = (phone: string) => ({ phone, country_code: COUNTRY, app: app().app });

export const phoneCheck = (phone: string, device: string) =>
  call<{ status: 'new' | 'other_role' | 'registered' }>('POST', '/auth/phone-check', { open: true, body: { ...who(phone), device_id: device } });
/** رمزُ حسابٍ جديد، ورمزُ الدخول — بابان عند الخادم بسقفَين */
export const askCode = (phone: string, isNew: boolean) =>
  call<Challenge>('POST', isNew ? '/auth/challenge' : '/auth/login/otp/challenge', { open: true, body: who(phone) });
export const signIn = (phone: string, code: string) =>
  call<Session>('POST', '/auth/login/otp', { open: true, body: { ...who(phone), verification_token: code } });
export const signUp = (phone: string, name: string, code: string | null) =>
  call<Session>('POST', '/auth/register', { open: true, body: { ...who(phone), name, role: app().role, verification_token: code } });
export const signOut = (refresh: string) => call<null>('POST', '/auth/logout', { open: true, body: { refresh_token: refresh } });
export const me = () => call<User>('GET', '/auth/me');

export const notices = (offset: number) => call<UserNotice[]>('GET', `/me/notifications${query({ limit: 30, offset })}`);
export const unread = () => call<{ unread: number }>('GET', '/me/notifications/unread-count');
export const readNotices = (ids: string[]) => call<{ unread: number }>('POST', '/me/notifications/read', { body: { ids } });
export const registerDevice = (device: string, token: string, version: string) =>
  call<null>('PUT', '/me/devices', { body: { device_id: device, token, platform: 'android', app_version: version } });
export const forgetDevice = (device: string) => call<null>('DELETE', `/me/devices/${encodeURIComponent(device)}`);
