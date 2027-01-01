import type { Env } from './env';
import type { Service } from './db';
import { clientIp, recordTry, tooManyTries } from './db';
import { fail, hmacHex, safeEqual, sleep } from './util';

// ---------- Admin ----------

const ADMIN_COOKIE = 'aw_admin';
const ADMIN_DAYS = 14;

function readCookie(request: Request, name: string) {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get('cookie') || '');
  return m ? m[1] : '';
}

export async function makeAdminSession(env: Env) {
  const exp = String(Date.now() + ADMIN_DAYS * 86400_000);
  return `${exp}.${await hmacHex(env.ADMIN_PASSWORD, 'admin:' + exp)}`;
}

export function adminCookie(value: string, clear = false) {
  return `${ADMIN_COOKIE}=${clear ? '' : value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${clear ? 0 : ADMIN_DAYS * 86400}`;
}

export async function isAdmin(env: Env, request: Request) {
  if (!env.ADMIN_PASSWORD) return false;
  const [exp, sig] = readCookie(request, ADMIN_COOKIE).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmacHex(env.ADMIN_PASSWORD, 'admin:' + exp));
}

export async function checkAdminPassword(env: Env, request: Request, password: string) {
  if (!env.ADMIN_PASSWORD) fail(500, 'Set ADMIN_PASSWORD in Cloudflare Pages settings first.');
  const ip = clientIp(request);
  if (await tooManyTries(env, 'admin', ip)) fail(429, 'Too many tries. Please wait 15 minutes.');
  // Compare HMACs so the check takes the same time whatever is typed.
  const a = await hmacHex('pw', String(password || ''));
  const b = await hmacHex('pw', env.ADMIN_PASSWORD);
  if (!safeEqual(a, b)) {
    await recordTry(env, 'admin', ip);
    await sleep(800);
    fail(401, 'Wrong password.');
  }
}

// ---------- Viewers of password-protected pages ----------
// After the right password, the viewer gets a cookie for that one page.
// Changing or removing the page's password, or giving it a new link, makes old cookies stop working.

const VIEW_DAYS = 30;
const viewCookieName = (s: Service) => `aw_v${s.id}`;

async function viewSig(env: Env, s: Service, exp: string) {
  return hmacHex(env.ADMIN_PASSWORD, `view:${s.id}:${s.token}:${s.password_version}:${exp}`);
}

export async function viewCookie(env: Env, s: Service) {
  const exp = String(Date.now() + VIEW_DAYS * 86400_000);
  return `${viewCookieName(s)}=${exp}.${await viewSig(env, s, exp)}; Path=/v/${s.token}; HttpOnly; Secure; SameSite=Lax; Max-Age=${VIEW_DAYS * 86400}`;
}

export async function hasViewAccess(env: Env, request: Request, s: Service) {
  if (!s.password_hash) return true;
  if (!env.ADMIN_PASSWORD) return false;
  const [exp, sig] = readCookie(request, viewCookieName(s)).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await viewSig(env, s, exp));
}
