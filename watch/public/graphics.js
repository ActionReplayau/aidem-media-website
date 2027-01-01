// Broadcast graphics: five 1920 x 1080 PNG stills for the ATEM Mini Pro media pool.
// Drawn in the browser from the service and funeral home details, following
// "Aidem Media - Funeral Broadcast Screen Concepts" (soft ivory, muted purple, Playfair Display and Inter).
(function () {
  var W = 1920, H = 1080;
  var C = {
    bg: '#F9F8F5', band: '#FFFFFF', purple: '#74206F', frame: '#D9D6D1', bandRule: '#DCCFD9',
    rule: '#B98BB5', ink: '#26232B', grey: '#6E6A73', mat: '#F1E9F1', matLine: '#CFC3CD',
  };
  var SERIF = '"Playfair Display", Georgia, serif';
  var SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

  var KINDS = [
    { key: 'waiting', file: '01-waiting.png', title: 'Waiting screen' },
    { key: 'memorial', file: '02-memorial-title.png', title: 'Memorial title' },
    { key: 'intermission', file: '03-intermission.png', title: 'Intermission' },
    { key: 'connection', file: '04-connection-issue.png', title: 'Connection issue' },
    { key: 'closing', file: '05-closing.png', title: 'Closing screen' },
  ];

  var TEXT = {
    waiting: ['In loving memory', 'The service will commence shortly', ['Thank you for joining us.', 'Please keep this page open.']],
    intermission: ['Service update', 'The service will resume shortly', ['Please remain on this page.', 'We are preparing to continue at the next location.']],
    connection: ['Connection update', 'A temporary connection issue', ['We are working to restore the live stream.', 'Please keep this page open.']],
    closing: ['In loving memory', 'Thank you for joining us', ['In remembering and celebrating this life.']],
  };

  var fontsReady = null;
  function loadFonts() {
    if (!fontsReady) {
      var specs = ['400 90px "Playfair Display"', '300 40px Inter', '400 40px Inter', '600 24px Inter'];
      fontsReady = Promise.all(specs.map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    }
    return fontsReady;
  }

  function loadImage(src) {
    return new Promise(function (ok) {
      if (!src) return ok(null);
      var i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = function () { ok(null); };
      i.src = src;
    });
  }

  function font(ctx, weight, size, family, spacing) {
    ctx.font = weight + ' ' + size + 'px ' + family;
    if ('letterSpacing' in ctx) ctx.letterSpacing = (spacing || 0) + 'px';
  }

  function fitText(ctx, text, weight, size, family, maxW, min) {
    var s = size;
    font(ctx, weight, s, family);
    while (s > (min || 20) && ctx.measureText(text).width > maxW) { s -= 2; font(ctx, weight, s, family); }
    return s;
  }

  function line(ctx, x1, y1, x2, y2, color, w) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color; ctx.lineWidth = w || 1.5; ctx.stroke();
  }

  // The Aidem Media wordmark, drawn from text: purple "AiDEM", a mirrored "E", then "DiA".
  function wordmark(ctx, cx, baseline, targetW, tagline) {
    var size = 60;
    font(ctx, '300', size, SANS, 2);
    var parts = ['AiDEM', 'E', 'DiA'];
    var widths = parts.map(function (p) { return ctx.measureText(p).width; });
    var total = widths[0] + widths[1] + widths[2];
    size = size * targetW / total;
    font(ctx, '300', size, SANS, size / 30);
    widths = parts.map(function (p) { return ctx.measureText(p).width; });
    total = widths[0] + widths[1] + widths[2];
    var x = cx - total / 2;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.purple; ctx.fillText(parts[0], x, baseline);
    ctx.save();
    ctx.fillStyle = C.ink;
    ctx.translate(x + widths[0] + widths[1], baseline); ctx.scale(-1, 1); ctx.fillText(parts[1], 0, 0);
    ctx.restore();
    ctx.fillStyle = C.ink; ctx.fillText(parts[2], x + widths[0] + widths[1], baseline);
    if (tagline) {
      line(ctx, x + 8, baseline + 14, x + total - 8, baseline + 14, C.frame, 1.5);
      font(ctx, '400', 17, SANS, 0.3);
      ctx.fillStyle = C.grey; ctx.textAlign = 'center';
      ctx.fillText('Funeral Recording Services', cx, baseline + 36);
    }
  }

  function footer(ctx, d, logo) {
    ctx.fillStyle = C.band; ctx.fillRect(0, 915, W, H - 915);
    line(ctx, 128, 915, 1792, 915, C.bandRule, 1.5);
    var brand = d.branding, home = d.home;
    if (!home || brand === 'aidem') { wordmark(ctx, W / 2, 1012, 340, true); return; }

    // Funeral home: logo if there is one, otherwise its name.
    var centre = brand === 'whitelabel';
    var x = centre ? W / 2 : 128;
    ctx.textAlign = centre ? 'center' : 'left'; ctx.textBaseline = 'alphabetic';
    font(ctx, '600', 17, SANS, 0.6); ctx.fillStyle = C.purple;
    ctx.fillText('SERVICE ARRANGED BY', x, logo ? 960 : 972);
    if (logo) {
      var maxW = 520, maxH = 86;
      var r = Math.min(maxW / logo.width, maxH / logo.height);
      var w = logo.width * r, h = logo.height * r;
      ctx.drawImage(logo, centre ? x - w / 2 : x, 976 + (maxH - h) / 2, w, h);
    } else {
      fitText(ctx, home.name, '400', 50, SERIF, centre ? 1400 : 1180, 28);
      ctx.fillStyle = C.ink; ctx.fillText(home.name, x, 1023);
    }
    if (brand === 'cobrand') {
      line(ctx, 1408, 945, 1408, 1052, C.frame, 1.5);
      font(ctx, '600', 16, SANS, 0.6); ctx.fillStyle = C.grey; ctx.textAlign = 'left';
      ctx.fillText('STREAMING BY', 1430, 950);
      wordmark(ctx, 1614, 1016, 340, true);
    }
  }

  function frame(ctx) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.purple; ctx.fillRect(0, 0, W, 10);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1.5; ctx.strokeRect(70, 58, 1780, 819);
  }

  function label(ctx, text, cx, y, ruleColor) {
    font(ctx, '600', 25, SANS, 0.8); ctx.fillStyle = C.purple; ctx.textAlign = 'center';
    ctx.fillText(text.toUpperCase(), cx, y);
    line(ctx, cx - 74, y + 48, cx + 74, y + 48, ruleColor || C.rule, 1.5);
  }

  function message(ctx, kind) {
    var t = TEXT[kind];
    label(ctx, t[0], W / 2, 254);
    fitText(ctx, t[1], '400', 90, SERIF, 1600, 50);
    ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.fillText(t[1], W / 2, 462);
    font(ctx, '400', 38, SANS, 0); ctx.fillStyle = C.grey;
    t[2].forEach(function (l, i) { ctx.fillText(l, W / 2, 575 + i * 65); });
  }

  function years(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.slice(0, 4) : (s || ''); }

  // Splits a long name over two lines, as evenly as the words allow.
  function splitName(ctx, name, maxW) {
    var words = name.split(/\s+/);
    if (words.length < 2 || ctx.measureText(name).width <= maxW) return [name];
    var best = null;
    for (var i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      var m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (!best || m < best.m) best = { m: m, lines: [a, b] };
    }
    return best.lines;
  }

  function memorial(ctx, d, photo) {
    var cx = photo ? 1276 : W / 2, colW = photo ? 880 : 1560;
    if (photo) {
      ctx.fillStyle = C.mat; ctx.fillRect(215, 160, 520, 629);
      var bx = 237, by = 182, bw = 476, bh = 586;
      var r = Math.max(bw / photo.width, bh / photo.height);
      var sw = bw / r, sh = bh / r;
      ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2.6, sw, sh, bx, by, bw, bh);
      ctx.strokeStyle = C.matLine; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);
    }
    label(ctx, 'In loving memory', cx, 262, '#8A8590');
    var size = 95;
    font(ctx, '400', size, SERIF);
    var lines = splitName(ctx, d.name, colW);
    var widest = function () { return Math.max.apply(null, lines.map(function (l) { return ctx.measureText(l).width; })); };
    while (size > 48 && widest() > colW) { size -= 3; font(ctx, '400', size, SERIF); lines = splitName(ctx, d.name, colW); }
    ctx.fillStyle = C.ink; ctx.textAlign = 'center';
    var dates = [years(d.born), years(d.passed)].filter(Boolean).join(' \u2013 ');
    if (lines.length === 1) {
      ctx.fillText(lines[0], cx, 480);
      if (dates) { font(ctx, '400', 38, SANS); ctx.fillStyle = C.grey; ctx.fillText(dates, cx, 590); }
    } else {
      ctx.fillText(lines[0], cx, 435);
      ctx.fillText(lines[1], cx, 435 + size * 1.22);
      if (dates) { font(ctx, '400', 38, SANS); ctx.fillStyle = C.grey; ctx.fillText(dates, cx, 435 + size * 1.22 + 110); }
    }
  }

  // d = { name, born, passed, photo (data URL or null), branding, home: { name, logo } or null }
  function render(kind, d) {
    return loadFonts().then(function () {
      return Promise.all([loadImage(d.photo), loadImage(d.home && d.home.logo)]);
    }).then(function (imgs) {
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      var ctx = c.getContext('2d');
      frame(ctx);
      if (kind === 'memorial') memorial(ctx, d, imgs[0]);
      else message(ctx, kind);
      footer(ctx, d, imgs[1]);
      return c;
    });
  }

  function toBlob(canvas) {
    return new Promise(function (ok) { canvas.toBlob(ok, 'image/png'); });
  }

  // ---------- A small ZIP writer (files stored as they are; PNGs are already compressed) ----------
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(buf) { var c = 0xFFFFFFFF; for (var i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(files) { // [{ name, data: Uint8Array }]
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    var now = new Date();
    var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, f.data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + size;
    });
    var cdSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }

  function renderAll(d) {
    return Promise.all(KINDS.map(function (k) { return render(k.key, d); }));
  }

  function zipAll(d) {
    return renderAll(d)
      .then(function (canvases) { return Promise.all(canvases.map(toBlob)); })
      .then(function (blobs) { return Promise.all(blobs.map(function (b) { return b.arrayBuffer(); })); })
      .then(function (bufs) { return zip(bufs.map(function (b, i) { return { name: KINDS[i].file, data: new Uint8Array(b) }; })); });
  }

  window.AidemGraphics = { KINDS: KINDS, render: render, renderAll: renderAll, toBlob: toBlob, zipAll: zipAll };
})();
