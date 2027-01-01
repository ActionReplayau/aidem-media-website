// HTML for the viewing pages. Everything is built on the server, so nothing about a
// password-protected or closed page (name, photo, video) reaches the browser without access.
import { business } from './business';
import { brandingFor, currentState, startMs, video, type Branding, type Home, type Notice, type Service, type State } from './db';
import { clockTime, esc, isDay, longDate } from './util';
import { ALL_FRAME_HOSTS, type Video } from './video';

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "script-src 'self'",
  `frame-src ${ALL_FRAME_HOSTS.join(' ') || "'none'"}`,
  "media-src 'self' https:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export const PAGE_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'private, no-store',
  'x-robots-tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex',
  // Sends only "watch.aidemmedia.com.au" to video providers (some need it to allow embedding), never the private link.
  'referrer-policy': 'strict-origin',
  'x-content-type-options': 'nosniff',
  'content-security-policy': CSP,
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), fullscreen=*, autoplay=*, picture-in-picture=*',
};

export const page = (body: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { ...PAGE_HEADERS, ...extra } });

export const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap';

// The Aidem Media wordmark, drawn as text so it stays sharp at any size.
export function wordmark(tag = true) {
  return `<span class="wordmark" role="img" aria-label="Aidem Media${tag ? ', Funeral Recording Services' : ''}"><span class="wm" aria-hidden="true"><span class="wm-a">AiDEM</span><span class="wm-b"><span class="wm-flip">E</span>DiA</span></span>${tag ? '<span class="wm-tag" aria-hidden="true">Funeral Recording Services</span>' : ''}</span>`;
}

export interface Brand { kind: Branding; home: Home | null }

function homeMark(home: Home) {
  const logo = home.logo_data ? `<img class="fd-logo" src="data:${esc(home.logo_type)};base64,${home.logo_data}" alt="">` : '';
  return `<span class="fd">${logo}<span class="fd-text"><span class="fd-label">Service arranged by</span><span class="fd-name">${esc(home.name)}</span></span></span>`;
}

function brandHeader(b: Brand) {
  let inner: string;
  if (b.kind === 'aidem' || !b.home) inner = `<div class="brand-row brand-solo">${wordmark()}</div>`;
  else if (b.kind === 'whitelabel') inner = `<div class="brand-row brand-solo">${homeMark(b.home)}</div>`;
  else inner = `<div class="brand-row">${homeMark(b.home)}<span class="credit"><span class="credit-label">Streaming by</span>${wordmark()}</span></div>`;
  return `<header class="brand"><div class="wrap">${inner}</div></header>`;
}

function footer(b: Brand) {
  const home = b.home;
  const homeLink = home ? (home.website ? `<a href="${esc(home.website)}" rel="noopener">${esc(home.name)}</a>` : esc(home.name)) : '';
  const who = b.kind === 'aidem' || !home
    ? `Provided by <a href="${business.website}" rel="noopener">${business.name}</a>.`
    : b.kind === 'whitelabel'
      ? `Arranged by ${homeLink}.`
      : `Arranged by ${homeLink}. Streaming by <a href="${business.website}" rel="noopener">${business.name}</a>.`;
  return `<footer class="foot"><div class="wrap"><p>A private page for family and friends. ${who}</p></div></footer>`;
}

