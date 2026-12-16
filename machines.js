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
      qa('.em-tab').forEach(function (x) { x.classList.toggle('active', x === b); });
      qa('.em-pane').forEach(function (p) { p.classList.toggle('active', p.id === b.dataset.em); });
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
    if (opt.yl) { g.save(); g.translate(x - 30, y + h / 2); g.rotate(-Math.PI / 2); g.fillStyle = C.muted; g.fillText(opt.yl, 0, 0); g.restore(); }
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

  redrawVisible();
  requestAnimationFrame(loop);
})();
