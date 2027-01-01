// The open viewing page checks this every 30 seconds and reloads itself when the stage changes
// (for example from Upcoming to Live), so nobody needs to press reload.
import type { Env } from '../../../lib/env';
import { byToken, currentState, ensureSchema, isExpired } from '../../../lib/db';
import { hasViewAccess, isAdmin } from '../../../lib/auth';
import { json } from '../../../lib/util';

export const onRequestGet = async (ctx: EventContext<Env, 'token', Record<string, unknown>>) => {
  await ensureSchema(ctx.env);
  const s = await byToken(ctx.env, String(ctx.params.token || ''));
  if (!s) return json({ state: 'gone' }, 404);
  const admin = await isAdmin(ctx.env, ctx.request);
  if (!admin && (isExpired(s) || s.paused)) return json({ state: 'gone' });
  if (!admin && !(await hasViewAccess(ctx.env, ctx.request, s))) return json({ state: 'locked' }, 401);
  // A change to the page (new video link, new message) also reloads it.
  const state = currentState(s);
  return json({ state, notice: state === 'live' ? s.notice : '', v: s.updated_at });
};
