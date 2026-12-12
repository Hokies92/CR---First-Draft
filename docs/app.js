/* Commercial Ratio page controller. All numbers come from CREngine. */
(function () {
  'use strict';
  var E = window.CREngine;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s) { return document.querySelector(s); };
  var SVGNS = 'http://www.w3.org/2000/svg';

  // ---------- state ----------
  var presetKey = 'sample';
  var state = E.normalize(Object.assign({}, E.DEFAULTS, E.PRESETS.sample.values));
  var fromUrl = E.fromQuery(location.search);
  if (fromUrl) { state = fromUrl; presetKey = null; }

  // ---------- formatting ----------
  function money(x, opts) {
    opts = opts || {};
    if (x == null || !isFinite(x)) return '–';
    var sign = x < 0 ? '−' : (opts.sign && x > 0 ? '+' : '');
    var a = Math.abs(x);
    var s = a >= 1000 ? '$' + (a / 1000).toFixed(2) + 'B' : '$' + a.toFixed(a >= 100 ? 0 : 1) + 'M';
    return sign + s;
  }
  function pct(x, opts) {
    opts = opts || {};
    if (x == null || !isFinite(x)) return '–';
    var sign = x < 0 ? '−' : (opts.sign && x > 0 ? '+' : '');
    var d = opts.d != null ? opts.d : (Math.abs(x) < 0.1 ? 1 : 0);
    return sign + Math.abs(x * 100).toFixed(d) + '%';
  }
  function dollars(x, d, sign) {
    if (x == null || !isFinite(x)) return '–';
    var s = x < 0 ? '−' : (sign && x > 0 ? '+' : '');
    return s + '$' + Math.abs(x).toFixed(d == null ? 2 : d);
  }
  function fixed(x, d) { return x == null || !isFinite(x) ? '–' : x.toFixed(d == null ? 2 : d); }
  function zoneName(z) { return { leaking: 'Leaking', balanced: 'Balanced', underinvesting: 'Underinvesting', unknown: 'n/a' }[z]; }

  // ---------- count-up animation ----------
  var tweens = new WeakMap();
  function countTo(el, value, fmt) {
    if (!el) return;
    var prev = tweens.get(el);
    var from = prev ? prev.current : value;
    if (prev && prev.raf) cancelAnimationFrame(prev.raf);
    if (reduceMotion || !isFinite(value) || !isFinite(from) || from === value) {
      el.textContent = fmt(value); tweens.set(el, { current: value }); return;
    }
    var t0 = performance.now(), dur = 650, rec = { current: from };
    tweens.set(el, rec);
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      rec.current = from + (value - from) * e;
      el.textContent = fmt(rec.current);
      if (k < 1) rec.raf = requestAnimationFrame(step); else rec.current = value;
    })(t0);
  }

  // ---------- inputs ----------
  var form = $('#inputs');
  var FIELDS = ['revenue', 'revenuePrev', 'costOfRevenue', 'salesMarketing', 'researchDev', 'generalAdmin', 'shares', 'price', 'psMultiple', 'peMultiple'];
  function writeInputs() {
    FIELDS.forEach(function (f) { form.elements[f].value = +state[f].toFixed(4); });
    form.elements.taxRatePct.value = +(state.taxRate * 100).toFixed(2);
    $('#target').value = state.targetCR;
    $('#zone-low').value = state.zoneLow;
    $('#zone-high').value = state.zoneHigh;
  }
  form.addEventListener('input', function (e) {
    var t = e.target; if (!t.name) return;
    var v = parseFloat(t.value); if (!isFinite(v)) return;
    if (t.name === 'taxRatePct') state.taxRate = v / 100; else state[t.name] = v;
    state = E.normalize(state); presetKey = null; markPreset(); render();
  });

  function buildPresets() {
    var box = $('#presets');
    Object.keys(E.PRESETS).forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = E.PRESETS[k].label; b.dataset.preset = k;
      b.addEventListener('click', function () { applyPreset(k); });
      box.appendChild(b);
    });
  }
  function applyPreset(k) {
    presetKey = k;
    var keep = { targetCR: state.targetCR, lever: state.lever, zoneLow: state.zoneLow, zoneHigh: state.zoneHigh };
    state = E.normalize(Object.assign({}, E.DEFAULTS, E.PRESETS[k].values, keep));
    writeInputs(); markPreset(); render();
  }
  function markPreset() {
    document.querySelectorAll('#presets button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.preset === presetKey));
    });
    $('#preset-note').textContent = presetKey ? E.PRESETS[presetKey].note : 'Custom figures.';
    $('#hero-company').textContent = presetKey ? E.PRESETS[presetKey].label : 'Your company';
  }
  $('#reset-btn').addEventListener('click', function () { applyPreset(presetKey || 'sample'); });

  // ---------- controls ----------
  $('#target').addEventListener('input', function (e) { state.targetCR = parseFloat(e.target.value); state = E.normalize(state); render(); });
  document.querySelectorAll('[data-lever]').forEach(function (b) {
    b.addEventListener('click', function () { state.lever = b.dataset.lever; render(); });
  });
  document.querySelectorAll('[data-lens]').forEach(function (b) {
    b.addEventListener('click', function () { state.lens = b.dataset.lens; render(); });
  });
  $('#bench-btn').addEventListener('click', function () {
    state.targetCR = +((state.zoneLow + state.zoneHigh) / 2).toFixed(2); $('#target').value = state.targetCR; render();
  });
  ['#zone-low', '#zone-high'].forEach(function (id) {
    $(id).addEventListener('input', function () {
      var lo = parseFloat($('#zone-low').value), hi = parseFloat($('#zone-high').value);
      if (isFinite(lo)) state.zoneLow = Math.max(0.05, lo);
      if (isFinite(hi)) state.zoneHigh = hi;
      state = E.normalize(state); render();
    });
  });
  function syncToggles() {
    document.querySelectorAll('[data-lever]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.lever === state.lever)); });
    document.querySelectorAll('[data-lens]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.lens === state.lens)); });
  }

  // ---------- share / csv ----------
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 2200); }
  $('#share-btn').addEventListener('click', function () {
    var url = location.origin + location.pathname + '?' + E.toQuery(state);
    history.replaceState(null, '', '?' + E.toQuery(state));
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Scenario link copied'); }, function () { toast('Link is in the address bar'); });
    else toast('Link is in the address bar');
  });
  $('#csv-btn').addEventListener('click', function () {
    var rows = [['Line item ($M)', 'Current', 'At target CR ' + state.targetCR.toFixed(2), 'Change']];
    E.incomeStatement(state).forEach(function (r) { rows.push([r[0], r[1].toFixed(2), r[2].toFixed(2), (r[2] - r[1]).toFixed(2)]); });
    var csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'commercial-ratio-scenario.csv'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // ---------- SVG helpers ----------
  function el(tag, attrs, parent, text) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }

  // ---------- geometry chart (tweened) ----------
  var geo = $('#geo');
  var G = { W: 600, H: 470, L: 62, R: 24, T: 20, B: 48 };
  var geoNow = null, geoRaf = null;

  function geoTarget() {
    var s = E.scenario(state), b = s.baseline, i = b.inputs, w = E.waste(state);
    var tx, ty;
    if (i.lever === 'revenue') { tx = i.salesMarketing; ty = s.newGrowth; } else { tx = s.newSM; ty = b.growth; }
    var D = Math.max(i.salesMarketing, Math.max(b.growth, 0), ty, tx, 1) * 1.18;
    return { S: i.salesMarketing, Gr: b.growth, tx: tx, ty: ty, D: D, low: i.zoneLow, high: i.zoneHigh, t: i.targetCR,
      lever: i.lever, wasted: w.wasted, dRev: s.deltaRevenue, saved: -s.deltaSM, cr: b.cr };
  }
  function animateGeo() {
    var target = geoTarget();
    if (!geoNow || reduceMotion) { geoNow = target; drawGeo(geoNow); return; }
    if (geoRaf) cancelAnimationFrame(geoRaf);
    var from = Object.assign({}, geoNow), t0 = performance.now(), dur = 600;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), cur = Object.assign({}, target);
      ['S', 'Gr', 'tx', 'ty', 'D', 'low', 'high', 't'].forEach(function (f) { cur[f] = from[f] + (target[f] - from[f]) * e; });
      geoNow = cur; drawGeo(cur);
      if (k < 1) geoRaf = requestAnimationFrame(step);
    })(t0);
  }
  function drawGeo(g) {
    while (geo.firstChild && geo.lastChild.nodeName !== 'desc') geo.removeChild(geo.lastChild);
    var pw = G.W - G.L - G.R, ph = G.H - G.T - G.B, size = Math.min(pw, ph);
    var ox = G.L, oy = G.T + size; // square plot so slope 1 = 45°
    var sc = size / g.D;
    var X = function (v) { return ox + v * sc; }, Y = function (v) { return oy - v * sc; };
    var rayEnd = function (m) { return m <= 1 ? [g.D, m * g.D] : [g.D / m, g.D]; };
    var poly = function (pts, fill) { el('polygon', { points: pts.map(function (p) { return X(p[0]) + ',' + Y(p[1]); }).join(' '), fill: fill }, geo); };
    var pl = rayEnd(g.low), ph2 = rayEnd(g.high);
    var leakPts = [[0, 0], [g.D, 0]]; if (g.low > 1) leakPts.push([g.D, g.D]); leakPts.push(pl);
    var balPts = [[0, 0], pl]; if (g.low < 1 && g.high > 1) balPts.push([g.D, g.D]); balPts.push(ph2);
    var underPts = [[0, 0], ph2]; if (g.high < 1) underPts.push([g.D, g.D]); underPts.push([0, g.D]);
    poly(leakPts, 'rgba(251,113,133,0.10)');
    poly(balPts, 'rgba(52,211,153,0.12)');
    poly(underPts, 'rgba(251,191,36,0.08)');

    // grid + axes
    var step = niceStep(g.D / 5);
    for (var v = step; v < g.D; v += step) {
      el('line', { x1: X(v), y1: Y(0), x2: X(v), y2: Y(g.D), stroke: 'rgba(255,255,255,0.04)' }, geo);
      el('line', { x1: X(0), y1: Y(v), x2: X(g.D), y2: Y(v), stroke: 'rgba(255,255,255,0.04)' }, geo);
      el('text', { x: X(v), y: Y(0) + 16, 'text-anchor': 'middle' }, geo, '$' + Math.round(v));
      el('text', { x: X(0) - 8, y: Y(v) + 4, 'text-anchor': 'end' }, geo, '$' + Math.round(v));
    }
    el('line', { x1: X(0), y1: Y(0), x2: X(g.D), y2: Y(0), class: 'axis' }, geo);
    el('line', { x1: X(0), y1: Y(0), x2: X(0), y2: Y(g.D), class: 'axis' }, geo);
    el('text', { x: X(g.D / 2), y: Y(0) + 36, 'text-anchor': 'middle' }, geo, 'Sales & marketing spend ($M)');
    el('text', { x: 16, y: Y(g.D / 2), 'text-anchor': 'middle', transform: 'rotate(-90 16 ' + Y(g.D / 2) + ')' }, geo, 'Revenue growth ($M)');

    // 45° reference (CR = 1)
    el('line', { x1: X(0), y1: Y(0), x2: X(g.D), y2: Y(g.D), stroke: 'rgba(255,255,255,0.18)', 'stroke-dasharray': '2 5' }, geo);
    el('text', { x: X(g.D) - 4, y: Y(g.D) + 14, 'text-anchor': 'end' }, geo, 'CR 1.0 · 45°');
    // zone labels
    var lbl = function (m, txt, color) { var p = rayEnd(m); el('text', { x: X(p[0]) - 6, y: Y(p[1]) + (m <= 1 ? -6 : 14), 'text-anchor': 'end', fill: color, style: 'fill:' + color }, geo, txt); };
    lbl(g.low, 'CR ' + g.low.toFixed(2), '#fb7185');
    lbl(g.high, 'CR ' + g.high.toFixed(2), '#fbbf24');

    // target ray
    var pt = rayEnd(g.t);
    el('line', { x1: X(0), y1: Y(0), x2: X(pt[0]), y2: Y(pt[1]), stroke: '#2dd4bf', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, geo);
    el('text', { x: X(pt[0]) - 6, y: Y(pt[1]) - 6, 'text-anchor': 'end', class: 'lbl-strong', style: 'fill:#2dd4bf' }, geo, 'Target ' + g.t.toFixed(2));

    // angle arc for current CR
    if (g.Gr > 0 && g.S > 0) {
      var th = Math.atan2(g.Gr, g.S), r = 46;
      el('path', { d: 'M' + (X(0) + r) + ',' + Y(0) + ' A' + r + ',' + r + ' 0 0 0 ' + (X(0) + r * Math.cos(th)) + ',' + (Y(0) - r * Math.sin(th)), fill: 'none', stroke: '#6aa8ff', 'stroke-width': 1.5 }, geo);
      el('text', { x: X(0) + r + 6, y: Y(0) - 8 }, geo, Math.round(th * 180 / Math.PI) + '°');
    }

    // gap segment
    var gapColor = g.lever === 'revenue' ? '#2dd4bf' : '#fb7185';
    if (Math.abs(g.tx - g.S) > 1e-6 || Math.abs(g.ty - g.Gr) > 1e-6) {
      el('line', { x1: X(g.S), y1: Y(g.Gr), x2: X(g.tx), y2: Y(g.ty), stroke: gapColor, 'stroke-width': 3, 'stroke-linecap': 'round' }, geo);
      el('circle', { cx: X(g.tx), cy: Y(g.ty), r: 6, fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2 }, geo);
      var mx = (X(g.S) + X(g.tx)) / 2, my = (Y(g.Gr) + Y(g.ty)) / 2;
      var txt = g.lever === 'revenue' ? (g.dRev >= 0 ? '+' : '−') + money(Math.abs(g.dRev)) + ' growth' : (g.saved >= 0 ? money(g.saved) + ' freed' : money(-g.saved) + ' more spend');
      el('text', { x: g.lever === 'revenue' ? mx + 10 : mx, y: g.lever === 'revenue' ? my : my - 10, 'text-anchor': g.lever === 'revenue' ? 'start' : 'middle', class: 'lbl-strong', style: 'fill:' + gapColor }, geo, txt);
    }
    // company vector
    el('line', { x1: X(0), y1: Y(0), x2: X(g.S), y2: Y(Math.max(g.Gr, 0)), stroke: '#6aa8ff', 'stroke-width': 3 }, geo);
    el('circle', { cx: X(g.S), cy: Y(g.Gr), r: 7, fill: '#6aa8ff', stroke: '#0a0f1e', 'stroke-width': 2 }, geo);
    el('text', { x: X(g.S) + 10, y: Y(g.Gr) + 18, class: 'lbl-strong' }, geo, 'You · CR ' + fixed(g.cr));
  }
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
    return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p;
  }

  // ---------- sensitivity curve ----------
  function drawSens() {
    var svg = $('#sens');
    while (svg.lastChild && svg.lastChild.nodeName !== 'title') svg.removeChild(svg.lastChild);
    var W = 900, H = 260, L = 70, R = 20, T = 16, B = 36;
    var lo = 0.1, hi = 2, pts = E.sensitivity(state, lo, hi, 76);
    var ys = pts.map(function (p) { return p.deltaMarketCap; });
    var ymin = Math.min(0, Math.min.apply(null, ys)), ymax = Math.max(0, Math.max.apply(null, ys));
    if (ymax - ymin < 1e-9) { ymax = 1; }
    var clipped = false;
    if (ymax > 0 && ymin < -ymax * 1.2) { ymin = -ymax * 1.2; clipped = true; } // keep the upside readable
    var pad = (ymax - ymin) * 0.08; ymin -= pad; ymax += pad;
    var lowY = ymin;
    var X = function (c) { return L + (c - lo) / (hi - lo) * (W - L - R); };
    var Y = function (v) { return T + (ymax - v) / (ymax - ymin) * (H - T - B); };
    // zone bands
    el('rect', { x: X(lo), y: T, width: X(state.zoneLow) - X(lo), height: H - T - B, fill: 'rgba(251,113,133,0.07)' }, svg);
    el('rect', { x: X(state.zoneLow), y: T, width: Math.max(0, X(Math.min(hi, state.zoneHigh)) - X(state.zoneLow)), height: H - T - B, fill: 'rgba(52,211,153,0.08)' }, svg);
    if (state.zoneHigh < hi) el('rect', { x: X(state.zoneHigh), y: T, width: X(hi) - X(state.zoneHigh), height: H - T - B, fill: 'rgba(251,191,36,0.06)' }, svg);
    // axes
    el('line', { x1: L, y1: Y(0), x2: W - R, y2: Y(0), stroke: 'rgba(255,255,255,0.25)' }, svg);
    [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].forEach(function (c) { el('text', { x: X(c), y: H - 14, 'text-anchor': 'middle' }, svg, c.toFixed(2)); });
    el('text', { x: L - 8, y: Y(ymax - pad) + 4, 'text-anchor': 'end' }, svg, money(ymax - pad));
    el('text', { x: L - 8, y: Y(0) + 4, 'text-anchor': 'end' }, svg, '$0');
    if (ymin + pad < -1e-6) el('text', { x: L - 8, y: Y(ymin + pad) + 4, 'text-anchor': 'end' }, svg, money(ymin + pad));
    // area + line
    var d = pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p.cr).toFixed(1) + ',' + Y(Math.max(lowY, p.deltaMarketCap)).toFixed(1); }).join(' ');
    if (clipped) el('text', { x: L + 6, y: H - B - 6 }, svg, 'Curve clipped below: very low targets imply large losses');
    el('path', { d: d + ' L' + X(hi) + ',' + Y(0) + ' L' + X(lo) + ',' + Y(0) + ' Z', fill: 'rgba(45,212,191,0.10)' }, svg);
    el('path', { d: d, fill: 'none', stroke: '#2dd4bf', 'stroke-width': 2.5 }, svg);
    // current CR marker
    var b = E.baseline(state);
    if (b.cr != null && b.cr >= lo && b.cr <= hi) {
      el('line', { x1: X(b.cr), y1: T, x2: X(b.cr), y2: H - B, stroke: '#6aa8ff', 'stroke-dasharray': '4 4' }, svg);
      el('text', { x: X(b.cr) + 6, y: T + 12, style: 'fill:#6aa8ff' }, svg, 'today ' + b.cr.toFixed(2));
    }
    // target marker
    var s = E.scenario(state);
    el('circle', { cx: X(s.targetCR), cy: Y(s.deltaMarketCap), r: 6, fill: '#2dd4bf', stroke: '#0a0f1e', 'stroke-width': 2 }, svg);
    el('text', { x: X(s.targetCR), y: Y(s.deltaMarketCap) - 12, 'text-anchor': 'middle', style: 'fill:#e8edf8;font-weight:600' }, svg, money(s.deltaMarketCap, { sign: true }));
  }

  // ---------- metric cards ----------
  function card(label, value, foot, tone) {
    return { label: label, value: value, foot: foot, tone: tone };
  }
  function renderCards(s) {
    var b = s.baseline, i = b.inputs, list = [];
    var thin = Math.abs(b.operatingMargin || 0) < 0.03; // near break-even: % changes mislead
    if (s.lever === 'revenue') list.push(card('Additional revenue, same S&M', s.deltaRevenue, pct(s.deltaRevenue / Math.max(b.growth, 1e-9), { sign: true }) + ' more growth than today'));
    else list.push(card('S&M freed, same growth', -s.deltaSM, pct(-s.deltaSM / i.salesMarketing) + ' of today’s S&M budget'));
    list.push(card('Operating income', s.deltaOpIncome, (s.deltaOpIncomePct != null && !thin ? pct(s.deltaOpIncomePct, { sign: true }) + ' vs. today · ' : '') + 'margin ' + pct(b.operatingMargin, { d: 1 }) + ' → ' + pct(s.newOperatingMargin, { d: 1 })));
    list.push(card('Earnings per share', s.deltaEPS, s.deltaEPSPct != null && !thin ? pct(s.deltaEPSPct, { sign: true }) + ' vs. today’s EPS ' + dollars(b.eps) : 'EPS ' + dollars(b.eps) + ' → ' + dollars(b.eps + s.deltaEPS) + ', after ' + pct(i.taxRate) + ' tax', 'eps'));
    list.push(card('Market value', s.deltaMarketCap, s.lensApplies ? pct(s.deltaMarketCapPct, { sign: true, d: 1 }) + ' · implied price ' + dollars(s.newPrice) : 'Revenue multiples don’t price cost savings. Switch to the earnings lens.'));
    var box = $('#cards');
    if (box.children.length !== list.length) {
      box.innerHTML = '';
      list.forEach(function () {
        var c = document.createElement('div'); c.className = 'card';
        c.innerHTML = '<div class="c-label"></div><div class="c-value"></div><div class="c-foot"></div>';
        box.appendChild(c);
      });
    }
    list.forEach(function (c, k) {
      var node = box.children[k];
      node.className = 'card ' + (c.value > 1e-9 ? 'pos' : c.value < -1e-9 ? 'neg' : '');
      node.querySelector('.c-label').textContent = c.label;
      var fmt = c.tone === 'eps' ? function (v) { return dollars(v, 3, true); } : function (v) { return money(v, { sign: true }); };
      countTo(node.querySelector('.c-value'), c.value, fmt);
      node.querySelector('.c-foot').textContent = c.foot;
    });
  }

  // ---------- ripple ----------
  function renderRipple(s) {
    var b = s.baseline, i = b.inputs, w = E.waste(state);
    var perDollarNow = b.cr, perDollarT = s.targetCR;
    var items = [
      { tag: 'Financial', title: 'P&L shape', big: pct(b.operatingMargin, { d: 1 }) + ' → ' + pct(s.newOperatingMargin, { d: 1 }),
        body: '<p>Operating margin at a CR of ' + s.targetCR.toFixed(2) + '. ' + (s.lever === 'revenue'
          ? 'New revenue arrives at a ' + pct(b.grossMargin) + ' gross margin, so ' + money(s.deltaGrossProfit) + ' of the ' + money(s.deltaRevenue) + ' reaches operating income.'
          : 'Every dollar of S&M freed drops straight to operating income, then ' + pct(1 - i.taxRate) + ' of it reaches net income.') + '</p>' },
      { tag: 'Market', title: 'Investor story', big: money(s.deltaMarketCap, { sign: true }),
        body: '<p>' + (s.lensApplies
          ? 'Using a ' + (s.lens === 'sales' ? fixed(i.psMultiple, 1) + '× revenue' : fixed(i.peMultiple, 0) + '× earnings') + ' multiple, held constant. A visible efficiency gain often re-rates the multiple itself, which this model leaves out.'
          : 'Markets that value you on revenue won’t reward this cost cut directly. Pair it with the earnings lens or the revenue lever.') + '</p>' },
      { tag: 'Operational', title: 'Commercial teams', big: dollars(perDollarNow) + ' → ' + dollars(perDollarT),
        body: '<p>Growth per S&amp;M dollar.</p><ul>' + (s.lever === 'revenue'
          ? '<li>Lift win rates and pipeline conversion rather than volume.</li><li>Price for value instead of discounting to close.</li><li>Fund the expansion motion with existing customers.</li>'
          : '<li>' + money(-s.deltaSM) + ' freed, ' + pct(-s.deltaSM / i.salesMarketing) + ' of S&amp;M.</li><li>Cut programs with no measurable path to growth first.</li><li>Reinvest a share of the savings rather than banking all of it.</li>') + '</ul>' },
      { tag: 'Strategic', title: 'Position', big: zoneName(b.zone) + ' → ' + zoneName(s.targetZone),
        body: '<p>' + ({
          leaking: 'Today ' + pct(w.wastedShareOfSpend) + ' of S&M is above what the target says growth should cost. Fix conversion before adding budget, or the extra spend leaks too.',
          balanced: 'Spend and growth are in proportion. The question is where the next dollar compounds fastest.',
          underinvesting: 'Each dollar is returning well above target. Competitors may be capturing demand you could win with more investment.',
          unknown: 'Enter S&M spend to see your position.'
        })[b.zone] + '</p>' }
    ];
    var grid = $('#ripple-grid');
    grid.innerHTML = items.map(function (it) {
      return '<article class="ripple"><div class="r-icon">' + it.tag + '</div><h3>' + it.title + '</h3><div class="r-big">' + it.big + '</div>' + it.body + '</article>';
    }).join('');
  }

  // ---------- table ----------
  function renderTable() {
    var rows = E.incomeStatement(state), subs = { 'Gross profit': 1, 'Operating income': 1, 'Net income (after tax)': 1 };
    var costRows = { 'Cost of revenue': 1, 'Sales & marketing': 1, 'Research & development': 1, 'General & administrative': 1 };
    $('#fin-table tbody').innerHTML = rows.map(function (r) {
      var d = r[2] - r[1], good = costRows[r[0]] ? d < 0 : d > 0;
      var cls = Math.abs(d) < 0.005 ? '' : (good ? 'up' : 'down');
      return '<tr class="' + (subs[r[0]] ? 'sub' : '') + '"><td>' + r[0].replace('&', '&amp;') + '</td><td>' + r[1].toFixed(2) + '</td><td>' + r[2].toFixed(2) + '</td><td class="' + cls + '">' + (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(2) + '</td></tr>';
    }).join('');
  }

  // ---------- hero + narrative ----------
  function renderHero(s) {
    var b = s.baseline, i = b.inputs, w = E.waste(state);
    var crTxt = b.cr == null ? '–' : dollars(b.cr);
    var h = $('#hero-cr'); h.textContent = crTxt;
    h.className = 'mono ' + (b.zone === 'leaking' ? 'hl' : '');
    h.style.color = b.zone === 'balanced' ? 'var(--bal)' : b.zone === 'underinvesting' ? 'var(--under)' : '';
    var sub;
    if (b.cr == null) sub = 'Enter sales & marketing spend to measure the conversion rate.';
    else if (w.wasted > 0) sub = 'Against a target CR of ' + i.targetCR.toFixed(2) + ', ' + money(w.wasted) + ' (' + pct(w.wastedShareOfSpend) + ') of last year’s commercial spend did not turn into growth. That gap is the value waiting to be recovered.';
    else sub = 'That already beats a target CR of ' + i.targetCR.toFixed(2) + '. Nothing is leaking at this benchmark, so the real question is whether you are underinvesting.';
    $('#hero-sub').textContent = sub;
    countTo($('#hero-waste'), w.wasted, function (v) { return money(v); });
    $('#hero-waste-foot').textContent = pct(w.wastedShareOfSpend) + ' of ' + money(i.salesMarketing) + ' S&M at target ' + i.targetCR.toFixed(2);
    // Hero value: best lens-consistent lever
    var alt = E.scenario(Object.assign({}, state, { lever: s.lever }));
    countTo($('#hero-value'), Math.max(0, alt.deltaMarketCap), function (v) { return money(v); });
    $('#hero-value-foot').textContent = (s.lever === 'revenue' ? 'growing more on the same spend' : 'keeping growth on less spend') + ', valued on ' + (s.lens === 'sales' ? 'revenue' : 'earnings') + (s.lensApplies ? '' : ' (no revenue effect)');
    flow.setShare(w.productiveShare == null ? 1 : w.productiveShare);
  }
  function renderPrize(s) {
    var b = s.baseline;
    var lead;
    if (s.lever === 'revenue') {
      lead = 'Moving the CR from ' + fixed(b.cr) + ' to ' + s.targetCR.toFixed(2) + ' on the same ' + money(b.inputs.salesMarketing) + ' S&M budget means ' + money(Math.abs(s.deltaRevenue)) + (s.deltaRevenue >= 0 ? ' more' : ' less') + ' revenue growth, ' + money(s.deltaNetIncome, { sign: true }) + ' in net income and ' + money(s.deltaMarketCap, { sign: true }) + ' in market value.';
    } else {
      lead = 'Delivering today’s ' + money(b.growth) + ' of growth at a CR of ' + s.targetCR.toFixed(2) + ' takes ' + money(s.newSM) + ' of S&M instead of ' + money(b.inputs.salesMarketing) + '. That is ' + money(Math.abs(s.deltaSM)) + (s.deltaSM <= 0 ? ' freed' : ' more') + ', worth ' + money(s.deltaNetIncome, { sign: true }) + ' in net income' + (s.lensApplies ? ' and ' + money(s.deltaMarketCap, { sign: true }) + ' in market value.' : '.');
    }
    $('#prize-sentence').textContent = lead;
    $('#target-out').textContent = s.targetCR.toFixed(2);
    $('#lens-note').textContent = s.lens === 'sales'
      ? 'The revenue lens fits growth companies valued on sales. It ignores profit.'
      : 'The earnings lens fits profitable companies. Both levers are valued on after-tax earnings.';
  }
  function renderEngine(s) {
    var b = s.baseline, i = b.inputs;
    countTo($('#k-cr'), b.cr == null ? NaN : b.cr, function (v) { return fixed(v); });
    var z = $('#k-zone'); z.textContent = zoneName(b.zone); z.className = 'zone-pill ' + b.zone;
    countTo($('#k-gpcr'), b.gpCR == null ? NaN : b.gpCR, function (v) { return fixed(v); });
    $('#k-smpct').textContent = pct(b.smShareOfRevenue);
    $('#k-growth').textContent = pct(b.growthPct, { sign: true });
    $('#geo-caption').textContent = 'Your vector rises at ' + (b.cr != null && b.growth > 0 ? Math.round(Math.atan(b.cr) * 180 / Math.PI) + '°' : '–') +
      '. A 45° line would mean every S&M dollar returns a dollar of growth. The ' + (s.lever === 'revenue' ? 'teal vertical segment is the extra growth the same spend buys at target.' : 'red horizontal segment is the spend the target says was not needed for today’s growth.');
    var hint = function (id, implied, entered, label) {
      var n = $(id);
      if (implied == null) { n.textContent = 'Implied ' + label + ': n/a (no positive earnings)'; n.className = 'hint' + (label === 'P/E' && state.lens === 'earnings' ? ' warn' : ''); return; }
      var off = Math.abs(entered - implied) / implied > 0.35;
      n.textContent = 'Implied by price: ' + implied.toFixed(1) + '×' + (off ? ', so the entered multiple differs a lot' : '');
      n.className = 'hint' + (off ? ' warn' : '');
    };
    hint('#hint-ps', b.impliedPS, i.psMultiple, 'P/S');
    hint('#hint-pe', b.impliedPE, i.peMultiple, 'P/E');
    $('#zc-leak').textContent = 'CR < ' + i.zoneLow.toFixed(2);
    $('#zc-bal').textContent = i.zoneLow.toFixed(2) + ' – ' + i.zoneHigh.toFixed(2);
    $('#zc-under').textContent = 'CR > ' + i.zoneHigh.toFixed(2);
  }

  function render() {
    var s = E.scenario(state);
    syncToggles();
    renderHero(s); renderEngine(s); animateGeo(); renderPrize(s); renderCards(s); drawSens(); renderRipple(s); renderTable();
  }

  // ---------- hero particle flow ----------
  var flow = (function () {
    var cv = $('#flow'), ctx = cv.getContext('2d'), parts = [], share = 0.5, w = 0, h = 0, dpr = 1, running = false;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function spawn() {
      var y0 = h * (0.35 + Math.random() * 0.3);
      return { x: w * (w > 900 ? 0.56 : 0.05) + Math.random() * 20, y: y0, vx: 1.2 + Math.random() * 1.2, vy: 0, conv: Math.random() < share, decided: false, a: 1, r: 1.6 + Math.random() * 1.6 };
    }
    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(45,212,191,0.5)';
      for (var k = 0; k < 120; k++) { var conv = k / 120 < share; ctx.fillStyle = conv ? 'rgba(45,212,191,0.55)' : 'rgba(251,113,133,0.55)'; ctx.beginPath(); ctx.arc(w * 0.6 + (k % 30) * 12, h * 0.3 + Math.floor(k / 30) * 14 + (conv ? 0 : h * 0.3), 2.5, 0, 6.3); ctx.fill(); }
    }
    function step() {
      if (parts.length < 260) for (var n = 0; n < 3; n++) parts.push(spawn());
      var split = w * (w > 900 ? 0.76 : 0.6);
      for (var k = parts.length - 1; k >= 0; k--) {
        var p = parts[k];
        if (p.x > split && !p.decided) { p.decided = true; p.vy = p.conv ? -(0.6 + Math.random() * 1.0) : (0.8 + Math.random() * 1.2); }
        if (p.decided && !p.conv) { p.vy += 0.04; p.vx *= 0.985; p.a -= 0.008; }
        if (p.decided && p.conv) { p.vx += 0.02; }
        p.x += p.vx; p.y += p.vy;
        if (p.x > w + 10 || p.y > h + 10 || p.y < -10 || p.a <= 0) parts.splice(k, 1);
      }
    }
    function tick() {
      if (!running) return;
      step();
      ctx.clearRect(0, 0, w, h);
      ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(154,167,196,0.8)';
      if (w > 900) { ctx.fillText('S&M dollars in', w * 0.56, h * 0.32); ctx.fillText('growth', w * 0.9, h * 0.2); ctx.fillText('leak', w * 0.86, h * 0.86); }
      for (var k = 0; k < parts.length; k++) {
        var p = parts[k];
        ctx.globalAlpha = Math.max(0, p.a) * 0.85;
        ctx.fillStyle = !p.decided ? '#6aa8ff' : p.conv ? '#2dd4bf' : '#fb7185';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }
    window.addEventListener('resize', function () { resize(); if (reduceMotion) drawStatic(); });
    resize();
    if (!reduceMotion) for (var warm = 0; warm < 320; warm++) step();
    // pause when hero is offscreen
    if ('IntersectionObserver' in window && !reduceMotion) {
      new IntersectionObserver(function (es) {
        var vis = es[0].isIntersecting;
        if (vis && !running) { running = true; requestAnimationFrame(tick); } else if (!vis) running = false;
      }).observe(cv);
    }
    return {
      setShare: function (s) {
        share = Math.max(0, Math.min(1, s));
        parts.forEach(function (p) { if (!p.decided) p.conv = Math.random() < share; });
        if (reduceMotion) drawStatic();
      }
    };
  })();

  // ---------- nav highlight + reveal ----------
  if ('IntersectionObserver' in window) {
    var links = document.querySelectorAll('.topbar nav a');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) links.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section').forEach(function (s) { io.observe(s); });
    var rv = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }); }, { threshold: 0.12 });
    document.querySelectorAll('.band .wrap > *').forEach(function (n) { n.classList.add('reveal'); rv.observe(n); });
  }

  // ---------- boot ----------
  buildPresets(); writeInputs(); markPreset(); render();
})();
