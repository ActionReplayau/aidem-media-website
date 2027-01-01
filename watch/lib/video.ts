// Video providers.
//
// Each viewing page stores two video links: one for the live stream and one for the recording.
// You paste whatever the provider gives you (a link or its embed code) and it is recognised here.
// Nothing else in the app knows which provider is in use, so switching provider later,
// or adding a new one, only means adding an entry to PROVIDERS below.

export interface Video {
  provider: string;   // key in PROVIDERS
  embed?: string;     // iframe address, for providers with their own player
  file?: string;      // direct video file (MP4), played in our own player
}

interface Provider {
  name: string;
  // Hosts the page is allowed to embed (used in the Content-Security-Policy).
  frameHosts: string[];
  // Returns the video if this provider recognises the link, otherwise null.
  parse(u: URL): Video | null;
}

const idPart = /^[A-Za-z0-9_-]{4,64}$/;

export const PROVIDERS: Record<string, Provider> = {
  vimeo: {
    name: 'Vimeo',
    frameHosts: ['https://player.vimeo.com', 'https://vimeo.com'],
    parse(u) {
      if (!/(^|\.)vimeo\.com$/.test(u.hostname)) return null;
      const p = u.pathname.split('/').filter(Boolean);
      // Live events: vimeo.com/event/123 or vimeo.com/event/123/embed[/hash]
      if (p[0] === 'event' && /^\d+$/.test(p[1] || '')) {
        const hash = p[2] === 'embed' ? p[3] : p[2] !== 'embed' ? p[2] : undefined;
        return { provider: 'vimeo', embed: `https://vimeo.com/event/${p[1]}/embed${hash && idPart.test(hash) ? '/' + hash : ''}` };
      }
      // Videos: vimeo.com/123[/hash] or player.vimeo.com/video/123?h=hash
      const i = p[0] === 'video' ? 1 : 0;
      if (!/^\d+$/.test(p[i] || '')) return null;
      const hash = u.searchParams.get('h') || p[i + 1];
      const q = new URLSearchParams({ dnt: '1', title: '0', byline: '0', portrait: '0' });
      if (hash && idPart.test(hash)) q.set('h', hash);
      return { provider: 'vimeo', embed: `https://player.vimeo.com/video/${p[i]}?${q}` };
    },
  },

  cloudflare: {
    name: 'Cloudflare Stream',
    frameHosts: ['https://*.cloudflarestream.com', 'https://iframe.videodelivery.net'],
    parse(u) {
      const uid = u.pathname.split('/').filter(Boolean)[0] || '';
      if (!/^[a-f0-9]{32}$/i.test(uid)) return null;
      if (/^customer-[a-z0-9]+\.cloudflarestream\.com$/.test(u.hostname)) return { provider: 'cloudflare', embed: `https://${u.hostname}/${uid}/iframe` };
      if (u.hostname === 'iframe.videodelivery.net' || u.hostname === 'watch.videodelivery.net') return { provider: 'cloudflare', embed: `https://iframe.videodelivery.net/${uid}` };
      return null;
    },
  },

  eventlive: {
    name: 'EventLive',
    frameHosts: ['https://evt.live', 'https://*.evt.live', 'https://*.eventlive.pro'],
    parse(u) {
      if (u.hostname !== 'evt.live' && !/\.(evt\.live|eventlive\.pro)$/.test(u.hostname)) return null;
      if (u.pathname.length < 2) return null;
      return { provider: 'eventlive', embed: u.href };
    },
  },

  youtube: {
    name: 'YouTube',
    frameHosts: ['https://www.youtube-nocookie.com'],
    parse(u) {
      let id = '';
      if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
      else if (/(^|\.)(youtube\.com|youtube-nocookie\.com)$/.test(u.hostname)) {
        const p = u.pathname.split('/').filter(Boolean);
        id = p[0] === 'watch' ? u.searchParams.get('v') || '' : ['live', 'embed', 'shorts'].includes(p[0]) ? p[1] || '' : '';
      }
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
      return { provider: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1` };
    },
  },

  // A video file anywhere on the web (for example a Backblaze B2 link). Played in our own player,
  // which has big Play, Start again and Full screen buttons.
  file: {
    name: 'Video file',
    frameHosts: [],
    parse(u) {
      if (!/\.(mp4|m4v|mov)$/i.test(u.pathname)) return null;
      return { provider: 'file', file: u.href };
    },
  },
};

export const SUPPORTED = 'Vimeo, Cloudflare Stream, EventLive, YouTube, or a link to an MP4 file';

// Accepts a link or a pasted <iframe ...> embed code.
export function parseVideo(input: unknown): Video | null | 'invalid' {
  let s = String(input ?? '').trim();
  if (!s) return null;
  const src = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(s);
  if (src) s = src[1].replace(/&amp;/g, '&');
  let u: URL;
  try { u = new URL(s); } catch { return 'invalid'; }
  if (u.protocol !== 'https:') return 'invalid';
  for (const p of Object.values(PROVIDERS)) {
    const v = p.parse(u);
    if (v) return v;
  }
  return 'invalid';
}

export const providerName = (v: Video | null | undefined) => (v ? PROVIDERS[v.provider]?.name || v.provider : '');

export const ALL_FRAME_HOSTS = [...new Set(Object.values(PROVIDERS).flatMap((p) => p.frameHosts))];
