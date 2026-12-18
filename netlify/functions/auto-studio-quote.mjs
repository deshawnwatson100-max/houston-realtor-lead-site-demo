// Auto Studio quote intake — GHL-free lead pipeline.
// Storage: Netlify Blobs (lead record, customer photos, AI concept copy).
// Delivery: Netlify Forms submission -> email notification + Forms dashboard.
// Functions v2 runtime (Blobs auto-configured).

import { getStore } from '@netlify/blobs';

const SITE_ORIGIN = process.env.URL || 'https://agentleadsites.com';
const FORM_NAME = 'auto-studio-lead';
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json'
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: cors });

const compact = v => Array.isArray(v) ? v.filter(Boolean).join(', ')
  : (v && typeof v === 'object') ? JSON.stringify(v)
  : v == null ? '' : String(v).trim();

function leadIdFor(name) {
  const slug = String(name || 'lead').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'lead';
  return `${new Date().toISOString().slice(0, 10)}-${slug}-${Math.random().toString(36).slice(2, 8)}`;
}

function decodeBase64Image(file) {
  const b64 = String(file.base64 || '').split(',').pop();
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length) return null;
  if (buf.length > MAX_PHOTO_BYTES) throw new Error('Photo too large (8MB max).');
  return buf;
}

function fileUrl(key) {
  return `${SITE_ORIGIN}/api/studio-file?key=${encodeURIComponent(key)}`;
}

async function storePhotos(store, leadId, payload) {
  const photos = Array.isArray(payload.photos) ? payload.photos.slice(0, 4) : [];
  const stored = [];
  for (let i = 0; i < photos.length; i++) {
    const buf = decodeBase64Image(photos[i]);
    if (!buf) continue;
    const key = `leads/${leadId}/photo-${i + 1}.jpg`;
    await store.set(key, buf, { metadata: { contentType: photos[i].type || 'image/jpeg', name: photos[i].name || '' } });
    stored.push({ key, url: fileUrl(key), name: photos[i].name || `photo-${i + 1}.jpg` });
  }
  return stored;
}

async function storeConcept(store, leadId, payload) {
  const src = compact(payload.conceptImageUrl);
  if (!src || !/^https:\/\//.test(src)) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 25 * 1024 * 1024) throw new Error('bad size');
    const key = `leads/${leadId}/ai-concept.png`;
    await store.set(key, buf, { metadata: { contentType: res.headers.get('content-type') || 'image/png', source: src } });
    return { key, url: fileUrl(key) };
  } catch (err) {
    console.error('Concept re-host failed:', err.message);
    return { key: null, url: src }; // fall back to the original (temporary) URL
  }
}

function leadSummaryLines(payload, photoLinks, conceptUrl) {
  const vehicle = [payload.vehicleYear, payload.vehicleMake, payload.vehicleModel].map(compact).filter(Boolean).join(' ');
  return [
    ['Business', compact(payload.company) || 'Auto Studio Template'],
    ['Service area', compact(payload.city)],
    ['Service requested', compact(payload.service)],
    ['Vehicle', vehicle],
    ['Color / finish', compact(payload.colorFinish)],
    ['Timeline', compact(payload.timeline)],
    ['Notes', compact(payload.additionalNotes)],
    ['Customer name', compact(payload.customerName)],
    ['Customer phone', compact(payload.customerPhone)],
    ['Customer email', compact(payload.customerEmail)],
    ['Best contact method', compact(payload.contactMethod)],
    ['Customer photos', photoLinks.length ? photoLinks.join('\n') : '—'],
    ['AI concept', conceptUrl || '—'],
    ['AI design request', compact(payload.designPrompt)]
  ];
}

async function deliverViaNetlifyForm(payload, lines, leadId) {
  const fields = new URLSearchParams();
  fields.set('form-name', FORM_NAME);
  fields.set('lead-id', leadId);
  fields.set('customer-name', compact(payload.customerName));
  fields.set('customer-phone', compact(payload.customerPhone));
  fields.set('customer-email', compact(payload.customerEmail));
  fields.set('business', compact(payload.company) || 'Auto Studio Template');
  fields.set('service', compact(payload.service));
  fields.set('summary', lines.map(([k, v]) => `${k}: ${v || '—'}`).join('\n'));
  const res = await fetch(SITE_ORIGIN + '/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: fields.toString(),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Form delivery HTTP ${res.status}`);
  return true;
}

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response('', { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });
  try {
    const payload = await req.json();
    if (!compact(payload.customerName) || !compact(payload.customerPhone)) {
      return json(400, { error: 'Name and phone are required.' });
    }

    const store = getStore('auto-studio');
    const leadId = leadIdFor(payload.customerName);

    // 1. Store photos + AI concept copy (source of truth first)
    const photos = await storePhotos(store, leadId, payload);
    const concept = await storeConcept(store, leadId, payload);
    const photoLinks = photos.map(p => p.url);
    const lines = leadSummaryLines(payload, photoLinks, concept?.url);

    // 2. Store the full lead record
    const record = {
      leadId,
      receivedAt: new Date().toISOString(),
      ...Object.fromEntries(Object.entries(payload).filter(([k]) => k !== 'photos')),
      photoCount: photos.length,
      photoKeys: photos.map(p => p.key),
      photoUrls: photoLinks,
      conceptKey: concept?.key || null,
      conceptUrl: concept?.url || null
    };
    await store.setJSON(`leads/${leadId}/lead.json`, record);

    // 3. Deliver to the business (Netlify Forms -> email notification + dashboard)
    let delivered = false, deliveryError = '';
    try { delivered = await deliverViaNetlifyForm(payload, lines, leadId); }
    catch (err) { deliveryError = err.message; console.error('Lead delivery failed:', err); }

    return json(200, {
      ok: true,
      leadId,
      stored: true,
      delivered,
      deliveryError: deliveryError || undefined,
      uploadedFiles: photos.map(p => ({ name: p.name, url: p.url })),
      conceptUrl: concept?.url || undefined
    });
  } catch (err) {
    console.error(err);
    return json(500, { error: err.message || 'Quote submission failed' });
  }
};
