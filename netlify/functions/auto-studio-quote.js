const { cors, response, DEFAULTS, ghl, addContactNote, addContactTask } = require('./_als-shared.js');
const { sendLeadSmsAlert } = require('./_lead-sms-alert.js');

function compact(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value == null ? '' : String(value).trim();
}

function splitName(full = '') {
  const parts = String(full).trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '' };
}

async function upsertAutoLead(payload) {
  const name = payload.customerName || payload.name || 'New Auto Studio Lead';
  const parts = splitName(name);
  const body = {
    locationId: DEFAULTS.locationId,
    name,
    firstName: parts.firstName || name,
    lastName: parts.lastName,
    email: payload.customerEmail || payload.email,
    phone: payload.customerPhone || payload.phone,
    source: `Auto Studio Website Quote — ${payload.company || 'Client Site'}`,
    tags: ['auto-studio-lead', 'website-quote', 'agent-lead-sites']
  };
  let data;
  try { data = await ghl('/contacts/upsert', { method: 'POST', body }); }
  catch { data = await ghl('/contacts/', { method: 'POST', body }); }
  return data.contact || data;
}

async function createAutoOpportunity(contactId, payload) {
  const name = payload.customerName || payload.customerPhone || 'New Lead';
  const body = {
    locationId: DEFAULTS.locationId,
    pipelineId: DEFAULTS.pipelineId,
    pipelineStageId: process.env.HIGHLEVEL_AUTO_LEAD_STAGE_ID || DEFAULTS.onboardingStageId,
    name: `Auto Quote (${compact(payload.service) || 'service'}) — ${name}`,
    status: 'open',
    contactId,
    monetaryValue: 0,
    source: `Auto Studio Website Quote — ${payload.company || 'Client Site'}`,
    customFields: []
  };
  try { return await ghl('/opportunities/', { method: 'POST', body }); }
  catch (err) { return { skipped: true, reason: err.message }; }
}

async function uploadHighLevelMedia(file) {
  if (!file || !file.base64) return null;
  const token = process.env.HIGHLEVEL_API_KEY;
  if (!token) throw new Error('Missing HIGHLEVEL_API_KEY');
  const cleanBase64 = String(file.base64).split(',').pop();
  const buffer = Buffer.from(cleanBase64, 'base64');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: file.type || 'application/octet-stream' }), file.name || 'vehicle-photo');
  form.append('locationId', DEFAULTS.locationId);
  form.append('altId', DEFAULTS.locationId);
  form.append('altType', 'location');
  const res = await fetch('https://services.leadconnectorhq.com/medias/upload-file', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Version: '2021-07-28', Accept: 'application/json' },
    body: form
  });
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(`HighLevel media upload failed: ${data.message || data.error || text}`);
  return { name: file.name, type: file.type, size: file.size, fileId: data.fileId, url: data.url };
}

async function uploadQuoteFiles(payload) {
  const files = [...(payload.photos || [])].slice(0, 4);
  const uploaded = [];
  for (const file of files) uploaded.push(await uploadHighLevelMedia(file));
  return uploaded.filter(Boolean);
}

function buildQuoteNote(payload, uploadedFiles = []) {
  const fileLines = uploadedFiles.length
    ? uploadedFiles.map((f, i) => `File ${i + 1}: ${f.name || 'uploaded file'} — ${f.url}`).join('\n')
    : '—';
  const order = [
    ['Client site/company', payload.company],
    ['Service area', payload.city],
    ['Service requested', payload.service],
    ['Vehicle year', payload.vehicleYear],
    ['Vehicle make', payload.vehicleMake],
    ['Vehicle model', payload.vehicleModel],
    ['Coverage / scope', payload.coverage],
    ['Color / finish preference', payload.colorFinish],
    ['Tint shade preference', payload.tintShade],
    ['Vehicle condition notes', payload.conditionNotes],
    ['Timeline', payload.timeline],
    ['Budget range', payload.budget],
    ['Additional notes', payload.additionalNotes],
    ['AI Design Studio concept', payload.conceptImageUrl],
    ['AI design description', payload.designPrompt],
    ['Customer name', payload.customerName],
    ['Customer phone', payload.customerPhone],
    ['Customer email', payload.customerEmail],
    ['Best contact method', payload.contactMethod],
    ['Photo count', payload.photoCount],
    ['Uploaded file links', fileLines]
  ];
  return ['New auto studio website quote request submitted.', '', ...order.map(([k, v]) => `${k}: ${compact(v) || '—'}`)].join('\n');
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors(), body: '' };
  if (event.httpMethod !== 'POST') return response(405, { error: 'Method not allowed' });
  try {
    const payload = JSON.parse(event.body || '{}');
    if (!payload.customerName || !payload.customerPhone) {
      return response(400, { error: 'Name and phone are required.' });
    }
    const contact = await upsertAutoLead(payload);
    const contactId = contact.id || contact.contactId;
    const uploadedFiles = await uploadQuoteFiles(payload);
    const note = buildQuoteNote(payload, uploadedFiles);
    const vehicle = [payload.vehicleYear, payload.vehicleMake, payload.vehicleModel].filter(Boolean).join(' ');
    const [noteResult, taskResult, oppResult, smsResult] = await Promise.all([
      addContactNote(contactId, note),
      addContactTask(
        contactId,
        `Review auto quote request — ${payload.customerName}`,
        `Call/text ${payload.customerName} at ${payload.customerPhone}. Service: ${compact(payload.service) || 'not specified'}. Vehicle: ${vehicle || 'not provided'}.`
      ),
      createAutoOpportunity(contactId, payload),
      sendLeadSmsAlert(payload, uploadedFiles).catch(err => ({ skipped: true, reason: err.message }))
    ]);
    return response(200, {
      ok: true,
      contactId,
      opportunityId: oppResult?.opportunity?.id || oppResult?.id || '',
      taskId: taskResult?.task?.id || taskResult?.id || '',
      noteCreated: !noteResult?.skipped,
      smsNotification: smsResult?.skipped ? { sent: false, reason: smsResult.reason } : { sent: true, id: smsResult?.messageId || smsResult?.id || '' },
      uploadedFiles
    });
  } catch (err) {
    console.error(err);
    return response(500, { error: err.message || 'Quote submission failed' });
  }
};
