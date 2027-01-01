import type { Env } from './env';
import { business } from './business';
import { melbToMs, todayMelb } from './util';
import type { Video } from './video';

// Tables are created automatically the first time the app runs.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    born TEXT NOT NULL DEFAULT '',
    passed TEXT NOT NULL DEFAULT '',
    service_date TEXT NOT NULL,
    service_time TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    director TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    photo_type TEXT,
    photo_data TEXT,
    live_video TEXT,
    replay_video TEXT,
    allow_download INTEGER NOT NULL DEFAULT 0,
    download_url TEXT NOT NULL DEFAULT '',
    password_hash TEXT,
    password_version INTEGER NOT NULL DEFAULT 0,
    expires TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming',
    auto_live INTEGER NOT NULL DEFAULT 1,
    paused INTEGER NOT NULL DEFAULT 0,
    home_id INTEGER,
    branding TEXT NOT NULL DEFAULT '',
    notice TEXT NOT NULL DEFAULT '',
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS homes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    logo_type TEXT,
    logo_data TEXT,
    contact_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    branding TEXT NOT NULL DEFAULT 'cobrand',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS attempts (
    key TEXT NOT NULL,
    ip TEXT NOT NULL,
    at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS attempts_key ON attempts(key, ip, at)`,
];

let ready: Promise<void> | null = null;
export function ensureSchema(env: Env): Promise<void> {
  if (!env.DB) throw new Error('D1 database is not connected. Add a D1 binding called DB in Cloudflare Pages settings.');
  if (!ready) ready = env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))).then(() => undefined).catch((e) => { ready = null; throw e; });
  return ready;
}

export type State = 'upcoming' | 'live' | 'processing' | 'replay';
export const STATES: State[] = ['upcoming', 'live', 'processing', 'replay'];

export type Notice = '' | 'intermission' | 'connection';
export const NOTICES: Notice[] = ['', 'intermission', 'connection'];

// Co-branded: funeral home first, with a smaller "Streaming by Aidem Media".
// White-label: funeral home only. Aidem: Aidem Media only (family bookings).
export type Branding = 'cobrand' | 'whitelabel' | 'aidem';
export const BRANDINGS: Branding[] = ['cobrand', 'whitelabel', 'aidem'];

export interface Home {
  id: number;
  name: string;
  logo_type: string | null;
  logo_data: string | null;
  contact_name: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  branding: Branding;
  created_at: string;
  updated_at: string;
}

export async function getHome(env: Env, id: number | null | undefined) {
  if (!id) return null;
  return env.DB.prepare('SELECT * FROM homes WHERE id = ?').bind(id).first<Home>();
}

// The branding a page uses: its own choice, else its funeral home's preferred option.
// Without a funeral home it's always Aidem Media.
export function brandingFor(s: Pick<Service, 'branding'>, home: Home | null): Branding {
  if (!home) return 'aidem';
  const b = (s.branding || home.branding) as Branding;
  return BRANDINGS.includes(b) ? b : 'cobrand';
}

export interface Service {
  id: number;
  token: string;
  name: string;
  born: string;
  passed: string;
  service_date: string;
  service_time: string;
  venue: string;
  director: string;
  message: string;
  photo_type: string | null;
  photo_data: string | null;
  live_video: string | null;
  replay_video: string | null;
  allow_download: number;
  download_url: string;
  password_hash: string | null;
  password_version: number;
  expires: string;
  status: State;
  auto_live: number;
  paused: number;
  home_id: number | null;
  branding: string;     // '' = the funeral home's preferred option
  notice: Notice;       // a message shown over the live stream
  views: number;
  created_at: string;
  updated_at: string;
}

export const video = (s: string | null): Video | null => {
  if (!s) return null;
  try { return JSON.parse(s); } catch { return null; }
};

export function startMs(s: Pick<Service, 'service_date' | 'service_time'>): number {
  return melbToMs(s.service_date + (s.service_time ? 'T' + s.service_time : ''));
}

// What the page shows right now. "Upcoming" turns into "Live" by itself shortly before the start
// when "Go live automatically" is ticked and a live stream link has been added.
export function currentState(s: Service, now = Date.now()): State {
  if (s.status === 'upcoming' && s.auto_live && s.live_video && s.service_time
    && now >= startMs(s) - business.autoLiveMinutes * 60_000) return 'live';
  return STATES.includes(s.status) ? s.status : 'upcoming';
}

// The page stops working after the end of its expiry day (Melbourne time).
export const isExpired = (s: Pick<Service, 'expires'>, day = todayMelb()) => !!s.expires && day > s.expires;

export async function byToken(env: Env, token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  return env.DB.prepare('SELECT * FROM services WHERE token = ?').bind(token).first<Service>();
}

export async function byId(env: Env, id: number) {
  return env.DB.prepare('SELECT * FROM services WHERE id = ?').bind(id).first<Service>();
}

// ---------- Limiting password guesses ----------

const WINDOW = 15 * 60_000;
const MAX_TRIES = 10;

export async function tooManyTries(env: Env, key: string, ip: string) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND ip = ? AND at > ?').bind(key, ip, Date.now() - WINDOW).first<{ n: number }>();
  return (r?.n || 0) >= MAX_TRIES;
}

export async function recordTry(env: Env, key: string, ip: string) {
  await env.DB.batch([
    env.DB.prepare('INSERT INTO attempts (key, ip, at) VALUES (?, ?, ?)').bind(key, ip, Date.now()),
    env.DB.prepare('DELETE FROM attempts WHERE at < ?').bind(Date.now() - 86400_000),
  ]);
}

export const clientIp = (r: Request) => r.headers.get('cf-connecting-ip') || 'local';
