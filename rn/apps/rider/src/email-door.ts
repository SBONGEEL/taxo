// **بابُ البريد المؤكّد** (`/auth/me/email`، SPEC §١٩٣) — لبطاقة `EmailCard`

import type { EmailDoor } from '@taxo/ui';

import { ApiError, api } from '@/api/client';

export const emailDoor: EmailDoor = {
  state: () => api.get<{ available: boolean; email: string | null }>('/auth/me/email'),
  send: (email) => api.post('/auth/me/email/challenge', { email }),
  confirm: (email, code) => api.post('/auth/me/email/confirm', { email, code }),
  said: (error) => (error instanceof ApiError && error.status < 500 && error.status > 0 ? error.message : null),
};
