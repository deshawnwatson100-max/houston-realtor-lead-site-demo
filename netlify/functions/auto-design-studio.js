// AI Design Studio — vehicle visualization backend.
// Uses Kie.ai (google/nano-banana-edit) for photo-based concept generation.
// If KIE_API_KEY is not configured, responds { available: false } and the
// front end falls back to the standard quote form.

const cors = (extra = {}) => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Content-Type': 'application/json',
  ...extra
});
const response = (statusCode, body) => ({ statusCode, headers: cors(), body: JSON.stringify(body) });

const KIE_BASE = 'https://api.kie.ai/api/v1/jobs';
const MODEL = process.env.AUTO_STUDIO_MODEL || 'google/nano-banana-edit';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8MB upload cap
const RATE_LIMIT_PER_HOUR = Number(process.env.AUTO_STUDIO_RATE_LIMIT || 6);

// Best-effort per-IP rate limit (per warm container). Hard spend control is
// the Kie.ai account credit balance.
const ipHits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const hits = (ipHits.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  if (hits.length >= RATE_LIMIT_PER_HOUR) { ipHits.set(ip, hits); return true; }
  hits.push(now);
  ipHits.set(ip, hits);
  return false;
}

async function uploadVehiclePhoto(file) {
  const key = process.env.KIE_API_KEY || process.env.NANOBANANA_API_KEY;
  const b64 = String(file.base64);
  const approxBytes = Math.ceil((b64.split(',').pop() || '').length * 0.75);
  if (approxBytes > MAX_IMAGE_BYTES) throw new Error('Image too large. Please upload a photo under 8MB.');
  const dataUrl = b64.startsWith('data:') ? b64 : `data:${file.type || 'image/jpeg'};base64,${b64}`;
  const res = await fetch('https://kieai.redpandaai.co/api/file-base64-upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base64Data: dataUrl,
      uploadPath: 'auto-studio/vehicle-photos',
      fileName: `vehicle-${Date.now()}.jpg`
    })
  });
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  const url = data?.data?.downloadUrl;
  if (!res.ok || !url) throw new Error(`Photo upload failed: ${data.msg || data.message || text}`);
  return { url };
}

function buildPrompt(userRequest) {
  const req = String(userRequest || '').slice(0, 600);
  return [
    'Edit this photo of the customer\'s vehicle.',
    `Requested change: ${req}.`,
    'Keep the exact same vehicle, body shape, wheels, background, lighting and camera perspective.',
    'Only change the appearance described in the request.',
    'Photorealistic professional automotive photography result.',
    'No text, no logos, no watermarks, no extra objects.'
  ].join(' ');
}

async function kie(path, { method = 'GET', body } = {}) {
  const key = process.env.KIE_API_KEY || process.env.NANOBANANA_API_KEY;
  const res = await fetch(`${KIE_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(`Generation service error (${res.status}): ${data.msg || data.message || text}`);
  return data;
}

async function createTask(payload, ip) {
  if (rateLimited(ip)) {
    return response(429, { error: 'You have reached the design limit for now. Please request a quote and we will design it with you directly.' });
  }
  if (!payload.photo || !payload.photo.base64) return response(400, { error: 'A vehicle photo is required.' });
  if (!payload.prompt || !String(payload.prompt).trim()) return response(400, { error: 'Please describe the look you want.' });

  const uploaded = await uploadVehiclePhoto(payload.photo);
  const task = await kie('/createTask', {
    method: 'POST',
    body: {
      model: MODEL,
      input: {
        prompt: buildPrompt(payload.prompt),
        image_urls: [uploaded.url],
        output_format: 'png',
        image_size: 'auto'
      }
    }
  });
  const taskId = task?.data?.taskId || task?.data?.task_id;
  if (!taskId) throw new Error(`Generation task not created: ${JSON.stringify(task).slice(0, 300)}`);
  return response(200, { ok: true, taskId, sourcePhotoUrl: uploaded.url });
}

async function taskStatus(payload) {
  const taskId = String(payload.taskId || '').trim();
  if (!taskId) return response(400, { error: 'taskId is required.' });
  const info = await kie(`/recordInfo?taskId=${encodeURIComponent(taskId)}`);
  const record = info?.data || {};
  const state = String(record.state || '').toLowerCase();
  if (state === 'success') {
    let urls = [];
    try {
      const result = typeof record.resultJson === 'string' ? JSON.parse(record.resultJson) : (record.resultJson || {});
      urls = result.resultUrls || result.result_urls || [];
    } catch { /* fall through */ }
    if (!urls.length && record.resultUrls) urls = record.resultUrls;
    if (!urls.length) return response(200, { state: 'fail', error: 'Generation finished but no image was returned.' });
    return response(200, { state: 'success', resultUrl: urls[0] });
  }
  if (state === 'fail') {
    return response(200, { state: 'fail', error: record.failMsg || record.fail_msg || 'Generation failed. Please try a simpler description or request a quote directly.' });
  }
  return response(200, { state: 'pending' });
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (event.httpMethod !== 'POST') return response(405, { error: 'Method not allowed' });
  try {
    const configured = Boolean(process.env.KIE_API_KEY || process.env.NANOBANANA_API_KEY);
    const payload = JSON.parse(event.body || '{}');
    const action = String(payload.action || '').toLowerCase();

    if (action === 'health') return response(200, { available: configured });
    if (!configured) return response(200, { available: false, reason: 'studio_offline' });

    const ip = event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'] || 'unknown';
    if (action === 'create') return await createTask(payload, ip);
    if (action === 'status') return await taskStatus(payload);
    return response(400, { error: 'Unknown action.' });
  } catch (err) {
    console.error(err);
    return response(500, { error: err.message || 'Design studio request failed' });
  }
};
