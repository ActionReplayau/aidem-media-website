// Cloudflare Pages Function: handles the funeral director booking form on /funeral-booking/.
// Checks every field, works out the price again here (never trusts the browser's figure),
// emails the request to Aidem Media and sends an acknowledgement to the funeral director.
// Nothing is stored and nothing personal is logged.
//
// Uses the same settings as the contact form:
//   RESEND_API_KEY  (secret, required)
//   TO_EMAIL        (optional, default info@aidemmedia.com.au)
//   FROM_EMAIL      (optional, default website@aidemmedia.com.au)

import { quote, money, moneyCents, hoursUntil, DURATIONS, USB_MAX } from '../../src/lib/funeral-pricing.js';
import { spamReason } from './contact.js';

const PHONE = '0433 416 369';

function clean(value, max) {
  return String(value ?? '').replace(/\r/g, '').trim().slice(0, max);
}
function oneLine(value, max) {
  return clean(value, max).replace(/\s*\n\s*/g, ' ');
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function niceDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function niceTime(t) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// Returns { data, errors, fields } from the submitted form.
export function validate(form, now = new Date()) {
  const errors = [];
  const fields = [];
  const need = (name, label, max) => {
    const v = oneLine(form.get(name), max);
    if (!v) { errors.push(`${label} is required.`); fields.push(name); }
    return v;
  };

  const d = {
    funeralHome: need('funeralHome', 'Funeral home name', 150),
    contactName: need('contactName', 'Contact person', 120),
    email: need('email', 'Email address', 200),
    phone: need('phone', 'Phone number', 40),
    reference: oneLine(form.get('reference'), 60),
    deceased: need('deceased', 'Name of deceased', 150),
    serviceDate: need('serviceDate', 'Service date', 10),
    startTime: need('startTime', 'Service start time', 5),
    duration: clean(form.get('duration'), 40),
    venueName: need('venueName', 'Venue name', 150),
    venueAddress: need('venueAddress', 'Venue address', 250),
    instructions: clean(form.get('instructions'), 3000),
    service: clean(form.get('service'), 20),
    secondLocation: form.get('secondLocation') === 'yes',
    secondAddress: '',
    secondArrival: '',
    usbs: 0,
    travel: form.get('travel') === 'yes',
  };

  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) { errors.push('Please enter a valid email address.'); fields.push('email'); }
  if (d.phone && d.phone.replace(/\D/g, '').length < 8) { errors.push('Please enter a valid phone number.'); fields.push('phone'); }
  if (!DURATIONS.includes(d.duration)) { errors.push('Please choose an estimated duration.'); fields.push('duration'); }

  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(d.serviceDate) && !Number.isNaN(Date.parse(d.serviceDate + 'T00:00:00Z'));
  const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(d.startTime);
  if (d.serviceDate && !dateOk) { errors.push('Please enter a valid service date.'); fields.push('serviceDate'); }
  if (d.startTime && !timeOk) { errors.push('Please enter a valid start time.'); fields.push('startTime'); }
  d.hoursAway = dateOk && timeOk ? hoursUntil(d.serviceDate, d.startTime, now) : NaN;
  if (d.hoursAway < 0) { errors.push('The service date and time are in the past.'); fields.push('serviceDate'); }
  if (d.hoursAway > 24 * 366 * 2) { errors.push('Please check the service date.'); fields.push('serviceDate'); }

  const rawUsb = clean(form.get('usbs'), 6) || '0';
  if (!/^\d+$/.test(rawUsb) || Number(rawUsb) > USB_MAX) {
    errors.push(`USB copies must be a whole number from 0 to ${USB_MAX}.`); fields.push('usbs');
  } else d.usbs = Number(rawUsb);

  if (d.secondLocation) {
    d.secondAddress = oneLine(form.get('secondAddress'), 250);
    d.secondArrival = clean(form.get('secondArrival'), 5);
    if (!d.secondAddress) { errors.push('Second venue address is required.'); fields.push('secondAddress'); }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.secondArrival)) { errors.push('Estimated arrival time at the second location is required.'); fields.push('secondArrival'); }
  }

  d.quote = quote(d);
  if (!d.quote) { errors.push('Please choose a recorded service or live streaming option.'); fields.push('service'); }

  return { data: d, errors, fields };
}