function shell(title: string, main: string, b: Brand, opts: { bodyAttrs?: string; top?: string } = {}) {
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
<meta name="referrer" content="strict-origin">
<meta name="format-detection" content="telephone=no">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_CSS}">
<link rel="stylesheet" href="/watch.css">
</head>
<body${opts.bodyAttrs || ''}>
<a class="skip" href="#main">Skip to main content</a>
${opts.top || ''}
${brandHeader(b)}
<main id="main" tabindex="-1">
${main}
</main>
${footer(b)}
<script src="/watch.js" defer></script>
</body>
</html>`;
}

function helpSection(b: Brand) {
  const who = b.kind === 'whitelabel' ? 'our technical support team' : `${business.name}, who are streaming this service`;
  return `<section class="help" aria-labelledby="help-h">
  <div class="wrap narrow">
    <h2 id="help-h">Need help watching?</h2>
    <ol class="tips">
      <li>Press the <strong>play</strong> button in the middle of the video.</li>
      <li>If you can't hear anything, turn up the volume on your device and check it isn't on silent.</li>
      <li>If the video stops or won't start, reload this page. On a phone, pull the page down; on a computer, press F5.</li>
      <li>To make the video bigger, press <strong>Full screen</strong>, or turn your phone sideways.</li>
    </ol>
    <div class="contact">
      <p>Still having trouble? Call or email ${who}. We're happy to help.</p>
      <p class="contact-links">
        <a class="btn btn-quiet" href="tel:${business.phoneHref}">${icon('phone')}Call ${business.phone}</a>
        <a class="btn btn-quiet" href="mailto:${business.email}?subject=${encodeURIComponent('Help with a viewing page')}">${icon('mail')}Email us</a>
      </p>
      <p class="contact-email">${business.email}</p>
    </div>
  </div>
</section>`;
}

function icon(name: 'phone' | 'mail' | 'full' | 'restart' | 'download' | 'lock') {
  const paths: Record<string, string> = {
    phone: '<path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/>',
    mail: '<path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2.6V17h16V7.6l-8 5.2zM5.2 7 12 11.4 18.8 7z"/>',
    full: '<path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/>',
    restart: '<path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/>',
    download: '<path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3zM4 18h16v2H4z"/>',
    lock: '<path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">${paths[name]}</svg>`;
}

function player(v: Video, title: string) {
  if (v.file) {
    return `<div class="player" data-player>
  <video controls playsinline preload="metadata" src="${esc(v.file)}" title="${esc(title)}">
    Your browser can't play this video. Please call us on ${business.phone}.
  </video>
</div>`;
  }
  return `<div class="player" data-player>
  <iframe src="${esc(v.embed)}" title="${esc(title)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin"></iframe>
</div>`;
}

// The same look as the broadcast graphics: ivory card, small purple label, serif heading.
function screen(label: string, heading: string, lines: string[]) {
  return `<div class="screen">
  <div class="screen-inner">
    <p class="screen-label">${label}</p>
    <span class="rule" aria-hidden="true"></span>
    <h2>${heading}</h2>
    ${lines.map((l) => `<p>${l}</p>`).join('\n    ')}
  </div>
</div>`;
}

// Shown above the live stream when you switch it on in admin. The connection message also
// appears by itself if the viewer's own internet drops, or our player loses the video.
const NOTICE_TEXT: Record<Exclude<Notice, ''>, [string, string, string]> = {
  intermission: ['Service update', 'The service will resume shortly', 'Please remain on this page. We are preparing to continue at the next location.'],
  connection: ['Connection update', 'A temporary connection issue', 'We are working to restore the live stream. Please keep this page open.'],
};

function noticeCard(n: Exclude<Notice, ''>, attrs = '') {
  const [label, heading, line] = NOTICE_TEXT[n];
  return `<div class="notice-card" role="status"${attrs}>
      <p class="screen-label">${label}</p>
      <p class="notice-h">${heading}</p>
      <p>${line}</p>
    </div>`;
}

export interface RenderOpts {
  demo?: { state: State | 'connection' };
  photoUrl?: string; // used by the demo, which has a static photo
}

const STATE_LABEL: Record<State, string> = {
  upcoming: 'Upcoming',
  live: 'Live now',
  processing: 'Recording being prepared',
  replay: 'Recording available',
};

export function lifeDates(s: Pick<Service, 'born' | 'passed'>) {
  return [s.born, s.passed].filter(Boolean).map((d) => esc(isDay(d) ? longDate(d, false) : d)).join(' – ');
}

