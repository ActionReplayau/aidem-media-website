import type { Env } from '../../../lib/env';
import { business } from '../../../lib/business';
import { BRANDINGS, byId, currentState, ensureSchema, getHome, isExpired, NOTICES, STATES, video, type Branding, type Notice, type Service, type State } from '../../../lib/db';
import { adminCookie, checkAdminPassword, isAdmin, makeAdminSession } from '../../../lib/auth';
import { addDays, clean, cleanText, fail, handle, hashPassword, isDay, isTime, json, randomToken, readJson } from '../../../lib/util';
import { parseVideo, providerName, SUPPORTED } from '../../../lib/video';

type Args = { env: Env; request: Request; parts: string[]; origin: string };
type Handler = (a: Args) => Promise<Response>;

export const onRequest: PagesFunction<Env> = (ctx) => handle(async () => {
  const { env, request } = ctx;
  await ensureSchema(env);
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/admin\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const route = `${request.method} ${parts[0] || ''}${parts.length > 2 ? ' ' + parts[2] : ''}`;

  if (route === 'POST login') {
    const { password } = await readJson<{ password: string }>(request);
    await checkAdminPassword(env, request, password);
    return json({ ok: true }, 200, { 'set-cookie': adminCookie(await makeAdminSession(env)) });
  }
  if (route === 'POST logout') return json({ ok: true }, 200, { 'set-cookie': adminCookie('', true) });
  if (!(await isAdmin(env, request))) fail(401, 'Please sign in.');
  // Changes must come from the admin page itself (JSON requests can't be sent by other websites' forms).
  if (request.method !== 'GET' && !(request.headers.get('content-type') || '').includes('application/json')) fail(415, 'Expected JSON');

  envRef = env;
  const handler = routes[route];
  if (!handler) fail(404, 'Not found');
  return handler({ env, request, parts, origin: url.origin });
});

const LIST_COLS = `id, token, name, service_date, service_time, venue, director, status, auto_live, paused, expires, views,
  live_video, replay_video, allow_download, password_hash IS NOT NULL AS has_password, updated_at, home_id, branding, notice,
  (SELECT name FROM homes h WHERE h.id = services.home_id) AS home_name`;

function summary(s: any, origin: string) {
  return {
    id: s.id,
    name: s.name,
    serviceDate: s.service_date,
    serviceTime: s.service_time,
    venue: s.venue,
    director: s.director,
    status: s.status,
    showing: currentState(s as Service),
    autoLive: !!s.auto_live,
    paused: !!s.paused,
    expires: s.expires,
    expired: isExpired(s),
    views: s.views,
    hasLive: !!s.live_video,
    hasReplay: !!s.replay_video,
    hasPassword: !!s.has_password || !!s.password_hash,
    link: `${origin}/v/${s.token}`,
    homeId: s.home_id || null,
    homeName: s.home_name || '',
    branding: s.branding || '',
    notice: s.notice || '',
  };
}

async function mustGet(env: Env, idText: string) {
  const s = await byId(env, Number(idText));
  if (!s) fail(404, 'That page no longer exists.');
  return s;
}

interface Input {
  name?: string; born?: string; passed?: string;
  serviceDate?: string; serviceTime?: string; venue?: string; director?: string; message?: string;
  photo?: string | null; // data URL, or null to remove, or undefined to keep
  liveVideo?: string; replayVideo?: string;
  allowDownload?: boolean; downloadUrl?: string;
  password?: string; removePassword?: boolean;
  expires?: string; autoLive?: boolean; paused?: boolean; status?: State;
  homeId?: number | null; branding?: string;
}

