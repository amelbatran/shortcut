import { AppError } from './errors';
import { MAX_UPLOAD_BYTES } from './images';

/** The picture in a request: a multipart form's "file" field, or the raw body. */
export async function readUpload(req: Request): Promise<Buffer> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new AppError('bad_request', 'That picture is too big. Use one under 10 MB.');
  if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    const file = (await req.formData()).get('file');
    if (!(file instanceof Blob)) throw new AppError('bad_request', 'Choose a picture to upload.');
    return Buffer.from(await file.arrayBuffer());
  }
  return Buffer.from(await req.arrayBuffer());
}
