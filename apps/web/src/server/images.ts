import sharp from 'sharp';
import { requireShopAccess } from './access';
import { db, type Db, type Sql } from './db';
import { AppError, notFound } from './errors';
import type { User } from './types';

export type ImageKind = 'logo' | 'cover' | 'service';

/** What uploads turn into: square logos and service photos, a wide cover. All WebP. */
const SIZES: Record<ImageKind, { width: number; height: number }> = {
  logo: { width: 512, height: 512 },
  cover: { width: 1600, height: 900 },
  service: { width: 800, height: 800 },
};
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const imageUrl = (id: string | null | undefined) => (id ? `/api/v1/images/${id}` : null);

/** Resizes and crops an upload to the kind's shape. Rejects anything that is not a picture. */
export async function processImage(input: Buffer, kind: ImageKind): Promise<{ data: Buffer; width: number; height: number }> {
  if (input.length === 0) throw new AppError('bad_request', 'Choose a picture to upload.');
  if (input.length > MAX_UPLOAD_BYTES) throw new AppError('bad_request', 'That picture is too big. Use one under 10 MB.');
  const { width, height } = SIZES[kind];
  try {
    const data = await sharp(input, { failOn: 'error', limitInputPixels: 50_000_000 })
      .rotate() // respect the phone's orientation
      .resize(width, height, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
    return { data, width, height };
  } catch {
    throw new AppError('bad_request', 'That file is not a picture we can use. Try a JPG or PNG.');
  }
}

/** Where a picture goes: the salon's logo or cover, or one of its services. */
export type ImageTarget = { shopId: string; kind: 'logo' | 'cover' } | { shopId: string; kind: 'service'; serviceId: string };

function slot(sql: Db, t: ImageTarget) {
  return t.kind === 'service'
    ? { table: sql('services'), column: sql('image_id'), where: sql`id = ${t.serviceId} AND shop_id = ${t.shopId}` }
    : { table: sql('shops'), column: sql(t.kind === 'logo' ? 'logo_image_id' : 'cover_image_id'), where: sql`id = ${t.shopId}` };
}

/** Saves a picture and points its salon or service at it, replacing the old one. Owners and managers only. */
export async function setImage(user: User | null, t: ImageTarget, input: Buffer, sql: Sql = db()): Promise<string> {
  await requireShopAccess(user, t.shopId, 'shop.edit', sql);
  const img = await processImage(input, t.kind);
  return (await sql.begin(async (tx) => {
    const s = slot(tx, t);
    const [old] = await tx<{ id: string | null }[]>`SELECT ${s.column} AS id FROM ${s.table} WHERE ${s.where} FOR UPDATE`;
    if (!old) throw notFound(t.kind === 'service' ? 'This service' : 'This shop');
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO images (shop_id, kind, content_type, width, height, data, created_by)
      VALUES (${t.shopId}, ${t.kind}, 'image/webp', ${img.width}, ${img.height}, ${img.data}, ${user!.id})
      RETURNING id`;
    await tx`UPDATE ${s.table} SET ${s.column} = ${row!.id} WHERE ${s.where}`;
    if (old.id) await tx`DELETE FROM images WHERE id = ${old.id}`;
    return row!.id;
  })) as string;
}

export async function removeImage(user: User | null, t: ImageTarget, sql: Sql = db()): Promise<void> {
  await requireShopAccess(user, t.shopId, 'shop.edit', sql);
  await sql.begin(async (tx) => {
    const s = slot(tx, t);
    const [old] = await tx<{ id: string | null }[]>`SELECT ${s.column} AS id FROM ${s.table} WHERE ${s.where} FOR UPDATE`;
    if (!old) return;
    await tx`UPDATE ${s.table} SET ${s.column} = NULL WHERE ${s.where}`;
    if (old.id) await tx`DELETE FROM images WHERE id = ${old.id}`;
  });
}

export async function getImage(id: string, sql: Db = db()): Promise<{ contentType: string; data: Buffer }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw notFound('This picture');
  const [row] = await sql<{ contentType: string; data: Buffer }[]>`SELECT content_type, data FROM images WHERE id = ${id}`;
  if (!row) throw notFound('This picture');
  return row;
}
