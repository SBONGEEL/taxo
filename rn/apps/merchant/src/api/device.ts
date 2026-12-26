// **أبوابُ جهاز الكاشير** — يدخل بمفتاحه لا بحساب أحد: رمزٌ من لوحة TAXO مرّةً واحدة، ثمّ مفتاحٌ يسكن مخزنَ الجهاز الآمن.
import * as SecureStore from 'expo-secure-store';

import { call, query } from '@taxo/delivery/api/client';

import type { DeviceOrder, DevicePlace, RefuseReason } from './types';

const KEY = 'taxo-merchant-device-key';
let held: string | null = null;

export async function loadKey(): Promise<boolean> {
  held = await SecureStore.getItemAsync(KEY).catch(() => null);
  return held !== null;
}

export async function dropKey(): Promise<void> {
  held = null;
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}

function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  return call<T>(method, `/device${path}`, { open: true, body, headers: { 'X-Taxo-Device': held ?? '' } });
}

export interface Facts {
  app_version?: string;
  android_version?: string;
  printer_ok?: boolean;
}

export async function pair(code: string, facts: Facts): Promise<DevicePlace> {
  const { device_key, ...place } = await call<DevicePlace & { device_key: string }>('POST', '/device/pair', { open: true, body: { code, ...facts } });
  held = device_key;
  await SecureStore.setItemAsync(KEY, device_key);
  return place;
}

export const heartbeat = (facts: Facts) => ask<DevicePlace>('POST', '/heartbeat', facts);
export const setState = (status: 'active' | 'paused', minutes: number | null) => ask<DevicePlace>('POST', '/state', { status, minutes });
export const orders = (scope: 'active' | 'past' = 'active', limit = 50) => ask<DeviceOrder[]>('GET', `/orders${query({ scope, limit })}`);
export const printed = (id: string, ok: boolean) => ask<DeviceOrder>('POST', `/orders/${id}/printed`, { ok });
export const accept = (id: string, minutes: number) => ask<DeviceOrder>('POST', `/orders/${id}/accept`, { prep_min: minutes });
export const ready = (id: string) => ask<DeviceOrder>('POST', `/orders/${id}/ready`);
export const shortPaid = (id: string) => ask<DeviceOrder>('POST', `/orders/${id}/short-paid`);
export const refuse = (id: string, reason: RefuseReason, note: string | null, soldOut: string[]) =>
  ask<DeviceOrder>('POST', `/orders/${id}/refuse`, { reason, note, sold_out_items: soldOut });