export function viewingPage(s: Service, home: Home | null, opts: RenderOpts = {}) {
  const b: Brand = { kind: brandingFor(s, home), home };
  const demoState = opts.demo?.state;
  const state: State = demoState === 'connection' ? 'live' : demoState || currentState(s);
  const notice: Notice = demoState === 'connection' ? 'connection' : state === 'live' ? s.notice : '';
  const when = [longDate(s.service_date), s.service_time ? clockTime(s.service_time) : ''].filter(Boolean).join(' at ');
  const time = clockTime(s.service_time);
  const live = video(s.live_video);
  const replay = video(s.replay_video);
  const dates = lifeDates(s);
  const photo = opts.photoUrl || (s.photo_data ? `data:${s.photo_type};base64,${s.photo_data}` : '');
  const startAttr = s.service_time ? ` data-start="${startMs(s)}"` : '';

  let stage = '';
  let actions = '';
  if (state === 'upcoming') {
    stage = screen('In loving memory', 'The service will commence shortly', [
      `It begins at <strong>${time || 'the time shown below'}</strong> on ${esc(longDate(s.service_date))}${time ? ' (Melbourne time)' : ''}.`,
      `<span data-localtime></span>`,
      live ? 'Please keep this page open. It updates by itself when the service begins.' : 'Please come back after the service. The same link will work.',
    ]);
  } else if (state === 'live') {
    stage = live ? player(live, `Live stream of the funeral service for ${s.name}`) : screen('In loving memory', 'The service will commence shortly', ['Please keep this page open. It updates by itself.']);
    actions = live ? fullBtn() : '';
  } else if (state === 'processing') {
    stage = screen('In loving memory', 'Thank you for joining us', [
      'The service has ended and the recording is being prepared.',
      'It will be ready to watch on this page within 24 hours. The same link will work.',
    ]);
  } else {
    stage = replay ? player(replay, `Recording of the funeral service for ${s.name}`) : screen('In loving memory', 'The recording is nearly ready', ['Please come back a little later. The same link will work.']);
    const dl = s.allow_download ? s.download_url || replay?.file || '' : '';
    actions = replay
      ? `${fullBtn()}
      <button type="button" class="btn btn-quiet" data-restart>${icon('restart')}Start again</button>
      ${dl ? `<a class="btn btn-quiet" href="${esc(dl)}" download rel="noopener">${icon('download')}Download to keep</a>` : ''}`
      : '';
    if (dl) actions += `\n      <p class="action-note">The download is a large file. It is best done on Wi-Fi and can take a while.</p>`;
  }

  const fd = home && b.kind !== 'aidem'
    ? [home.website ? `<a href="${esc(home.website)}" rel="noopener">${esc(home.name)}</a>` : esc(home.name), home.phone ? `<a href="tel:${esc(home.phone.replace(/[^\d+]/g, ''))}">${esc(home.phone)}</a>` : ''].filter(Boolean).join('<br>')
    : '';
  const details = [
    ['Service', esc(when)],
    s.venue ? ['Location', esc(s.venue)] : null,
    fd ? ['Funeral director', fd] : s.director ? ['Funeral director', esc(s.director)] : null,
  ].filter(Boolean) as [string, string][];

  const notices = state === 'live'
    ? [notice ? noticeCard(notice as Exclude<Notice, ''>) : '', notice !== 'connection' ? noticeCard('connection', ' data-offline hidden') : ''].join('\n    ')
    : '';

  const main = `
<section class="memorial">
  <div class="wrap narrow">
    ${photo ? `<figure class="portrait"><img src="${esc(photo)}" alt="Photograph of ${esc(s.name)}"></figure>` : ''}
    <h1><span class="ilm">In Loving Memory</span><span class="rule" aria-hidden="true"></span><span class="name">${esc(s.name)}</span></h1>
    ${dates ? `<p class="life">${dates}</p>` : ''}
  </div>
</section>

<section class="stage" aria-label="Video">
  <div class="wrap">
    <div class="status-row">
      <p class="status status-${state}" role="status" aria-live="polite"><span class="dot" aria-hidden="true"></span>${STATE_LABEL[state]}</p>
    </div>
    ${notices}
    ${stage}
    ${actions ? `<div class="actions">\n      ${actions}\n    </div>` : ''}
  </div>
</section>

<section class="details" aria-label="Service details">
  <div class="wrap narrow">
    <dl>
      ${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n      ')}
    </dl>
  </div>
</section>

${s.message ? `<section class="message" aria-labelledby="msg-h">
  <div class="wrap narrow">
    <h2 id="msg-h">A message from the family</h2>
    <div class="message-text">${esc(s.message).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>
  </div>
</section>` : ''}

${helpSection(b)}
`;

  const top = opts.demo ? demoBar(opts.demo.state, b.kind) : '';
  const poll = opts.demo ? '' : ` data-poll="/v/${esc(s.token)}/status" data-state="${state}" data-notice="${notice}"`;
  return shell(`In loving memory of ${s.name}`, main, b, { bodyAttrs: `${poll}${startAttr}`, top });
}

function fullBtn() {
  return `<button type="button" class="btn" data-full hidden>${icon('full')}Full screen</button>`;
}

const AIDEM: Brand = { kind: 'aidem', home: null };

export function passwordPage(token: string, b: Brand = AIDEM, error = '', demo = false) {
  const main = `
<section class="memorial gate">
  <div class="wrap narrow">
    <p class="gate-icon">${icon('lock')}</p>
    <h1><span class="ilm">In Loving Memory</span><span class="rule" aria-hidden="true"></span><span class="name gate-name">This page is private</span></h1>
    <p class="lead">Please enter the password. The family or funeral director will have given it to you with the link.</p>
    <form class="gate-form" method="post" action="${demo ? `/demo?state=password&amp;brand=${b.kind}` : `/v/${esc(token)}`}">
      <label for="pw">Password</label>
      <input id="pw" name="password" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" required${error ? ' aria-invalid="true" aria-describedby="pw-err"' : ''} autofocus>
      ${error ? `<p class="error" id="pw-err" role="alert">${esc(error)}</p>` : ''}
      <button class="btn" type="submit">Continue</button>
      ${demo ? '<p class="hint">For this demonstration the password is <strong>demo</strong>.</p>' : ''}
    </form>
  </div>
</section>
${helpSection(b)}`;
  return shell('Private page', main, b, { top: demo ? demoBar('password', b.kind) : '' });
}

export function messagePage(heading: string, text: string, b: Brand = AIDEM) {
  const main = `
<section class="memorial gate">
  <div class="wrap narrow">
    <h1><span class="ilm">In Loving Memory</span><span class="rule" aria-hidden="true"></span><span class="name gate-name">${esc(heading)}</span></h1>
    <p class="lead">${text}</p>
  </div>
</section>
${helpSection(b)}`;
  return shell(heading, main, b);
}

export const notFoundPage = () => messagePage('We couldn’t find this page',
  'Please check the link and try again. If you copied it from an email or message, make sure you copied all of it. If it still doesn’t work, call us and we’ll help.');

export const closedPage = (b?: Brand) => messagePage('This page is no longer available',
  'The viewing period for this service has ended. If you need access again, please contact us.', b);

export const pausedPage = (b?: Brand) => messagePage('This page isn’t available right now',
  'Please try again later, or contact us if you think this is a mistake.', b);

function demoBar(state: string, brand: Branding = 'cobrand') {
  const stages: [string, string][] = [['upcoming', 'Upcoming'], ['live', 'Live'], ['connection', 'Connection issue'], ['processing', 'Processing'], ['replay', 'Replay'], ['password', 'Password screen']];
  const brands: [Branding, string][] = [['cobrand', 'Co-branded'], ['whitelabel', 'White-label'], ['aidem', 'Aidem Media']];
  const link = (st: string, br: string, label: string, on: boolean) => `<a href="/demo?state=${st}&amp;brand=${br}"${on ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<div class="demo-bar">
  <div class="wrap">
    <p><strong>Demonstration page.</strong> The person, funeral home, photograph, message and video are fictional.</p>
    <nav aria-label="Preview each stage of the page">
      <span class="demo-label">Stage:</span>
      ${stages.map(([k, l]) => link(k, brand, l, k === state)).join('\n      ')}
    </nav>
    <nav aria-label="Preview each branding option">
      <span class="demo-label">Branding:</span>
      ${brands.map(([k, l]) => link(state, k, l, k === brand)).join('\n      ')}
    </nav>
  </div>
</div>`;
}