// Checks what was typed in the form and turns it into database values.
let envRef: Env | null = null;
async function fields(b: Input, existing: Service | null) {
  const name = clean(b.name, 120);
  if (!name) fail(400, 'Please enter the name of the person who has passed away.');
  const serviceDate = String(b.serviceDate || '');
  if (!isDay(serviceDate)) fail(400, 'Please enter the date of the service.');
  const serviceTime = String(b.serviceTime || '');
  if (serviceTime && !isTime(serviceTime)) fail(400, 'Please check the start time.');
  const born = clean(b.born, 40), passed = clean(b.passed, 40);

  let expires = String(b.expires || '');
  if (!expires) expires = addDays(serviceDate, business.defaultExpiryDays);
  if (!isDay(expires)) fail(400, 'Please check the expiry date.');
  if (expires < serviceDate) fail(400, 'The expiry date is before the service. Please pick a later date.');

  const vid = (input: unknown, label: string) => {
    const v = parseVideo(input);
    if (v === 'invalid') fail(400, `The ${label} link wasn't recognised. Paste a link or embed code from ${SUPPORTED}.`);
    return v ? JSON.stringify(v) : null;
  };
  const liveVideo = vid(b.liveVideo, 'live stream');
  const replayVideo = vid(b.replayVideo, 'recording');

  let downloadUrl = String(b.downloadUrl || '').trim();
  if (downloadUrl) {
    try { if (new URL(downloadUrl).protocol !== 'https:') throw 0; } catch { fail(400, 'The download link must start with https://'); }
  }

  let photo: { type: string | null; data: string | null } | undefined;
  if (b.photo === null) photo = { type: null, data: null };
  else if (typeof b.photo === 'string' && b.photo) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.photo);
    if (!m) fail(400, 'Please choose a JPG or PNG photo.');
    if (m[2].length > 900_000) fail(400, 'That photo is too large. Please choose a smaller one.');
    photo = { type: m[1], data: m[2] };
  }

  let passwordHash: string | null | undefined; // undefined = keep
  const pw = String(b.password || '').trim();
  if (pw) {
    if (pw.length < 4) fail(400, 'Please use a password of at least 4 characters.');
    passwordHash = await hashPassword(pw);
  } else if (b.removePassword) passwordHash = null;

  const status = STATES.includes(b.status as State) ? b.status as State : existing?.status || 'upcoming';
  const homeId = b.homeId ? Number(b.homeId) : null;
  if (homeId && !(await getHome(envRef!, homeId))) fail(400, 'That funeral home no longer exists. Please pick another.');
  const branding = BRANDINGS.includes(b.branding as Branding) ? b.branding as Branding : '';

  return {
    name, born, passed, service_date: serviceDate, service_time: serviceTime,
    venue: clean(b.venue, 160), director: clean(b.director, 120), message: cleanText(b.message, 2000),
    live_video: liveVideo, replay_video: replayVideo,
    allow_download: b.allowDownload ? 1 : 0, download_url: downloadUrl,
    expires, auto_live: b.autoLive === false ? 0 : 1, paused: b.paused ? 1 : 0, status,
    home_id: homeId, branding,
    photo, passwordHash,
  };
}

const routes: Record<string, Handler> = {
  'GET me': async () => json({ ok: true, defaultExpiryDays: business.defaultExpiryDays, supported: SUPPORTED }),

};

routes['GET services'] = async ({ env, origin, parts }) => {
  if (parts[1]) {
    const s = await mustGet(env, parts[1]);
    const live = video(s.live_video), replay = video(s.replay_video);
    return json({
      service: {
        ...summary(s, origin),
        born: s.born, passed: s.passed, message: s.message,
        photo: s.photo_data ? `data:${s.photo_type};base64,${s.photo_data}` : null,
        liveVideo: live ? live.embed || live.file : '', liveProvider: providerName(live),
        replayVideo: replay ? replay.embed || replay.file : '', replayProvider: providerName(replay),
        allowDownload: !!s.allow_download, downloadUrl: s.download_url,
      },
    });
  }
  const r = await env.DB.prepare(`SELECT ${LIST_COLS} FROM services ORDER BY service_date DESC, service_time DESC, id DESC`).all();
  return json({ services: r.results.map((s) => summary(s, origin)) });
};

