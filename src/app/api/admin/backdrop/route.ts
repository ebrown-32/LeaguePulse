/**
 * Upload or remove the league's backdrop photo (lib/backdrop).
 *
 * Kept under its own key, like the logo (api/admin/logo): the theme is read on every render, so it
 * carries only a versioned URL to /api/league-backdrop, which browsers then cache for good.
 */

import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { isAdminRequest } from '@/lib/tenant/admin';
import { getRedis } from '@/lib/redisClient';
import { getTheme, saveTheme } from '@/lib/themeStorage';
import { DEFAULT_BACKDROP } from '@/lib/backdrop';

export const dynamic = 'force-dynamic';

const KEY = 'league_backdrop';
const MAX_BYTES = 450 * 1024;
const DATA_URI = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/;

async function setImage(imageUrl: string | null) {
  const theme = await getTheme();
  await saveTheme({ backdrop: { ...DEFAULT_BACKDROP, ...theme.backdrop, imageUrl } });
}

export async function PUT(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const r = getRedis().client;
  if (!r) return NextResponse.json({ error: 'Uploads need storage (Redis) configured.' }, { status: 503 });

  let dataUri = '';
  try { dataUri = String((await req.json())?.dataUri ?? ''); } catch { /* checked below */ }
  const m = DATA_URI.exec(dataUri);
  if (!m) return NextResponse.json({ error: 'Upload a WebP, JPEG or PNG image.' }, { status: 400 });
  if (Buffer.byteLength(m[2], 'base64') > MAX_BYTES) {
    return NextResponse.json({ error: `The photo must be under ${MAX_BYTES / 1024}KB.` }, { status: 400 });
  }

  await r.set(KEY, dataUri);
  const imageUrl = `/api/league-backdrop?v=${createHash('sha1').update(dataUri).digest('hex').slice(0, 10)}`;
  await setImage(imageUrl);
  return NextResponse.json({ imageUrl });
}

export async function DELETE(req: Request) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await getRedis().client?.del(KEY);
  await setImage(null);
  return NextResponse.json({ imageUrl: null });
}