export function buildEmails(d) {
  const q = d.quote;
  const within24h = d.hoursAway < 24;
  const totalLabel = q.travelPending ? 'Known subtotal (travel outside metro Melbourne to be quoted)' : 'Estimated total';
  const details = [
    ['Funeral home', d.funeralHome],
    ['Contact person', d.contactName],
    ['Email', d.email],
    ['Phone', d.phone],
    ['Reference', d.reference || 'None given'],
    ['Name of deceased', d.deceased],
    ['Service date', niceDate(d.serviceDate)],
    ['Start time', niceTime(d.startTime)],
    ['Estimated duration', d.duration],
    ['Venue', d.venueName],
    ['Venue address', d.venueAddress],
    ...(d.secondLocation ? [['Second location', d.secondAddress], ['Arrival at second location', niceTime(d.secondArrival)]] : []),
    ['Outside metro Melbourne', d.travel ? 'Yes, travel to be quoted' : 'No'],
  ];
  const priceRows = [...q.lines.map((l) => [l.label, money(l.amount)]), [totalLabel, money(q.total)], ['Includes GST of', moneyCents(q.gst)]];

  const text = (intro, outro) => [
    intro, '',
    ...details.map(([k, v]) => `${k}: ${v}`), '',
    'Additional instructions:', d.instructions || 'None', '',
    'Estimate (AUD, GST inclusive, payable to Aidem Media):',
    ...priceRows.map(([k, v]) => `  ${k}: ${v}`), '',
    outro,
  ].join('\n');

  const table = (rows, boldLast) => `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:15px">${rows.map(([k, v], i) => {
    const b = boldLast && i === rows.length - 2;
    return `<tr><td style="border-bottom:1px solid #ddd;color:#4A5059;vertical-align:top">${b ? '<strong>' : ''}${escapeHtml(k)}${b ? '</strong>' : ''}</td><td style="border-bottom:1px solid #ddd;vertical-align:top">${b ? '<strong>' : ''}${escapeHtml(v)}${b ? '</strong>' : ''}</td></tr>`;
  }).join('')}</table>`;
  const html = (introHtml, outroHtml) => `<div style="font-family:Arial,Helvetica,sans-serif;color:#1E2329;line-height:1.5;max-width:640px">
${introHtml}
<h3 style="margin:24px 0 8px">Booking details</h3>${table(details)}
<h3 style="margin:24px 0 8px">Additional instructions</h3><p style="white-space:pre-wrap;margin:0">${escapeHtml(d.instructions || 'None')}</p>
<h3 style="margin:24px 0 8px">Estimate</h3>${table(priceRows, true)}
<p style="font-size:13px;color:#4A5059">All prices are in Australian dollars and include GST. This is the amount payable to Aidem Media. Funeral directors are free to set their own retail prices.</p>
${outroHtml}</div>`;

  const urgentText = within24h ? `URGENT: this service is within 24 hours (about ${Math.max(0, Math.round(d.hoursAway))} hours away).` : '';

  const toAidem = {
    subject: `${within24h ? 'URGENT ' : ''}Funeral booking request: ${niceDate(d.serviceDate)}, ${d.funeralHome}`,
    text: text(`${urgentText ? urgentText + '\n\n' : ''}New funeral booking request from the website. Reply to this email to reach ${d.contactName}.`, 'This is a request only. It is not confirmed until you confirm it with the funeral director.'),
    html: html(`${urgentText ? `<p style="background:#FBF0D9;padding:10px 14px"><strong>${escapeHtml(urgentText)}</strong></p>` : ''}<p>New funeral booking request from the website. Reply to this email to reach ${escapeHtml(d.contactName)}.</p>`, '<p>This is a request only. It is not confirmed until you confirm it with the funeral director.</p>'),
  };

  const urgentAck = within24h ? ` As this service is within 24 hours, please call us on ${PHONE} to confirm availability.` : '';
  const toDirector = {
    subject: `Booking request received: ${niceDate(d.serviceDate)}${d.reference ? ` (ref ${d.reference})` : ''}`,
    text: text(`Hi ${d.contactName},\n\nThank you for your booking request. Aidem Media will contact you shortly to confirm availability and final arrangements.${urgentAck}\n\nPlease note this is not yet a confirmed booking. Here are the details you sent us.`, `If anything needs changing, reply to this email or call ${PHONE}.\n\nAidem Media\n${PHONE} · info@aidemmedia.com.au · aidemmedia.com.au`),
    html: html(`<p>Hi ${escapeHtml(d.contactName)},</p><p>Thank you for your booking request. Aidem Media will contact you shortly to confirm availability and final arrangements.${escapeHtml(urgentAck)}</p><p><strong>Please note this is not yet a confirmed booking.</strong> Here are the details you sent us.</p>`, `<p>If anything needs changing, reply to this email or call ${PHONE}.</p><p>Aidem Media<br>${PHONE} · info@aidemmedia.com.au · aidemmedia.com.au</p>`),
  };
  return { toAidem, toDirector, within24h };
}

