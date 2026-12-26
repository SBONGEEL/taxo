// **أبوابُ صاحب المتجر** — وأبوابُ جهاز الكاشير في `device.ts`، فمفتاحُه ليس جلسةَ أحد.
import { call, query } from '@taxo/delivery/api/client';
import { type Photo, asUpload } from '@taxo/delivery/kit/photo';

import type {
  Branch,
  BranchChanges,
  DocumentType,
  Dues,
  GroupDraft,
  Menu,
  MenuCategory,
  MenuItem,
  NewItem,
  NewStore,
  RefuseReason,
  SalesReport,
  SettlementDetail,
  Store,
  StoreChanges,
  StoreDevice,
  StoreDocument,
  StoreOrder,
} from './types';

const at = (store: string) => `/merchant/stores/${store}`;

/** الصورةُ أثقلُ من نداءٍ عاديّ */
const UPLOAD = 60_000;
function file(photo: Photo): FormData {
  const body = new FormData();
  body.append('file', asUpload(photo));
  return body;
}

// ------------------------------------------------------------------ المتجر

export const documentTypes = () => call<DocumentType[]>('GET', '/merchant/document-types');
export const stores = () => call<Store[]>('GET', '/merchant/stores');
export const createStore = (store: NewStore) => call<Store>('POST', '/merchant/stores', { body: store });
export const updateStore = (store: string, changes: StoreChanges) => call<Store>('PATCH', at(store), { body: changes });
export const resubmit = (store: string) => call<Store>('POST', `${at(store)}/resubmit`);
export const putStoreImage = (store: string, kind: 'logo' | 'cover', photo: Photo) =>
  call<Store>('PUT', `${at(store)}/images/${kind}`, { body: file(photo), patience: UPLOAD });
export const putDocument = (store: string, type: string, photo: Photo) =>
  call<StoreDocument>('PUT', `${at(store)}/documents/${type}`, { body: file(photo), patience: UPLOAD });
export const updateBranch = (store: string, branch: string, changes: BranchChanges) =>
  call<Branch>('PATCH', `${at(store)}/branches/${branch}`, { body: changes });
/** `minutes` للإيقاف المؤقّت — وبلاها حتى يعيده صاحبُه */
export const setBranchState = (store: string, branch: string, status: 'active' | 'paused', minutes: number | null = null) =>
  call<Branch>('POST', `${at(store)}/branches/${branch}/state`, { body: { status, minutes } });
export const devices = (store: string) => call<StoreDevice[]>('GET', `${at(store)}/devices`);

// ------------------------------------------------------------------ القائمة

export const menu = (store: string) => call<Menu>('GET', `${at(store)}/menu`);
export const addCategory = (store: string, name: string) => call<MenuCategory>('POST', `${at(store)}/menu/categories`, { body: { name } });
export const renameCategory = (store: string, id: string, name: string) =>
  call<MenuCategory>('PATCH', `${at(store)}/menu/categories/${id}`, { body: { name } });
export const removeCategory = (store: string, id: string) => call<null>('DELETE', `${at(store)}/menu/categories/${id}`);
export const addItem = (store: string, item: NewItem) => call<MenuItem>('POST', `${at(store)}/menu/items`, { body: item });
export const updateItem = (store: string, id: string, item: Partial<NewItem>) => call<MenuItem>('PATCH', `${at(store)}/menu/items/${id}`, { body: item });
export const removeItem = (store: string, id: string) => call<null>('DELETE', `${at(store)}/menu/items/${id}`);
export const setSoldOut = (store: string, id: string, out: boolean) =>
  call<MenuItem>('POST', `${at(store)}/menu/items/${id}/sold-out`, { body: { sold_out: out } });
export const putOptions = (store: string, id: string, groups: GroupDraft[]) =>
  call<MenuItem>('PUT', `${at(store)}/menu/items/${id}/options`, { body: { groups } });
export const putItemImage = (store: string, id: string, photo: Photo) =>
  call<MenuItem>('PUT', `${at(store)}/menu/items/${id}/image`, { body: file(photo), patience: UPLOAD });

// ------------------------------------------------------------------ الطلبات

const order = (store: string, id: string) => `${at(store)}/orders/${id}`;
export const orders = (store: string, scope: 'active' | 'past', offset = 0, limit = 50) =>
  call<StoreOrder[]>('GET', `${at(store)}/orders${query({ scope, offset, limit })}`);
export const oneOrder = (store: string, id: string) => call<StoreOrder>('GET', order(store, id));
export const accept = (store: string, id: string, minutes: number) => call<StoreOrder>('POST', `${order(store, id)}/accept`, { body: { prep_min: minutes } });
export const ready = (store: string, id: string) => call<StoreOrder>('POST', `${order(store, id)}/ready`);
export const reprint = (store: string, id: string) => call<StoreOrder>('POST', `${order(store, id)}/reprint`);
export const shortPaid = (store: string, id: string) => call<StoreOrder>('POST', `${order(store, id)}/short-paid`);
export const refuse = (store: string, id: string, reason: RefuseReason, note: string | null, soldOut: string[]) =>
  call<StoreOrder>('POST', `${order(store, id)}/refuse`, { body: { reason, note, sold_out_items: soldOut } });

// ------------------------------------------------------------------ المال

export const dues = (store: string, offset = 0) => call<Dues>('GET', `${at(store)}/settlements${query({ offset, limit: 20 })}`);
export const settlement = (store: string, id: string) => call<SettlementDetail>('GET', `${at(store)}/settlements/${id}`);
export const confirmSettlement = (store: string, id: string) => call<SettlementDetail>('POST', `${at(store)}/settlements/${id}/confirm`);
export const disputeSettlement = (store: string, id: string, note: string) =>
  call<SettlementDetail>('POST', `${at(store)}/settlements/${id}/dispute`, { body: { note } });
export const report = (store: string, from: string, to: string) => call<SalesReport>('GET', `${at(store)}/report${query({ from, to })}`);
