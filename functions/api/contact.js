// Cloudflare Pages Function: handles the contact form on /contact/.
// Sends the enquiry to Aidem Media by email through Resend.
//
// Settings (Cloudflare Pages > aidem-media-website > Settings > Variables and secrets):
//   RESEND_API_KEY  (secret, required)
//   TO_EMAIL        (optional, default info@aidemmedia.com.au)
//   FROM_EMAIL      (optional, default website@aidemmedia.com.au, must be on a domain verified in Resend)

const EVENT_TYPES = ['School concert', 'Graduation', 'Dance concert', 'Corporate event', 'Funeral', 'Something else'];

function clean(value, max) {
  return String(value ?? '').replace(/\r/g, '').trim().slice(0, max);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Signs that a message is a sales pitch rather than a real enquiry.
const SALES_WORDS = /\b(unsubscribe|opt[ -]?out|reply (stop|no)|seo|backlinks?|search rankings?|google (ranking|first page)|lead ?gen|more leads|social media|web ?design|website (design|redesign)|marketing|calendly|book a (call|demo)|free (trial|audit|report)|crypto|bitcoin|guest post|outsourc|virtual assistant|ugc|ai (agent|receptionist)|appointment setting)\b/i;
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|ai|biz|info|xyz|site|online|store|app)\b)/i;

// Australian numbers: 04xx, 02/03/07/08 landlines, 13/1300/1800, +61, or 8-digit local.
function looksAustralianPhone(phone) {
  const d = phone.replace(/[^\d+]/g, '');
  if (!d) return true;
  if (/^(\+?61|0061)\d{9}$/.test(d)) return true;
  if (/^0[2-578]\d{8}$/.test(d)) return true;
  if (/^(13\d{4}|1[38]00\d{6})$/.test(d)) return true;
  if (/^\d{8}$/.test(d)) return true;
  return false;
}

// Returns a reason string if the submission looks like spam, otherwise ''.
export function spamReason({ name, phone, message, elapsed }) {
  // The page's script records how long the form was open before sending. Bots posting
  // directly skip it, and nobody types a real enquiry in under 3 seconds.
  const ms = Number(elapsed);
  if (!ms || ms < 3000) return 'timing';
  let score = 0;
  const all = `${name}\n${message}`;
  if (LINK.test(message)) score++;
  if (SALES_WORDS.test(all)) score++;
  if (!looksAustralianPhone(phone)) score++;
  if (/[\u0400-\u04FF\u4E00-\u9FFF]/.test(all)) score++;
  return score >= 2 ? `content score ${score}` : '';
}

function back(request, path) {
  return Response.redirect(new URL(path, request.url).toString(), 303);
}

export async function onRequestPost({ request, env }) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return back(request, '/contact/?error=1#form');
  }

  // Spam trap: real people never fill this hidden field.
  if (clean(form.get('company'), 200)) return back(request, '/contact/sent/');

  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200);
  const phone = clean(form.get('phone'), 40);
  const eventType = EVENT_TYPES.includes(form.get('event')) ? form.get('event') : 'Not given';
  const eventDate = clean(form.get('date'), 60);
  const message = clean(form.get('message'), 5000);

  const reason = spamReason({ name, phone, message, elapsed: form.get('ts') });
  if (reason === 'timing') {
    // Bots: drop, but pretend it worked so they don't retry with tweaks.
    console.log('Contact form blocked as bot:', email);
    return back(request, '/contact/sent/');
  }
  // Suspected sales pitches are still delivered, just labelled, so a real enquiry is never lost.
  const flag = reason ? 'Possible spam: ' : '';

  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return back(request, '/contact/?error=1#form');
  }
  if (!env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not set');
    return back(request, '/contact/?error=2#form');
  }

  const rows = [
    ['Name', name], ['Email', email], ['Phone', phone || 'Not given'],
    ['Event', eventType], ['Date', eventDate || 'Not given'],
  ];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\n${message}`;
  const html = `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><strong>${k}</strong></td><td>${escapeHtml(v)}</td></tr>`).join('')}</table><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `Aidem Media website <${env.FROM_EMAIL || 'website@aidemmedia.com.au'}>`,
      to: [env.TO_EMAIL || 'info@aidemmedia.com.au'],
      reply_to: email,
      subject: `${flag}Website enquiry: ${eventType} (${name})`,
      text,
      html,
    }),
  });

  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    return back(request, '/contact/?error=2#form');
  }
  return back(request, '/contact/sent/');
}
