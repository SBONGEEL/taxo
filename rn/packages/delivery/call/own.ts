// أبوابُ المكالمة بعميل تطبيقَي الزبون والمتجر — وتطبيقُ الكابتن يعطيها عميلَه.
import { call } from '../api/client';
import { callDoor } from './types';

export { sayError } from '../api/client';
export const door = callDoor((method, path, body) => call(method, path, { body }));
