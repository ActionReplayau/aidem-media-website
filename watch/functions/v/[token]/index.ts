// The viewing page itself: /v/<unguessable link>
import type { Env } from '../../../lib/env';
import { brandingFor, byToken, clientIp, ensureSchema, getHome, isExpired, recordTry, tooManyTries } from '../../../lib/db';
import { hasViewAccess, isAdmin, viewCookie } from '../../../lib/auth';
import { closedPage, notFoundPage, page, passwordPage, pausedPage, viewingPage } from '../../../lib/render';
import { sleep, verifyPassword } from '../../../lib/util';

type Ctx = EventContext<Env, 'token', Record<string, unknown>>;

async function load(ctx: Ctx) {
  await ensureSchema(ctx.env);
  const s = await byToken(ctx.env, String(ctx.params.token || ''));
  const home = s ? await getHome(ctx.env, s.home_id) : null;
  return { s, home, brand: s ? { kind: brandingFor(s, home), home } : undefined };
}

export const onRequestGet = async (ctx: Ctx) => {
  const { s, home, brand } = await load(ctx);
  if (!s) { await sleep(300); return page(notFoundPage(), 404); }
  // You (signed in to admin) can always preview, even before or after the viewing period.
  const admin = await isAdmin(ctx.env, ctx.request);
  if (!admin) {
    if (isExpired(s)) return page(closedPage(brand), 410);
    if (s.paused) return page(pausedPage(brand), 403);
    if (!(await hasViewAccess(ctx.env, ctx.request, s))) return page(passwordPage(s.token, brand), 401);
    if (!ctx.request.headers.get('x-aw-refresh')) ctx.waitUntil(ctx.env.DB.prepare('UPDATE services SET views = views + 1 WHERE id = ?').bind(s.id).run());
  }
  return page(viewingPage(s, home));
};

export const onRequestPost = async (ctx: Ctx) => {
  const { s, brand } = await load(ctx);
  if (!s) return page(notFoundPage(), 404);
  if (isExpired(s)) return page(closedPage(brand), 410);
  if (s.paused) return page(pausedPage(brand), 403);
  if (!s.password_hash) return Response.redirect(new URL(`/v/${s.token}`, ctx.request.url).toString(), 303);

  const ip = clientIp(ctx.request);
  const key = 'view:' + s.id;
  if (await tooManyTries(ctx.env, key, ip)) {
    return page(passwordPage(s.token, brand, 'Too many tries. Please wait 15 minutes and try again, or call us.'), 429);
  }
  const form = await ctx.request.formData().catch(() => null);
  const typed = String(form?.get('password') || '').trim();
  if (!typed || !(await verifyPassword(typed, s.password_hash))) {
    await recordTry(ctx.env, key, ip);
    await sleep(600);
    return page(passwordPage(s.token, brand, 'That password isn’t right. Please check it and try again. Capital letters matter.'), 401);
  }
  return new Response(null, {
    status: 303,
    headers: { location: `/v/${s.token}`, 'set-cookie': await viewCookie(ctx.env, s), 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
};

export const onRequestHead = onRequestGet;