function reply(request, status, body, redirect) {
  if ((request.headers.get('Accept') || '').includes('application/json')) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  return Response.redirect(new URL(redirect, request.url).toString(), 303);
}
const ok = (request, within24h = false) => reply(request, 200, { ok: true, within24h }, '/funeral-booking/sent/');
const SEND_FAIL = `Sorry, your request couldn't be sent just now. Please call us on ${PHONE} or email info@aidemmedia.com.au.`;

async function send(env, msg) {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(msg),
    });
    if (!res.ok) console.error('Resend error', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('Resend unreachable', e && e.message);
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return reply(request, 400, { ok: false, errors: ['Some details were missing. Please check the form and try again.'] }, '/funeral-booking/?error=1');
  }

  // Spam trap: real people never fill this hidden field. Pretend it worked.
  if (clean(form.get('website'), 200)) return ok(request);

  // The page's script records how long the form was open. Under 3 seconds = a bot: drop it.
  // No timing at all (JavaScript off, or a bot posting directly) is still delivered to Aidem,
  // labelled, but no acknowledgement is sent, so the form can't be used to email strangers.
  const ts = clean(form.get('ts'), 20);
  if (ts && Number(ts) < 3000) return ok(request);

  const { data: d, errors, fields } = validate(form);
  if (errors.length) {
    return reply(request, 422, { ok: false, errors, fields }, '/funeral-booking/?error=1');
  }

  const reason = ts
    ? spamReason({ name: `${d.contactName} ${d.funeralHome}`, phone: d.phone, message: d.instructions, elapsed: ts })
    : 'no timing';
  const suspect = !!reason;

  if (!env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not set');
    return reply(request, 500, { ok: false, errors: [SEND_FAIL] }, '/funeral-booking/?error=2');
  }

  const { toAidem, toDirector, within24h } = buildEmails(d);
  const from = `Aidem Media <${env.FROM_EMAIL || 'website@aidemmedia.com.au'}>`;
  const aidem = env.TO_EMAIL || 'info@aidemmedia.com.au';

  const sent = await send(env, {
    from, to: [aidem], reply_to: d.email,
    subject: `${suspect ? 'Possible spam: ' : ''}${toAidem.subject}`,
    text: toAidem.text, html: toAidem.html,
  });
  if (!sent) return reply(request, 502, { ok: false, errors: [SEND_FAIL] }, '/funeral-booking/?error=2');

  // Acknowledgement. If this one fails, the request has still reached Aidem, so report success.
  if (!suspect) {
    await send(env, { from, to: [d.email], reply_to: aidem, subject: toDirector.subject, text: toDirector.text, html: toDirector.html });
  }
  return ok(request, within24h);
}
