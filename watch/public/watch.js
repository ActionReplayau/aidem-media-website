// Viewing page helpers: Full screen and Start again buttons, the viewer's own time,
// and reloading by itself when the service goes live or the recording is ready.
(function () {
  var body = document.body;

  // ---------- Full screen ----------
  var full = document.querySelector('[data-full]');
  var box = document.querySelector('[data-player]');
  if (full && box) {
    var vid = box.querySelector('video');
    var canFull = document.fullscreenEnabled || document.webkitFullscreenEnabled || (vid && vid.webkitEnterFullscreen);
    if (canFull) {
      full.hidden = false;
      full.addEventListener('click', function () {
        if (box.requestFullscreen && document.fullscreenEnabled) box.requestFullscreen().catch(function () {});
        else if (box.webkitRequestFullscreen && document.webkitFullscreenEnabled) box.webkitRequestFullscreen();
        else if (vid && vid.webkitEnterFullscreen) vid.webkitEnterFullscreen(); // iPhone
      });
    }
  }

  // ---------- Start again ----------
  var restart = document.querySelector('[data-restart]');
  if (restart && box) {
    restart.addEventListener('click', function () {
      var v = box.querySelector('video');
      var f = box.querySelector('iframe');
      if (v) { v.currentTime = 0; v.play().catch(function () {}); }
      else if (f) { var src = f.src; f.src = 'about:blank'; f.src = src; }
      box.scrollIntoView({ block: 'center' });
    });
  }

  // ---------- The start time in the viewer's own time zone (for family overseas) ----------
  var local = document.querySelector('[data-localtime]');
  var start = Number(body.getAttribute('data-start'));
  if (local && start) {
    try {
      var here = Intl.DateTimeFormat().resolvedOptions().timeZone;
      var fmt = function (tz) {
        return new Intl.DateTimeFormat('en-AU', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(start));
      };
      if (here && fmt(here) !== fmt('Australia/Melbourne')) {
        local.textContent = 'Where you are, that is ' + fmt(here).replace(/\s?(am|pm)$/i, function (m) { return m.toLowerCase(); }) + '.';
      } else local.parentNode.hidden = true;
    } catch (e) { local.parentNode.hidden = true; }
  } else if (local) local.parentNode.hidden = true;

  // ---------- Connection message, shown by itself if the viewer's internet drops during the live stream ----------
  var offline = document.querySelector('[data-offline]');
  if (offline) {
    var show = function (on) { offline.hidden = !on; };
    window.addEventListener('offline', function () { show(true); });
    window.addEventListener('online', function () {
      // Reconnect the live stream once the internet is back.
      setTimeout(function () { location.reload(); }, 1500);
    });
    if (navigator.onLine === false) show(true);
    var lv = box && box.querySelector('video');
    if (lv) {
      var stallTimer = null;
      lv.addEventListener('error', function () { show(true); });
      lv.addEventListener('waiting', function () { clearTimeout(stallTimer); stallTimer = setTimeout(function () { show(true); }, 15000); });
      lv.addEventListener('playing', function () { clearTimeout(stallTimer); show(false); });
    }
  }

  // ---------- Reload by itself when the stage changes ----------
  var poll = body.getAttribute('data-poll');
  var shown = body.getAttribute('data-state');
  var shownNotice = body.getAttribute('data-notice') || '';
  if (!poll) return;
  var version = null;
  function check() {
    fetch(poll, { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.state) return;
        var first = version === null;
        if (first) version = d.v;
        var playing = document.querySelector('video') && !document.querySelector('video').paused;
        if (d.state !== shown || d.state === 'gone' || d.state === 'locked') location.reload();
        // A message switched on or off in admin (only the message area changes, the video keeps playing).
        else if ((d.notice || '') !== shownNotice) { shownNotice = d.notice || ''; refreshNotice(); }
        // Other changes (a new video link) only reload when nothing is playing.
        else if (!first && d.v !== version && !playing) location.reload();
      })
      .catch(function () {});
  }
  function refreshNotice() {
    fetch(location.href, { cache: 'no-store', credentials: 'same-origin', headers: { 'x-aw-refresh': '1' } })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var stage = document.querySelector('.stage .wrap');
        if (!stage) return;
        stage.querySelectorAll('.notice-card:not([data-offline])').forEach(function (n) { n.remove(); });
        var anchor = stage.querySelector('.status-row');
        doc.querySelectorAll('.stage .notice-card:not([data-offline])').forEach(function (n) { anchor.after(n); });
      })
      .catch(function () {});
  }
  setTimeout(check, 3000);
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();