routes['POST services'] = async ({ env, request, origin }) => {
  const f = await fields(await readJson<Input>(request), null);
  const token = randomToken();
  const r = await env.DB.prepare(`INSERT INTO services
      (token, name, born, passed, service_date, service_time, venue, director, message, photo_type, photo_data,
       live_video, replay_video, allow_download, download_url, password_hash, expires, status, auto_live, paused, home_id, branding)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(token, f.name, f.born, f.passed, f.service_date, f.service_time, f.venue, f.director, f.message,
      f.photo?.type ?? null, f.photo?.data ?? null, f.live_video, f.replay_video, f.allow_download, f.download_url,
      f.passwordHash ?? null, f.expires, f.status, f.auto_live, f.paused, f.home_id, f.branding)
    .first<{ id: number }>();
  return json({ ok: true, id: r!.id, link: `${origin}/v/${token}` });
};

routes['PUT services'] = async ({ env, request, parts }) => {
  const s = await mustGet(env, parts[1]);
  const f = await fields(await readJson<Input>(request), s);
  const stmts = [env.DB.prepare(`UPDATE services SET name = ?, born = ?, passed = ?, service_date = ?, service_time = ?, venue = ?,
      director = ?, message = ?, live_video = ?, replay_video = ?, allow_download = ?, download_url = ?, expires = ?,
      status = ?, auto_live = ?, paused = ?, home_id = ?, branding = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(f.name, f.born, f.passed, f.service_date, f.service_time, f.venue, f.director, f.message, f.live_video,
      f.replay_video, f.allow_download, f.download_url, f.expires, f.status, f.auto_live, f.paused, f.home_id, f.branding, s.id)];
  if (f.photo) stmts.push(env.DB.prepare('UPDATE services SET photo_type = ?, photo_data = ? WHERE id = ?').bind(f.photo.type, f.photo.data, s.id));
  if (f.passwordHash !== undefined) {
    // A new or removed password signs out everyone who entered the old one.
    stmts.push(env.DB.prepare('UPDATE services SET password_hash = ?, password_version = password_version + 1 WHERE id = ?').bind(f.passwordHash, s.id));
  }
  await env.DB.batch(stmts);
  return json({ ok: true });
};

// The quick stage buttons: Upcoming, Live, Processing, Replay.
routes['POST services state'] = async ({ env, request, parts }) => {
  const s = await mustGet(env, parts[1]);
  const { state } = await readJson<{ state: State }>(request);
  if (!STATES.includes(state)) fail(400, 'Unknown stage.');
  // Choosing Upcoming again turns automatic go-live back on; choosing anything else is final until you change it.
  await env.DB.prepare("UPDATE services SET status = ?, notice = CASE WHEN ? = 'live' THEN notice ELSE '' END, updated_at = datetime('now') WHERE id = ?").bind(state, state, s.id).run();
  return json({ ok: true });
};

// A message over the live stream: '' (none), 'intermission' or 'connection'.
// Open pages show or hide it within 30 seconds without stopping the video.
routes['POST services notice'] = async ({ env, request, parts }) => {
  const s = await mustGet(env, parts[1]);
  const { notice } = await readJson<{ notice: Notice }>(request);
  if (!NOTICES.includes(notice)) fail(400, 'Unknown message.');
  await env.DB.prepare('UPDATE services SET notice = ? WHERE id = ?').bind(notice, s.id).run();
  return json({ ok: true });
};

// Gives the page a new link. The old link stops working straight away.
routes['POST services new-link'] = async ({ env, parts, origin }) => {
  const s = await mustGet(env, parts[1]);
  const token = randomToken();
  await env.DB.prepare("UPDATE services SET token = ?, updated_at = datetime('now') WHERE id = ?").bind(token, s.id).run();
  return json({ ok: true, link: `${origin}/v/${token}` });
};

routes['DELETE services'] = async ({ env, parts }) => {
  const s = await mustGet(env, parts[1]);
  await env.DB.prepare('DELETE FROM services WHERE id = ?').bind(s.id).run();
  return json({ ok: true });
};

// Lets the form say "Recognised: Vimeo" as soon as a link is pasted.
routes['POST check-video'] = async ({ request }) => {
  const { url } = await readJson<{ url: string }>(request);
  const v = parseVideo(url);
  if (v === 'invalid') return json({ ok: false, error: `Not recognised. Use a link or embed code from ${SUPPORTED}.` });
  return json({ ok: true, provider: providerName(v) });
};

// ---------- Funeral homes ----------

interface HomeInput { name?: string; logo?: string | null; contactName?: string; phone?: string; email?: string; address?: string; website?: string; branding?: string }

