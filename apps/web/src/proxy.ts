import { NextResponse, type NextRequest } from 'next/server';

/**
 * Lets app builds that run in a browser (the Flutter web build) call the JSON
 * API from another origin. Only bearer-token requests make sense cross-origin:
 * with a wildcard origin and no Allow-Credentials, browsers never send the
 * site's session cookie, so this opens no cookie-based access.
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Accept-Language, X-Client',
  'Access-Control-Max-Age': '86400',
};

export function proxy(req: NextRequest) {
  if (req.method === 'OPTIONS') return new NextResponse(null, { status: 204, headers: CORS });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: '/api/v1/:path*' };
