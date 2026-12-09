import type { Env } from './env';
import type { Concert, Order } from './db';
import { business, orderLabel } from './business';
import { esc, gstOf, longDate, money } from './util';

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: string }[];
}

function payload(env: Env, m: Mail) {
  return {
    from: env.EMAIL_FROM || 'Aidem Media <onboarding@resend.dev>',
    reply_to: env.EMAIL_REPLY_TO || business.email,
    to: [m.to],
    subject: m.subject,
    html: m.html,
    text: m.text,
    ...(m.attachments?.length ? { attachments: m.attachments } : {}),
  };
}

export function emailReady(env: Env) { return !!env.RESEND_API_KEY; }

export async function sendEmail(env: Env, m: Mail): Promise<boolean> {
  if (!env.RESEND_API_KEY) { console.log('Email not sent (Resend not set up):', m.subject, m.to); return false; }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(payload(env, m)),
  });
  if (!res.ok) { console.error('Resend error', res.status, await res.text()); return false; }
  return true;
}

// Up to 100 emails in one request (no attachments). Returns how many Resend accepted.
export async function sendBatch(env: Env, mails: Mail[]): Promise<boolean> {
  if (!env.RESEND_API_KEY || !mails.length) return false;
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(mails.map((m) => payload(env, m))),
  });
  if (!res.ok) { console.error('Resend batch error', res.status, await res.text()); return false; }
  return true;
}

const ink = '#15191F', paper = '#F7F5F0', line = '#DDD7CB', muted = '#4A5059', plum = '#8E2F89';

// Served by the orders site itself; a fixed address so it works whichever host sent the email.
const LOGO_URL = 'https://orders.aidemmedia.com.au/logo.png';

function shell(title: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;background:${paper};font-family:Helvetica,Arial,sans-serif;color:#1E2329">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${paper}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border:1px solid ${line}">
<tr><td style="background:${ink};padding:18px 24px;color:${paper};font-family:Georgia,serif;font-size:20px"><img src="${LOGO_URL}" alt="${business.tradingName}" width="152" height="40" style="display:block;border:0;width:152px;height:40px;color:${paper};font-family:Georgia,serif;font-size:20px"></td></tr>
<tr><td style="padding:28px 24px">
<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:24px;margin:0 0 16px">${esc(title)}</h1>
${inner}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${line};font-size:12px;color:${muted}">
${business.name} · ABN ${business.abn} · ${business.location}<br>${business.email} · ${business.phone}
</td></tr></table></td></tr></table></body></html>`;
}

function row(label: string, value: string, bold = false) {
  const w = bold ? 'font-weight:bold;border-top:1px solid ' + line + ';' : '';
  return `<tr><td style="padding:6px 0;color:${muted};${w}">${esc(label)}</td><td align="right" style="padding:6px 0;${w}">${esc(value)}</td></tr>`;
}

function button(href: string, label: string) {
  return `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:${plum};color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:4px">${esc(label)}</a></p>`;
}

export function concertName(c: Concert) { return `${c.school}, ${c.title}`; }

export function invoiceLines(o: Order, c: Concert) {
  const lines: [string, string][] = [
    ['Invoice', orderLabel(o)],
    ['Date', longDate(o.paid_at || o.created_at)],
    ['Concert', concertName(c)],
  ];
  if (o.nights_text) lines.push([o.qty > 1 ? 'Nights' : 'Night', o.nights_text]);
  if (o.student) lines.push(['Student', o.student]);
  if (o.class) lines.push(['Class', o.class]);
  lines.push(['Format', o.format === 'usb' ? 'USB' : 'Download']);
  lines.push([`${o.format === 'usb' ? 'USB' : 'Download'}${o.qty > 1 ? ` × ${o.qty}` : ''}`, money(o.subtotal)]);
  if (o.discount) lines.push([`Discount${o.discount_code ? ' (' + o.discount_code + ')' : ''}`, '−' + money(o.discount)]);
  lines.push(['Price excl. GST', money(o.total - gstOf(o.total))]);
  lines.push(['GST', money(gstOf(o.total))]);
  return lines;
}

type Link = { label: string; url: string };
const linkLabel = (l: Link) => (l.label ? `Watch and download: ${l.label}` : 'Watch and download');