function homeOut(h: any, full = false) {
  return {
    id: h.id, name: h.name, contactName: h.contact_name, phone: h.phone, email: h.email, address: h.address,
    website: h.website, branding: h.branding, services: h.services ?? undefined,
    logo: h.logo_data && full ? `data:${h.logo_type};base64,${h.logo_data}` : h.logo_data ? true : null,
  };
}

function homeFields(b: HomeInput) {
  const name = clean(b.name, 120);
  if (!name) fail(400, 'Please enter the funeral home name.');
  let website = clean(b.website, 200);
  if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
  if (website) { try { if (!/^https?:$/.test(new URL(website).protocol)) throw 0; } catch { fail(400, 'Please check the website address.'); } }
  const email = clean(b.email, 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail(400, 'Please check the email address.');
  let logo: { type: string | null; data: string | null } | undefined;
  if (b.logo === null) logo = { type: null, data: null };
  else if (typeof b.logo === 'string' && b.logo) {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.logo);
    if (!m) fail(400, 'Please choose a PNG or JPG logo.');
    if (m[2].length > 900_000) fail(400, 'That logo file is too large. Please choose a smaller one.');
    logo = { type: m[1], data: m[2] };
  }
  const branding = BRANDINGS.includes(b.branding as Branding) ? b.branding as Branding : 'cobrand';
  return { name, website, email, logo, branding, contact_name: clean(b.contactName, 120), phone: clean(b.phone, 40), address: clean(b.address, 200) };
}

routes['GET homes'] = async ({ env, parts }) => {
  if (parts[1]) {
    const h = await getHome(env, Number(parts[1]));
    if (!h) fail(404, 'That funeral home no longer exists.');
    return json({ home: homeOut(h, true) });
  }
  const r = await env.DB.prepare(`SELECT h.*, (SELECT COUNT(*) FROM services s WHERE s.home_id = h.id) AS services FROM homes h ORDER BY name COLLATE NOCASE`).all();
  return json({ homes: r.results.map((h) => homeOut(h)) });
};

routes['POST homes'] = async ({ env, request }) => {
  const f = homeFields(await readJson<HomeInput>(request));
  const r = await env.DB.prepare(`INSERT INTO homes (name, logo_type, logo_data, contact_name, phone, email, address, website, branding)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(f.name, f.logo?.type ?? null, f.logo?.data ?? null, f.contact_name, f.phone, f.email, f.address, f.website, f.branding).first<{ id: number }>();
  return json({ ok: true, id: r!.id });
};

routes['PUT homes'] = async ({ env, request, parts }) => {
  const h = await getHome(env, Number(parts[1]));
  if (!h) fail(404, 'That funeral home no longer exists.');
  const f = homeFields(await readJson<HomeInput>(request));
  const stmts = [env.DB.prepare(`UPDATE homes SET name = ?, contact_name = ?, phone = ?, email = ?, address = ?, website = ?, branding = ?,
      updated_at = datetime('now') WHERE id = ?`).bind(f.name, f.contact_name, f.phone, f.email, f.address, f.website, f.branding, h.id)];
  if (f.logo) stmts.push(env.DB.prepare('UPDATE homes SET logo_type = ?, logo_data = ? WHERE id = ?').bind(f.logo.type, f.logo.data, h.id));
  // Open viewing pages for this funeral home pick up the new details.
  stmts.push(env.DB.prepare("UPDATE services SET updated_at = datetime('now') WHERE home_id = ?").bind(h.id));
  await env.DB.batch(stmts);
  return json({ ok: true });
};

routes['DELETE homes'] = async ({ env, parts }) => {
  const h = await getHome(env, Number(parts[1]));
  if (!h) fail(404, 'That funeral home no longer exists.');
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM services WHERE home_id = ?').bind(h.id).first<{ n: number }>();
  if (used?.n) fail(400, `This funeral home is used by ${used.n} viewing page${used.n === 1 ? '' : 's'}. Change or delete those first.`);
  await env.DB.prepare('DELETE FROM homes WHERE id = ?').bind(h.id).run();
  return json({ ok: true });
};
