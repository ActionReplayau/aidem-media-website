// /demo: a fictional viewing page for testing and for showing funeral directors.
// /demo?state=upcoming|live|connection|processing|replay|password&brand=cobrand|whitelabel|aidem
import { DEMO_HOME, DEMO_PASSWORD, DEMO_PHOTO, demoService } from '../lib/demo';
import { page, passwordPage, viewingPage } from '../lib/render';
import { BRANDINGS, STATES, type Branding, type State } from '../lib/db';

function pick(url: URL) {
  const q = url.searchParams.get('state') || 'live';
  const b = url.searchParams.get('brand') || 'cobrand';
  return { q, brand: (BRANDINGS.includes(b as Branding) ? b : 'cobrand') as Branding };
}

export const onRequestGet: PagesFunction = async ({ request }) => {
  const { q, brand } = pick(new URL(request.url));
  const home = brand === 'aidem' ? null : DEMO_HOME;
  if (q === 'password') return page(passwordPage('demo', { kind: brand, home }, '', true));
  const state = (STATES.includes(q as State) || q === 'connection' ? q : 'live') as State | 'connection';
  const svc = demoService(state === 'connection' ? 'live' : state, brand);
  return page(viewingPage(svc, home, { demo: { state }, photoUrl: DEMO_PHOTO }));
};

export const onRequestPost: PagesFunction = async ({ request }) => {
  const { brand } = pick(new URL(request.url));
  const form = await request.formData().catch(() => null);
  const typed = String(form?.get('password') || '').trim();
  if (typed.toLowerCase() !== DEMO_PASSWORD) {
    const home = brand === 'aidem' ? null : DEMO_HOME;
    return page(passwordPage('demo', { kind: brand, home }, 'That password isn’t right. Please check it and try again.', true), 401);
  }
  return new Response(null, { status: 303, headers: { location: `/demo?state=replay&brand=${brand}` } });
};

export const onRequestHead = onRequestGet;
