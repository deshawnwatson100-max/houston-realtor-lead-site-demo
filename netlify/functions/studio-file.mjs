// Serves stored Auto Studio files (customer photos, AI concepts) from Netlify Blobs.
// Keys are unguessable (random lead ids); only the leads/ and studio/ prefixes are readable.

import { getStore } from '@netlify/blobs';

export default async (req) => {
  const url = new URL(req.url);
  const key = url.searchParams.get('key') || '';
  if (!/^(leads|studio)\/[a-z0-9][a-z0-9/._-]*$/i.test(key) || key.includes('..')) {
    return new Response('Not found', { status: 404 });
  }
  const store = getStore('auto-studio');
  const result = await store.getWithMetadata(key, { type: 'arrayBuffer' });
  if (!result || !result.data) return new Response('Not found', { status: 404 });
  const contentType = result.metadata?.contentType
    || (key.endsWith('.png') ? 'image/png' : key.endsWith('.json') ? 'application/json' : 'image/jpeg');
  return new Response(result.data, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Robots-Tag': 'noindex'
    }
  });
};
