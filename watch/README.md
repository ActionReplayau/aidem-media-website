# Aidem Media private funeral viewing pages

Private, unlisted pages where family and friends watch a funeral service live or afterwards, at `watch.aidemmedia.com.au` (once the domain is connected). You manage everything at `/admin`.

It runs on Cloudflare Pages (free plan) with a D1 database. It lives in this folder (`watch/`) but is its own Cloudflare Pages project, separate from the website and the ordering system, so it can't break either.

## What it does

- **One page per service** at `/v/<link>`. Each link has 128 random bits, so it can't be guessed. You can give a page a new link at any time (the old one stops working).
- **Four stages**: Upcoming (service details and start time, with the time converted for viewers overseas), Live (the stream), Processing (recording being prepared), Replay (recording, with Start again, Full screen and optional Download). Open pages switch stage by themselves within 30 seconds. "Go live automatically" switches Upcoming to Live 15 minutes before the start.
- **Messages over the live stream**: "The service will resume shortly" and "A temporary connection issue", switched on from the admin list. The connection message also appears by itself if a viewer's own internet drops.
- **Optional password** per page (stored as a salted hash; 10 wrong tries locks that person out for 15 minutes). Changing or removing the password signs out everyone who used the old one.
- **Expiry date** per page (90 days after the service unless you pick another date). After that the page only says it's no longer available. You can also hide a page at any time.
- **Kept out of search engines**: every response says `noindex`, `robots.txt` blocks everything, and the private link is never sent to other sites.
- **Funeral homes**: name, logo, contact details, website and preferred branding, picked from a list when you create a page.
- **Branding options** per page: Co-branded (funeral home first, smaller "Streaming by Aidem Media"), White-label (funeral home only) or Aidem Media only (family bookings).
- **Broadcast graphics**: five 1920 × 1080 PNGs per service (waiting, memorial title, intermission, connection issue, closing), drawn from the page's details and the funeral home's branding, with a ZIP download for the ATEM Mini Pro media pool.
- **Demonstration page** at `/demo` with a fictional person and funeral home, for testing and showing funeral directors. It shows every stage and every branding option.

## Video providers

Nothing is tied to one provider. In admin, paste the link or embed code from any of these and it's recognised:

| Provider | Live | Recording | Notes |
|---|---|---|---|
| Vimeo | Live event link (`vimeo.com/event/...`) | Video link | In Vimeo, set privacy to "Hide from Vimeo" and embedding to "Specific domains: watch.aidemmedia.com.au". |
| Cloudflare Stream | Live input or video link | Video link | |
| EventLive | Embed code from the Broadcaster Console | Same | |
| YouTube | Unlisted live link | Unlisted video link | Free, and the ATEM Mini Pro streams to it directly. |
| MP4 file | | Any `https://` link ending `.mp4` | Played in our own player. |

Adding another provider means adding one entry to `lib/video.ts`.

Note: an MP4 link (for example from the Backblaze bucket) is public to anyone who has that exact file link, even though the viewing page itself is protected.

## What's where

| Thing | File |
|---|---|
| Contact details, default expiry, auto go-live timing | `lib/business.ts` |
| Viewing page HTML | `lib/render.ts` |
| Video providers | `lib/video.ts` |
| Demo page content | `lib/demo.ts` |
| Look and feel | `public/watch.css` |
| Broadcast graphics | `public/graphics.js` |
| Admin | `public/admin/index.html`, `public/admin.js`, `public/admin.css` |
| Server code | `functions/` and `lib/` |

Database tables are created automatically the first time it runs.

## Setting it up (once)

1. Cloudflare dashboard > **Storage & Databases** > **D1** > **Create database**. Name it `aidem-watch`.
2. **Workers & Pages** > **Create** > **Pages** > **Connect to Git** > choose `aidem-media-website`.
   - Project name: `aidem-media-watch`
   - Production branch: `main`
   - Framework preset: **None**, build command empty, build output directory `public`
   - Root directory (under Advanced): `watch`
3. The new project > **Settings** > **Bindings** > **Add** > **D1 database**: variable name `DB`, database `aidem-watch`.
4. **Settings** > **Variables and secrets** > **Add** `ADMIN_PASSWORD` (type Secret): a long password only you know.
5. **Deployments** > the latest one > **Retry deployment**. Then open `https://aidem-media-watch.pages.dev/admin`.
6. Later, when you're happy: **Custom domains** > add `watch.aidemmedia.com.au` (adds one DNS record).

## Local testing (developers)

```
cd watch
npm install
npm run dev     # http://localhost:8788, admin password "test"
npm run check   # type check
```
