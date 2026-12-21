import { requestCodeSchema } from '@shortcut/core';
import { route } from '@/server/api';
import { requestCode } from '@/server/auth';

export const POST = route(async ({ body, locale }) => {
  const { phone } = await body(requestCodeSchema);
  return requestCode(phone, { locale });
});
