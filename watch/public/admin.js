// Admin for private funeral viewing pages and funeral homes.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var views = ['login', 'list', 'editor', 'homes', 'home-editor'];
  var state = { editing: null, photo: undefined, photoShown: null, homes: [], homeEditing: null, logo: undefined, svc: null };

  function show(v) {
    views.forEach(function (x) { $(x).hidden = x !== v; });
    $('nav').hidden = v === 'login';
    window.scrollTo(0, 0);
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  function api(method, path, body) {
    return fetch('/api/admin/' + path, {
      method: method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && path !== 'login') { show('login'); throw new Error(d.error || 'Please sign in.'); }
        if (!r.ok) throw new Error(d.error || 'Something went wrong.');
        return d;
      });
    });
  }

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); });
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  function longDate(d) {
    if (!d) return '';
    return new Date(d + 'T12:00:00Z').toLocaleDateString('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  function clock(t) {
    if (!t) return '';
    var h = +t.slice(0, 2);
    return (h % 12 || 12) + ':' + t.slice(3) + (h < 12 ? ' am' : ' pm');
  }
  function copy(text) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
      .then(function () { toast('Link copied.'); })
      .catch(function () { window.prompt('Copy this link:', text); });
  }

  // ---------- Sign in ----------
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('login-err').hidden = true;
    api('POST', 'login', { password: $('login-pw').value })
      .then(function () { $('login-pw').value = ''; loadList(); })
      .catch(function (err) { $('login-err').textContent = err.message; $('login-err').hidden = false; });
  });
  $('signout').addEventListener('click', function () { api('POST', 'logout', {}).then(function () { show('login'); }); });
  document.addEventListener('click', function (e) {
    var go = e.target.closest && e.target.closest('[data-go]');
    if (!go) return;
    if (go.getAttribute('data-go') === 'list') loadList(); else loadHomes();
  });

  // ---------- Viewing pages list ----------
  var STAGES = [['upcoming', 'Upcoming'], ['live', 'Live'], ['processing', 'Processing'], ['replay', 'Replay']];
  var NOTICES = [['', 'None'], ['intermission', 'Resuming shortly'], ['connection', 'Connection issue']];

  function loadHomesQuiet() {
    return api('GET', 'homes').then(function (d) { state.homes = d.homes; return d.homes; });
  }

  function loadList() {
    return Promise.all([api('GET', 'services'), loadHomesQuiet()]).then(function (r) {
      var list = $('services');
      list.textContent = '';
      if (!r[0].services.length) list.appendChild(el('p', { class: 'empty card', text: 'No viewing pages yet. Press "New viewing page" to make the first one.' }));
      r[0].services.forEach(function (s) { list.appendChild(card(s)); });
      show('list');
    }).catch(function () {});
  }

  function card(s) {
    var tags = [];
    tags.push(el('span', { class: 'tag' + (s.showing === 'live' ? ' live' : ''), text: 'Showing: ' + (STAGES.filter(function (x) { return x[0] === s.showing; })[0] || ['', s.showing])[1] }));
    if (s.homeName) tags.push(el('span', { class: 'tag', text: s.homeName }));
    if (s.hasPassword) tags.push(el('span', { class: 'tag', text: 'Password' }));
    if (s.paused) tags.push(el('span', { class: 'tag warn', text: 'Hidden' }));
    tags.push(el('span', { class: 'tag' + (s.expired ? ' warn' : ''), text: (s.expired ? 'Closed ' : 'Closes after ') + longDate(s.expires) }));
    if (!s.hasLive) tags.push(el('span', { class: 'tag warn', text: 'No live stream link' }));
    if (!s.hasReplay) tags.push(el('span', { class: 'tag', text: 'No recording yet' }));
    tags.push(el('span', { class: 'tag', text: s.views + ' view' + (s.views === 1 ? '' : 's') }));

    function stageBtn(x) {
      return el('button', { type: 'button', 'aria-pressed': String(s.status === x[0]), text: x[1], on: { click: function () {
        api('POST', 'services/' + s.id + '/state', { state: x[0] }).then(function () { toast('Now showing ' + x[1] + '. Open pages update within 30 seconds.'); loadList(); }).catch(function (e) { toast(e.message); });
      } } });
    }
    function noticeBtn(x) {
      return el('button', { type: 'button', class: x[0] ? 'warn' : '', 'aria-pressed': String((s.notice || '') === x[0]), text: x[1], on: { click: function () {
        api('POST', 'services/' + s.id + '/notice', { notice: x[0] }).then(function () { toast(x[0] ? 'Message on. Viewers see it within 30 seconds.' : 'Message off.'); loadList(); }).catch(function (e) { toast(e.message); });
      } } });
    }

    var when = longDate(s.serviceDate) + (s.serviceTime ? ', ' + clock(s.serviceTime) : '');
    return el('article', { class: 'svc' }, [
      el('div', { class: 'svc-head' }, [
        el('h2', { class: 'svc-name', text: s.name }),
        el('span', { class: 'svc-meta', text: when + (s.venue ? ' · ' + s.venue : '') }),
      ]),
      el('div', { class: 'tags' }, tags),
      el('div', { class: 'stages', role: 'group', 'aria-label': 'Stage for ' + s.name }, [el('span', { class: 'stages-label', text: 'Stage:' })].concat(STAGES.map(stageBtn))),
      s.status === 'live' || s.showing === 'live'
        ? el('div', { class: 'stages', role: 'group', 'aria-label': 'Message over the live stream' }, [el('span', { class: 'stages-label', text: 'Message:' })].concat(NOTICES.map(noticeBtn)))
        : null,
      s.autoLive && s.status === 'upcoming' && s.hasLive && s.serviceTime ? el('p', { class: 'help-text', text: 'Goes live by itself 15 minutes before the start.' }) : null,
      el('div', { class: 'svc-actions' }, [
        el('button', { type: 'button', class: 'btn', text: 'Copy link', on: { click: function () { copy(s.link); } } }),
        el('a', { class: 'btn btn-quiet', href: s.link, target: '_blank', rel: 'noopener', text: 'Open page' }),
        el('button', { type: 'button', class: 'btn btn-quiet', text: 'Edit and graphics', on: { click: function () { openEditor(s.id); } } }),
      ]),
    ]);
  }

  // ---------- Editor ----------
  var form = $('form');
  var F = function (id) { return $('f-' + id); };

  function fillHomes(selected) {
    var sel = F('home');
    sel.textContent = '';
    sel.appendChild(el('option', { value: '', text: 'None (family booking)' }));
    state.homes.forEach(function (h) { sel.appendChild(el('option', { value: String(h.id), text: h.name })); });
    sel.value = selected ? String(selected) : '';
  }

  function setPhoto(src) {
    state.photoShown = src || null;
    $('photo-preview').hidden = !src;
    if (src) $('photo-preview').src = src;
    $('photo-remove').hidden = !src;
  }

  function openEditor(id) {
    form.reset();
    state.editing = id || null;
    state.photo = undefined;
    state.svc = null;
    setPhoto(null);
    $('form-err').hidden = true;
    $('live-detect').textContent = ''; $('replay-detect').textContent = '';
    $('ed-title').textContent = id ? 'Edit viewing page' : 'New viewing page';
    $('danger').hidden = !id; $('preview').hidden = !id;
    $('graphics-set').hidden = !id;
    $('pw-remove-wrap').hidden = true;
    $('pw-help').textContent = 'Leave empty for no password. Viewers type it once on each device.';
    $('exp-help').textContent = 'Leave empty to close 90 days after the service.';
    F('autolive').checked = true;
    $('dl-wrap').hidden = true;
    var ready = state.homes.length ? Promise.resolve() : loadHomesQuiet();
    ready.then(function () {
      fillHomes(null);
      if (!id) { show('editor'); F('name').focus(); return; }
      return api('GET', 'services/' + id).then(function (d) {
        var s = d.service;
        state.svc = s;
        F('name').value = s.name;
        F('born').value = s.born; F('passed').value = s.passed;
        F('date').value = s.serviceDate; F('time').value = s.serviceTime;
        F('venue').value = s.venue; F('message').value = s.message;
        fillHomes(s.homeId); F('branding').value = s.branding || '';
        F('live').value = s.liveVideo; F('replay').value = s.replayVideo;
        detected('live-detect', s.liveProvider); detected('replay-detect', s.replayProvider);
        F('autolive').checked = s.autoLive;
        F('allowdl').checked = s.allowDownload; F('dl').value = s.downloadUrl; $('dl-wrap').hidden = !s.allowDownload;
        F('expires').value = s.expires; F('paused').checked = s.paused;
        if (s.hasPassword) {
          $('pw-help').textContent = 'This page has a password. Type a new one to change it (the old one stops working).';
          $('pw-remove-wrap').hidden = false;
        }
        setPhoto(s.photo);
        show('editor');
        drawGraphics();
      });
    }).catch(function (e) { toast(e.message); });
  }

  $('new').addEventListener('click', function () { openEditor(null); });
  $('back').addEventListener('click', loadList);
  $('preview').addEventListener('click', function () { if (state.svc) window.open(state.svc.link, '_blank', 'noopener'); });
  F('allowdl').addEventListener('change', function () { $('dl-wrap').hidden = !F('allowdl').checked; });

  function detected(id, name) {
    var p = $(id);
    p.className = 'detect' + (name ? ' ok' : '');
    p.textContent = name ? 'Recognised: ' + name : '';
  }
  ['live', 'replay'].forEach(function (k) {
    var t;
    F(k).addEventListener('input', function () {
      clearTimeout(t);
      var v = F(k).value.trim();
      if (!v) { detected(k + '-detect', ''); return; }
      t = setTimeout(function () {
        api('POST', 'check-video', { url: v }).then(function (d) {
          if (d.ok) detected(k + '-detect', d.provider);
          else { var p = $(k + '-detect'); p.className = 'detect bad'; p.textContent = d.error; }
        }).catch(function () {});
      }, 400);
    });
  });

  // Photos are resized in the browser before upload.
  function resize(file, maxW, maxH, type) {
    return new Promise(function (ok, bad) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var r = Math.min(1, maxW / img.width, maxH / img.height);
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        var ctx = c.getContext('2d');
        if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL(type, 0.86));
      };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error('That file could not be opened. Please choose a JPG or PNG.')); };
      img.src = url;
    });
  }

  F('photo').addEventListener('change', function () {
    var f = F('photo').files[0];
    if (!f) return;
    resize(f, 1200, 1500, 'image/jpeg').then(function (d) { state.photo = d; setPhoto(d); }).catch(function (e) { toast(e.message); });
  });
  $('photo-remove').addEventListener('click', function () { state.photo = null; F('photo').value = ''; setPhoto(null); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    $('form-err').hidden = true;
    var body = {
      name: F('name').value, born: F('born').value, passed: F('passed').value,
      serviceDate: F('date').value, serviceTime: F('time').value, venue: F('venue').value,
      message: F('message').value,
      homeId: F('home').value ? Number(F('home').value) : null, branding: F('branding').value,
      liveVideo: F('live').value, replayVideo: F('replay').value, autoLive: F('autolive').checked,
      allowDownload: F('allowdl').checked, downloadUrl: F('dl').value,
      password: F('pw').value, removePassword: F('pw-remove').checked,
      expires: F('expires').value, paused: F('paused').checked,
    };
    if (state.photo !== undefined) body.photo = state.photo;
    $('save').disabled = true;
    var req = state.editing ? api('PUT', 'services/' + state.editing, body) : api('POST', 'services', body);
    req.then(function (d) {
      toast('Saved.');
      if (!state.editing && d.link) copy(d.link);
      openEditor(state.editing || d.id);
    }).catch(function (err) {
      $('form-err').textContent = err.message; $('form-err').hidden = false;
      $('form-err').scrollIntoView({ block: 'center' });
    }).finally(function () { $('save').disabled = false; });
  });

  $('new-link').addEventListener('click', function () {
    if (!confirm('Give this page a new link? Anyone with the old link will no longer be able to open it.')) return;
    api('POST', 'services/' + state.editing + '/new-link', {}).then(function (d) { copy(d.link); openEditor(state.editing); });
  });
  $('delete').addEventListener('click', function () {
    if (!confirm('Delete this viewing page? This cannot be undone.')) return;
    api('DELETE', 'services/' + state.editing, {}).then(function () { toast('Deleted.'); loadList(); });
  });

  // ---------- Broadcast graphics ----------
  function graphicsData() {
    var s = state.svc;
    var home = s.homeId ? state.homes.filter(function (h) { return h.id === s.homeId; })[0] : null;
    var branding = !home ? 'aidem' : s.branding || home.branding || 'cobrand';
    var p = home && home.logo ? api('GET', 'homes/' + home.id).then(function (d) { return d.home.logo; }) : Promise.resolve(null);
    return p.then(function (logo) {
      return { name: s.name, born: s.born, passed: s.passed, photo: s.photo, branding: branding, home: home ? { name: home.name, logo: logo } : null };
    });
  }

  function safeName(s) { return s.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ') || 'Service'; }

  function drawGraphics() {
    var box = $('gfx');
    box.textContent = 'Preparing graphics…';
    graphicsData().then(function (d) {
      state.gfxData = d;
      return AidemGraphics.renderAll(d);
    }).then(function (canvases) {
      box.textContent = '';
      canvases.forEach(function (c, i) {
        var k = AidemGraphics.KINDS[i];
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', k.title);
        var a = el('a', { href: '#', text: 'Download PNG', on: { click: function (e) {
          e.preventDefault();
          AidemGraphics.toBlob(c).then(function (b) { save(b, safeName(state.svc.name) + ' - ' + k.file); });
        } } });
        box.appendChild(el('figure', {}, [c, el('figcaption', {}, [el('span', { text: (i + 1) + '. ' + k.title }), a])]));
      });
    }).catch(function () { box.textContent = 'The graphics could not be made in this browser. Please try Chrome, Edge or Safari.'; });
  }

  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  $('gfx-zip').addEventListener('click', function () {
    if (!state.gfxData) return;
    var b = $('gfx-zip');
    b.disabled = true; b.textContent = 'Making ZIP…';
    AidemGraphics.zipAll(state.gfxData)
      .then(function (z) { save(z, safeName(state.svc.name) + ' - broadcast graphics.zip'); })
      .catch(function () { toast('The ZIP could not be made. Please try again.'); })
      .finally(function () { b.disabled = false; b.textContent = 'Download all five (ZIP)'; });
  });

  // ---------- Funeral homes ----------
  var BRAND_LABEL = { cobrand: 'Co-branded', whitelabel: 'White-label', aidem: 'Aidem Media only' };

  function loadHomes() {
    return loadHomesQuiet().then(function (homes) {
      var list = $('home-list');
      list.textContent = '';
      if (!homes.length) list.appendChild(el('p', { class: 'empty card', text: 'No funeral homes yet. Press "Add a funeral home" to add one.' }));
      homes.forEach(function (h) {
        list.appendChild(el('article', { class: 'svc' }, [
          el('div', { class: 'svc-head' }, [el('h2', { class: 'svc-name', text: h.name }), el('span', { class: 'svc-meta', text: [h.phone, h.website].filter(Boolean).join(' · ') })]),
          el('div', { class: 'tags' }, [
            el('span', { class: 'tag', text: BRAND_LABEL[h.branding] || h.branding }),
            el('span', { class: 'tag' + (h.logo ? '' : ' warn'), text: h.logo ? 'Logo added' : 'No logo' }),
            el('span', { class: 'tag', text: h.services + ' viewing page' + (h.services === 1 ? '' : 's') }),
          ]),
          el('div', { class: 'svc-actions' }, [el('button', { type: 'button', class: 'btn btn-quiet', text: 'Edit', on: { click: function () { openHome(h.id); } } })]),
        ]));
      });
      show('homes');
    }).catch(function () {});
  }

  var H = function (id) { return $('h-' + id); };
  function setLogo(src) {
    $('logo-preview').hidden = !src;
    if (src) $('logo-preview').src = src;
    $('logo-remove').hidden = !src;
  }

  function openHome(id) {
    $('home-form').reset();
    state.homeEditing = id || null; state.logo = undefined; setLogo(null);
    $('home-err').hidden = true;
    $('he-title').textContent = id ? 'Edit funeral home' : 'Add a funeral home';
    $('home-danger').hidden = !id;
    if (!id) { show('home-editor'); H('name').focus(); return; }
    api('GET', 'homes/' + id).then(function (d) {
      var h = d.home;
      H('name').value = h.name; H('contact').value = h.contactName; H('phone').value = h.phone;
      H('email').value = h.email; H('address').value = h.address; H('website').value = h.website;
      document.querySelectorAll('input[name="h-branding"]').forEach(function (r) { r.checked = r.value === h.branding; });
      setLogo(h.logo || null);
      show('home-editor');
    }).catch(function (e) { toast(e.message); });
  }

  $('new-home').addEventListener('click', function () { openHome(null); });
  H('logo').addEventListener('change', function () {
    var f = H('logo').files[0];
    if (!f) return;
    resize(f, 1200, 400, 'image/png').then(function (d) { state.logo = d; setLogo(d); }).catch(function (e) { toast(e.message); });
  });
  $('logo-remove').addEventListener('click', function () { state.logo = null; H('logo').value = ''; setLogo(null); });

  $('home-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('home-err').hidden = true;
    var checked = document.querySelector('input[name="h-branding"]:checked');
    var body = {
      name: H('name').value, contactName: H('contact').value, phone: H('phone').value, email: H('email').value,
      address: H('address').value, website: H('website').value, branding: checked ? checked.value : 'cobrand',
    };
    if (state.logo !== undefined) body.logo = state.logo;
    (state.homeEditing ? api('PUT', 'homes/' + state.homeEditing, body) : api('POST', 'homes', body))
      .then(function () { toast('Funeral home saved.'); loadHomes(); })
      .catch(function (err) { $('home-err').textContent = err.message; $('home-err').hidden = false; });
  });
  $('home-delete').addEventListener('click', function () {
    if (!confirm('Delete this funeral home?')) return;
    api('DELETE', 'homes/' + state.homeEditing, {}).then(function () { toast('Deleted.'); loadHomes(); }).catch(function (e) { $('home-err').textContent = e.message; $('home-err').hidden = false; });
  });

  // ---------- Start ----------
  api('GET', 'me').then(function (d) {
    $('supported').textContent = 'Paste a link or embed code from ' + d.supported + '. You can change provider at any time.';
    loadList();
  }).catch(function () { show('login'); });
})();
