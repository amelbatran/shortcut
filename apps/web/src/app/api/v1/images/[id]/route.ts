import { errorResponse } from '@/server/api';
import { getImage } from '@/server/images';

/** Salon and service pictures. Each upload gets a new id, so they can be cached for good. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const img = await getImage((await params).id);
    return new Response(new Uint8Array(img.data), {
      headers: {
        'Content-Type': img.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
