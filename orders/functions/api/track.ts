import type { Env } from '../../lib/env';
import { ensureSchema } from '../../lib/db';
import { json, readJson } from '../../lib/util';

// Counts how far parents get through the order steps, so drop-off can be seen in admin.
// Counts only: nothing about the visitor is stored. Each browser tab counts once per step.
const STEPS = new Set(['code', 'form', 'pay']);

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  try {
    await ensureSchema(env);
    const { step, concertId } = await readJson<{ step: string; concertId: number }>(request);
    const id = Number(concertId);
    if (STEPS.has(step) && Number.isInteger(id) && id > 0) {
      await env.DB.prepare(`INSERT INTO step_counts (concert_id, step, day, n)
          SELECT id, ?, date('now', '+11 hours'), 1 FROM concerts WHERE id = ?
          ON CONFLICT (concert_id, step, day) DO UPDATE SET n = n + 1`).bind(step, id).run();
    }
  } catch { /* counting must never get in a parent's way */ }
  return json({ ok: true });
};
