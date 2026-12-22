import { route } from '@/server/api';
import { imageUrl, removeImage, setImage } from '@/server/images';
import { readUpload } from '@/server/upload';

/** Upload a service's photo: multipart "file", or the raw picture as the body. */
export const PUT = route<{ shopId: string; serviceId: string }>(async ({ user, params, req }) => {
  const id = await setImage(user, { shopId: params.shopId, kind: 'service', serviceId: params.serviceId }, await readUpload(req));
  return { url: imageUrl(id) };
});
export const POST = PUT;

export const DELETE = route<{ shopId: string; serviceId: string }>(async ({ user, params }) => {
  await removeImage(user, { shopId: params.shopId, kind: 'service', serviceId: params.serviceId });
  return { ok: true };
});
