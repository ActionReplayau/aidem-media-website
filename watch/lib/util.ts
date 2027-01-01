import { business } from './business';

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', ...headers },
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function fail(status: number, message: string): never {
  throw new HttpError(status, message);
}

export async function readJson<T = any>(request: Request): Promise<T> {
  if (!(request.headers.get('content-type') || '').includes('application/json')) fail(415, 'Expected JSON');
  try { return await request.json() as T; } catch { fail(400, 'Invalid JSON'); }
}

export function handle(fn: () => Promise<Response>): Promise<Response> {
  return fn().catch((e) => {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  });
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function clean(s: unknown, max = 200): string {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Keeps line breaks (for the family message).
export function cleanText(s: unknown, max = 2000): string {
  return String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

// 128 random bits as URL-safe text: the unguessable part of each viewing link.
export function randomToken(bytes = 16): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacHex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(message)));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Viewer passwords are stored as salted PBKDF2 hashes, never as the password itself.
const ITER = 100_000; // the most Cloudflare Workers allows
export async function hashPassword(password: string): Promise<string> {
  const salt = randomToken(16);
  return `pbkdf2$${ITER}$${salt}$${await pbkdf2(password, salt, ITER)}`;
}
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, iter, salt, hash] = String(stored || '').split('$');
  if (kind !== 'pbkdf2' || !hash) return false;
  return safeEqual(await pbkdf2(password, salt, Number(iter)), hash);
}
async function pbkdf2(password: string, salt: string, iter: number) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, k, 256));
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Dates and times (everything is entered and shown in Melbourne time) ----------

const tz = business.timeZone;

// "2027-01-14T11:00" in Melbourne -> milliseconds since 1970 (handles daylight saving).
export function melbToMs(local: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(local || '');
  if (!m) return NaN;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  let t = guess;
  for (let i = 0; i < 2; i++) t = guess - offsetMs(t);
  return t;
}
function offsetMs(t: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
}

export function todayMelb(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isDay = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isTime = (s: unknown) => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);

// "Thursday 14 January 2027"
export function longDate(day: string, weekday = true): string {
  if (!isDay(day)) return '';
  return new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', weekday: weekday ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(day + 'T12:00:00Z')).replace(',', '');
}

// "11:00 am"
export function clockTime(hhmm: string): string {
  if (!isTime(hhmm)) return '';
  const h = +hhmm.slice(0, 2);
  return `${h % 12 || 12}:${hhmm.slice(3)} ${h < 12 ? 'am' : 'pm'}`;
}