function nextStep(o: Order, c: Concert, sendLinkNow: boolean) {
  if (o.format === 'usb') return `Your USB will be sent home with ${o.class ? 'class ' + o.class : 'your child'} after the concert.`;
  if (sendLinkNow) return 'Your download link is below.';
  return "We'll email your download link when the concert video is ready.";
}

export function receiptEmail(o: Order, c: Concert, opts: { sendLinkNow: boolean; links?: Link[]; receiptUrl: string; pdf?: { name: string; data: string } | null }): Mail {
  const lines = invoiceLines(o, c);
  const next = nextStep(o, c, opts.sendLinkNow);
  const links = opts.sendLinkNow && o.format === 'download' ? opts.links || [] : [];
  const link = links.length ? links[0].url : '';
  const html = shell('Tax invoice', `
<p style="margin:0 0 16px">Thanks for your order. ${esc(next)}</p>
${links.map((l) => button(l.url, linkLabel(l))).join('')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin-top:8px">
${lines.map(([k, v]) => row(k, v)).join('')}
${row('Total paid (incl. GST)', money(o.total), true)}
</table>
<p style="margin:20px 0 0;font-size:13px;color:${muted}">Keep this email as your tax invoice. <a href="${esc(opts.receiptUrl)}" style="color:${plum}">View it online</a>. Questions? Reply to this email.</p>`);
  const text = [
    `${business.name} · ABN ${business.abn}`, 'TAX INVOICE', '',
    ...lines.map(([k, v]) => `${k}: ${v}`), `Total paid (incl. GST): ${money(o.total)}`, '',
    next, ...links.map((l) => `${linkLabel(l)}: ${l.url}`), '', `View online: ${opts.receiptUrl}`,
  ].filter((l, i, a) => l || a[i - 1]).join('\n');
  return {
    to: o.email,
    subject: `Your ${business.tradingName} order ${orderLabel(o)}`,
    html, text,
    attachments: link && opts.pdf ? [{ filename: opts.pdf.name, content: opts.pdf.data }] : undefined,
  };
}

export function downloadEmail(o: Order, c: Concert, pdfUrl: string | null, links: Link[]): Mail {
  const nights = o.nights_text ? ' (' + o.nights_text + ')' : '';
  const p = (t: string) => `<p style="margin:0 0 12px">${t}</p>`;
  const html = shell('Your concert video is ready', `
${p('Hi,')}
${p(`Thank you for your order with Aidem Media. The video of ${esc(concertName(c) + nights)} is ready to watch and save.`)}
${links.map((l) => button(l.url, linkLabel(l))).join('')}
${pdfUrl ? p(`<a href="${esc(pdfUrl)}" style="color:${plum}">Download the concert PDF</a>`) : ''}
${p('The link stays active for 30 days, so please download your copy before then. On a phone, save the video to your Files app.')}
${p('If you have any trouble, reply to this email and we\'ll be happy to help.')}
${p(`<strong>Terms of use:</strong> This video is for your personal use only. Please don't share, copy or distribute it. A lot of care goes into making it, and your support helps us keep producing high-quality videos.`)}
${p('Thanks again for choosing Aidem Media. We hope you enjoy it.')}
<p style="margin:0;font-size:13px;color:${muted}">Order ${esc(orderLabel(o))}</p>`);
  const text = [
    'Hi,', '',
    `Thank you for your order with Aidem Media. The video of ${concertName(c)}${nights} is ready to watch and save.`, '',
    ...links.map((l) => `${linkLabel(l)}: ${l.url}`), pdfUrl ? `Concert PDF: ${pdfUrl}` : '', '',
    'The link stays active for 30 days, so please download your copy before then. On a phone, save the video to your Files app.', '',
    "If you have any trouble, reply to this email and we'll be happy to help.", '',
    "Terms of use: This video is for your personal use only. Please don't share, copy or distribute it. A lot of care goes into making it, and your support helps us keep producing high-quality videos.", '',
    'Thanks again for choosing Aidem Media. We hope you enjoy it.', '',
    `Order ${orderLabel(o)}`,
  ].join('\n');
  return { to: o.email, subject: `Your concert video is ready: ${c.school}`, html, text };
}
