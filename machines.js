/* Electrical machines notes: navigation and interactive demonstrations */
(function () {
  'use strict';
  var C = { navy: '#0f2a44', teal: '#1d6f78', copper: '#b5652b', grid: '#e4e1da', ink: '#3d4b5c', muted: '#8a95a3',
            a: '#c0392b', b: '#c9a227', c: '#2c6fbb' };
  var PH = [C.a, C.b, C.c];

  /* ---------- navigation ---------- */
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }

  qa('.em-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      var sec = b.closest('section') || document;
      qa('.em-tab', sec).forEach(function (x) { x.classList.toggle('active', x === b); });
      qa('.em-pane', sec).forEach(function (p) { p.classList.toggle('active', p.id === b.dataset.em); });
      redrawVisible();
    });
  });
  qa('.em-sidenav').forEach(function (nav) {
    qa('.em-sn', nav).forEach(function (b) {
      b.addEventListener('click', function () {
        qa('.em-sn', nav).forEach(function (x) { x.classList.toggle('on', x === b); });
        var body = nav.parentNode.querySelector('.em-body');
        qa('.em-sub', body).forEach(function (s) { s.classList.toggle('on', s.id === b.dataset.sub); });
        redrawVisible();
      });
    });
  });

  /* ---------- canvas helpers ---------- */
  function innerW(el) { var cs = getComputedStyle(el); return (el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 600; }
  function setup(canvas, h) {
    var w = innerW(canvas.parentNode);
    canvas.dataset.narrow = w < 560 ? 1 : 0;
    var dpr = window.devicePixelRatio || 1;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = '12px Inter, system-ui, sans-serif';
    return { g: g, w: w, h: h };
  }
  function visible(el) { return el && el.offsetParent !== null; }

  // plot frame: returns mapping functions
  function frame(g, x, y, w, h, xr, yr, opt) {
    opt = opt || {};
    var X = function (v) { return x + (v - xr[0]) / (xr[1] - xr[0]) * w; };
    var Y = function (v) { return y + h - (v - yr[0]) / (yr[1] - yr[0]) * h; };
    g.strokeStyle = C.grid; g.lineWidth = 1;
    g.strokeRect(x, y, w, h);
    if (yr[0] < 0 && yr[1] > 0) { g.beginPath(); g.moveTo(x, Y(0)); g.lineTo(x + w, Y(0)); g.stroke(); }
    if (xr[0] < 0 && xr[1] > 0) { g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(0), y + h); g.stroke(); }
    g.fillStyle = C.muted; g.textAlign = 'center';
    if (opt.xl) g.fillText(opt.xl, x + w / 2, y + h + 26);
    if (opt.xt) opt.xt.forEach(function (t) { g.fillText(t[1], X(t[0]), y + h + 13); });
    if (opt.title) { g.fillStyle = C.navy; g.font = '600 12px Inter, sans-serif'; g.fillText(opt.title, x + w / 2, y - 8); g.font = '12px Inter, sans-serif'; }
    if (opt.yl) { g.save(); g.translate(x - 44, y + h / 2); g.rotate(-Math.PI / 2); g.fillStyle = C.muted; g.fillText(opt.yl, 0, 0); g.restore(); }
    if (opt.yt) { g.textAlign = 'right'; opt.yt.forEach(function (t) { g.fillText(t[1], x - 5, Y(t[0]) + 4); }); }
    g.textAlign = 'left';
    return { X: X, Y: Y };
  }
  function curve(g, f, F, x0, x1, n, col, lw, dash) {
    g.beginPath(); g.strokeStyle = col; g.lineWidth = lw || 2; g.setLineDash(dash || []);
    for (var i = 0; i <= n; i++) { var x = x0 + (x1 - x0) * i / n, y = f(x); if (i) g.lineTo(F.X(x), F.Y(y)); else g.moveTo(F.X(x), F.Y(y)); }
    g.stroke(); g.setLineDash([]);
  }
  function arrow(g, x0, y0, x1, y1, col, lw) {
    var a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0); if (L < 1) return;
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw || 2;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    var s = Math.min(9, L * 0.4);
    g.beginPath(); g.moveTo(x1, y1);
    g.lineTo(x1 - s * Math.cos(a - 0.4), y1 - s * Math.sin(a - 0.4));
    g.lineTo(x1 - s * Math.cos(a + 0.4), y1 - s * Math.sin(a + 0.4)); g.closePath(); g.fill();
  }
  function label(g, t, x, y, col, align) { g.fillStyle = col || C.ink; g.textAlign = align || 'left'; g.fillText(t, x, y); g.textAlign = 'left'; }

  /* ---------- demo framework ---------- */
  var demos = [];
  function Demo(id, height, draw, animated) {
    var el = document.getElementById(id); if (!el) return;
    var d = { el: el, canvas: q('canvas', el), out: q('.demo-out', el), h: height, draw: draw, animated: animated,
              t: 0, running: true, state: {}, s: {} };
    qa('[data-g]', el).forEach(function (b) {
      if (b.classList.contains('on')) d.state[b.dataset.g] = b.dataset.v;
      b.addEventListener('click', function () {
        qa('[data-g="' + b.dataset.g + '"]', el).forEach(function (x) { x.classList.toggle('on', x === b); });
        d.state[b.dataset.g] = b.dataset.v; render(d);
      });
    });
    qa('input[data-s]', el).forEach(function (inp) {
      var o = q('[data-o="' + inp.dataset.s + '"]', el);
      var upd = function () { d.s[inp.dataset.s] = parseFloat(inp.value); if (o) o.textContent = ' ' + inp.value; render(d); };
      inp.addEventListener('input', upd); d.s[inp.dataset.s] = parseFloat(inp.value); if (o) o.textContent = ' ' + inp.value;
    });
    qa('input[data-c]', el).forEach(function (inp) {
      d.s[inp.dataset.c] = inp.checked; inp.addEventListener('change', function () { d.s[inp.dataset.c] = inp.checked; render(d); });
    });
    qa('[data-act]', el).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.act === 'pause') { d.running = !d.running; b.textContent = d.running ? 'Pause' : 'Play'; }
        if (b.dataset.act === 'step') { d.running = false; d.t += 1 / 48; var pb = q('[data-act=pause]', el); if (pb) pb.textContent = 'Play'; render(d); }
      });
    });
    demos.push(d);
  }
  function render(d) {
    if (!visible(d.el)) return;
    var w0 = innerW(d.canvas.parentNode);
    var cx = setup(d.canvas, typeof d.h === 'function' ? d.h(w0) : d.h);
    var txt = d.draw(cx.g, cx.w, cx.h, d);
    if (d.out) d.out.innerHTML = txt || '';
  }
  function redrawVisible() { setTimeout(function () { demos.forEach(render); }, 20); }
  window.addEventListener('resize', redrawVisible);
  window.addEventListener('hashchange', redrawVisible);
  var last = 0;
  function loop(ts) {
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
    demos.forEach(function (d) { if (d.animated && d.running && visible(d.el)) { d.t += dt * 0.5; render(d); } });
    requestAnimationFrame(loop);
  }

  /* ---------- 1. Generating AC ---------- */
  Demo('demo-gen', function (w) { return w < 560 ? 470 : 300; }, function (g, W, H, d) {
    var N = W < 560;
    var qn = parseInt(d.state.q || '1', 10), gam = 20 * Math.PI / 180;
    var th = 2 * Math.PI * d.t;                 // rotor angle (electrical = mechanical, 2-pole)
    var cx = N ? W / 2 : Math.min(140, W * 0.22), cy = N ? 105 : H / 2, R = N ? 95 : Math.min(115, H / 2 - 20);
    // stator
    g.strokeStyle = C.navy; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.72, 0, 2 * Math.PI); g.stroke();
    // coils: phase k centred at 90deg - k*120deg (space), each with qn coils spaced gam
    for (var k = 0; k < 3; k++) for (var j = 0; j < qn; j++) {
      var ang = Math.PI / 2 - k * 2 * Math.PI / 3 + (j - (qn - 1) / 2) * gam;
      [0, Math.PI].forEach(function (off, side) {
        var a = ang + off, x = cx + R * 0.84 * Math.cos(a), y = cy - R * 0.84 * Math.sin(a);
        g.fillStyle = PH[k]; g.beginPath(); g.arc(x, y, 6, 0, 2 * Math.PI); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
        g.fillText(side ? '×' : '•', x, y + 3); g.font = '12px Inter, sans-serif';
      });
    }
    // rotor
    g.save(); g.translate(cx, cy); g.rotate(-th);
    g.fillStyle = '#d9dee5'; g.beginPath(); g.arc(0, 0, R * 0.62, 0, 2 * Math.PI); g.fill();
    g.fillStyle = C.a; g.beginPath(); g.arc(0, 0, R * 0.62, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9); g.lineTo(0, 0); g.fill();
    g.fillStyle = C.c; g.beginPath(); g.arc(0, 0, R * 0.62, Math.PI / 2 - 0.9, Math.PI / 2 + 0.9); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText('N', 0, -R * 0.35); g.fillText('S', 0, R * 0.42); g.restore(); g.font = '12px Inter, sans-serif';
    // voltages vs rotor angle
    var px = N ? 34 : cx + R + 50, pw = W - px - (N ? 10 : 20), py = N ? 236 : 22, ph = N ? H - py - 40 : H - 60;
    var F = frame(g, px, py, pw, ph, [0, 720], [-3.3, 3.3], { xl: 'Rotor angle (electrical degrees)', title: 'Induced voltages',
      xt: [[0, '0'], [180, '180'], [360, '360'], [540, '540'], [720, '720']] });
    var kd = qn === 1 ? 1 : Math.sin(qn * gam / 2) / (qn * Math.sin(gam / 2));
    for (k = 0; k < 3; k++) {
      // phase voltage = sum of coil voltages
      var phase = function (k) { return function (x) { var s = 0, r = x * Math.PI / 180;
        for (var j = 0; j < qn; j++) s += Math.cos(r - k * 2 * Math.PI / 3 - (j - (qn - 1) / 2) * gam); return s; }; };
      if (qn > 1 && k === 0) for (j = 0; j < qn; j++) (function (j) {
        curve(g, function (x) { return Math.cos(x * Math.PI / 180 - (j - (qn - 1) / 2) * gam); }, F, 0, 720, 200, PH[0], 1, [4, 3]);
      })(j);
      curve(g, phase(k), F, 0, 720, 240, PH[k], 2.2);
    }
    var cur = (th * 180 / Math.PI) % 720;
    g.strokeStyle = C.navy; g.lineWidth = 1; g.beginPath(); g.moveTo(F.X(cur), py); g.lineTo(F.X(cur), py + ph); g.stroke();
    return 'Coils per phase: <b>' + qn + '</b> &nbsp; Coil spacing: 20&deg; &nbsp; Distribution factor k<sub>d</sub> = <b>' + kd.toFixed(3) +
      '</b> &nbsp; Phase voltage peak = <b>' + (qn * kd).toFixed(2) + '</b> &times; single coil';
  }, true);

  /* ---------- 2. Rotating field ---------- */
  Demo('demo-rot', function (w) { return w < 560 ? 600 : 320; }, function (g, W, H, d) {
    var N = W < 560;
    var sel = d.state.ph || 'abc', hs = d.state.h || '1';
    var harm = hs === '1' ? [1] : hs === '157' ? [1, 5, 7] : [1, 5, 7, 11, 13];
    var wt = 2 * Math.PI * d.t;
    var act = sel === 'abc' ? [0, 1, 2] : [{ a: 0, b: 1, c: 2 }[sel]];
    var cur = function (k, w) { return Math.cos(w - k * 2 * Math.PI / 3); };
    var mmf = function (th) { var s = 0; act.forEach(function (k) {
      var i = cur(k, wt), phi = k * 2 * Math.PI / 3;
      harm.forEach(function (h) { s += i * Math.cos(h * (th - phi)) / h * (h % 4 === 1 ? 1 : -1) * (h === 1 ? 1 : 1); }); }); return s; };
    // stator with resultant arrow
    var cx = N ? W / 2 : Math.min(120, W * 0.18), cy = N ? 100 : H / 2 - 5, R = N ? 80 : Math.min(100, H / 2 - 30);
    g.strokeStyle = C.navy; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.stroke();
    for (var k = 0; k < 3; k++) { var a = k * 2 * Math.PI / 3;
      g.strokeStyle = PH[k]; g.lineWidth = act.indexOf(k) >= 0 ? 3 : 1;
      g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx - R * Math.cos(a), cy + R * Math.sin(a)); g.lineTo(cx + R * Math.cos(a), cy - R * Math.sin(a)); g.stroke(); g.setLineDash([]);
      label(g, 'ABC'[k], cx + (R + 10) * Math.cos(a) - 4, cy - (R + 10) * Math.sin(a) + 4, PH[k]); }
    // fundamental space vector
    var vx = 0, vy = 0; act.forEach(function (k) { var i = cur(k, wt), a = k * 2 * Math.PI / 3; vx += i * Math.cos(a); vy += i * Math.sin(a); });
    arrow(g, cx, cy, cx + vx * R * 0.55, cy - vy * R * 0.55, C.copper, 3);
    label(g, 'Resultant MMF (fundamental)', cx, N ? cy + R + 26 : H - 8, C.muted, 'center');
    // MMF vs angle
    var px = N ? 34 : cx + R + 55, pw = N ? W - 44 : (W - px - 30) * 0.62, py = N ? 240 : 22, ph = N ? 150 : H - 62;
    var F = frame(g, px, py, pw, ph, [0, 360], [-2.2, 2.2], { xl: 'Position around air gap (degrees)', title: 'Air-gap MMF',
      xt: [[0, '0'], [90, '90'], [180, '180'], [270, '270'], [360, '360']] });
    curve(g, function (x) { return mmf(x * Math.PI / 180); }, F, 0, 360, 360, C.navy, 2.2);
    // currents vs time
    var tx = N ? 34 : px + pw + 30, tw = N ? W - 44 : W - tx - 15, ty = N ? py + ph + 62 : py, th2 = N ? 120 : ph;
    var F2 = frame(g, tx, ty, tw, th2, [0, 1], [-1.2, 1.2], { xl: 'Time (cycles)', title: 'Phase currents', xt: [[0, '0'], [1, '1']] });
    for (k = 0; k < 3; k++) if (act.indexOf(k) >= 0) (function (k) { curve(g, function (x) { return cur(k, 2 * Math.PI * x); }, F2, 0, 1, 100, PH[k], 2); })(k);
    var tc = d.t % 1; g.strokeStyle = C.navy; g.lineWidth = 1; g.beginPath(); g.moveTo(F2.X(tc), ty); g.lineTo(F2.X(tc), ty + th2); g.stroke();
    return (act.length === 3 ? 'Balanced three-phase currents: the MMF has constant amplitude and <b>rotates</b>.' :
      'Single phase: the MMF is fixed in space and <b>pulsates</b>.') + ' Space harmonics: <b>' + harm.join(', ') + '</b>' +
      (harm.length > 1 && act.length === 3 ? ' (the 5th and 11th rotate backwards; the 7th and 13th forwards).' : '');
  }, true);

  /* ---------- 3. DC machine ---------- */
  Demo('demo-dc', function (w) { return w < 560 ? 270 : 300; }, function (g, W, H, d) {
    var va = d.s.va, kf = d.s.kf, Ra = 0.05, Rs = 0.03;
    var F = frame(g, 60, 20, W - 90, H - 70, [0, 2.5], [0, 2.4], { xl: 'Torque (pu)', yl: 'Speed (pu)',
      xt: [[0, '0'], [0.5, '0.5'], [1, '1'], [1.5, '1.5'], [2, '2'], [2.5, '2.5']], yt: [[0, '0'], [1, '1'], [2, '2']] });
    // shunt / separately excited: w = Va/kf - Ra*T/kf^2
    curve(g, function (T) { return va / kf - Ra * T / (kf * kf); }, F, 0, 2.5, 100, C.teal, 2.5);
    // series: phi = Ia (pu, unsaturated), T = Ia^2, w = (Va - Ia(Ra+Rs))/Ia
    curve(g, function (T) { var I = Math.sqrt(Math.max(T, 0.01)); return Math.min(2.4, (va - I * (Ra + Rs)) / I); }, F, 0.17, 2.5, 120, C.copper, 2.5);
    label(g, 'Shunt / separately excited', F.X(1.35), F.Y(va / kf - Ra * 1.35 / (kf * kf)) - 8, C.teal);
    label(g, 'Series', F.X(1.6), F.Y((va - Math.sqrt(1.6) * (Ra + Rs)) / Math.sqrt(1.6)) + 18, C.copper);
    return 'No-load speed (shunt) = <b>' + (va / kf).toFixed(2) + ' pu</b>. Lower armature voltage reduces speed; weaker field raises it. The series machine gives high torque at low speed but races at light load.';
  }, false);

  /* ---------- 4. Synchronous power-angle ---------- */
  Demo('demo-sync', function (w) { return w < 560 ? 490 : 320; }, function (g, W, H, d) {
    var N = W < 560;
    var E = d.s.ef, dl = d.s.dl * Math.PI / 180, X = d.s.xs, V = 1;
    // phasors (generator): E = V + jX I  => I = (E - V)/(jX)
    var Er = E * Math.cos(dl), Ei = E * Math.sin(dl);
    var Ir = Ei / X, Ii = -(Er - V) / X;
    var P = V * E * Math.sin(dl) / X, Q = (V * E * Math.cos(dl) - V * V) / X;
    var S = Math.hypot(P, Q), pf = S ? P / S : 1;
    // phasor diagram (auto-scaled to stay inside its box)
    var Im = Math.hypot(Ir, Ii), ks = Im > 1.2 ? 1.2 / Im : 0.9, Jr = Ir * ks, Ji = Ii * ks;
    var top = Math.max(Ei, Ji, 0.3), bot = Math.min(Ei, Ji, 0), left = Math.min(Er, Jr, 0), right = Math.max(Er, Jr, V);
    var bw = N ? W : W * 0.38, bh = N ? 210 : H, sc = Math.min(110, (bh - 60) / (top - bot + 0.2), (bw - 40) / (right - left + 0.3));
    var ox = 30 - left * sc, oy = 34 + top * sc;
    var P2 = function (r, i) { return [ox + r * sc, oy - i * sc]; };
    g.strokeStyle = C.grid; g.beginPath(); g.moveTo(ox + left * sc - 10, oy); g.lineTo(ox + right * sc + 10, oy); g.stroke();
    var v = P2(V, 0), e = P2(Er, Ei), ia = P2(Jr, Ji);
    arrow(g, ox, oy, v[0], v[1], C.navy, 2.5); label(g, 'V', v[0] + 4, v[1] + 14, C.navy);
    arrow(g, ox, oy, e[0], e[1], C.copper, 2.5); label(g, 'Ef', e[0] + 5, e[1] - 4, C.copper);
    arrow(g, v[0], v[1], e[0], e[1], C.teal, 2); label(g, 'jXs\u00b7I', (v[0] + e[0]) / 2 + 6, (v[1] + e[1]) / 2, C.teal);
    arrow(g, ox, oy, ia[0], ia[1], C.c, 2); label(g, 'I', ia[0] + 5, ia[1] + 4, C.c);
    label(g, 'Phasor diagram (I not to scale)', bw / 2, 16, C.navy, 'center');
    // P-delta curve
    var px = N ? 46 : bw + 50, pww = W - px - (N ? 12 : 20), py2 = N ? 236 : 22, ph2 = N ? H - py2 - 48 : H - 70;
    var Pm = 2.2;
    var F = frame(g, px, py2, pww, ph2, [-60, 180], [-Pm, Pm], { xl: 'Load angle δ (degrees)', yl: 'P (pu)', title: 'Power–angle curve',
      xt: [[-60, '-60'], [0, '0'], [90, '90'], [180, '180']], yt: [[-2, '-2'], [0, '0'], [2, '2']] });
    curve(g, function (x) { return V * E * Math.sin(x * Math.PI / 180) / X; }, F, -60, 180, 200, C.copper, 2.2);
    g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(d.s.dl), F.Y(P), 5, 0, 2 * Math.PI); g.fill();
    var mode = P >= 0 ? 'generating' : 'motoring', qm = Q >= 0 ? 'supplying' : 'absorbing';
    var warn = d.s.dl > 90 ? ' <span style="color:#c0392b">Beyond the stability limit (δ &gt; 90&deg;).</span>' : '';
    return 'P = <b>' + P.toFixed(2) + ' pu</b> (' + mode + '), Q = <b>' + Q.toFixed(2) + ' pu</b> (' + qm + ' reactive power), |I| = <b>' +
      Math.hypot(Ir, Ii).toFixed(2) + ' pu</b>, pf = <b>' + Math.abs(pf).toFixed(2) + '</b>. P<sub>max</sub> = ' + (V * E / X).toFixed(2) + ' pu.' + warn;
  }, false);

  /* ---------- 5. Induction torque-speed ---------- */
  Demo('demo-im', function (w) { return w < 560 ? 300 : 330; }, function (g, W, H, d) {
    var f = d.s.f, vf = d.s.vf, vpu = vf ? Math.min(1, f / 50) * (d.s.v) : d.s.v;
    var Vph = 400 / Math.sqrt(3) * vpu, p = 4, ws = 4 * Math.PI * f / p, ns = 120 * f / p;
    var R1 = 0.3, R2 = 0.4 * d.s.r2, k = f / 50, X1 = 0.8 * k, X2 = 0.8 * k, Xm = 25 * k;
    // Thevenin
    var zr = R1, zi = X1 + Xm, mag = Math.hypot(zr, zi);
    var Vth = Vph * Xm / mag;
    var dr = R1, di = X1 + Xm, dd = dr * dr + di * di;     // Zth = jXm(R1+jX1)/(R1+j(X1+Xm))
    var nr = -Xm * X1, ni = Xm * R1;
    var Rth = (nr * dr + ni * di) / dd, Xth = (ni * dr - nr * di) / dd;
    var T = function (s) { if (Math.abs(s) < 1e-6) return 0; var r = R2 / s; return 3 * Vth * Vth * r / (ws * ((Rth + r) * (Rth + r) + (Xth + X2) * (Xth + X2))); };
    var Tref = 3 * Math.pow(400 / Math.sqrt(3), 2) / (2 * (4 * Math.PI * 50 / 4) * (0.3 + Math.hypot(0.3, 1.6))) * 1.15;
    var nmax = 2 * 1500 * 60 / 50 / 1.2;
    var F = frame(g, 70, 20, W - 100, H - 72, [-0.4 * 1800, 1.0 * 3600 / 2 * 1.4], [-1.4 * Tref, 1.4 * Tref], {
      xl: 'Speed (rpm)', yl: 'Torque (N·m)', xt: [[-500, '-500'], [0, '0'], [1000, '1000'], [1500, '1500'], [2000, '2000'], [2500, '2500']],
      yt: [[-Math.round(Tref), String(-Math.round(Tref))], [0, '0'], [Math.round(Tref), String(Math.round(Tref))]] });
    var lo = -720, hi = 2520;
    curve(g, function (n) { return T((ns - n) / ns); }, F, lo, hi, 500, C.copper, 2.4);
    // synchronous speed marker
    g.strokeStyle = C.teal; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(F.X(ns), 20); g.lineTo(F.X(ns), H - 52); g.stroke(); g.setLineDash([]);
    label(g, 'nₛ = ' + ns.toFixed(0), F.X(ns) + 4, 34, C.teal);
    // region labels
    label(g, 'Braking', F.X(-400), F.Y(1.2 * Tref), C.muted); label(g, 'Motoring', F.X(Math.max(60, ns * 0.35)), F.Y(1.2 * Tref), C.muted);
    if (ns < 2200) label(g, 'Generating', F.X(Math.min(hi - 300, ns + 80)), F.Y(-1.2 * Tref), C.muted);
    var Zx = Math.hypot(Rth, Xth + X2), sm = R2 / Zx, Tm = 3 * Vth * Vth / (2 * ws * (Rth + Zx));
    var nm = ns * (1 - sm);
    g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(nm), F.Y(Tm), 5, 0, 2 * Math.PI); g.fill();
    return 'Supply: <b>' + (Vph * Math.sqrt(3)).toFixed(0) + ' V, ' + f + ' Hz</b>; n<sub>s</sub> = <b>' + ns.toFixed(0) + ' rpm</b>. Maximum torque <b>' +
      Tm.toFixed(0) + ' N&middot;m</b> at slip ' + sm.toFixed(2) + ' (' + nm.toFixed(0) + ' rpm). Starting torque <b>' + T(1).toFixed(0) + ' N&middot;m</b>.';
  }, false);

  /* ---------- 6. Reluctance and PM torque ---------- */
  Demo('demo-rel', function (w) { return w < 560 ? 310 : 300; }, function (g, W, H, d) {
    var lm = d.s.lm, sal = d.s.sal, I = d.s.ii, Ld = 0.25, Lq = Ld * sal;
    var Tm = function (b) { return lm * I * Math.cos(b); };
    var Tr = function (b) { return (Ld - Lq) * (-I * Math.sin(b)) * (I * Math.cos(b)); };
    var Tt = function (b) { return Tm(b) + Tr(b); };
    var best = 0, bv = -1e9; for (var a = 0; a <= 90; a += 0.5) { var v = Tt(a * Math.PI / 180); if (v > bv) { bv = v; best = a; } }
    var ymax = Math.max(0.5, 1.15 * bv, 1.1 * lm * I, 1.1 * Math.abs(Lq - Ld) * I * I / 2);
    var nr = W < 560;
    var F = frame(g, 60, 20, W - (nr ? 70 : 90), H - (nr ? 92 : 70), [0, 90], [-0.1 * ymax, ymax], { xl: 'Current angle β from q-axis (degrees)', yl: 'Torque (pu)',
      xt: [[0, '0'], [15, '15'], [30, '30'], [45, '45'], [60, '60'], [75, '75'], [90, '90']] });
    var R = function (fn) { return function (x) { return fn(x * Math.PI / 180); }; };
    curve(g, R(Tm), F, 0, 90, 180, C.teal, 2, [6, 4]);
    curve(g, R(Tr), F, 0, 90, 180, C.c, 2, [6, 4]);
    curve(g, R(Tt), F, 0, 90, 180, C.copper, 3);
    g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(best), F.Y(bv), 5, 0, 2 * Math.PI); g.fill();
    if (nr) { var ly = H - 8; label(g, '— Total', 20, ly, C.copper); label(g, '- - Magnet', 20 + (W - 40) * 0.3, ly, C.teal); label(g, '- - Reluctance', 20 + (W - 40) * 0.62, ly, C.c); }
    else { var lx = W - 210; label(g, '— Total', lx, 40, C.copper); label(g, '- - Magnet torque', lx, 58, C.teal); label(g, '- - Reluctance torque', lx, 76, C.c); }
    var kind = lm === 0 ? 'synchronous reluctance machine' : sal <= 1.05 ? 'surface PM machine' : 'interior PM / PM-assisted SynRM';
    return 'Behaves as ' + (kind.charAt(0) === 'i' ? 'an' : 'a') + ' <b>' + kind + '</b>. MTPA angle β = <b>' + best.toFixed(1) + '&deg;</b>, peak torque <b>' + bv.toFixed(2) +
      ' pu</b>. Lowering &lambda;<sub>m</sub> mimics reducing the magnetisation state of a variable-flux machine.';
  }, false);


  /* ================= POWER SYSTEMS DEMOS ================= */

  /* ---------- AC power and phasors ---------- */
  Demo('ps-ac', function (w) { return w < 560 ? 470 : 300; }, function (g, W, H, d) {
    var N = W < 560, phi = d.s.phi * Math.PI / 180, V = 1, I = 1;
    var P = V * I * Math.cos(phi), Q = V * I * Math.sin(phi);
    var pw = N ? W - 44 : W * 0.62, ph = N ? 250 : H - 62;
    var F = frame(g, 34, 22, pw, ph, [0, 2], [-2.2, 2.2], { xl: 'Time (cycles)', title: 'v(t), i(t) and p(t)',
      xt: [[0, '0'], [0.5, '0.5'], [1, '1'], [1.5, '1.5'], [2, '2']] });
    var s2 = Math.SQRT2;
    curve(g, function (t) { return s2 * V * Math.cos(2 * Math.PI * t); }, F, 0, 2, 300, C.navy, 2);
    curve(g, function (t) { return s2 * I * Math.cos(2 * Math.PI * t - phi); }, F, 0, 2, 300, C.c, 2);
    curve(g, function (t) { return 2 * V * I * Math.cos(2 * Math.PI * t) * Math.cos(2 * Math.PI * t - phi); }, F, 0, 2, 300, C.copper, 2.4);
    g.setLineDash([5, 4]); g.strokeStyle = C.copper; g.lineWidth = 1.2; g.beginPath(); g.moveTo(F.X(0), F.Y(P)); g.lineTo(F.X(2), F.Y(P)); g.stroke(); g.setLineDash([]);
    label(g, 'v', F.X(0.02) + 2, F.Y(1.5), C.navy); label(g, 'i', F.X(0.02) + 14, F.Y(1.5), C.c); label(g, 'p', F.X(0.02) + 24, F.Y(1.5), C.copper);
    label(g, 'P (average)', F.X(0.03), F.Y(P) + 14, C.copper);
    // power triangle
    var bx = N ? 60 : 34 + pw + 50, by = N ? 22 + ph + 70 : 60, sz = N ? Math.min(110, W / 3) : Math.min(120, W - bx - 40);
    var px0 = bx, py0 = by + sz * 0.6;
    var pX = px0 + P * sz, qY = py0 - Q * sz;
    g.fillStyle = 'rgba(181,101,43,.08)'; g.beginPath(); g.moveTo(px0, py0); g.lineTo(pX, py0); g.lineTo(pX, qY); g.closePath(); g.fill();
    arrow(g, px0, py0, pX, py0, C.teal, 2.5); arrow(g, pX, py0, pX, qY, C.c, 2.5); arrow(g, px0, py0, pX, qY, C.copper, 2.5);
    label(g, 'P', (px0 + pX) / 2, py0 + 16, C.teal, 'center'); label(g, 'Q', pX + 6, (py0 + qY) / 2 + 4, C.c); label(g, 'S', (px0 + pX) / 2 - 12, (py0 + qY) / 2 - 4, C.copper, 'right');
    label(g, 'Power triangle', bx + sz / 2, by - 22, C.navy, 'center');
    var kind = Math.abs(d.s.phi) < 1 ? 'unity power factor' : d.s.phi > 0 ? 'lagging (inductive load absorbs Q)' : 'leading (capacitive load supplies Q)';
    return 'P = <b>' + P.toFixed(2) + ' pu</b>, Q = <b>' + Q.toFixed(2) + ' pu</b>, S = <b>1.00 pu</b>, power factor = <b>' + Math.cos(phi).toFixed(2) + '</b>, ' + kind + '.';
  }, false);

  /* ---------- Two-bus power transfer ---------- */
  Demo('ps-2bus', function (w) { return w < 560 ? 470 : 300; }, function (g, W, H, d) {
    var N = W < 560, V1 = d.s.v1, V2 = d.s.v2, dl = d.s.d * Math.PI / 180, X = d.s.x, R = d.s.rx * X;
    // S12 = V1 * conj((V1 - V2)/Z)
    var zr = R, zi = X, z2 = zr * zr + zi * zi;
    function flow(Va, ta, Vb, tb) {
      var dr = Va * Math.cos(ta) - Vb * Math.cos(tb), di = Va * Math.sin(ta) - Vb * Math.sin(tb);
      var Ir = (dr * zr + di * zi) / z2, Ii = (di * zr - dr * zi) / z2;
      var vr = Va * Math.cos(ta), vi = Va * Math.sin(ta);
      return { P: vr * Ir + vi * Ii, Q: vi * Ir - vr * Ii };
    }
    var s1 = flow(V1, dl, V2, 0), s2 = flow(V2, 0, V1, dl);
    var loss = s1.P + s2.P;
    // bus diagram
    var top = 30, bw = N ? W : W * 0.42, bx1 = 30, bx2 = bw - 30, yb = top + 50;
    g.strokeStyle = C.navy; g.lineWidth = 5; g.beginPath(); g.moveTo(bx1, yb - 30); g.lineTo(bx1, yb + 30); g.moveTo(bx2, yb - 30); g.lineTo(bx2, yb + 30); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(bx1, yb); g.lineTo(bx2, yb); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = C.navy; g.fillRect((bx1 + bx2) / 2 - 34, yb - 10, 68, 20); g.strokeRect((bx1 + bx2) / 2 - 34, yb - 10, 68, 20);
    label(g, 'R + jX', (bx1 + bx2) / 2, yb + 4, C.navy, 'center');
    label(g, 'Bus 1  ' + V1.toFixed(2) + '∠' + d.s.d + '°', bx1, top - 6, C.navy);
    label(g, 'Bus 2  ' + V2.toFixed(2) + '∠0°', bx2, top - 6, C.navy, 'right');
    var dir = s1.P >= 0 ? 1 : -1, ax = (bx1 + bx2) / 2;
    arrow(g, ax - dir * 50, yb + 34, ax + dir * 50, yb + 34, C.copper, 3);
    label(g, 'P = ' + Math.abs(s1.P).toFixed(2) + ' pu', ax, yb + 56, C.copper, 'center');
    label(g, 'Sending: P₁ = ' + s1.P.toFixed(2) + ', Q₁ = ' + s1.Q.toFixed(2), bx1, yb + 84, C.ink);
    label(g, 'Receiving: P₂ = ' + (-s2.P).toFixed(2) + ', Q₂ = ' + (-s2.Q).toFixed(2), bx1, yb + 102, C.ink);
    // P-delta curve
    var px = N ? 46 : bw + 50, py = N ? 210 : 22, pw = W - px - (N ? 12 : 20), ph = N ? H - py - 48 : H - 70;
    var ymax = 1.25 * V1 * V2 / Math.sqrt(z2) + 0.2;
    var F = frame(g, px, py, pw, ph, [-30, 180], [-ymax * 0.4, ymax], { xl: 'Angle δ (degrees)', yl: 'P₁ (pu)', title: 'Sending-end power vs angle',
      xt: [[0, '0'], [45, '45'], [90, '90'], [135, '135'], [180, '180']] });
    curve(g, function (a) { return flow(V1, a * Math.PI / 180, V2, 0).P; }, F, -30, 180, 200, C.copper, 2.2);
    g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(d.s.d), F.Y(s1.P), 5, 0, 2 * Math.PI); g.fill();
    return 'Power sent <b>' + s1.P.toFixed(3) + ' pu</b>, received <b>' + (-s2.P).toFixed(3) + ' pu</b>, line loss <b>' + loss.toFixed(3) +
      ' pu</b>. Reactive power at bus 1: <b>' + s1.Q.toFixed(3) + ' pu</b>. Raising V<sub>1</sub> above V<sub>2</sub> mainly increases reactive flow; raising &delta; mainly increases real flow.';
  }, false);

  /* ---------- Frequency response and inertia ---------- */
  Demo('ps-freq', function (w) { return w < 560 ? 300 : 320; }, function (g, W, H, d) {
    var Hh = d.s.h, R = d.s.r / 100, dP = d.s.dp / 100, Tg = d.s.tg, D = 1, f0 = 50, bess = d.s.bess;
    var dt = 0.005, T = 30, n = Math.round(T / dt), df = 0, pm = 0, pb = 0, out = [], nad = 0, tn = 0;
    for (var k = 0; k <= n; k++) {
      var t = k * dt, load = t >= 1 ? dP : 0;
      if (k % 10 === 0) out.push([t, f0 * (1 + df)]);
      if (df < nad) { nad = df; tn = t; }
      var dpm = (-df / R - pm) / Tg;
      var pbt = bess ? Math.max(-0.05, Math.min(0.05, -df / 0.01)) : 0, dpb = (pbt - pb) / 0.15;
      var ddf = (pm + pb - load - D * df) / (2 * Hh);
      df += ddf * dt; pm += dpm * dt; pb += dpb * dt;
    }
    var fmin = Math.min(49, f0 * (1 + nad) - 0.1);
    var F = frame(g, 72, 20, W - 92, H - 70, [0, 30], [fmin, 50.15], { xl: 'Time (s)', yl: 'Frequency (Hz)',
      xt: [[0, '0'], [5, '5'], [10, '10'], [15, '15'], [20, '20'], [25, '25'], [30, '30']],
      yt: [[50, '50.0'], [Math.round((50 + fmin) / 2 * 10) / 10, (Math.round((50 + fmin) / 2 * 10) / 10).toFixed(1)], [Math.ceil(fmin * 10) / 10, (Math.ceil(fmin * 10) / 10).toFixed(1)]] });
    g.beginPath(); g.strokeStyle = C.copper; g.lineWidth = 2.4;
    out.forEach(function (p, i) { if (i) g.lineTo(F.X(p[0]), F.Y(p[1])); else g.moveTo(F.X(p[0]), F.Y(p[1])); }); g.stroke();
    var fn = f0 * (1 + nad);
    g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(tn), F.Y(fn), 5, 0, 2 * Math.PI); g.fill();
    label(g, 'Nadir ' + fn.toFixed(2) + ' Hz', F.X(tn) + 8, F.Y(fn) + 14, C.navy);
    if (49.2 > fmin) { g.strokeStyle = C.a; g.setLineDash([5, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(F.X(0), F.Y(49.2)); g.lineTo(F.X(30), F.Y(49.2)); g.stroke(); g.setLineDash([]);
      label(g, 'Indicative load-shedding threshold', F.X(29.5), F.Y(49.2) - 5, C.a, 'right'); }
    var rocof = dP / (2 * Hh) * f0, fss = f0 * (1 - dP / (D + 1 / R));
    return 'Initial RoCoF <b>' + rocof.toFixed(2) + ' Hz/s</b>, nadir <b>' + fn.toFixed(2) + ' Hz</b> at ' + (tn - 1).toFixed(1) +
      ' s after the trip, settling frequency <b>' + fss.toFixed(2) + ' Hz</b>.' + (bess ? ' Battery response (up to 5% of system power, reaching full output within about half a second) raises the nadir.' : '');
  }, false);

  /* ---------- Equal-area criterion ---------- */
  Demo('ps-eac', function (w) { return w < 560 ? 300 : 320; }, function (g, W, H, d) {
    var P1 = 2.0, P2 = d.s.k2 * P1, P3 = d.s.k3 * P1, Pm = d.s.pm, dc = d.s.dc * Math.PI / 180;
    var F = frame(g, 56, 20, W - 76, H - 70, [0, 180], [0, 2.2], { xl: 'Rotor angle δ (degrees)', yl: 'Power (pu)',
      xt: [[0, '0'], [30, '30'], [60, '60'], [90, '90'], [120, '120'], [150, '150'], [180, '180']], yt: [[0, '0'], [1, '1'], [2, '2']] });
    var r = function (x) { return x * Math.PI / 180; }, dgv = function (x) { return x * 180 / Math.PI; };
    if (Pm >= P3) {
      curve(g, function (x) { return P1 * Math.sin(r(x)); }, F, 0, 180, 180, C.navy, 2);
      curve(g, function (x) { return P3 * Math.sin(r(x)); }, F, 0, 180, 180, C.teal, 2);
      return '<span style="color:#c0392b">Mechanical power exceeds the post-fault transfer limit: no stable operating point exists after the fault.</span>';
    }
    var d0 = Math.asin(Math.min(1, Pm / P1)), dm = Math.PI - Math.asin(Pm / P3);
    // shaded areas
    var shade = function (a, b, top, bot, col) { g.fillStyle = col; g.beginPath(); var nn = 80, i, x;
      for (i = 0; i <= nn; i++) { x = a + (b - a) * i / nn; var y = top(x); if (i) g.lineTo(F.X(dgv(x)), F.Y(y)); else g.moveTo(F.X(dgv(x)), F.Y(y)); }
      for (i = nn; i >= 0; i--) { x = a + (b - a) * i / nn; g.lineTo(F.X(dgv(x)), F.Y(bot(x))); } g.closePath(); g.fill(); };
    var dcc = Math.max(d0, Math.min(dc, dm));
    shade(d0, dcc, function () { return Pm; }, function (x) { return P2 * Math.sin(x); }, 'rgba(192,57,43,.25)');
    shade(dcc, dm, function (x) { return P3 * Math.sin(x); }, function () { return Pm; }, 'rgba(29,111,120,.25)');
    curve(g, function (x) { return P1 * Math.sin(r(x)); }, F, 0, 180, 180, C.navy, 2);
    curve(g, function (x) { return P2 * Math.sin(r(x)); }, F, 0, 180, 180, C.a, 2, [5, 4]);
    curve(g, function (x) { return P3 * Math.sin(r(x)); }, F, 0, 180, 180, C.teal, 2);
    g.strokeStyle = C.copper; g.lineWidth = 2; g.beginPath(); g.moveTo(F.X(0), F.Y(Pm)); g.lineTo(F.X(180), F.Y(Pm)); g.stroke();
    g.strokeStyle = C.ink; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(F.X(dgv(dcc)), F.Y(0)); g.lineTo(F.X(dgv(dcc)), F.Y(2.1)); g.stroke(); g.setLineDash([]);
    var lx = W < 560 ? 64 : W - 190;
    label(g, '— Pre-fault', lx, 36, C.navy); label(g, '- - During fault', lx, 52, C.a); label(g, '— Post-fault', lx, 68, C.teal); label(g, '— Pm', lx, 84, C.copper);
    var A1 = Pm * (dcc - d0) + P2 * (Math.cos(dcc) - Math.cos(d0));
    var A2 = P3 * (Math.cos(dcc) - Math.cos(dm)) - Pm * (dm - dcc);
    var cc = (Pm * (dm - d0) + P3 * Math.cos(dm) - P2 * Math.cos(d0)) / (P3 - P2);
    var dcr = cc >= -1 && cc <= 1 ? dgv(Math.acos(cc)) : NaN;
    var stable = A2 >= A1;
    return 'Initial angle <b>' + dgv(d0).toFixed(1) + '&deg;</b>; accelerating area <b>' + A1.toFixed(3) + '</b>, available decelerating area <b>' +
      A2.toFixed(3) + '</b>: <b style="color:' + (stable ? '#1d6f78' : '#c0392b') + '">' + (stable ? 'stable' : 'loses synchronism') + '</b>. ' +
      (isNaN(dcr) ? '' : 'Critical clearing angle &asymp; <b>' + dcr.toFixed(1) + '&deg;</b>.');
  }, false);

  /* ---------- LV feeder voltage rise ---------- */
  Demo('ps-volt', function (w) { return w < 560 ? 300 : 320; }, function (g, W, H, d) {
    var n = 10, Vn = 230, V0 = 1.03, Rs = 0.012, Xs = 0.004;
    var pnet = (d.s.pv - d.s.ld - d.s.bs) * 1000;                  // W exported per house
    var q = d.s.vv && d.s.pv > 0 ? -Math.max(0, d.s.pv * 1000) * Math.tan(Math.acos(0.9)) : 0; // var absorbed per house
    var V = [V0], vv = V0 * Vn;
    for (var k = 1; k <= n; k++) {
      var Pthr = pnet * (n - k + 1), Qthr = q * (n - k + 1);
      vv += (Rs * Pthr + Xs * Qthr) / vv; V.push(vv / Vn);
    }
    var vmax = Math.max.apply(null, V), vmin = Math.min.apply(null, V);
    var lo = Math.min(0.9, vmin - 0.02), hi = Math.max(1.13, vmax + 0.02);
    var F = frame(g, 66, 22, W - 88, H - 72, [0, n], [lo, hi], { xl: 'House number (0 = transformer)', yl: 'Voltage (pu)',
      xt: [[0, '0'], [2, '2'], [4, '4'], [6, '6'], [8, '8'], [10, '10']], yt: [[0.9, '0.90'], [1, '1.00'], [1.1, '1.10']] });
    g.fillStyle = 'rgba(192,57,43,.08)'; g.fillRect(F.X(0), F.Y(hi), F.X(n) - F.X(0), F.Y(1.1) - F.Y(hi));
    g.strokeStyle = C.a; g.setLineDash([5, 4]); g.lineWidth = 1;
    [1.1, 0.9].forEach(function (y) { if (y >= lo) { g.beginPath(); g.moveTo(F.X(0), F.Y(y)); g.lineTo(F.X(n), F.Y(y)); g.stroke(); } });
    g.setLineDash([]); label(g, 'Upper limit +10%', F.X(n) - 4, F.Y(1.1) - 6, C.a, 'right');
    g.beginPath(); g.strokeStyle = C.copper; g.lineWidth = 2.6;
    V.forEach(function (v, i) { if (i) g.lineTo(F.X(i), F.Y(v)); else g.moveTo(F.X(i), F.Y(v)); }); g.stroke();
    V.forEach(function (v, i) { g.fillStyle = v > 1.1 || v < 0.9 ? C.a : C.navy; g.beginPath(); g.arc(F.X(i), F.Y(v), i ? 4 : 5, 0, 2 * Math.PI); g.fill(); });
    var ok = vmax <= 1.1 && vmin >= 0.9;
    return 'Net export per house <b>' + (pnet / 1000).toFixed(2) + ' kW</b>' + (q ? ', reactive absorption ' + (-q / 1000).toFixed(2) + ' kvar' : '') +
      '. Far-end voltage <b>' + V[n].toFixed(3) + ' pu (' + (V[n] * Vn).toFixed(0) + ' V)</b>: <b style="color:' + (ok ? '#1d6f78' : '#c0392b') + '">' +
      (ok ? 'within limits' : 'limit exceeded') + '</b>. Illustrative feeder: R = 12 m&Omega; and X = 4 m&Omega; per section, source 1.03 pu.';
  }, false);

  /* ---------- Harmonics ---------- */
  Demo('ps-harm', function (w) { return w < 560 ? 440 : 300; }, function (g, W, H, d) {
    var N = W < 560, wv = d.state.w || 'sq', nmax = Math.round(d.s.n);
    var coef = function (h) {        // amplitude of sine/cosine term relative to fundamental, and phase type
      if (wv === 'sq') return h % 2 ? 1 / h : 0;
      if (wv === 'tri') return h % 2 ? ((h - 1) / 2 % 2 ? -1 : 1) / (h * h) : 0;
      if (wv === 'saw') return (h % 2 ? 1 : -1) / h;
      return (h === 1 || h % 6 === 1 || h % 6 === 5) ? ((h % 12 === 5 || h % 12 === 7) ? -1 : 1) / h : 0; // 6-pulse: 6k+/-1, alternating sign pairs
    };
    var ideal = function (x) { var p = ((x % 1) + 1) % 1;
      if (wv === 'sq') return p < 0.5 ? Math.PI / 4 : -Math.PI / 4;
      if (wv === 'tri') { var tt = p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4; return tt * Math.PI * Math.PI / 8; }
      if (wv === 'saw') { var s = p < 0.5 ? p : p - 1; return s * Math.PI; }
      var a = p * 360; // 120-degree conduction blocks centred on 90 and 270
      return (a > 30 && a < 150) ? Math.PI / (2 * Math.sqrt(3)) : (a > 210 && a < 330) ? -Math.PI / (2 * Math.sqrt(3)) : 0; };
    var sum = function (x) { var s = 0; for (var h = 1; h <= nmax; h++) { var c = coef(h); if (c) s += c * Math.sin(2 * Math.PI * h * x); } return s; };
    var pw = N ? W - 44 : W * 0.6, ph = N ? 210 : H - 62;
    var F = frame(g, 34, 22, pw, ph, [0, 2], [-1.25, 1.25], { xl: 'Time (cycles)', title: 'Waveform and Fourier reconstruction', xt: [[0, '0'], [1, '1'], [2, '2']] });
    curve(g, ideal, F, 0, 2, 800, C.muted, 1.5, [4, 3]);
    curve(g, sum, F, 0, 2, 800, C.copper, 2.2);
    var sx = N ? 34 : 34 + pw + 46, sy = N ? 22 + ph + 70 : 22, sw = N ? W - 44 : W - sx - 14, sh = N ? H - sy - 48 : H - 62;
    var hmaxPlot = Math.max(15, Math.min(49, nmax));
    var F2 = frame(g, sx, sy, sw, sh, [0, hmaxPlot + 1], [0, 1.05], { xl: 'Harmonic order', title: 'Spectrum (relative to fundamental)',
      xt: [[1, '1'], [5, '5'], [7, '7'], [11, '11'], [13, '13']].filter(function (t) { return t[0] <= hmaxPlot; }) });
    var thd2 = 0, bwid = Math.max(2, sw / (hmaxPlot + 2) * 0.6);
    for (var h = 1; h <= hmaxPlot; h++) { var c = Math.abs(coef(h)); if (!c) continue;
      if (h > 1 && h <= nmax) thd2 += c * c;
      g.fillStyle = h <= nmax ? (h === 1 ? C.navy : C.copper) : '#d8d3ca';
      g.fillRect(F2.X(h) - bwid / 2, F2.Y(c), bwid, F2.Y(0) - F2.Y(c)); }
    return 'Harmonics included up to order <b>' + nmax + '</b>. THD of the reconstruction <b>' + (100 * Math.sqrt(thd2)).toFixed(1) + '%</b>.' +
      (wv === 'rect' ? ' Only orders 6k&plusmn;1 appear: triplen and even harmonics cancel in a six-pulse rectifier.' : '');
  }, false);


  /* ---------- Series compensation and SSR ---------- */
  Demo('ps-ssr', function (w) { return w < 560 ? 440 : 400; }, function (g, W, H, d) {
    var f0 = parseInt(d.state.f0 || '50', 10), k = d.s.k / 100, XL = d.s.xl, Xgr = d.s.xg, sc = d.s.sc;
    var Xg = 0.2, Xt = 0.1, Xsc = 0.25;
    var Xrec = sc ? Xgr * Xsc / (Xgr + Xsc) : Xgr, XS = Xg + Xt + XL + Xrec, Xc = k * XL;
    var fer = Xc > 0 ? f0 * Math.sqrt(Xc / XS) : 0, fr = Xc > 0 ? f0 - fer : NaN;
    var modes = f0 === 60 ? [15.71, 20.21, 25.55, 32.28] : [13.1, 16.8, 21.3, 26.9];
    var top = 24, ph = H - 166;
    var F = frame(g, 62, top, W - 84, ph, [0, 1.3 * f0], [-2, 2], { xl: 'Frequency (Hz)', yl: 'Net reactance X(f) (pu)', title: 'Net series reactance seen from the generator',
      xt: [[0, '0'], [Math.round(f0 / 4), String(Math.round(f0 / 4))], [f0 / 2, String(f0 / 2)], [Math.round(3 * f0 / 4), String(Math.round(3 * f0 / 4))], [f0, String(f0)]], yt: [[-2, '-2'], [0, '0'], [2, '2']] });
    g.save(); g.beginPath(); g.rect(62, top, W - 84, ph); g.clip();
    curve(g, function (f) { return (f / f0) * XS - (f0 / Math.max(f, 0.3)) * Xc; }, F, 0.3, 1.3 * f0, 400, C.copper, 2.4);
    g.restore();
    g.strokeStyle = C.teal; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(F.X(f0), top); g.lineTo(F.X(f0), top + ph); g.stroke(); g.setLineDash([]);
    label(g, 'f₀', F.X(f0) + 4, top + 14, C.teal);
    if (Xc > 0) { g.fillStyle = C.navy; g.beginPath(); g.arc(F.X(fer), F.Y(0), 5, 0, 2 * Math.PI); g.fill(); label(g, 'fₑᵣ = ' + fer.toFixed(1) + ' Hz', F.X(fer) + 8, F.Y(0) - 8, C.navy); }
    // rotor-frame bar
    var by = top + ph + 80, bx0 = 62, bx1 = W - 22, BX = function (f) { return bx0 + f / f0 * (bx1 - bx0); };
    label(g, 'Rotor frame: complementary frequency fᵣ = f₀ − fₑᵣ against shaft torsional modes', bx0, by - 22, C.navy);
    g.strokeStyle = C.grid; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx0, by); g.lineTo(bx1, by); g.stroke(); g.lineCap = 'butt';
    var risk = null;
    modes.forEach(function (m) {
      var near = !isNaN(fr) && Math.abs(fr - m) < 1.5; if (near) risk = m;
      g.fillStyle = near ? 'rgba(192,57,43,.18)' : 'rgba(29,111,120,.14)'; g.fillRect(BX(m - 1.5), by - 12, BX(m + 1.5) - BX(m - 1.5), 24);
      g.strokeStyle = near ? C.a : C.teal; g.lineWidth = 2; g.beginPath(); g.moveTo(BX(m), by - 12); g.lineTo(BX(m), by + 12); g.stroke();
      var alt = W < 560 && modes.indexOf(m) % 2; label(g, m.toFixed(1), BX(m), by + (alt ? 40 : 26), near ? C.a : C.teal, 'center');
    });
    [0, f0 / 2, f0].forEach(function (f) { label(g, String(f) + (f === f0 ? ' Hz' : ''), BX(f), by + 56, C.muted, 'center'); });
    if (!isNaN(fr) && fr > 0) { g.fillStyle = risk ? C.a : C.copper; g.beginPath(); g.moveTo(BX(fr), by - 14); g.lineTo(BX(fr) - 7, by - 26); g.lineTo(BX(fr) + 7, by - 26); g.closePath(); g.fill(); }
    var Xs0 = Xg + Xt + Xrec, gain = (Xs0 + XL) / (Xs0 + XL * (1 - k));
    var msg = Xc > 0 ? 'Electrical resonance f<sub>er</sub> = <b>' + fer.toFixed(1) + ' Hz</b>; rotor-frame frequency f<sub>r</sub> = <b>' + fr.toFixed(1) + ' Hz</b>. ' : 'No series compensation, so there is no subsynchronous resonance. ';
    msg += 'Maximum power transfer &times;<b>' + gain.toFixed(2) + '</b> relative to the uncompensated line. ';
    msg += risk ? '<b style="color:#c0392b">f<sub>r</sub> is within 1.5 Hz of the ' + risk + ' Hz torsional mode: high risk of torsional interaction.</b>' : (Xc > 0 ? '<b style="color:#1d6f78">f<sub>r</sub> is clear of the torsional modes shown.</b>' : '');
    msg += ' Modes: ' + (f0 === 60 ? 'IEEE First Benchmark Model (60 Hz).' : 'illustrative values for a 50 Hz unit.');
    return msg;
  }, false);

  /* ---------- Harmonic parallel resonance ---------- */
  Demo('ps-hres', function (w) { return w < 560 ? 320 : 320; }, function (g, W, H, d) {
    var Sb = 100, Ssc = d.s.ssc + d.s.scmva / 0.2, Xs = Sb / Ssc, Rs = Xs / d.s.xr, Xc = Sb / d.s.qc, RL = d.s.pl > 0 ? Sb / d.s.pl : 1e9;
    var cdiv = function (ar, ai, br, bi) { var m = br * br + bi * bi; return [(ar * br + ai * bi) / m, (ai * br - ar * bi) / m]; };
    var Yof = function (h, cap) { var zr = Rs, zi = h * Xs, m2 = zr * zr + zi * zi;
      var yr = zr / m2 + 1 / RL, yi = -zi / m2 + (cap ? h / Xc : 0); return 1 / Math.hypot(yr, yi); };
    var Z = function (h) { return Yof(h, true); };
    var Zs = function (h) { return Yof(h, false); };
    var hmax = 25, peak = 0, hp = 1; for (var h = 1; h <= hmax; h += 0.02) { var z = Z(h); if (z > peak) { peak = z; hp = h; } }
    var ymax = Math.max(peak * 1.1, Zs(hmax) * 1.2, 0.05);
    var F = frame(g, 66, 22, W - 88, H - 72, [1, hmax], [0, ymax], { xl: 'Harmonic order h', yl: '|Z| at the bus (pu, 100 MVA base)',
      xt: [[1, '1'], [5, '5'], [7, '7'], [11, '11'], [13, '13'], [17, '17'], [19, '19'], [23, '23'], [25, '25']],
      yt: [[0, '0'], [ymax / 2, (ymax / 2).toFixed(ymax < 1 ? 2 : 1)], [ymax, ymax.toFixed(ymax < 1 ? 2 : 1)]] });
    [5, 7, 11, 13].forEach(function (hh) { g.strokeStyle = 'rgba(181,101,43,.35)'; g.setLineDash([3, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(F.X(hh), 22); g.lineTo(F.X(hh), H - 50); g.stroke(); });
    g.setLineDash([]);
    curve(g, Zs, F, 1, hmax, 200, C.muted, 1.5, [5, 4]);
    curve(g, Z, F, 1, hmax, 600, C.navy, 2.4);
    g.fillStyle = C.a; g.beginPath(); g.arc(F.X(hp), F.Y(peak), 5, 0, 2 * Math.PI); g.fill();
    label(g, 'hᵣ = ' + hp.toFixed(2), F.X(hp) + 8, F.Y(peak) + 4, C.a);
    var lx = W < 560 ? 76 : W - 250; label(g, '— With capacitor bank', lx, 40, C.navy); label(g, '- - Without capacitor', lx, 56, C.muted);
    var hr = Math.sqrt(Xc / Xs), near = [5, 7, 11, 13].filter(function (x) { return Math.abs(x - hr) < 0.6; })[0];
    var amp = near ? Z(near) / Zs(near) : null;
    return 'Total fault level <b>' + Ssc.toFixed(0) + ' MVA</b>' + (d.s.scmva ? ' (condenser adds ' + (d.s.scmva / 0.2).toFixed(0) + ' MVA)' : '') +
      '; resonant order h<sub>r</sub> = &radic;(S<sub>sc</sub>/Q<sub>c</sub>) = <b>' + hr.toFixed(2) + '</b>, peak |Z| = <b>' + peak.toFixed(2) + ' pu</b>, limited mainly by load damping. ' +
      (near ? '<b style="color:#c0392b">Close to the ' + near + 'th harmonic: distortion amplified about ' + amp.toFixed(1) + '&times; compared with no capacitor.</b>' :
        '<b style="color:#1d6f78">Not close to a characteristic harmonic.</b>');
  }, false);

  redrawVisible();
  requestAnimationFrame(loop);
})();
