import { route } from '@/server/api';
import { notFound } from '@/server/errors';
import { imageUrl, removeImage, setImage } from '@/server/images';
import { readUpload } from '@/server/upload';

const kindOf = (k: string) => {
  if (k !== 'logo' && k !== 'cover') throw notFound();
  return k;
};

/** Upload the salon's logo or cover: multipart "file", or the raw picture as the body. */
export const PUT = route<{ shopId: string; kind: string }>(async ({ user, params, req }) => {
  const id = await setImage(user, { shopId: params.shopId, kind: kindOf(params.kind) }, await readUpload(req));
  return { url: imageUrl(id) };
});
export const POST = PUT;

export const DELETE = route<{ shopId: string; kind: string }>(async ({ user, params }) => {
  await removeImage(user, { shopId: params.shopId, kind: kindOf(params.kind) });
  return { ok: true };
});
