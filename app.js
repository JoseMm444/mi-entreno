(function () {
'use strict';
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var fmt = Core.fmt, LS = 'mi-entreno-v1';

/* ---------- estado y persistencia ---------- */
function fresh() { return { v: 1, updatedAt: 0, settings: { plan: 4, vol: 0.8, tone: 'beep', vibrate: true, fast: false, inv: JSON.parse(JSON.stringify(Core.DEF_INV)), bar: 0.5, theme: 'dark', unit: 'kg', smartRest: true, dlAuto: true }, modes: {}, notes: {}, logs: [], draft: null, edits: {}, weights: [], custom: [], hevy1: false }; }
function load() {
  var s = fresh();
  try { var raw = localStorage.getItem(LS); if (raw) { var o = JSON.parse(raw); if (o && o.v === 1) { s.settings = Object.assign(s.settings, o.settings || {}); s.modes = o.modes || {}; s.notes = o.notes || {}; s.logs = o.logs || []; s.draft = o.draft || null; s.edits = o.edits || {}; s.weights = o.weights || []; s.custom = o.custom || []; s.hevy1 = !!o.hevy1; s.updatedAt = o.updatedAt || 0; } } } catch (e) {}
  return s;
}
var S = load();
var cloud = { db: null, uid: null, ok: false, q: {}, last: '', timer: null, dt: null };
function profPayload() { return { settings: S.settings, modes: S.modes, notes: S.notes, edits: S.edits, weights: S.weights, custom: S.custom, updatedAt: S.updatedAt }; }
function cw(key, fn) { cloud.q[key] = (cloud.q[key] || Promise.resolve()).then(fn).catch(function () {}); }
function profRef() { return cloud.db.doc('data/users/' + cloud.uid + '/profile'); }
function save(touch) {
  if (touch !== false) S.updatedAt = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  if (NT.ok && S.draft) ntSync();
  if (!cloud.ok) return;
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(function () {
    var p = profPayload();
    var js = JSON.stringify(p);
    if (js !== cloud.last) { cloud.last = js; cw('profile', function () { return profRef().set(p); }); }
  }, 1500);
  clearTimeout(cloud.dt);
  cloud.dt = setTimeout(function () {
    var ref = cloud.db.doc('data/users/' + cloud.uid + '/current');
    if (S.draft) cw('draft', function () { return ref.set({ draft: S.draft, updatedAt: Date.now() }); });
  }, 2500);
}
function cloudLog(log) { if (cloud.ok) cw('log' + log.id, function () { return profRef().collection('logs').doc(log.id).set(log); }); }
function cloudDelLog(id) { if (cloud.ok) cw('log' + id, function () { return profRef().collection('logs').doc(id).delete(); }); }
function cloudDelDraft() { if (cloud.ok) cw('draft', function () { return cloud.db.doc('data/users/' + cloud.uid + '/current').delete(); }); }
function initCloud() {
  if (typeof claude === 'undefined' || !claude.use) return;
  Promise.all([claude.use('user'), claude.use('db')]).then(function (r) {
    var u = r[0], d = r[1]; if (!u || !d) return null;
    return u.id().then(function (id) { if (!id) return null; cloud.db = d; cloud.uid = id; return id; });
  }).then(function (id) {
    if (!id) return;
    var prof = profRef();
    return prof.get().then(function (snap) {
      if (snap.exists) { var c = snap.data() || {}; if ((c.updatedAt || 0) > (S.updatedAt || 0)) { S.settings = Object.assign(S.settings, c.settings || {}); S.modes = c.modes || {}; S.notes = c.notes || {}; S.edits = c.edits || S.edits; S.custom = c.custom || S.custom; S.updatedAt = c.updatedAt; } mergeW(c.weights); }
      return prof.collection('logs').orderBy('date', 'asc').limit(1000).get();
    }).then(function (qs) {
      var have = {}; S.logs.forEach(function (l) { have[l.id] = 1; });
      var inCloud = {};
      qs.docs.forEach(function (dc) { var l = dc.data(); inCloud[l.id] = 1; if (!have[l.id]) S.logs.push(l); });
      S.logs.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      cloud.ok = true;
      S.logs.forEach(function (l) { if (!inCloud[l.id]) cloudLog(l); });
      cloud.last = JSON.stringify(profPayload());
      cw('profile', function () { return prof.set(profPayload()); });
      return cloud.db.doc('data/users/' + cloud.uid + '/current').get();
    }).then(function (ds) {
      if (ds.exists && !S.draft) { var c = ds.data(); if (c && c.draft) S.draft = c.draft; }
      try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
      render();
    });
  }).catch(function () { cloud.ok = false; });
}

/* ---------- utilidades ---------- */
function plan() { return PLANS[S.settings.plan] || PLANS[4]; }
var ctxDay = null, view = { wk: false, sub: null, detail: null, edit: null, metric: 'vol', wrange: 90, resetArm: false, wdel: null, pm: 'dur', homeN: 15, coll: false };
function ex(k) { var o = ctxDay && S.edits && S.edits[ctxDay] && S.edits[ctxDay].o && S.edits[ctxDay].o[k]; return o ? Object.assign({}, EX[k], o) : EX[k]; }
function keysOf(day) { var e = S.edits && S.edits[day.id]; return e && e.ex ? e.ex : day.ex; }
function ensureEdit(id) { var day = dayOf(S.settings.plan, id); S.edits[id] = S.edits[id] || {}; var e = S.edits[id]; if (!e.ex) e.ex = day.ex.slice(); if (!e.o) e.o = {}; return e; }
function animHTML(k, cls) { var id = VID[k]; if (!id) return ''; return '<div class="anim ' + cls + '"' + (cls === 'th' ? ' data-act="vid" data-k="' + k + '"' : '') + '><img src="img/' + id + '_0.jpg" alt=""><img src="img/' + id + '_1.jpg" alt=""></div>'; }
function shortD(x) { var d = typeof x === 'number' ? new Date(x) : new Date(x + 'T12:00:00'); return d.getDate() + '/' + (d.getMonth() + 1); }
function mode(k) { return S.modes[k] || ex(k).m; }
function list(k) { return Core.reachable(mode(k) === 'pair' ? 'pair' : 'single', S.settings.inv, S.settings.bar); }
function isW(k) { var m = mode(k); return m === 'pair' || m === 'single'; }
function parseN(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; }
function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
function dateLbl(ts) { return new Date(ts).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }); }
function ytUrl(k) { var e = ex(k); var q = 'cómo hacer ' + e.n + (e.m === 'pair' || e.m === 'single' ? ' con mancuernas' : '') + ' técnica correcta'; return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); }
function toast(t) { var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
function dayOf(planId, dayId) { var p = PLANS[planId], i; if (p) for (i = 0; i < p.days.length; i++) if (p.days[i].id === dayId) return p.days[i]; for (i = 0; i < S.custom.length; i++) if (S.custom[i].id === dayId) return S.custom[i]; return null; }
function sug(k) { return Core.suggest(k, ex(k), mode(k) === 'pair' ? 'pair' : 'single', S.logs, S.settings.inv, S.settings.bar); }
function halfSplit(kg) { var h = Core.r2(kg / 2); if (h <= S.settings.bar) return null; var q = Core.solve(h, 'pair', S.settings.inv, S.settings.bar); return q.exact ? { half: h, r: q } : null; }
function discText(k, kg) {
  var one = mode(k) !== 'pair', sp = one ? halfSplit(kg) : null;
  var r = sp ? sp.r : Core.solve(kg, mode(k) === 'pair' ? 'pair' : 'single', S.settings.inv, S.settings.bar);
  if (!r.perSide.length) return 'solo la mancuerna vacía (' + fmt(S.settings.bar) + ' kg)';
  return (sp ? '2 mancuernas de ' + fmt(sp.half) + ' kg: ' : '') + r.perSide.map(function (p) { return (p.count > 1 ? p.count + '×' : '') + fmt(p.size); }).join(' + ') + ' por lado' + (r.exact ? '' : ' (≈' + fmt(r.weight) + ' kg)');
}

/* ---------- audio, vibración y temporizador ---------- */
/* notificación del entreno: ver más abajo (ntSync) */
var NT = { ok: ('serviceWorker' in navigator) && ('Notification' in window) && /^https?:$/.test(location.protocol) && location.hostname.indexOf('claude') < 0, sig: '', t: 0, al: false, rs: -1 };
var R = { end: 0, total: 0, iv: null, nodes: [], ac: null, label: '', hideT: null, wake: null };
var TONES = {
  beep: { name: 'Pitido', k: 1, p: [{ f: 880, at: 0, d: .25, t: 'sine' }, { f: 880, at: .35, d: .25, t: 'sine' }, { f: 1175, at: .7, d: .55, t: 'sine' }] },
  campana: { name: 'Campana', k: 1, p: [{ f: 523, at: 0, d: .9, t: 'triangle' }, { f: 659, at: .45, d: .9, t: 'triangle' }, { f: 784, at: .9, d: 1.2, t: 'triangle' }] },
  digital: { name: 'Digital', k: .5, p: [{ f: 1000, at: 0, d: .12, t: 'square' }, { f: 1000, at: .2, d: .12, t: 'square' }, { f: 1000, at: .4, d: .12, t: 'square' }, { f: 1400, at: .6, d: .3, t: 'square' }] }
};
function audio() {
  try {
    if (!R.ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) R.ac = new C(); }
    if (R.ac && R.ac.state === 'suspended') R.ac.resume().catch(function () {});
  } catch (e) {}
  return R.ac;
}
function cancelBeeps() { R.nodes.forEach(function (o) { try { o.stop(); } catch (e) {} }); R.nodes = []; }
function beeps(delay) {
  cancelBeeps(); var a = audio(); var vol = S.settings.vol; if (!a || vol <= 0) return;
  var tone = TONES[S.settings.tone] || TONES.beep, t0 = a.currentTime + Math.max(0, delay), peak = Math.max(0.0002, Math.pow(vol, 2) * 0.9 * tone.k);
  tone.p.forEach(function (p) {
    try {
      var o = a.createOscillator(), g = a.createGain(); o.type = p.t; o.frequency.value = p.f;
      g.gain.setValueAtTime(0.0001, t0 + p.at); g.gain.exponentialRampToValueAtTime(peak, t0 + p.at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.at + p.d);
      o.connect(g); g.connect(a.destination); o.start(t0 + p.at); o.stop(t0 + p.at + p.d + 0.05); R.nodes.push(o);
    } catch (e) {}
  });
}
function hap(p) { if (S.settings.hap === false) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
function vibrate() { if (S.settings.vibrate) { try { navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 500]); } catch (e) {} } }
function restEff(k) { var r = (S.draft && S.draft.rest && S.draft.rest[k] != null) ? S.draft.rest[k] : (ex(k).rest || 0); return S.settings.fast ? Math.min(r, 120) : r; }
function startRest(sec, label) {
  if (sec <= 0) return;
  clearTimeout(R.hideT); R.end = Date.now() + sec * 1000; R.total = sec; R.label = label || 'Descanso';
  var el = $('#rest'); el.hidden = false; el.classList.remove('ring'); $('#restLbl').textContent = R.label;
  beeps(sec); keepAlive(true); clearInterval(R.iv); R.iv = setInterval(tick, 250); tick();
  clearTimeout(R.ntT); R.ntT = setTimeout(function () { ntSync(true); }, sec * 1000 + 300); ntSync(); ntRestSw();
}
function tick() {
  if (!R.end) return;
  var left = (R.end - Date.now()) / 1000, el = $('#rest');
  if (left <= 0) {
    clearInterval(R.iv); R.end = 0; $('#restTime').textContent = '0:00'; $('#restFill').style.width = '0%'; $('#restLbl').textContent = '¡A por la siguiente serie!';
    el.classList.add('ring'); vibrate(); ntSync(true); R.hideT = setTimeout(function () { el.hidden = true; el.classList.remove('ring'); keepAlive(false); }, 7000); return;
  }
  $('#restTime').textContent = mmss(left); $('#restFill').style.width = (left / R.total * 100) + '%';
  var rs = Math.round(left); if (NT.ok && rs !== NT.rs) { NT.rs = rs; ntPost(); }
}
function stopRest() { clearTimeout(R.ntT); ntSw({ t: 'rest-stop' }); ntSync(); keepAlive(false); clearInterval(R.iv); clearTimeout(R.hideT); R.end = 0; cancelBeeps(); $('#rest').hidden = true; $('#restVolRow').hidden = true; }
function adjRest(d) { if (!R.end) return; R.end += d * 1000; R.total = Math.max(R.total, (R.end - Date.now()) / 1000); beeps(Math.max(0, (R.end - Date.now()) / 1000)); tick(); clearTimeout(R.ntT); R.ntT = setTimeout(function () { ntSync(true); }, Math.max(0, R.end - Date.now()) + 300); ntSync(); ntRestSw(); }
function wake(on) {
  try {
    if (on && navigator.wakeLock && !R.wake) navigator.wakeLock.request('screen').then(function (w) { R.wake = w; w.addEventListener('release', function () { R.wake = null; }); }).catch(function () {});
    if (!on && R.wake) { R.wake.release().catch(function () {}); R.wake = null; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () { if (!document.hidden) { tick(); if (S.draft) wake(true); } });
document.addEventListener('pointerdown', function () { audio(); }, { once: true });


function weekRange(off) { var ws = Core.weekStart(new Date()); ws.setDate(ws.getDate() + off * 7); var we = new Date(ws); we.setDate(we.getDate() + 6); return [ws, we]; }
function logsIn(a, b) { var x = Core.ymd(a), y = Core.ymd(b); return S.logs.filter(function (l) { return l.date >= x && l.date <= y; }); }
function discBlock(md, w) {
  var r = Core.solve(w, md, S.settings.inv, S.settings.bar), h = '<div class="bigw">' + fmt(r.weight) + ' kg' + (S.settings.unit === 'lb' ? ' <span class="mu sm">(' + wu(r.weight) + ')</span>' : '') + '</div>';
  if (!r.exact) {
    var lst = Core.reachable(md, S.settings.inv, S.settings.bar), up = null, i;
    for (i = 0; i < lst.length; i++) if (lst[i] > w + 1e-6) { up = lst[i]; break; }
    h += '<p class="tc dn sm">Con tus discos no se puede formar ' + fmt(w) + ' kg con los dos lados iguales. Te muestro el más cercano por debajo' + (up ? ' (el siguiente es ' + fmt(up) + ' kg)' : '') + '.</p>';
  }
  var sp = md === 'single' ? halfSplit(r.weight) : null, rr = sp ? sp.r : r, tot = sp ? sp.half : r.weight;
  if (sp) h += '<p class="tc" style="margin:2px 0 0"><b>2 mancuernas de ' + fmt(sp.half) + ' kg</b><br><span class="mu sm">una en cada mano · ' + fmt(r.weight) + ' kg en total</span></p>';
  var side = '';
  rr.perSide.forEach(function (p) { for (var j = 0; j < p.count; j++) side += '<div class="dk s' + String(p.size).replace('.', '_') + '">' + fmt(p.size) + '</div>'; });
  var ps = Core.r2((tot - S.settings.bar) / 2);
  h += '<div class="dsym"><div class="dside l">' + side + '</div><div class="dbar"></div><div class="dside r">' + side + '</div></div>';
  h += '<p class="tc sm" style="margin:2px 0 6px"><b>' + fmt(ps) + ' kg</b> en cada lado · los dos lados iguales</p>';
  if (!rr.perSide.length) h += '<p class="tc mu">Solo la mancuerna vacía</p>';
  h += '<p class="tc mu sm">La mancuerna vacía pesa ' + fmt(S.settings.bar) + ' kg.<br>' + (md === 'pair' ? 'Pon lo mismo en las dos mancuernas.' : (sp ? 'Monta las dos mancuernas iguales y sujeta una en cada mano.' : 'Una sola mancuerna, usando discos de tu inventario.')) + '<br>Rango posible: ' + fmt(r.min) + ' – ' + fmt(r.max) + ' kg.</p>';
  return h;
}
function modal(html) { var m = $('#modal'); m.innerHTML = '<div class="sheet">' + html + '</div>'; m.hidden = false; }
function closeModal() { if (typeof rnStop === 'function') rnStop(); swapFrom = null; $('#modal').hidden = true; $('#modal').innerHTML = ''; }
var swapFrom = null;
function lineChart(pts, unit) {
  if (!pts.length) return '<p class="mu tc" style="padding:26px 0;margin:0">Aún no hay datos.</p>';
  var W = 320, H = 150, pl = 12, pr = 12, pt = 20, pb = 24;
  var ys = pts.map(function (p) { return p.y; }), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), mn = lo, mx = hi;
  if (mn === mx) { mn -= 1; mx += 1; } var pd = (mx - mn) * 0.2; mn -= pd; mx += pd;
  var X = function (i) { return pts.length === 1 ? W / 2 : pl + i * (W - pl - pr) / (pts.length - 1); };
  var Y = function (v) { return pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn)); };
  var f = function (v) { return unit === 'kg' ? (S.settings.unit === 'lb' ? Math.round(wv(v)).toLocaleString('es-ES') : (v % 1 ? fmt(v) : Math.round(v).toLocaleString('es-ES'))) + ' ' + UL() : Math.round(v).toLocaleString('es-ES') + (unit ? ' ' + unit : ''); };
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Gráfica de progreso" style="display:block">';
  [lo, (lo + hi) / 2, hi].forEach(function (v) { s += '<line x1="0" x2="' + W + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" style="stroke:var(--line)" stroke-width="1" stroke-dasharray="3 4"/>'; });
  s += '<text x="2" y="' + (Y(hi) - 4).toFixed(1) + '" font-size="10" style="fill:var(--mu)">' + f(hi) + '</text>';
  if (hi !== lo) s += '<text x="2" y="' + (Y(lo) + 12).toFixed(1) + '" font-size="10" style="fill:var(--mu)">' + f(lo) + '</text>';
  var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.y).toFixed(1); }).join(' ');
  if (pts.length > 1) s += '<path d="' + d + '" fill="none" style="stroke:var(--ac)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
  pts.forEach(function (p, i) { var last = i === pts.length - 1; s += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + (last ? 5 : 3.5) + '" style="fill:var(--ac)' + (last ? ';stroke:var(--card)' : '') + '"' + (last ? ' stroke-width="2"' : '') + '/>'; });
  var lx = X(pts.length - 1), anc = lx > W - 40 ? 'end' : (lx < 40 ? 'start' : 'middle');
  s += '<text x="' + lx.toFixed(1) + '" y="' + (Y(pts[pts.length - 1].y) - 10).toFixed(1) + '" text-anchor="' + anc + '" font-size="11" font-weight="700" style="fill:var(--tx)">' + f(pts[pts.length - 1].y) + '</text>';
  s += '<text x="' + pl + '" y="' + (H - 6) + '" font-size="10" style="fill:var(--mu)">' + esc(pts[0].x) + '</text>';
  if (pts.length > 1) s += '<text x="' + (W - pr) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10" style="fill:var(--mu)">' + esc(pts[pts.length - 1].x) + '</text>';
  if (pts.length >= 5) { var mi = Math.floor(pts.length / 2); s += '<text x="' + X(mi).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" style="fill:var(--mu)">' + esc(pts[mi].x) + '</text>'; }
  return s + '</svg>';
}
function metricVal(l, m) {
  if (m === 'dur') return Math.round((l.dur || 0) / 60);
  if (m === 'reps') { var r = 0; Object.keys(l.sets).forEach(function (k) { if (EX[k] && (EX[k].m === 'time' || EX[k].m === 'cardio')) return; l.sets[k].forEach(function (s) { if (s.done) r += s.reps; }); }); return r; }
  return Math.round(logVol(l));
}
function sumHTML(k) {
  var e = ex(k), n = e.r.length; if (e.m === 'cardio') return e.min + ' min';
  var same = e.r.every(function (x) { return x === e.r[0]; }), reps = same ? e.r[0] : e.r.join('/'), kg = '';
  if (isW(k)) { var s = sug(k); kg = ' · ' + wd(s.kg != null ? s.kg : e.kg) + ' ' + UL() + (e.x ? ' extra' : ''); }
  return n + ' × ' + reps + (e.m === 'time' ? ' s' : '') + kg;
}
function restOpts(sel) {
  var v = [0, 30, 45, 60, 90, 120, 150, 180, 240]; if (v.indexOf(sel) < 0) { v.push(sel); v.sort(function (a, b) { return a - b; }); }
  return v.map(function (x) { return '<option value="' + x + '"' + (x === sel ? ' selected' : '') + '>' + (x ? mmss(x) : 'Sin descanso') + '</option>'; }).join('');
}
function origin(k) { var e = EX[k], n = { L: 'Lunes', M: 'Martes', W: 'Miércoles', J: 'Jueves', V: 'Viernes', X: 'Otros', N: 'Biblioteca' }[k.charAt(0)] || ''; return n + ' · ' + e.r.length + '×' + e.r[0] + (e.kg ? ' · ' + wu(e.kg) : ''); }
function parseReps(v) {
  v = String(v).trim(); var m = v.match(/^(\d+)\s*[x×*]\s*(\d+)$/i), a = [];
  if (m) { var n = Math.min(10, +m[1]), r = +m[2]; for (var i = 0; i < n; i++) a.push(r); }
  else a = v.split(/[\s,;\/-]+/).filter(Boolean).map(Number);
  if (!a.length || a.length > 10 || a.some(function (x) { return !(x >= 1 && x <= 200); })) return null;
  return a;
}
function setOv(k, patch) { var ed = ensureEdit(view.edit); ed.o[k] = Object.assign(ed.o[k] || {}, patch); save(); }
function daysAgoKey(n) { var c = new Date(); c.setDate(c.getDate() - n); return Core.ymd(c); }
function mergeW(arr) { if (!arr || !arr.length) return; var have = {}; S.weights.forEach(function (w) { have[w.id] = 1; }); arr.forEach(function (w) { if (!have[w.id]) S.weights.push(w); }); }
function weightHTML() {
  var ws = S.weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }), today = Core.ymd(new Date());
  var sh = view.wrange ? ws.filter(function (w) { return w.date >= daysAgoKey(view.wrange); }) : ws, last = ws[ws.length - 1];
  var h = '<h2>' + ii('scale') + ' Mi peso</h2><div class="card"><div class="wrow"><input type="text" inputmode="decimal" id="wkg" placeholder="' + UL() + '" value="' + (last ? wd(last.kg) : '') + '"><input type="date" id="wdate" value="' + today + '"><button class="btn-ac" data-act="w-add">Guardar</button></div>';
  if (last) { var first = sh[0], dif = last.kg - first.kg; h += '<p class="sm mu" style="margin:10px 0 0">Último: <b style="color:var(--tx)">' + wu(last.kg) + '</b> (' + shortD(last.date) + ')' + (sh.length > 1 ? ' · Cambio en el periodo: <b style="color:var(--tx)">' + (dif > 0 ? '+' : '') + wu(dif) + '</b>' : '') + '</p>'; }
  h += '<div class="chips one">' + [[30, '1 mes'], [90, '3 meses'], [365, '1 año'], [0, 'Todo']].map(function (x) { return '<button class="chip' + (view.wrange === x[0] ? ' on' : '') + '" data-act="w-range" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  h += lineChart(sh.map(function (w) { return { x: shortD(w.date), y: w.kg }; }), 'kg');
  if (ws.length) { h += '<div style="margin-top:8px">'; ws.slice(-5).reverse().forEach(function (w) { h += '<div class="row"><div class="g">' + dateLbl(w.date + 'T12:00:00') + '</div><b>' + wu(w.kg) + '</b><button class="mode" data-act="w-del" data-id="' + w.id + '">' + (view.wdel === w.id ? '¿Borrar?' : 'Borrar') + '</button></div>'; }); h += '</div>'; }
  else h += '<p class="mu sm" style="margin:8px 0 0">Anota tu peso para ver cómo evoluciona.</p>';
  return h + '</div>';
}
function silentWav() {
  var n = 8000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (var i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
// Audio silencioso en bucle: ayuda a que el navegador mantenga viva la página (y el aviso) con la pantalla bloqueada.
function keepAlive(on) {
  try {
    if (on) {
      if (!R.ka) { R.ka = new Audio(silentWav()); R.ka.loop = true; R.ka.volume = 0.01; }
      var p = R.ka.play(); if (p && p.catch) p.catch(function () {});
      if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Descansando…', artist: 'Mi Entreno' });
    } else if (R.ka) R.ka.pause();
  } catch (e) {}
}


/* ---------- iconos ---------- */
var IC = {
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-5 6-8 10-10"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  chart: '<path d="M4 19V5M4 19h16M8 15l4-5 3 3 4-6"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4M12 17.5h.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1-.5 7z"/>',
  shuffle: '<path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18 16l.8 2.2L21 19l-2.2.8L18 22l-.8-2.2L15 19l2.2-.8z"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10a4 4 0 0 1 8 0M12 10l2-2"/>',
  trend: '<path d="M4 17l6-6 4 4 6-7M15 8h5v5"/>',
  home: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h4.5v-6h4v6h4.5V10"/>',
  dumb: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  dots: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 3 3M16 6h4v1a3 3 0 0 1-3 3M12 13v4M9 20h6M10 17h4"/>'
};
function ii(n, s) { return ic(n, s || 16).replace('class="ic"', 'class="ic ii"'); }
function ic(n, s) { s = s || 24; return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; }
function mi(icon, label, m, cls) { return '<button class="mi' + (cls ? ' ' + cls : '') + '" data-m="' + m + '">' + ic(icon, 22) + '<span>' + label + '</span></button>'; }
function topbar(back, title, right) { return '<div class="top"><button class="ib" data-act="' + back + '" aria-label="Volver">' + ic('left', 24) + '</button><div class="t">' + esc(title) + '</div>' + (right || '<span class="sp"></span>') + '</div>'; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function durS(s) { s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? h + 'h ' + pad2(m) + 'm' : (m ? m + 'm ' + pad2(x) + 's' : x + 's'); }
function durM(s) { var m = Math.round((s || 0) / 60), h = Math.floor(m / 60); return h ? h + 'h ' + (m % 60) + 'min' : m + ' min'; }
function volTxt(v) { return Math.round(wv(v)).toLocaleString('es-ES') + ' ' + UL(); }
function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function isCustom(id) { return S.custom.some(function (c) { return c.id === id; }); }
function allDays() { return plan().days.concat(S.custom); }
function draftDay() { return S.draft ? dayOf(S.draft.planId, S.draft.dayId) : null; }
function sameDay(a, b) { var re = /^[45][LMXJV]$/; return a === b || (!!a && !!b && re.test(a) && re.test(b) && a.charAt(1) === b.charAt(1)); }
function mergeHevy(res) {
  var have = {}, nl = 0, dup = 0, nw = 0, wd = {};
  S.logs.forEach(function (l) { have[l.id] = 1; });
  (res.logs || []).forEach(function (l) { if (have[l.id]) dup++; else { S.logs.push(l); cloudLog(l); nl++; } });
  S.logs.sort(function (a, b) { return a.ts - b.ts; });
  S.weights.forEach(function (w) { wd[w.date] = 1; });
  (res.weights || []).forEach(function (w) { if (!wd[w.date]) { S.weights.push(w); wd[w.date] = 1; nw++; } });
  save(); return { nl: nl, dup: dup, nw: nw };
}
function exN(k) { return (EX[k] || { n: k }).n; }

/* ---------- entreno en curso ---------- */
var tab = 'train', weekOff = 0, discState = { mode: 'pair', w: 19 }, pk = null, mk = null, expanded = {};
function newSets(k) {
  var e = ex(k), s = sug(k), arr = [];
  for (var i = 0; i < e.r.length; i++) {
    var tgt = e.m === 'cardio' ? e.min : (e.m === 'time' ? (s.t || e.r[i]) : e.r[i]);
    arr.push({ kg: isW(k) ? (s.kg != null ? s.kg : e.kg) : null, reps: tgt, tgt: tgt, done: false });
  }
  if (dlActive() && e.m !== 'cardio') arr = dlReduce(k, arr);
  return arr;
}
function beginDraft(dayId, keys) {
  if (S.draft) { view.wk = true; render(); toast('Sigues con tu entreno en curso'); return; }
  UNDO = []; ctxDay = dayId; var sets = {};
  keys.forEach(function (k) { sets[k] = newSets(k); });
  var bn = {}; keys.forEach(function (k) { bn[k] = sets[k].length; });
  S.draft = { planId: S.settings.plan, dayId: dayId, startedAt: Date.now(), sets: sets, rest: {}, tech: {}, ss: [], dl: dlActive(), base: dayId ? { ex: keys.slice(), n: bn } : null };
  view.wk = true; view.detail = null; view.edit = null; view.sub = null; save(); audio(); wake(true); ntAsk(); render(); window.scrollTo(0, 0);
}
function startWorkout(dayId) { var d = dayOf(S.settings.plan, dayId); if (!d) return; beginDraft(dayId, keysOf(d)); }
function startEmpty() { beginDraft(null, []); }
function dStats() {
  var v = 0, s = 0, t = 0;
  Object.keys(S.draft.sets).forEach(function (k) { S.draft.sets[k].forEach(function (x) { t++; if (x.done) { s++; v += setVol(x); } }); });
  return { v: v, s: s, t: t };
}
function curExName() {
  var ks = Object.keys(S.draft.sets); if (!ks.length) return 'Entrenamiento libre';
  for (var i = 0; i < ks.length; i++) if (S.draft.sets[ks[i]].some(function (x) { return !x.done; })) return exN(ks[i]);
  return 'Todas las series completadas';
}
function tickClock() {
  if (!S.draft) return; var s = (Date.now() - S.draft.startedAt) / 1000, e = $('#wbTime'); if (e) e.textContent = durS(s); e = $('#wkDur'); if (e) e.textContent = durS(s);
}
function updateBar() {
  var b = $('#wbar'); if (!b) return; var show = !!S.draft && !view.wk; b.hidden = !show; if (!show) return;
  $('#wbName').textContent = curExName(); tickClock();
}
function updateStats() {
  if (!S.draft) return; var st = dStats(), a = $('#wkVol'), b = $('#wkSets'); if (a) a.textContent = volTxt(st.v); if (b) b.textContent = st.s; updateBar(); markCur();
}
function sugHTML(k) {
  var e = ex(k), s = sug(k), u = ' ' + UL() + (e.x ? ' extra' : '');
  if (e.m === 'cardio') return 'Objetivo: ' + e.min + ' min a ritmo cómodo';
  if (e.m === 'body') return 'Objetivo: ' + e.r.join('/') + ' reps';
  if (e.m === 'time') return s.action === 'up' ? 'Hoy: <b>' + s.t + ' s</b> ↑ (completaste todas)' : (s.action === 'keep' ? 'Hoy: <b>' + s.t + ' s</b> otra vez' : 'Objetivo: ' + s.t + ' s');
  if (s.action === 'start') return 'Primera vez: <b>' + wd(s.kg) + u + '</b>';
  if (s.action === 'up') return 'Sobrecarga: <b>' + wd(s.cur) + ' → ' + wd(s.kg) + u + ' ↑</b>';
  if (s.action === 'down') return 'Baja a <b class="down">' + wd(s.kg) + u + '</b> para llegar a las reps';
  return 'Mantén <b>' + wd(s.kg) + u + '</b>' + (s.max ? ' (máximo con tus discos)' : ' hasta completar todas las reps');
}
function prevTxt(k, i) {
  var l = lastAny(k); if (!l || !l.sets[i] || !l.sets[i].done) return '—';
  var x = l.sets[i], e = ex(k);
  if (e.m === 'time') return x.reps + ' s';
  if (isW(k) && x.kg != null) return wd(x.kg) + (e.x ? '+' : '') + ' ' + UL() + ' × ' + x.reps;
  return x.reps + ' reps';
}
function exHTML(k) {
  var e = ex(k), arr = S.draft.sets[k], m = mode(k), w = isW(k), done = arr.length && arr.every(function (x) { return x.done; });
  var rs = restEff(k);
  var h = '<section class="ex' + (done ? ' alldone' : '') + '" data-k="' + k + '"><div class="ex-h">' + animHTML(k, 'th') + '<h3 data-act="vid" data-k="' + k + '">' + esc(e.n) + '</h3><button class="ib" data-act="exmenu" data-k="' + k + '" aria-label="Más opciones">' + ic('dots', 24) + '</button></div>';
  h += '<textarea class="exnote" rows="1" data-f="note" data-k="' + k + '" placeholder="Añadir notas aquí...">' + esc(S.notes[k] || '') + '</textarea>';
  var la = lastAny(k);
  h += '<div class="sugl">' + sugHTML(k) + (S.draft.dl && e.m !== 'cardio' ? '<br><span class="mu">' + ii('leaf') + ' Descarga: ~90 % del peso y menos series</span>' : '') + (la ? '<br><span class="mu">Última vez: ' + dateLbl(la.log.ts) + ' · ' + la.sets.filter(function (x) { return x.done; }).length + ' series</span>' : '') + '</div>' + rirLine(k);
  if (w) h += '<div class="chr">' + (e.x ? '' : '<button class="mode" data-act="mode" data-k="' + k + '">' + (m === 'pair' ? '2 mancuernas' : '1 mancuerna') + '</button>') + '<button class="mode" data-act="disc" data-k="' + k + '">' + ic('calc', 15) + ' Discos</button></div>';
  if (e.m !== 'cardio') h += stagWarn(k) + techRow(k);
  if (e.m !== 'cardio') h += '<button class="restl" data-act="rest" data-k="' + k + '">Temporizador de descanso: <b>' + (rs ? mmss(rs) : 'no') + '</b></button>';
  if (e.m === 'cardio') {
    h += '<div class="sets"><div class="srow card1' + (arr[0].done ? ' done' : '') + '"><span>' + e.min + ' minutos</span><button class="ok" data-act="ok" data-k="' + k + '" data-i="0" aria-label="Hecho">' + ic('check', 20) + '</button></div></div></section>'; return h;
  }
  h += '<div class="sets"><div class="srow hd"><span>SERIE</span><span>ANTERIOR</span><span>' + (w ? (e.x ? '+' : '') + UL().toUpperCase() : '') + '</span><span>' + (e.m === 'time' ? 'SEG' : 'REPS') + '</span><span>' + ic('check', 14) + '</span></div>';
  arr.forEach(function (s, i) {
    h += '<div class="srow' + (s.done ? ' done' : '') + (s.pr ? ' pr' : '') + '" data-k="' + k + '" data-i="' + i + '"><span class="n">' + (s.pr ? ic('trophy', 16) : (s.mt ? ii('bolt', 15) : (i + 1))) + '</span><button class="prev" data-act="useprev" data-k="' + k + '" data-i="' + i + '">' + prevTxt(k, i) + '</button>';
    h += w ? '<div class="kgc"><button data-act="kgm" data-k="' + k + '" data-i="' + i + '" aria-label="Menos peso">−</button><input type="text" inputmode="decimal" data-f="kg" data-k="' + k + '" data-i="' + i + '" value="' + wd(s.kg) + '"><button data-act="kgp" data-k="' + k + '" data-i="' + i + '" aria-label="Más peso">+</button></div>' : '<span class="mu tc">—</span>';
    h += '<input type="number" inputmode="numeric" data-f="reps" data-k="' + k + '" data-i="' + i + '" value="' + s.reps + '"><button class="ok" data-act="ok" data-k="' + k + '" data-i="' + i + '" aria-label="Serie hecha">' + ic('check', 20) + '</button></div>';
  });
  return h + '</div><button class="addset" data-act="addset" data-k="' + k + '">+ Añadir serie</button></section>';
}
/* ---------- guía de esfuerzo (RIR) ---------- */
function rirBig(k) { var m = musOf(k); if (!m) return false; var g = MUSC[topM(m)][1]; return genComp(m, g); }
function rirLine(k) {
  if (S.settings.rir === false) return ''; var e = EX[k]; if (!e || e.m === 'cardio' || e.m === 'time') return '';
  var big = rirBig(k), t;
  if (e.m === 'body' && !big) t = 'llega cerca del fallo técnico';
  else t = big ? 'deja ~2 repeticiones en reserva (RIR 2); en la última, RIR 1' : 'deja ~1 en reserva (RIR 1); la última, al límite con buena técnica';
  var first = Object.keys(S.draft.sets).filter(function (x) { return EX[x] && (EX[x].m === 'pair' || EX[x].m === 'single') && rirBig(x); })[0];
  return '<div class="rirl mu fine">' + ii('target') + ' Esfuerzo: ' + t + (first === k ? '<br>' + ii('flame') + ' Calienta antes: 1 serie con ~50 % del peso × 8 y otra con ~75 % × 4' : '') + '</div>';
}
function rirModal() {
  modal('<h2 style="margin-top:0">' + ii('target') + ' Guía de esfuerzo</h2><p class="mu sm fine" style="margin-top:0"><b>RIR</b> = repeticiones que te quedan “en el tanque” al acabar la serie. RIR 2 significa que podrías haber hecho 2 más con buena técnica.</p>' +
    '<div class="card"><div class="mrow2"><span>Básicos (press, remo, sentadilla, peso muerto)</span><b>RIR 2 · última 1</b></div><div class="mrow2"><span>Aislamiento (curl, laterales, tríceps, gemelos)</span><b>RIR 1 · última 0</b></div><div class="mrow2"><span>Core y peso corporal</span><b>Casi al fallo</b></div></div>' +
    '<p class="mu sm fine"><b>Calentamiento:</b> en el primer básico del día haz 1–2 series ligeras (≈50 % del peso × 8 y ≈75 % × 4) antes de las series efectivas.</p>' +
    '<p class="mu sm fine"><b>Cómo ajustar:</b> si acabas todas las series con 3 o más repeticiones de sobra, sube peso la próxima vez. Si no llegas al rango de repeticiones, mantén el peso. No llegues al fallo total en básicos pesados si la técnica se deteriora.</p>' +
    '<button class="btn-ac btn-w" data-m="close" style="min-height:48px">Entendido</button>');
}
/* ---------- copia de seguridad ---------- */
function bkData() { return JSON.stringify({ v: 1, settings: S.settings, modes: S.modes, notes: S.notes, logs: S.logs, edits: S.edits, weights: S.weights, custom: S.custom }); }
function bkFile() {
  try {
    var u = URL.createObjectURL(new Blob([bkData()], { type: 'application/json' })), l = document.createElement('a');
    l.href = u; l.download = 'mi-entreno-' + Core.ymd(new Date()) + '.json'; document.body.appendChild(l); l.click();
    setTimeout(function () { URL.revokeObjectURL(u); l.remove(); }, 1500);
    S.settings.lastBk = Date.now(); save(); toast('Copia descargada'); if (view.sub === null && tab === 'home') render();
  } catch (er) { toast('No se pudo descargar: usa «Copiar mis datos»'); }
}
function bkImport(txt) {
  try {
    var o = JSON.parse(txt); if (!o || o.v !== 1) throw 0;
    var have = {}, n = 0; S.logs.forEach(function (l) { have[l.id] = 1; });
    (o.logs || []).forEach(function (l) { if (!have[l.id]) { S.logs.push(l); cloudLog(l); n++; } });
    S.logs.sort(function (a, b) { return a.ts - b.ts; });
    (o.custom || []).forEach(function (c) { if (!S.custom.some(function (x) { return x.id === c.id; })) S.custom.push(c); });
    S.settings = Object.assign(S.settings, o.settings || {}); S.modes = o.modes || S.modes; S.notes = Object.assign(S.notes, o.notes || {}); S.edits = Object.assign(S.edits, o.edits || {}); mergeW(o.weights);
    save(); toast('Datos importados (' + n + ' entrenos nuevos)'); renderSettings();
  } catch (er) { toast('No se pudo leer esa copia'); }
}
function bkBanner() {
  var s = S.settings; if (S.logs.length < 3 || Date.now() < (s.bkSnooze || 0)) return '';
  var last = s.lastBk || 0, d = last ? Math.floor((Date.now() - last) / 864e5) : -1; if (last && d < 14) return '';
  return '<div class="banner sm"><span class="bt">' + ii('save') + ' ' + (last ? 'Hace ' + d + ' días sin copia de seguridad' : 'Aún no tienes copia de seguridad') + '</span><button class="mini ac" data-act="bk-file">Descargar</button><button class="mini" data-act="bk-snooze">Luego</button></div>';
}
/* ---------- sugerencia de superseries ---------- */
var SS_OP = { 'Pecho|Espalda': 1, 'Bíceps|Tríceps': 1, 'Hombros|Bíceps': 1, 'Hombros|Tríceps': 1, 'Trapecio|Pecho': 1, 'Antebrazos|Tríceps': 1, 'Antebrazos|Pecho': 1, 'Piernas|Core': 1, 'Glúteos|Core': 1 };
function ssGrp(k) { var m = musOf(k); return m ? MUSC[topM(m)][1] : null; }
function ssOk(a, b) {
  var ga = ssGrp(a), gb = ssGrp(b); if (!ga || !gb || ga === gb) return false;
  if (ga === 'Core' || gb === 'Core') return !(ga === 'Core' && gb === 'Core') && !(rirBig(a) && rirBig(b));
  if (rirBig(a) && rirBig(b) && ga !== 'Pecho' && gb !== 'Pecho') return false;
  return !!(SS_OP[ga + '|' + gb] || SS_OP[gb + '|' + ga]);
}
function ssPlan() {
  var d = S.draft, ks = Object.keys(d.sets).filter(function (k) { return ex(k).m !== 'cardio' && !ssPartner(k) && !d.sets[k].some(function (x) { return x.done; }); }), out = [], used = {};
  for (var i = 0; i < ks.length; i++) {
    if (used[ks[i]]) continue;
    for (var j = i + 1; j < ks.length && j <= i + 3; j++) { if (used[ks[j]] || !ssOk(ks[i], ks[j])) continue; used[ks[i]] = used[ks[j]] = 1; out.push([ks[i], ks[j]]); break; }
  }
  var save_ = 0; out.forEach(function (p) { var A = d.sets[p[0]], B = d.sets[p[1]], n = Math.min(A.length, B.length), r = Math.min(restEff(p[0]) || 60, restEff(p[1]) || 60); save_ += n * r / 60; });
  return { pairs: out, min: Math.round(save_) };
}
function ssBanner() {
  var d = S.draft; if (S.settings.ssSug === false || d.ssNo || d.dl || (d.ss && d.ss.length)) return '';
  var ks = Object.keys(d.sets); if (ks.some(function (k) { return d.sets[k].some(function (x) { return x.done; }); })) return '';
  var tot = Core.estimateMin(ks, ex, S.settings.fast); if (tot < 80) return '';
  var p = ssPlan(); if (p.pairs.length < 2 || p.min < 6) return '';
  return '<div class="card" style="margin:8px 0"><b>' + ii('bolt') + 'Entreno largo (~' + tot + ' min)</b><p class="mu sm fine" style="margin:4px 0 8px">Puedo emparejar ' + p.pairs.length + ' pares de ejercicios de músculos distintos en superserie y ahorrarte unos ' + p.min + ' min: ' + p.pairs.map(function (q) { return esc(exN(q[0])) + ' + ' + esc(exN(q[1])); }).join('; ') + '.</p><div class="two"><button class="btn-ac" data-act="ss-auto">Aplicar</button><button data-act="ss-no">No, gracias</button></div></div>';
}
function ssAuto() { var p = ssPlan(); p.pairs.forEach(function (q) { ssLink(q[0], q[1]); }); save(); toast(p.pairs.length + ' superseries creadas'); renderWorkout(); }
/* ---------- primer uso ---------- */
var onbStep = 0;
function onbDots() { return '<div class="odots">' + [0, 1, 2].map(function (i) { return '<i class="' + (i === onbStep ? 'on' : '') + '"></i>'; }).join('') + '</div>'; }
function onbOpen(n) {
  onbStep = n; var h = '<div class="onb">' + onbDots();
  if (n === 0) {
    h += '<h2>Bienvenido a Mi Entreno</h2><p class="mu sm">Entrena en casa con mancuernas y banco, con progresión de peso automática. Empecemos: ¿cuántos días a la semana puedes entrenar?</p><div class="chips one">' + [5, 4, 3, 2, 1].map(function (x) { return '<button class="chip' + (S.settings.plan === x ? ' on' : '') + '" data-m="onb-plan" data-v="' + x + '">' + x + (x === 1 ? ' día' : ' días') + '</button>'; }).join('') + '</div><p class="mu sm fine">Después puedes cambiarlo cuando quieras en la pestaña Entrenamiento.</p>';
  } else if (n === 1) {
    h += '<h2>Tus discos</h2><p class="mu sm">Dime cuántos discos tienes en total (entre las dos mancuernas). Así la app te propone pesos que realmente puedes montar.</p><div class="card">' + Core.SIZES.slice().reverse().map(function (z) { return '<div class="fld"><span>Discos de ' + fmt(z) + ' kg</span><span class="ostep"><button data-m="onb-d" data-z="' + z + '" data-d="-1" aria-label="Menos">−</button><b>' + (S.settings.inv[z] || 0) + '</b><button data-m="onb-d" data-z="' + z + '" data-d="1" aria-label="Más">+</button></span></div>'; }).join('') + '</div><p class="mu sm fine">Se puede cambiar en Perfil → Ajustes → Mis discos.</p>';
  } else {
    h += '<h2>¿Tienes datos anteriores?</h2><p class="mu sm">Si vienes de Hevy o de otra copia de Mi Entreno, elige aquí el archivo (CSV de Hevy o copia .json) y se importa todo.</p><input type="file" id="onbf" accept=".csv,.json,text/csv,application/json" multiple><button class="btn-w" data-m="onb-imp" style="margin-top:10px">Importar archivos</button>';
  }
  h += '<div class="two" style="margin-top:14px">' + (n > 0 ? '<button data-m="onb-back">Atrás</button>' : '<button data-m="onb-skip">Saltar</button>') + '<button class="btn-ac" data-m="' + (n < 2 ? 'onb-next' : 'onb-done') + '">' + (n < 2 ? 'Siguiente' : 'Empezar') + '</button></div></div>';
  modal(h);
}
function onbImport() {
  var fl = $('#onbf').files; if (!fl || !fl.length) { toast('Elige primero los archivos'); return; }
  Promise.all([].slice.call(fl).map(function (f) { return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = function () { ok(''); }; r.readAsText(f); }); })).then(function (txts) {
    var all = { logs: [], weights: [] }, kinds = 0, js = 0;
    txts.forEach(function (t) { if (/^\s*\{/.test(t)) { bkImport(t); js++; return; } var p = Hevy.parse(t); if (p.kind) kinds++; all.logs = all.logs.concat(p.logs); all.weights = all.weights.concat(p.weights); });
    if (kinds) { var r = mergeHevy(all); toast(r.nl + ' entrenos importados'); }
    else if (!js) { toast('No reconozco esos archivos'); return; }
    S.settings.onb = 1; save(); closeModal(); render();
  });
}
function onbFinish() { S.settings.onb = 1; save(); closeModal(); render(); }
function fitNotes(root) { (root || document).querySelectorAll('.exnote').forEach(function (t) { t.style.height = 'auto'; t.style.height = Math.max(34, t.scrollHeight) + 'px'; }); }
function refreshCard(k) {
  var old = document.querySelector('.ex[data-k="' + k + '"]'); if (!old) return;
  var t = document.createElement('div'); t.innerHTML = exHTML(k); var n = t.firstChild; old.replaceWith(n); fitNotes(n);
}
function renderWorkout() {
  var d = S.draft, day = draftDay(), st = dStats(), ks = Object.keys(d.sets);
  var h = '<div class="top wkt"><button class="ib" data-act="min" aria-label="Minimizar entreno">' + ic('down', 26) + '</button><div class="t">' + esc(day ? day.name : 'Entrenamiento libre') + '</div><button class="btn-ac fin-b" data-act="finish">Terminar</button></div>';
  h += '<div class="wstats"><div><span>Duración</span><b id="wkDur" class="ac">' + durS((Date.now() - d.startedAt) / 1000) + '</b></div><div><span>Volumen</span><b id="wkVol">' + volTxt(st.v) + '</b></div><div><span>Series</span><b id="wkSets">' + st.s + '</b></div></div>';
  h += '<div class="wprog"><div class="bar5"><i id="wkBar" style="width:' + (st.t ? Math.round(st.s / st.t * 100) : 0) + '%"></i></div><span id="wkProg" class="mu sm">' + st.s + ' de ' + st.t + ' series</span></div>';
  h += ssBanner() + undoBar();
  if (ks.length && S.settings.rir !== false) h += '<button class="mode rirb" data-act="rirg">' + ii('target') + ' Guía de esfuerzo</button>';
  if (!ks.length) h += '<div class="empty">' + ic('dumb', 44) + '<p><b>Empieza añadiendo un ejercicio</b></p><p class="mu sm">Elige uno de tu biblioteca y registra tus series.</p></div>';
  ks.forEach(function (k) { h += exHTML(k); });
  h += '<button class="addex" data-act="addex">' + ic('plus', 20) + ' Añadir ejercicio</button><button class="cancel" data-act="abandon">Cancelar entrenamiento</button>';
  $('#main').innerHTML = h; fitNotes(); markCur();
}
function markCur() {
  if (!S.draft) return; var st = dStats(), bar = $('#wkBar'), pr = $('#wkProg'); if (bar) bar.style.width = (st.t ? Math.round(st.s / st.t * 100) : 0) + '%'; if (pr) pr.textContent = st.s + ' de ' + st.t + ' series';
  document.querySelectorAll('.srow.cur,.ex.curx').forEach(function (x) { x.classList.remove('cur', 'curx'); });
  var ks = Object.keys(S.draft.sets);
  for (var a = 0; a < ks.length; a++) { var i = firstUndone(ks[a]); if (i >= 0) { var row = document.querySelector('.srow[data-k="' + ks[a] + '"][data-i="' + i + '"]'), sec = document.querySelector('.ex[data-k="' + ks[a] + '"]'); if (row) row.classList.add('cur'); if (sec) sec.classList.add('curx'); return; } }
}
function routineChanges(d) {
  var b = d.base; if (!b || d.dl || !draftDay()) return null;
  var cur = Object.keys(d.sets), add = cur.filter(function (k) { return b.ex.indexOf(k) < 0; }), rem = b.ex.filter(function (k) { return cur.indexOf(k) < 0; }), ser = [];
  cur.forEach(function (k) { if (b.ex.indexOf(k) >= 0 && b.n[k] != null && d.sets[k].length !== b.n[k]) ser.push({ k: k, a: b.n[k], b: d.sets[k].length }); });
  return add.length || rem.length || ser.length ? { add: add, rem: rem, ser: ser } : null;
}
function applyRoutineChanges(d) {
  var day = draftDay(); if (!day || !d.base) return; var e = ensureEdit(day.id), cur = Object.keys(d.sets);
  e.ex = d.base.ex.filter(function (k) { return cur.indexOf(k) >= 0; }).concat(cur.filter(function (k) { return d.base.ex.indexOf(k) < 0; }));
  cur.forEach(function (k) { var isNew = d.base.ex.indexOf(k) < 0; if (isNew || d.sets[k].length !== d.base.n[k]) { e.o[k] = Object.assign({}, e.o[k] || {}, { r: d.sets[k].map(function (x) { return x.tgt || x.reps; }) }); } });
}
function confirmFinish() {
  if (!S.draft) return; var st = dStats();
  if (!st.s) { toast('Marca alguna serie como hecha para guardar'); return; }
  var ch = routineChanges(S.draft);
  if (ch) {
    modal('<h2 style="margin-top:0">Has cambiado la rutina</h2><p class="mu sm" style="margin-top:0">' + st.s + ' de ' + st.t + ' series completadas. ¿Cómo quieres dejar «' + esc(draftDay().name) + '» para la próxima vez?</p><div class="card" style="margin:8px 0">' +
      (ch.add.length ? '<div class="mrow2"><span>Añadido</span><b>' + ch.add.map(function (k) { return esc(exN(k)); }).join(', ') + '</b></div>' : '') +
      (ch.rem.length ? '<div class="mrow2"><span>Quitado</span><b>' + ch.rem.map(function (k) { return esc(exN(k)); }).join(', ') + '</b></div>' : '') +
      ch.ser.map(function (s) { return '<div class="mrow2"><span>' + esc(exN(s.k)) + '</span><b>' + s.a + ' → ' + s.b + ' series</b></div>'; }).join('') +
      '</div><button class="btn-ac btn-w" data-m="fin-save" style="min-height:52px">Guardar con mis cambios</button><button class="btn-w" data-m="fin-keep" style="margin-top:8px;min-height:52px">Mantener como estaba</button><button class="btn-w" data-m="close" style="margin-top:8px">Seguir entrenando</button>');
    return;
  }
  modal('<h2 style="margin-top:0">¿Terminar entrenamiento?</h2><p class="mu">' + st.s + ' de ' + st.t + ' series completadas · ' + durS((Date.now() - S.draft.startedAt) / 1000) + (st.s < st.t ? '<br>Las series sin marcar no cuentan para el volumen.' : '') + '</p><button class="btn-ac btn-w" data-m="fin" style="min-height:52px">Guardar entrenamiento</button><button class="btn-w" data-m="close" style="margin-top:8px">Seguir entrenando</button>');
}
function confirmDiscard() {
  if (!S.draft) return;
  modal('<h2 style="margin-top:0">¿Cancelar entrenamiento?</h2><p class="mu">Se perderá todo lo que has registrado en este entreno.</p><button class="btn-da btn-w" data-m="disc-yes" style="min-height:52px;font-weight:700">Descartar entrenamiento</button><button class="btn-w" data-m="close" style="margin-top:8px">Seguir entrenando</button>');
}
function discardWorkout() { UNDO = []; ntClose(); S.draft = null; view.wk = false; save(); cloudDelDraft(); stopRest(); wake(false); closeModal(); render(); }
function finishWorkout(opts) {
  var d = S.draft, sets = {}, any = false;
  Object.keys(d.sets).forEach(function (k) { var a = d.sets[k]; if (a.some(function (x) { return x.done; })) any = true; sets[k] = a.map(function (x) { var o = { kg: x.kg, reps: x.reps, tgt: x.tgt, done: !!x.done }; if (x.mt) { o.mt = x.mt; o.parts = x.parts; } return o; }); });
  if (!any) { toast('Marca alguna serie como hecha para guardar'); return; }
  var day = draftDay(); if (opts && opts.save) applyRoutineChanges(d);
  var log = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: Core.ymd(new Date()), ts: Date.now(), plan: d.planId, dayId: d.dayId, dayName: day ? day.name + ' · ' + day.tag : 'Entrenamiento libre', dur: Math.round((Date.now() - d.startedAt) / 1000), sets: sets };
  if (d.dl) log.dl = true;
  S.logs.push(log); S.logs.sort(function (a, b) { return a.ts - b.ts; }); UNDO = []; ntClose(); S.draft = null; view.wk = false; save(); cloudLog(log); cloudDelDraft(); stopRest(); wake(false);
  var vol = logVol(log), series = 0, ups = [];
  Object.keys(sets).forEach(function (k) { var dn = sets[k].filter(function (x) { return x.done; }).length; series += dn; if (!dn) return; var s = sug(k); if (s.action === 'up') ups.push(ex(k).n + ': ' + (s.kg != null ? wd(s.cur) + ' → ' + wu(s.kg) : s.t + ' s')); });
  tab = 'home'; view.sub = null; render(); window.scrollTo(0, 0);
  var prs = prsOf(log), prev = null; if (log.dayId) { for (var q = S.logs.length - 2; q >= 0; q--) { if (S.logs[q].dayId === log.dayId && !S.logs[q].dl) { prev = S.logs[q]; break; } } }
  hap([30, 70, 30, 70, 80]);
  modal('<div class="fin"><div class="finic">' + ic('trophy', 34) + '</div><h2>¡Entreno guardado!</h2><p class="mu" style="margin:2px 0 14px">' + esc(log.dayName) + '</p>' +
    '<div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><b>' + durM(log.dur) + '</b><span class="mu sm">duración</span></div><div class="stat"><b>' + volTxt(vol) + '</b><span class="mu sm">volumen</span></div><div class="stat"><b>' + series + '</b><span class="mu sm">series</span></div></div>' +
    (prev ? '<p class="mu sm fine" style="margin:10px 0 0">Frente al último entreno igual: volumen ' + deltaHTML(vol, logVol(prev)) + ' · series ' + deltaHTML(series, Object.keys(prev.sets).reduce(function (t, k) { return t + prev.sets[k].filter(function (x) { return x.done; }).length; }, 0)) + '</p>' : '') +
    (prs.length ? '<h3 class="sh" style="margin-top:14px">' + ii('trophy') + prs.length + ' récord' + (prs.length > 1 ? 's' : '') + ' nuevo' + (prs.length > 1 ? 's' : '') + '</h3>' + prs.map(function (t) { return '<div class="row up">' + esc(prTxt(t)) + '</div>'; }).join('') : '') +
    (ups.length ? '<h3 class="sh" style="margin-top:14px">Para la próxima vez, sube</h3>' + ups.slice(0, 5).map(function (u) { return '<div class="row up">' + ii('trend') + esc(u) + '</div>'; }).join('') : '<p class="mu sm" style="margin-top:12px">Completa todas las reps de un ejercicio y te propondré subir el peso.</p>') +
    (!log.dayId ? '<button class="btn-w" data-m="sar" data-v="' + log.id + '" style="margin-top:14px">Guardar como rutina</button>' : '') + '<button class="btn-ac btn-w" data-m="week" style="margin-top:' + (!log.dayId ? '8' : '14') + 'px">Ver resumen semanal</button><button class="btn-w" data-m="close" style="margin-top:8px">Cerrar</button></div>');
}
function logVol(l) { var v = 0; Object.keys(l.sets).forEach(function (k) { l.sets[k].forEach(function (s) { v += setVol(s); }); }); return v; }
function toggleMode(k) {
  S.modes[k] = mode(k) === 'pair' ? 'single' : 'pair'; var l = list(k), arr = S.draft.sets[k];
  arr.forEach(function (s) { if (!s.done) s.kg = l[Math.min(l.length - 1, Math.max(0, l.indexOf(s.kg) < 0 ? Math.floor(l.length / 2) : l.indexOf(s.kg)))]; });
  save(); refreshCard(k);
}
function openExMenu(k) {
  mk = k; var e = ex(k), w = isW(k), n = S.draft.sets[k].length;
  modal('<h2 style="margin-top:0">' + esc(e.n) + '</h2><div class="menu">' + mi('play', 'Cómo se hace', 'x-vid') + (w ? mi('calc', 'Calculadora de discos', 'x-disc') : '') + (w && !e.x ? mi('swap', 'Cambiar a ' + (mode(k) === 'pair' ? '1 mancuerna' : '2 mancuernas'), 'x-mode') : '') + (e.m !== 'cardio' ? mi('dumb', 'Técnica de intensidad / superserie', 'x-tech') : '') + (e.m !== 'cardio' ? mi('clock', 'Temporizador de descanso', 'x-rest') : '') + (sessionsOf(baseOf(k)).length ? mi('trophy', 'Ver mi progreso', 'x-prog') : '') + (n > 1 && e.m !== 'cardio' ? mi('minus', 'Quitar última serie', 'x-delset') : '') + mi('swap', 'Cambiar por otro ejercicio', 'x-swap') + mi('trash', 'Quitar ejercicio', 'x-rm', 'da') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cerrar</button>');
}
function openRestPick(k) {
  mk = k; var cur = restEff(k), v = [0, 30, 45, 60, 90, 120, 150, 180, 240]; if (v.indexOf(cur) < 0) { v.push(cur); v.sort(function (a, b) { return a - b; }); }
  modal('<h2 style="margin-top:0">Temporizador de descanso</h2><div class="menu">' + v.map(function (x) { return '<button class="mi" data-m="rest" data-v="' + x + '"><span>' + (x ? mmss(x) : 'Sin descanso') + '</span>' + (x === cur ? ic('check', 22) : '') + '</button>'; }).join('') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cerrar</button>');
}

/* ---------- selector de ejercicios ---------- */
function pkCount() { var b = $('#pkok'); if (!b) return; var n = pk.sel.length; b.disabled = !n; b.textContent = n ? (pk.mode === 'swap' ? 'Cambiar' : (pk.mode === 'new' ? 'Crear rutina' : 'Añadir') + ' (' + n + ')') : 'Elige ejercicios'; }
function openPicker(mo) {
  var skip = (mo === 'wk' || mo === 'swap') ? Object.keys(S.draft.sets) : (mo === 'edit' ? keysOf(dayOf(S.settings.plan, view.edit)) : []);
  pk = { mode: mo, sel: [], q: '', skip: skip, g: 'Todos' };
  modal('<h2 style="margin-top:0">' + (mo === 'new' ? 'Nueva rutina' : (mo === 'swap' ? 'Cambiar ' + esc(exN(mk)) + ' por…' : 'Añadir ejercicio')) + '</h2>' + (mo === 'new' ? '<input type="text" id="pkname" class="txt" placeholder="Nombre de la rutina" maxlength="40">' : '') + '<input type="search" class="srch" data-pk="q" placeholder="Buscar ejercicio"><div id="pkg"></div><div id="pklist" class="pklist"></div><button class="btn-ac btn-w" data-m="pk-ok" id="pkok" disabled style="min-height:50px">Elige ejercicios</button><button class="btn-w" data-m="close" style="margin-top:8px">Cancelar</button>');
  pkRender();
}
/* ---------- cambiar ejercicio y deshacer cambios dentro del entreno ---------- */
var UNDO = [];
function undoAdd(label, fn) { UNDO.push({ l: label, fn: fn }); if (UNDO.length > 15) UNDO.shift(); }
function undoRun() {
  var u = UNDO.pop(); if (!u || !S.draft) return; u.fn(); save(); render(); toast('Deshecho: ' + u.l);
}
function toastU(t) {
  document.querySelectorAll('.toast.tun').forEach(function (x) { x.remove(); });
  var d = document.createElement('div'); d.className = 'toast tun'; d.innerHTML = esc(t) + ' <button class="tu">Deshacer</button>';
  d.querySelector('.tu').onclick = function () { d.remove(); undoRun(); };
  document.body.appendChild(d); setTimeout(function () { d.remove(); }, 7000);
}
function undoBar() { var u = UNDO[UNDO.length - 1]; return u ? '<button class="mode undob" data-act="undo">↶ Deshacer: ' + esc(u.l) + '</button>' : ''; }
function setsOrder(order) { var d = S.draft, out = {}; order.forEach(function (k) { if (d.sets[k]) out[k] = d.sets[k]; }); Object.keys(d.sets).forEach(function (k) { if (!out[k]) out[k] = d.sets[k]; }); d.sets = out; }
function rmEx(k) {
  var d = S.draft, pos = Object.keys(d.sets).indexOf(k), old = d.sets[k]; delete d.sets[k];
  undoAdd('quitar ' + exN(k), function () { var o = Object.keys(d.sets); d.sets[k] = old; o.splice(pos, 0, k); setsOrder(o); });
}
function swapWk(old, nw) {
  var d = S.draft, oldSets = d.sets[old], ss = JSON.stringify(d.ss || []), out = {};
  Object.keys(d.sets).forEach(function (k) { if (k === old) out[nw] = newSets(nw); else out[k] = d.sets[k]; }); d.sets = out;
  d.ss = (d.ss || []).map(function (p) { return p.map(function (x) { return x === old ? nw : x; }); });
  undoAdd('cambiar ' + exN(old) + ' por ' + exN(nw), function () { var o2 = {}; Object.keys(d.sets).forEach(function (k) { if (k === nw) o2[old] = oldSets; else o2[k] = d.sets[k]; }); d.sets = o2; d.ss = JSON.parse(ss); });
}
function pickOk() {
  if (!pk || !pk.sel.length) return; var sel = pk.sel.slice();
  if (pk.mode === 'swap' && S.draft && S.draft.sets[mk]) { var nw = sel[0]; swapWk(mk, nw); save(); closeModal(); render(); toastU('Cambiado por ' + exN(nw)); }
  else if (pk.mode === 'wk' && S.draft) { sel.forEach(function (k) { S.draft.sets[k] = newSets(k); }); undoAdd('añadir ' + (sel.length > 1 ? sel.length + ' ejercicios' : exN(sel[0])), function () { sel.forEach(function (k) { delete S.draft.sets[k]; }); }); save(); closeModal(); render(); toastU(sel.length > 1 ? 'Ejercicios añadidos' : 'Añadido: ' + exN(sel[0])); }
  else if (pk.mode === 'edit') { var ed = ensureEdit(view.edit); sel.forEach(function (k) { if (ed.ex.indexOf(k) < 0) ed.ex.push(k); }); save(); closeModal(); renderEdit(); }
  else if (pk.mode === 'new') {
    var nm = ($('#pkname').value || '').trim() || 'Nueva rutina', id = 'c' + Date.now().toString(36);
    S.custom.push({ id: id, name: nm, tag: 'Personalizada', ex: sel }); save(); closeModal(); view.detail = id; view.edit = null; render(); window.scrollTo(0, 0);
  }
}

/* ---------- Inicio ---------- */
function bestTxt(k, sets) {
  var e = EX[k] || { m: 'body' }, dn = sets.filter(function (x) { return x.done; }); if (!dn.length) return '';
  if (e.m === 'cardio') return dn[0].reps + ' min';
  if (e.m === 'time') return Math.max.apply(null, dn.map(function (x) { return x.reps; })) + ' s';
  if (e.m === 'pair' || e.m === 'single') { var b = dn.slice().sort(function (a, c) { return (c.kg - a.kg) || (c.reps - a.reps); })[0]; return (e.x ? '+' : '') + wd(b.kg) + ' ' + UL() + ' × ' + b.reps; }
  return Math.max.apply(null, dn.map(function (x) { return x.reps; })) + ' reps';
}
function feedHTML(l) {
  var ks = Object.keys(l.sets).filter(function (k) { return l.sets[k].some(function (x) { return x.done; }); }), n = 0, pr = prCount(l);
  ks.forEach(function (k) { n += l.sets[k].filter(function (x) { return x.done; }).length; });
  var open = expanded[l.id], shown = open ? ks : ks.slice(0, 3);
  var t = new Date(l.ts), when = t.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }) + ' · ' + t.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  var h = '<article class="feed"><div class="fh"><div class="fav">' + ic('dumb', 22) + '</div><div class="g"><b>' + esc(l.dayName.split(' · ')[0]) + '</b><div class="mu sm">' + esc(when) + '</div></div><button class="ib" data-act="logmenu" data-id="' + l.id + '" aria-label="Más opciones">' + ic('dots', 22) + '</button></div>';
  if (l.dayName.indexOf(' · ') > 0) h += '<div class="ft">' + esc(l.dayName.split(' · ').slice(1).join(' · ')) + '</div>'; else h += '<div class="ft">' + esc(l.dayName) + '</div>';
  h += '<div class="fstats"><div><span>Tiempo</span><b class="ac">' + durM(l.dur) + '</b></div><div><span>Volumen</span><b>' + volTxt(logVol(l)) + '</b></div><div><span>Series</span><b>' + n + '</b></div>' + (pr ? '<div><span>Récords</span><b class="wa">' + ic('trophy', 16) + ' ' + pr + '</b></div>' : '') + '</div>';
  h += '<div class="fhd"><span>Ejercicio</span><span>Mejor serie</span></div>';
  shown.forEach(function (k) { var c = l.sets[k].filter(function (x) { return x.done; }).length; h += '<div class="frow">' + animHTML(k, 'th2') + '<div class="g"><b>' + c + ' × ' + esc(exN(k)) + '</b></div><span class="mu">' + bestTxt(k, l.sets[k]) + '</span></div>'; });
  if (ks.length > 3) h += '<button class="lk" data-act="exp" data-id="' + l.id + '">' + (open ? 'Ver menos' : 'Ver ' + (ks.length - 3) + ' ejercicios más') + '</button>';
  return h + '</article>';
}
function homeTop(rg, ls, vol) {
  var pl = plan().days, done = {}, wd = ['L', 'M', 'X', 'J', 'V', 'S', 'D'], td = Core.ymd(new Date()), byDate = {}, h = '';
  ls.forEach(function (l) { byDate[l.date] = 1; pl.forEach(function (d) { if (sameDay(l.dayId, d.id)) done[d.id] = 1; }); });
  var nxt = pl.filter(function (d) { return !done[d.id]; })[0], now = new Date(), ds = now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
  h += '<div class="th"><div><div class="mu sm">' + esc(ds.charAt(0).toUpperCase() + ds.slice(1)) + '</div><h1>Inicio</h1></div><button class="ib" data-act="sub-set" aria-label="Ajustes">' + ic('gear', 24) + '</button></div>';
  if (S.draft) {
    var dd = draftDay();
    h += '<div class="card htoday"><div class="hk">Entreno en curso</div><div class="hn">' + esc(dd ? dd.name + ' · ' + dd.tag : 'Entrenamiento libre') + '</div><button class="btn-ac btn-w" data-act="open" style="margin-top:12px">Continuar entreno</button></div>';
  } else if (nxt) {
    ctxDay = nxt.id; var ks = keysOf(nxt), m = Core.estimateMin(ks, ex, S.settings.fast), last = null; ctxDay = null;
    S.logs.forEach(function (l) { if (sameDay(l.dayId, nxt.id)) last = l; });
    h += '<div class="card htoday"><div class="hk">Hoy te toca</div><div class="hn">' + esc(nxt.name) + ' · ' + esc(nxt.tag) + '</div><div class="mu sm">' + ks.length + ' ejercicios · unos ' + m + ' min</div><button class="btn-ac btn-w" data-act="start" data-d="' + nxt.id + '" style="margin-top:12px">Empezar rutina</button>' + (last ? '<div class="mu sm fine" style="margin-top:10px">' + ii('clock') + 'Última vez: ' + dateLbl(last.ts) + '</div>' : '') + '</div>';
  } else {
    h += '<div class="card htoday"><div class="hk">Semana completada</div><div class="hn">Has hecho tus ' + pl.length + ' entrenos</div><div class="mu sm">Descansa o suma un entrenamiento extra si te apetece.</div><button class="btn-w" data-act="gotrain" style="margin-top:12px">Ver rutinas</button></div>';
  }
  h += '<div class="card"><div class="wk3h"><b>Esta semana</b><span class="mu sm">' + ls.length + ' de ' + pl.length + ' entrenos</span></div><div class="wdots">' + wd.map(function (x, i) {
    var d = new Date(rg[0]); d.setDate(d.getDate() + i); var y = Core.ymd(d), c = byDate[y] ? 'on' : (y === td ? 'td' : '');
    return '<div class="wdc"><i class="' + c + '">' + (byDate[y] ? ic('check', 16) : '') + '</i><span' + (y === td ? ' class="ac"' : '') + '>' + x + '</span></div>';
  }).join('') + '</div><button class="lk" data-act="goprof" style="margin-top:8px">Ver resumen ›</button></div>';
  h += '<div class="two hstat"><div class="card"><div class="mu sm">' + ii('flame') + 'Racha</div><b>' + streakWeeks() + ' sem.</b></div><div class="card"><div class="mu sm">' + ii('trend') + 'Volumen</div><b>' + volTxt(vol) + '</b></div></div>';
  return h;
}
function renderHome() {
  var rg = weekRange(0), ls = logsIn(rg[0], rg[1]), vol = 0;
  ls.forEach(function (l) { vol += logVol(l); });
  var h = homeTop(rg, ls, vol);
  h += dlBanner() + bkBanner() + stagCard();
  var rpn = recentPRs(3); if (rpn.length) h += '<div class="card"><div class="wk3h"><b>' + ii('trophy') + ' Récords recientes</b><button class="lk" data-act="sub-rec">Ver todos ›</button></div>' + rpn.map(function (t) { return '<div class="row up">' + esc(prTxt(t)) + '</div>'; }).join('') + '</div>';
  if (!S.logs.length) h += '<div class="empty">' + ic('dumb', 44) + '<p><b>Aún no hay entrenos</b></p><p class="mu sm">Cuando termines uno aparecerá aquí.</p></div>';
  else {
    var logs = S.logs.slice().reverse(); h += '<h2 class="sech2">Historial</h2>';
    logs.slice(0, view.homeN).forEach(function (l) { h += feedHTML(l); });
    if (logs.length > view.homeN) h += '<button class="btn-w" data-act="more">Ver más entrenos</button>';
  }
  $('#main').innerHTML = h;
}

/* ---------- Entrenamiento ---------- */
function routineCard(d) {
  ctxDay = d.id; var ks = keysOf(d), m = Core.estimateMin(ks, ex, S.settings.fast), names = ks.map(function (k) { return ex(k).n; }).join(', '), last = null; ctxDay = null;
  S.logs.forEach(function (l) { if (sameDay(l.dayId, d.id)) last = l; });
  return '<div class="rcard" data-act="open" data-d="' + d.id + '"><div class="rc-h"><div class="g"><h3>' + esc(d.name) + '</h3><div class="mu sm">' + esc(d.tag) + ' · ~' + m + ' min · ' + ks.length + ' ejercicios' + (last ? ' · última vez ' + dateLbl(last.ts) : '') + '</div></div><button class="ib" data-act="rmenu" data-d="' + d.id + '" aria-label="Más opciones">' + ic('dots', 24) + '</button></div><p class="rc-ex">' + esc(names) + '</p><button class="btn-ac btn-w" data-act="start" data-d="' + d.id + '">Empezar rutina</button></div>';
}
function renderTrain() {
  if (view.edit) { renderEdit(); return; }
  if (view.detail) { renderDetail(); return; }
  var p = plan(), days = allDays();
  var h = '<div class="th"><button class="plansel" data-act="plansheet" aria-label="Cambiar plan"><h1>Entrenamiento</h1>' + ic('down', 24) + '</button><button class="ib" data-act="sub-discs" aria-label="Calculadora de discos">' + ic('calc', 24) + '</button></div>';
  h += '<div class="chips plans one">' + [5, 4, 3, 2, 1].map(function (n) { return '<button class="chip' + (S.settings.plan === n ? ' on' : '') + '" data-m-plan="' + n + '" data-act="plan" data-v="' + n + '">' + PLANS[n].label + '</button>'; }).join('') + '</div>';
  h += '<button class="wide" data-act="empty">' + ic('plus', 28) + '<span>Empezar entrenamiento vacío</span></button>';
  h += '<h2 class="sech2">Rutinas</h2><div class="two"><button class="wide" data-act="newr">' + ic('clip', 26) + '<span>Nueva rutina</span></button><button class="wide" data-act="sub-lib">' + ic('search', 26) + '<span>Explorar</span></button></div><div class="two" style="margin-top:8px"><button class="wide" data-act="sub-tech">' + ic('clock', 26) + '<span>Técnicas</span></button><button class="wide" data-act="sub-rec">' + ic('trophy', 26) + '<span>Récords</span></button></div>' + dlBanner();
  h += '<button class="coll" data-act="coll"><i class="' + (view.coll ? 'cl' : '') + '"></i><span>Mis rutinas (' + days.length + ')</span><span class="pill">' + p.label + '</span></button>';
  if (!view.coll) days.forEach(function (d) { h += routineCard(d); });
  h += '<p class="mu sm">Duración estimada con tus series y descansos' + (S.settings.fast ? ' (modo rápido activado)' : '') + '.</p>';
  $('#main').innerHTML = h;
}
function openRMenu(id) {
  var d = dayOf(S.settings.plan, id); if (!d) return; mk = id; var cus = isCustom(id);
  modal('<h2 style="margin-top:0">' + esc(d.name) + '</h2><div class="menu">' + mi('pencil', 'Editar rutina', 'r-edit') + mi('copy', 'Duplicar rutina', 'r-dup') + (!cus && S.edits[id] ? mi('swap', 'Restaurar rutina original', 'r-reset') : '') + (cus ? mi('trash', 'Eliminar rutina', 'r-del', 'da') : '') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cancelar</button>');
}
function renderDetail() {
  var day = dayOf(S.settings.plan, view.detail); if (!day) { view.detail = null; renderTrain(); return; }
  var m = view.metric, ls = S.logs.filter(function (l) { return sameDay(l.dayId, day.id); }).slice(-12);
  var pts = ls.map(function (l) { return { x: shortD(l.ts), y: metricVal(l, m) }; });
  var ks = keysOf(day), mins = Core.estimateMin(ks, ex, S.settings.fast);
  var h = topbar('dback', 'Rutina', '<button class="ib" data-act="rmenu" data-d="' + day.id + '" aria-label="Más opciones">' + ic('dots', 24) + '</button>');
  h += '<h1 class="dtitle">' + esc(day.name) + '</h1><p class="mu" style="margin-top:0">' + esc(day.tag) + ' · ~' + mins + ' min · ' + ks.length + ' ejercicios</p>';
  h += '<button class="btn-ac btn-w big" data-act="start" data-d="' + day.id + '">Empezar rutina</button>';
  h += '<button class="btn-w" data-act="edit" style="margin-top:8px">' + ic('pencil', 18) + ' Editar rutina</button>';
  h += '<div class="card" style="margin-top:14px"><div class="chips one" style="margin-top:0">' + [['vol', 'Volumen'], ['reps', 'Repeticiones'], ['dur', 'Duración']].map(function (x) { return '<button class="chip' + (m === x[0] ? ' on' : '') + '" data-act="metric" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + lineChart(pts, m === 'vol' ? 'kg' : m === 'dur' ? 'min' : '') + '<p class="mu sm" style="margin:6px 0 0">' + (pts.length ? 'Tus últimos ' + pts.length + ' entrenos de esta rutina' : 'Completa esta rutina para ver tu progreso aquí.') + '</p></div>';
  h += '<h2>Ejercicios</h2><div class="card" style="padding:4px 14px">';
  ks.forEach(function (k) { var e = ex(k); h += '<div class="row" data-act="vid" data-k="' + k + '" style="cursor:pointer">' + animHTML(k, 'th2') + '<div class="g"><b>' + esc(e.n) + '</b><div class="mu sm">' + sumHTML(k) + (e.rest ? ' · descanso ' + mmss(e.rest) : '') + '</div></div></div>'; });
  $('#main').innerHTML = h + '</div>';
}
function renderEdit() {
  var day = dayOf(S.settings.plan, view.edit); if (!day) { view.edit = null; renderTrain(); return; }
  var ks = keysOf(day), cus = isCustom(day.id);
  var h = '<div class="top"><button class="ib" data-act="e-done" aria-label="Volver">' + ic('left', 24) + '</button><div class="t">Editar rutina</div><button class="btn-ac fin-b" data-act="e-done">Listo</button></div>';
  if (cus) h += '<input type="text" class="txt" data-f="e-name" maxlength="40" value="' + esc(day.name) + '" placeholder="Nombre de la rutina" style="margin:12px 0">';
  else h += '<h1 class="dtitle">' + esc(day.name) + '</h1>';
  h += '<p class="mu sm">Cambia series, repeticiones, descansos y orden. Se aplica desde tu próximo entreno.</p>';
  ks.forEach(function (k, i) {
    var e = ex(k);
    h += '<section class="ex ed"><div class="ex-h">' + animHTML(k, 'th') + '<h3>' + esc(e.n) + '</h3></div>';
    if (e.m === 'cardio') h += '<div class="fld"><span>Minutos</span><input type="number" inputmode="numeric" data-f="e-min" data-k="' + k + '" value="' + e.min + '"></div>';
    else {
      h += '<div class="fld"><span>' + (e.m === 'time' ? 'Segundos por serie' : 'Reps por serie') + '<br><span class="mu sm">Ej.: 12,12,10 o 4x12</span></span><input type="text" data-f="e-reps" data-k="' + k + '" value="' + e.r.join(',') + '"></div>';
      h += '<div class="fld"><span>Descanso</span><select data-f="e-rest" data-k="' + k + '">' + restOpts(e.rest || 0) + '</select></div>';
      if (isW(k)) h += '<div class="fld"><span>Peso inicial (' + UL() + ')</span><input type="text" inputmode="decimal" data-f="e-kg" data-k="' + k + '" value="' + wd(e.kg) + '"></div>';
    }
    h += '<div class="acts"><button data-act="e-up" data-k="' + k + '"' + (i === 0 ? ' disabled' : '') + '>↑ Subir</button><button data-act="e-dn" data-k="' + k + '"' + (i === ks.length - 1 ? ' disabled' : '') + '>↓ Bajar</button><button class="btn-da" data-act="e-rm" data-k="' + k + '">Quitar</button></div></section>';
  });
  h += '<button class="addex" data-act="e-add">' + ic('plus', 20) + ' Añadir ejercicio</button>';
  if (!cus) h += '<button class="btn-da btn-w" data-act="e-reset" style="margin-top:10px">' + (view.resetArm ? '¿Seguro? Pulsa otra vez para restaurar' : 'Restaurar rutina original') + '</button>';
  $('#main').innerHTML = h;
}

/* ---------- Perfil ---------- */
function weekVal(a, b, m) {
  var v = 0; logsIn(a, b).forEach(function (l) {
    if (m === 'dur') v += (l.dur || 0) / 60; else if (m === 'vol') v += logVol(l); else Object.keys(l.sets).forEach(function (k) { v += l.sets[k].filter(function (s) { return s.done; }).length; });
  });
  return Math.round(v);
}
function renderProfile() {
  var rg = weekRange(weekOff), ls = logsIn(rg[0], rg[1]);
  var vol = 0, series = 0, dur = 0, keys = {}; ls.forEach(function (l) { vol += logVol(l); dur += l.dur || 0; Object.keys(l.sets).forEach(function (k) { var n = l.sets[k].filter(function (s) { return s.done; }).length; if (n) { series += n; keys[k] = 1; } }); });
  var fm = function (d) { return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); };
  var h = '<div class="th"><h1>Perfil</h1><button class="ib" data-act="sub-set" aria-label="Ajustes">' + ic('gear', 24) + '</button></div>';
  h += '<div class="tiles t2" style="margin-bottom:0"><button data-act="sub-stats">' + ic('clip', 26) + '<span>Estadísticas</span></button><button data-act="sub-rec">' + ic('trophy', 26) + '<span>Récords</span></button></div><div class="tiles" style="margin-top:10px"><button data-act="sub-lib">' + ic('dumb', 26) + '<span>Ejercicios</span></button><button data-act="sub-tech">' + ic('swap', 26) + '<span>Técnicas</span></button><button data-act="sub-discs">' + ic('calc', 26) + '<span>Discos</span></button></div>';
  h += calHTML(rg);
  h += '<h2 class="sech2">Resumen semanal</h2><div class="wnav"><button class="ib" data-act="wk" data-v="-1" aria-label="Semana anterior">' + ic('left', 22) + '</button><div class="t">' + fm(rg[0]) + ' – ' + fm(rg[1]) + (weekOff === 0 ? ' (esta semana)' : '') + '</div><button class="ib" data-act="wk" data-v="1"' + (weekOff >= 0 ? ' disabled' : '') + ' aria-label="Semana siguiente">' + ic('right', 22) + '</button></div>';
  h += '<div class="stats"><div class="stat"><b>' + ls.length + '</b><span class="mu sm">entrenos</span></div><div class="stat"><b>' + Math.round(dur / 60) + ' min</b><span class="mu sm">tiempo total</span></div><div class="stat"><b>' + series + '</b><span class="mu sm">series hechas</span></div><div class="stat"><b>' + Math.round(wv(vol)).toLocaleString('es-ES') + '</b><span class="mu sm">' + UL() + ' de volumen</span></div></div>';
  var pm = view.pm, bars = [], mx = 1;
  for (var i = 5; i >= 0; i--) { var r = weekRange(weekOff - i), v = weekVal(r[0], r[1], pm); bars.push([fm(r[0]), v, i === 0]); if (v > mx) mx = v; }
  h += '<div class="card" style="margin-top:12px"><div class="chips one" style="margin-top:0">' + [['dur', 'Duración'], ['vol', 'Volumen'], ['sets', 'Series']].map(function (x) { return '<button class="chip' + (pm === x[0] ? ' on' : '') + '" data-act="pm" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="bars">' + bars.map(function (b) { return '<div class="' + (b[2] ? 'cur' : '') + '"><span class="bv">' + (b[1] ? b[1].toLocaleString('es-ES') : '') + '</span><i style="height:' + Math.max(2, b[1] / mx * 62) + 'px"></i>' + b[0] + '</div>'; }).join('') + '</div><p class="mu sm" style="margin:8px 0 0">' + (pm === 'dur' ? 'Minutos' : pm === 'vol' ? 'Volumen (' + UL() + ')' : 'Series hechas') + ' por semana</p></div>';
  h += weightHTML();
  var prs = []; ls.forEach(function (l) { prsOf(l).forEach(function (t) { prs.push(prTxt(t)); }); });
  if (prs.length) h += '<h2>' + ii('trophy') + ' Récords de la semana</h2><div class="card">' + prs.map(function (p) { return '<div class="row up">' + esc(p) + '</div>'; }).join('') + '</div>';
  var rows = [];
  Object.keys(keys).forEach(function (k) { var s = sug(k); if (s.action === 'none' || s.action === 'start') return; rows.push({ k: k, s: s, cur: s.cur != null ? s.cur : null }); });
  h += '<h2>Para la próxima semana</h2><div class="card">';
  if (!rows.length) h += '<p class="mu" style="margin:0">Cuando entrenes, aquí verás qué peso te recomiendo en cada ejercicio.</p>';
  rows.forEach(function (r) {
    var s = r.s, txt, cls = s.action === 'up' ? 'up' : s.action === 'down' ? 'dn' : 'eq';
    if (s.t != null) txt = s.action === 'up' ? '↑ ' + s.t + ' s' : '= ' + s.t + ' s'; else txt = (s.action === 'up' ? '↑ ' : s.action === 'down' ? '↓ ' : '= ') + wd(r.cur) + (s.action === 'keep' ? '' : ' → ' + wd(s.kg)) + ' ' + UL();
    h += '<div class="row"><div class="g">' + esc(ex(r.k).n) + '</div><b class="' + cls + '">' + txt + '</b></div>';
  });
  h += '</div><p class="mu sm fine">Regla: si completas todas las series con las reps objetivo, subo al siguiente peso que puedas formar con tus discos (≈4 %). Si no llegas, repites; si te quedas muy lejos, bajo un escalón.</p>';
  $('#main').innerHTML = h;
}

/* ---------- subpantallas: discos, ejercicios, ajustes ---------- */
function renderDiscs() {
  var h = topbar('sub-back', 'Calculadora de discos') + '<div class="chips one"><button class="chip' + (discState.mode === 'pair' ? ' on' : '') + '" data-act="dmode" data-v="pair">2 mancuernas (cada una)</button><button class="chip' + (discState.mode === 'single' ? ' on' : '') + '" data-act="dmode" data-v="single">1 mancuerna</button></div>';
  h += '<div class="card"><div class="stepper"><button data-act="dstep" data-v="-1">−</button><button data-act="dstep" data-v="1">+</button></div><div id="discOut">' + discBlock(discState.mode, discState.w) + '</div></div>';
  h += '<div class="fld"><span>Escribir peso (kg)</span><input type="text" inputmode="decimal" data-f="dw" value="' + fmt(discState.w) + '"></div>';
  $('#main').innerHTML = h;
}
function renderSettings() {
  var s = S.settings, h = topbar('sub-back', 'Ajustes');
  h += '<h2>Apariencia y unidades</h2><div class="card"><p class="mu sm fine" style="margin-top:0">Tema</p><div class="chips one" style="margin-top:0">' + [['dark', 'Oscuro'], ['light', 'Claro'], ['auto', 'Automático']].map(function (x) { return '<button class="chip' + ((s.theme || 'dark') === x[0] ? ' on' : '') + '" data-act="theme" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><p class="mu sm fine">Unidad de peso</p><div class="chips" style="margin-top:0"><button class="chip' + (UL() === 'kg' ? ' on' : '') + '" data-act="unit" data-v="kg">Kilos (kg)</button><button class="chip' + (UL() === 'lb' ? ' on' : '') + '" data-act="unit" data-v="lb">Libras (lb)</button></div><p class="mu sm fine">Tus datos se guardan siempre en kg y se convierten al mostrarlos. Los discos y la calculadora siguen en kg porque así están marcados.</p></div>';
  h += '<h2>Entreno</h2><div class="card"><div class="chips" style="margin-top:0"><button class="chip' + (s.smartRest !== false ? ' on' : '') + '" data-act="srest">Descanso inteligente ' + (s.smartRest !== false ? 'sí' : 'no') + '</button><button class="chip' + (s.dlAuto !== false ? ' on' : '') + '" data-act="dlauto">Aviso de descarga ' + (s.dlAuto !== false ? 'sí' : 'no') + '</button><button class="chip' + (s.rir !== false ? ' on' : '') + '" data-act="rirs">Guía de esfuerzo ' + (s.rir !== false ? 'sí' : 'no') + '</button><button class="chip' + (s.hap !== false ? ' on' : '') + '" data-act="hap">Vibración al tocar ' + (s.hap !== false ? 'sí' : 'no') + '</button><button class="chip' + (s.ssSug !== false ? ' on' : '') + '" data-act="sss">Sugerir superseries ' + (s.ssSug !== false ? 'sí' : 'no') + '</button></div><p class="mu sm fine">Descanso inteligente: ajusta el descanso tras cada serie (más si te quedas corto de repeticiones o haces una técnica intensa; menos si la serie fue fácil o al cambiar de ejercicio). Aviso de descarga: te propongo una semana ligera tras 4–5 semanas seguidas o con varios ejercicios estancados. Guía de esfuerzo: muestra en cada ejercicio cuántas repeticiones dejar en reserva.</p><button class="btn-w" data-act="rirg" style="margin-top:8px">' + ii('target') + ' Ver guía de esfuerzo</button></div>';
  h += '<h2>Sonido del descanso</h2><div class="card"><div class="fld"><span>Volumen del aviso<br><span class="mu sm fine">Independiente del volumen del móvil</span></span><b class="tc" id="volN">' + Math.round(s.vol * 100) + ' %</b></div><input type="range" min="0" max="100" step="5" value="' + Math.round(s.vol * 100) + '" data-f="vol">';
  h += '<div class="chips">' + Object.keys(TONES).map(function (t) { return '<button class="chip' + (s.tone === t ? ' on' : '') + '" data-act="tone" data-v="' + t + '">' + TONES[t].name + '</button>'; }).join('') + '</div>';
  h += '<button class="btn-w" data-act="test">' + ii('sound') + ' Probar sonido</button><p class="mu sm fine">El móvil debe tener el sonido de medios activado (no en silencio) y la pantalla encendida durante el entreno.</p>';
  h += '<div class="chips"><button class="chip' + (s.vibrate ? ' on' : '') + '" data-act="vib">Vibración ' + (s.vibrate ? 'sí' : 'no') + '</button><button class="chip' + (s.fast ? ' on' : '') + '" data-act="fast">Modo rápido ' + (s.fast ? 'sí' : 'no') + '</button></div><p class="mu sm fine">Modo rápido: descansos de más de 2 min se acortan a 2 min.</p>' + (NT.ok ? '<div class="chips one"><button class="chip' + (s.notif !== false ? ' on' : '') + '" data-act="ntog">Notificación del entreno ' + (s.notif !== false ? 'sí' : 'no') + '</button></div><p class="mu sm fine">Muestra el ejercicio y la serie en una notificación, con botón para completarla y el descanso.' + (typeof Notification !== 'undefined' && Notification.permission === 'denied' ? ' <b>Los permisos están bloqueados: actívalos en los ajustes del móvil para esta app.</b>' : '') + '</p>' : '') + '</div>';
  h += '<h2>Mis discos</h2><div class="card"><p class="mu sm fine" style="margin-top:0">Cantidad total de discos que tienes (entre las dos mancuernas).</p>';
  Core.SIZES.slice().reverse().forEach(function (z) { h += '<div class="fld"><span>Discos de ' + fmt(z) + ' kg</span><input type="number" inputmode="numeric" min="0" data-f="inv" data-z="' + z + '" value="' + (s.inv[z] || 0) + '"></div>'; });
  h += '<div class="fld"><span>Mancuerna vacía (kg)</span><input type="text" inputmode="decimal" data-f="bar" value="' + fmt(s.bar) + '"></div></div>';
  h += '<h2>Importar desde Hevy</h2><div class="card"><p class="mu sm fine" style="margin-top:0">En Hevy: Perfil → Ajustes → Exportar e importar datos. Elige aquí los archivos CSV de entrenamientos y/o de medidas. Lo que ya esté importado no se duplica.</p><input type="file" id="hevyf" accept=".csv,text/csv,text/plain" multiple class="txt"><button class="btn-w" data-act="hevy" style="margin-top:8px">Importar archivos</button></div>';
  h += '<h2>Copia de seguridad</h2><div class="card"><p class="mu sm fine" style="margin-top:0">' + (cloud.ok ? '' + ii('cloud') + ' Tu historial se guarda también en tu cuenta de Claude.' : 'Ahora mismo se guarda solo en este dispositivo.') + ' Puedes copiar tus datos o pegarlos aquí para restaurarlos.</p><div class="two"><button class="btn-w" data-act="bk-file">' + ii('download') + ' Descargar archivo</button><button class="btn-w" data-act="export">Copiar datos</button></div><p class="mu sm fine">' + (S.settings.lastBk ? 'Última copia: ' + dateLbl(S.settings.lastBk) + '.' : 'Todavía no has hecho ninguna copia.') + ' Te aviso en Inicio si pasan 14 días.</p><input type="file" id="bkf" accept=".json,application/json" style="margin-top:6px"><button class="btn-w" data-act="bk-load" style="margin-top:8px">Importar archivo</button><textarea class="big" id="bk" placeholder="…o pega aquí tus datos para importarlos" style="margin-top:8px"></textarea><button class="btn-w" data-act="import" style="margin-top:8px">Importar texto</button></div>';
  $('#main').innerHTML = h;
}
function renderSub() { var v = view.sub; if (v === 'discs') renderDiscs(); else if (v === 'lib') renderLib(); else if (v === 'rec') renderRec(); else if (v === 'fza') renderFza(); else if (v === 'exp') renderExp(); else if (v === 'tech') renderTech(); else if (v === 'stats') renderStats(); else if (v === 'cal') renderCal(); else renderSettings(); }

/* ---------- render principal ---------- */
function buildTabs() {
  $('#tabs').innerHTML = [['home', 'home', 'Inicio'], ['train', 'dumb', 'Entrenamiento'], ['prof', 'user', 'Perfil']].map(function (t) { return '<button data-t="' + t[0] + '"><span class="pl">' + ic(t[1], 24) + '</span><span>' + t[2] + '</span></button>'; }).join('');
  $('#wbOpen').innerHTML = ic('up', 26); $('#wbFin').innerHTML = ic('check', 24); $('#wbDel').innerHTML = ic('trash', 22);
}
function render() {
  applyTheme(); dlActive();
  if (view.wk && !S.draft) view.wk = false;
  var wk = !!(S.draft && view.wk);
  $('#app').classList.toggle('inwk', wk);
  document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); });
  ctxDay = wk ? S.draft.dayId : (tab === 'train' && !view.sub ? (view.edit || view.detail || null) : null);
  if (wk) renderWorkout();
  else if (view.sub) renderSub();
  else if (tab === 'home') renderHome();
  else if (tab === 'train') renderTrain();
  else renderProfile();
  updateBar();
  var nk = tab + '|' + (view.sub || '') + '|' + (view.detail || '') + '|' + (view.edit || '') + '|' + wk + '|' + (view.exk || '') + '|' + (view.st || ''); if (nk !== lastNav) { lastNav = nk; var mn = $('#main'); mn.classList.remove('enter'); void mn.offsetWidth; mn.classList.add('enter'); }
}
var lastNav = '';
var dm = { k: null, w: 0 };
function openDisc(k) {
  var arr = S.draft.sets[k], s = arr.filter(function (x) { return !x.done; })[0] || arr[0]; dm = { k: k, w: s.kg };
  discModal();
}
function discModal() {
  var md = mode(dm.k) === 'pair' ? 'pair' : 'single';
  modal('<h2 style="margin-top:0">' + esc(ex(dm.k).n) + '</h2><div class="stepper"><button data-m="dm-" >−</button><button data-m="dm+">+</button></div>' + discBlock(md, dm.w) + '<button class="btn-ac btn-w" data-m="duse" style="margin-top:12px">Usar este peso en las series pendientes</button><button class="btn-w" data-m="close" style="margin-top:8px">Cerrar</button>');
}

/* ---------- biblioteca, músculos y comparador ---------- */
var GROUPS = ['Pecho', 'Espalda', 'Hombros', 'Trapecio', 'Bíceps', 'Tríceps', 'Antebrazos', 'Core', 'Piernas', 'Glúteos'];
var SHORT = { pmc: 'Pecho superior', pme: 'Pecho medio', pmi: 'Pecho inferior', ser: 'Serrato', dor: 'Dorsal', red: 'Redondo mayor', rom: 'Espalda media', tri: 'Trapecio inferior', lum: 'Lumbar', trs: 'Trapecio superior', da: 'Hombro anterior', dl: 'Hombro lateral', dp: 'Hombro posterior', rot: 'Manguito rotador', bic: 'Bíceps', bra: 'Braquial', trl: 'Tríceps (larga)', trt: 'Tríceps (lateral)', trm: 'Tríceps (medial)', brr: 'Braquiorradial', fm: 'Flexores de muñeca', em: 'Extensores de muñeca', rec: 'Abdomen', obl: 'Oblicuos', tra: 'Transverso', psa: 'Flexores de cadera', cua: 'Cuádriceps', isq: 'Isquiosurales', gem: 'Gemelos', add: 'Aductores', glu: 'Glúteo mayor', glm: 'Glúteo medio' };
var LVL = ['', 'Leve', 'Secundario', 'Medio', 'Alto', 'Principal'];
var LB = { mode: 'list', g: 'Todos', mu: null, q: '' };
function musOf(k) { return VID[k] ? (MUS[VID[k]] || null) : null; }
function gScore(m, g) { var s = 0; Object.keys(m).forEach(function (c) { if (MUSC[c][1] === g && m[c] > s) s = m[c]; }); return s; }
function topM(m) { var b = null; Object.keys(m).forEach(function (c) { if (!b || m[c] > m[b]) b = c; }); return b; }
function musTxt(m) { return m ? Object.keys(m).filter(function (c) { return m[c] >= 4; }).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 3).map(function (c) { return SHORT[c]; }).join(', ') : ''; }
function repKeys() { var seen = {}, out = []; Object.keys(EX).forEach(function (k) { var id = VID[k] || k; if (!seen[id]) { seen[id] = 1; out.push(k); } }); return out; }
function routineIds() {
  var s = {}; function add(ks) { ks.forEach(function (k) { s[VID[k] || k] = 1; }); }
  Object.keys(PLANS).forEach(function (p) { (PLANS[p].days || PLANS[p]).forEach(function (d) { add(keysOf(d)); }); });
  S.custom.forEach(function (c) { add(c.ex); }); return s;
}
function sameBase(a, b) { return a === b || !!(VID[a] && VID[a] === VID[b]); }
function lastAny(k) {
  var own = Core.lastSession(k, S.logs); if (own) return own;
  for (var i = S.logs.length - 1; i >= 0; i--) {
    var ss = S.logs[i].sets, f = null;
    Object.keys(ss || {}).forEach(function (kk) { if (!f && sameBase(kk, k) && ss[kk].some(function (x) { return x.done; })) f = kk; });
    if (f) return { log: S.logs[i], sets: ss[f] };
  }
  return null;
}
function chipsRow(act, cur, list, m) { return '<div class="scc">' + list.map(function (g) { return '<button class="chip' + (cur === g ? ' on' : '') + '" data-' + (m ? 'm' : 'act') + '="' + act + '" data-v="' + g + '">' + g + '</button>'; }).join('') + '</div>'; }
function exRows(q, skip, sel, act, g) {
  var nq = norm(q || ''), sk = {}; (skip || []).forEach(function (k) { sk[VID[k] || k] = 1; });
  var keys = repKeys().filter(function (k) {
    if (sk[VID[k] || k]) return false; if (nq && norm(EX[k].n).indexOf(nq) < 0) return false;
    if (g && g !== 'Todos') { var m = musOf(k); if (!m || gScore(m, g) < 3) return false; } return true;
  }).sort(function (a, b) { return EX[a].n.localeCompare(EX[b].n, 'es'); });
  if (!keys.length) return '<p class="mu tc" style="padding:20px 0">Sin resultados</p>';
  return keys.map(function (k) { var on = sel && sel.indexOf(k) >= 0; return '<div class="prow' + (on ? ' sel' : '') + '" ' + act + ' data-k="' + k + '">' + animHTML(k, 'th2') + '<div class="g"><b>' + esc(EX[k].n) + '</b><div class="mu sm">' + esc(musTxt(musOf(k)) || origin(k)) + '</div></div>' + (sel ? '<i class="ck">' + ic('check', 16) + '</i>' : '') + '</div>'; }).join('');
}
function libItems() {
  var rid = routineIds(), nq = norm(LB.q || ''), cmp = LB.mode === 'cmp';
  return repKeys().map(function (k) { return { k: k, n: EX[k].n, m: musOf(k), inr: !!rid[VID[k] || k] }; }).filter(function (it) {
    if (nq && norm(it.n).indexOf(nq) < 0) return false;
    if (LB.mu) return it.m && it.m[LB.mu] > 0;
    if (LB.g !== 'Todos') return it.m && gScore(it.m, LB.g) >= (cmp ? 1 : 3);
    return true;
  });
}
function itScore(it) { return !it.m ? 0 : (LB.mu ? (it.m[LB.mu] || 0) : (LB.g !== 'Todos' ? gScore(it.m, LB.g) : 0)); }
function libListHTML() {
  var items = libItems(), cmp = LB.mode === 'cmp';
  items.sort(function (a, b) { return (itScore(b) - itScore(a)) || ((b.inr ? 1 : 0) - (a.inr ? 1 : 0)) || a.n.localeCompare(b.n, 'es'); });
  if (!items.length) return '<p class="mu tc" style="padding:20px 0">Sin resultados</p>';
  var h = '';
  if (cmp) h += '<p class="mu sm" style="margin:4px 0 8px">Estímulo estimado (0–5) en ' + esc(LB.mu ? MUSC[LB.mu][0] : LB.g) + '. Es orientativo: se basa en estudios de electromiografía y biomecánica.</p>';
  items.forEach(function (it) {
    if (cmp) { var s = itScore(it); h += '<div class="crow" data-act="vid" data-k="' + it.k + '"><div class="cn"><b>' + esc(it.n) + '</b>' + (it.inr ? '<span class="bd">En tu rutina</span>' : '') + '</div><div class="cb"><div class="bar5"><i style="width:' + s * 20 + '%"></i></div><b>' + s + '</b></div></div>'; }
    else h += '<div class="prow" data-act="vid" data-k="' + it.k + '">' + animHTML(it.k, 'th2') + '<div class="g"><b>' + esc(it.n) + '</b><div class="mu sm">' + esc(musTxt(it.m)) + '</div></div>' + (it.inr ? '<span class="bd">En tu rutina</span>' : '') + '</div>';
  });
  return h;
}
function renderLib() {
  var cmp = LB.mode === 'cmp'; if (cmp && LB.g === 'Todos') LB.g = 'Pecho';
  var h = topbar('sub-back', 'Biblioteca') + '<div class="seg"><button class="' + (!cmp ? 'on' : '') + '" data-act="lib-mode" data-v="list">Ejercicios</button><button class="' + (cmp ? 'on' : '') + '" data-act="lib-mode" data-v="cmp">Comparar</button></div>';
  h += chipsRow('lib-g', LB.g, cmp ? GROUPS : ['Todos'].concat(GROUPS));
  if (cmp) { var mus = Object.keys(MUSC).filter(function (c) { return MUSC[c][1] === LB.g; }); h += '<div class="scc"><button class="chip' + (!LB.mu ? ' on' : '') + '" data-act="lib-mu" data-v="">Todo el grupo</button>' + mus.map(function (c) { return '<button class="chip' + (LB.mu === c ? ' on' : '') + '" data-act="lib-mu" data-v="' + c + '">' + esc(SHORT[c]) + '</button>'; }).join('') + '</div>'; }
  else h += '<input type="search" class="srch" data-f="libq" placeholder="Buscar ejercicio" value="' + esc(LB.q) + '">';
  $('#main').innerHTML = h + '<div id="liblist">' + libListHTML() + '</div>';
}
function barsHTML(m) { return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).map(function (c) { return '<div class="mrow"><span>' + esc(MUSC[c][0]) + '</span><div class="bar5"><i style="width:' + m[c] * 20 + '%"></i></div><em>' + LVL[m[c]] + '</em></div>'; }).join(''); }
function cmpHTML(k) {
  var m = musOf(k); if (!m) return ''; var c0 = topM(m), id = VID[k], rid = routineIds(), rows = [];
  repKeys().forEach(function (kk) { var mm = musOf(kk), i2 = VID[kk]; if (!mm || !mm[c0]) return; if (i2 !== id && !rid[i2]) return; rows.push({ n: EX[kk].n, s: mm[c0], inr: !!rid[i2], me: i2 === id }); });
  rows.sort(function (a, b) { return (b.s - a.s) || ((b.me ? 1 : 0) - (a.me ? 1 : 0)) || a.n.localeCompare(b.n, 'es'); });
  var mine = rows.filter(function (r) { return r.inr && !r.me; }), best = mine.reduce(function (a, r) { return Math.max(a, r.s); }, 0), me = m[c0], nm = MUSC[c0][0].toLowerCase();
  var v = !mine.length ? 'Ahora mismo no tienes en tus rutinas ningún ejercicio que trabaje ' + nm + '.' : me > best ? 'Estimula más ' + nm + ' que cualquiera de tus ejercicios actuales (el mejor da ' + best + ' de 5).' : me === best ? 'Estimula ' + nm + ' a un nivel parecido al de tus mejores ejercicios actuales.' : 'Estimula menos ' + nm + ' que tu mejor ejercicio actual (' + best + ' de 5).';
  return '<p class="sm" style="margin:0 0 6px">' + esc(v) + '</p><p class="mu sm" style="margin:0 0 6px">Estímulo en ' + esc(MUSC[c0][0]) + ':</p>' + rows.slice(0, 8).map(function (r) { return '<div class="crow' + (r.me ? ' me' : '') + '"><div class="cn"><b>' + esc(r.n) + '</b>' + (r.inr ? '<span class="bd">En tu rutina</span>' : '') + (r.me ? '<span class="bd me">Este</span>' : '') + '</div><div class="cb"><div class="bar5"><i style="width:' + r.s * 20 + '%"></i></div><b>' + r.s + '</b></div></div>'; }).join('');
}
function openVideo(k) {
  var id = VID[k], e = ex(k), m = musOf(k), h = '<h2 style="margin-top:0">' + esc(e.n) + '</h2>' + animHTML(k, 'lg');
  if (m) h += '<h3 class="sh">Músculos que trabaja</h3>' + barsHTML(m) + '<p class="mu sm">Nivel de estímulo estimado según estudios de electromiografía y biomecánica. Es una guía relativa, no una medida exacta.</p>';
  if (TIPS[id]) h += '<h3 class="sh">Técnica</h3><p style="margin:4px 0">' + esc(TIPS[id]) + '</p>';
  if (m) h += '<h3 class="sh">Comparado con tus rutinas</h3>' + cmpHTML(k);
  if (view.sub === 'lib') { mk = k; h += '<button class="btn-ac btn-w" data-m="lib-add" data-k="' + k + '" style="margin-top:14px;min-height:48px">Añadir a una rutina</button>' + (S.draft && !S.draft.sets[k] ? '<button class="btn-w" data-m="lib-wk" data-k="' + k + '" style="margin-top:8px">Añadir al entreno en curso</button>' : ''); }
  if (sessionsOf(baseOf(k)).length) h += '<button class="btn-w" data-m="prog" data-k="' + k + '" style="margin-top:10px">Ver mi progreso en este ejercicio</button>';
  if (swapFrom && S.draft && S.draft.sets[swapFrom] && !S.draft.sets[k]) h += '<button class="btn-ac btn-w" data-m="swap-do" data-k="' + k + '" style="margin-top:10px;min-height:48px">Sustituir en este entreno</button>';
  h += '<p><a href="' + ytUrl(k) + '" target="_blank" rel="noopener noreferrer" class="mu sm">Buscar más vídeos en YouTube</a></p><button class="btn-w" data-m="close">Cerrar</button>';
  modal(h);
}
function pkRender() { var g = $('#pkg'); if (g) g.innerHTML = chipsRow('pk-g', pk.g, ['Todos'].concat(GROUPS), true); $('#pklist').innerHTML = exRows(pk.q, pk.skip, pk.sel, 'data-m="pk-t"', pk.g); }
function addToRoutine(dayId, k) {
  var c = S.custom.filter(function (x) { return x.id === dayId; })[0], arr = c ? c.ex : ensureEdit(dayId).ex;
  if (arr.indexOf(k) >= 0) { toast('Ya está en esa rutina'); return; } arr.push(k); save(); toast('Añadido a la rutina');
}

/* ---------- unidades y tema ---------- */
var LBF = 2.20462;
function UL() { return S.settings.unit === 'lb' ? 'lb' : 'kg'; }
function wv(kg) { return S.settings.unit === 'lb' ? kg * LBF : kg; }
function wd(kg) { if (kg == null || isNaN(kg)) return '—'; return S.settings.unit === 'lb' ? String(Math.round(kg * LBF * 10) / 10).replace('.', ',') : fmt(kg); }
function wu(kg) { return wd(kg) + ' ' + UL(); }
function fromU(v) { return Math.round((S.settings.unit === 'lb' ? v / LBF : v) * 100) / 100; }
function applyTheme() {
  var t = S.settings.theme || 'dark';
  if (t === 'auto') { try { t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { t = 'dark'; } }
  document.documentElement.setAttribute('data-theme', t);
  var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t === 'light' ? '#f3f5f8' : '#0e1116');
}
try { if (window.matchMedia) window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', function () { if (S.settings.theme === 'auto') applyTheme(); }); } catch (e) {}

/* ---------- récords y sesiones por ejercicio ---------- */
function baseOf(k) { return VID[k] || k; }
function kindOf(k) { var m = (EX[k] || {}).m; return m === 'pair' || m === 'single' ? 'w' : m === 'time' ? 't' : m === 'cardio' ? 'c' : 'b'; }
function keyForBase(b) { var ks = Object.keys(EX); for (var i = 0; i < ks.length; i++) if (baseOf(ks[i]) === b) return ks[i]; return b; }
function e1rm(kg, reps) { return kg > 0 && reps > 0 ? kg * (1 + Math.min(reps, 30) / 30) : 0; }
function setVol(s) { if (!s.done) return 0; if (s.parts) { var v = 0; s.parts.forEach(function (p) { v += (p.kg || 0) * p.reps; }); return v; } return s.kg ? s.kg * s.reps : 0; }
function sessionOf(l, base) {
  var o = { ts: l.ts, date: l.date, log: l, maxW: 0, e1: 0, vol: 0, reps: 0, n: 0, sets: [], dl: !!l.dl, kind: null, k: null };
  Object.keys(l.sets).forEach(function (k) {
    if (baseOf(k) !== base) return; if (!o.kind) { o.kind = kindOf(k); o.k = k; }
    l.sets[k].forEach(function (s) {
      if (!s.done) return; o.n++; o.sets.push(s); o.vol += setVol(s); if (s.mt) return;
      if ((s.kg || 0) > o.maxW) o.maxW = s.kg; var e = e1rm(s.kg, s.reps); if (e > o.e1) o.e1 = e; if (s.reps > o.reps) o.reps = s.reps;
    });
  });
  if (!o.n) return null; o.main = o.kind === 'w' ? o.e1 : o.reps; return o;
}
function sessionsOf(base, noDl) { var out = []; S.logs.forEach(function (l) { if (noDl && l.dl) return; var s = sessionOf(l, base); if (s) out.push(s); }); return out; }
function bestBefore(base, ts) {
  var b = { n: 0, maxW: 0, e1: 0, reps: 0 };
  S.logs.forEach(function (l) { if (l.ts >= ts || l.dl) return; var s = sessionOf(l, base); if (!s) return; b.n++; b.maxW = Math.max(b.maxW, s.maxW); b.e1 = Math.max(b.e1, s.e1); b.reps = Math.max(b.reps, s.reps); });
  return b;
}
function cmpPR(kd, s, b) {
  if (kd === 'w') { if (s.maxW > b.maxW + 0.001) return { type: 'peso', val: s.maxW, prev: b.maxW }; if (s.e1 > b.e1 * 1.01) return { type: '1rm', val: s.e1, prev: b.e1 }; return null; }
  if (kd === 'c') return null;
  return s.reps > b.reps ? { type: kd === 't' ? 'tiempo' : 'reps', val: s.reps, prev: b.reps } : null;
}
function prsOf(l) {
  var out = [], seen = {}; if (l.dl) return out;
  Object.keys(l.sets).forEach(function (k) {
    var base = baseOf(k); if (seen[base]) return; seen[base] = 1;
    var s = sessionOf(l, base); if (!s) return; var b = bestBefore(base, l.ts); if (!b.n) return;
    var t = cmpPR(s.kind, s, b); if (t) { t.k = k; t.ts = l.ts; out.push(t); }
  });
  return out;
}
function prCount(l) { return prsOf(l).length; }
function prTxt(t) {
  var n = exN(t.k);
  if (t.type === 'peso') return n + ': peso máximo ' + wu(t.prev) + ' → ' + wu(t.val);
  if (t.type === '1rm') return n + ': 1RM estimado ' + wu(Math.round(t.prev * 2) / 2) + ' → ' + wu(Math.round(t.val * 2) / 2);
  return n + ': ' + t.prev + ' → ' + t.val + (t.type === 'tiempo' ? ' s' : ' reps');
}
function livePR(k, i) {
  var d = S.draft, s = d.sets[k][i], kd = kindOf(k); if (!s.done || s.mt || kd === 'c' || d.dl) return null;
  var base = baseOf(k), b = bestBefore(base, Infinity); if (!b.n) return null;
  Object.keys(d.sets).forEach(function (kk) { if (baseOf(kk) !== base) return; d.sets[kk].forEach(function (x, j) { if ((kk === k && j === i) || !x.done || x.mt) return; b.maxW = Math.max(b.maxW, x.kg || 0); b.e1 = Math.max(b.e1, e1rm(x.kg, x.reps)); b.reps = Math.max(b.reps, x.reps); }); });
  return cmpPR(kd, { maxW: s.kg || 0, e1: e1rm(s.kg, s.reps), reps: s.reps }, b);
}
function recentPRs(n) {
  var out = []; for (var i = S.logs.length - 1; i >= 0 && out.length < n; i--) { prsOf(S.logs[i]).forEach(function (t) { out.push(t); }); } return out.slice(0, n);
}

/* ---------- estancamiento, alternativas y descarga ---------- */
function stagOf(base) {
  var ss = sessionsOf(base, true).filter(function (x) { return x.main > 0 && x.kind !== 'c'; }); if (ss.length < 4) return null;
  var r = ss.slice(-6), bi = 0; r.forEach(function (x, i) { if (x.main > r[bi].main * 1.01) bi = i; });
  var since = r.length - 1 - bi; if (since < 3 || Date.now() - r[r.length - 1].ts > 28 * 864e5) return null;
  return { base: base, k: r[r.length - 1].k, since: since, kind: r[0].kind };
}
function stagList() {
  var seen = {}, out = [], lim = Date.now() - 28 * 864e5;
  S.logs.forEach(function (l) { if (l.ts < lim || l.dl) return; Object.keys(l.sets).forEach(function (k) { seen[baseOf(k)] = 1; }); });
  Object.keys(seen).forEach(function (b) { var s = stagOf(b); if (s) out.push(s); });
  return out.sort(function (a, b) { return b.since - a.since; });
}
function altsFor(k, n) {
  var b = baseOf(k), m = MUS[b]; if (!m) return []; var c0 = topM(m), out = [], kd = kindOf(k);
  repKeys().forEach(function (kk) {
    var bb = baseOf(kk), mm = MUS[bb]; if (bb === b || !mm || !mm[c0] || mm[c0] < Math.max(4, m[c0] - 1) || kindOf(kk) === 'c') return;
    var ss = sessionsOf(bb, true), last = ss.length ? ss[ss.length - 1].ts : 0; out.push({ k: kk, s: mm[c0], last: last, same: kindOf(kk) === kd ? 1 : 0 });
  });
  out.sort(function (a, c) { return (c.s - a.s) || (c.same - a.same) || (a.last - c.last); });
  return out.slice(0, n).map(function (x) { return x.k; });
}
function dl() { var d = S.settings.dl; if (!d || typeof d !== 'object') d = S.settings.dl = { on: false, start: 0, last: 0, snooze: 0 }; return d; }
function dlActive() {
  var d = dl();
  if (d.on && Date.now() - d.start > 7 * 864e5) { d.on = false; d.last = Date.now(); save(); toast('Semana de descarga terminada: vuelves a tu progresión normal'); }
  return !!d.on;
}
function weekHas(off) { var r = weekRange(off); return logsIn(r[0], r[1]).length > 0; }
function streakWeeks() { var n = 0; for (var o = 0; o > -200; o--) { if (weekHas(o)) n++; else if (o !== 0) break; } return n; }
function trainWeeksSinceBreak() {
  var d = dl(), n = 0;
  for (var o = 0; o > -60; o--) {
    var r = weekRange(o), ls = logsIn(r[0], r[1]).filter(function (l) { return !l.dl; });
    if (d.last && r[1].getTime() < d.last) break;
    if (ls.length) n++; else if (o !== 0) break;
  }
  return n;
}
function dlAdvice() {
  var d = dl(); if (S.settings.dlAuto === false || dlActive() || Date.now() < (d.snooze || 0) || !S.logs.length) return null;
  var w = trainWeeksSinceBreak(), st = stagList().length;
  if (w >= 5) return { w: w, st: st, why: 'Llevas ' + w + ' semanas seguidas entrenando sin descargar.' };
  if (w >= 4 && st >= 3) return { w: w, st: st, why: 'Llevas ' + w + ' semanas entrenando y ' + st + ' ejercicios están estancados.' };
  return null;
}
function dlReduce(k, arr) {
  var keep = arr.length > 2 ? Math.max(2, Math.round(arr.length * 0.6)) : arr.length; arr = arr.slice(0, keep);
  if (isW(k)) { var l = list(k); arr.forEach(function (s) { if (s.kg == null) return; var t = s.kg * 0.9, b = null; l.forEach(function (x) { if (x <= t + 1e-6) b = x; }); if (b != null) s.kg = b; }); }
  return arr;
}
function dlBanner() {
  var d = dl();
  if (dlActive()) { var left = Math.max(1, Math.ceil((d.start + 7 * 864e5 - Date.now()) / 864e5)); return '<div class="banner sm"><span class="bt">' + ii('leaf') + ' Descarga activa · ' + left + ' día' + (left > 1 ? 's' : '') + '</span><button class="mini" data-act="dl-end">Terminar</button></div>'; }
  var a = dlAdvice(); if (!a) return '';
  return '<div class="banner sm"><span class="bt">' + ii('leaf') + ' Descarga recomendada</span><button class="mini ac" data-act="dl-on">Activar</button><button class="mini" data-act="dl-snooze">Ahora no</button></div>';
}
function stagCard() {
  var l = stagList(); if (!l.length) return '';
  var h = '<div class="card"><b>' + ii('warn') + ' Ejercicios estancados</b><p class="mu sm" style="margin:2px 0 6px">Sin superar tu mejor marca en las últimas sesiones.</p>';
  l.slice(0, 4).forEach(function (s) { h += '<button class="rowb" data-act="stag" data-k="' + s.k + '"><span class="g"><span class="dot z-' + (s.since >= 7 ? 'lo' : 'mid') + '"></span>' + esc(exN(s.k)) + '</span><span class="mu sm">' + s.since + ' sesiones ›</span></button>'; });
  return h + '</div>';
}

/* ---------- volumen por músculo ---------- */
var GRANGE = { Pecho: [10, 20], Espalda: [10, 20], Hombros: [8, 18], Trapecio: [4, 12], 'Bíceps': [8, 16], 'Tríceps': [8, 16], Antebrazos: [4, 12], Core: [6, 16], Piernas: [10, 20], 'Glúteos': [6, 16] };
function muscleSets(logs) {
  var codes = {}, groups = {};
  logs.forEach(function (l) {
    Object.keys(l.sets).forEach(function (k) {
      var m = musOf(k); if (!m) return; var n = l.sets[k].filter(function (s) { return s.done; }).length; if (!n) return; var gm = {};
      Object.keys(m).forEach(function (c) { var w = m[c] >= 4 ? 1 : m[c] === 3 ? 0.5 : 0; if (!w) return; codes[c] = (codes[c] || 0) + w * n; var g = MUSC[c][1]; if (!gm[g] || w > gm[g]) gm[g] = w; });
      Object.keys(gm).forEach(function (g) { groups[g] = (groups[g] || 0) + gm[g] * n; });
    });
  });
  return { codes: codes, groups: groups };
}
function nS(v) { return String(Math.round(v * 10) / 10).replace('.', ','); }
function periodStats(ls) {
  var o = { n: ls.length, dur: 0, vol: 0, sets: 0, pr: 0, days: {} };
  ls.forEach(function (l) { o.dur += l.dur || 0; o.vol += logVol(l); o.days[l.date] = 1; o.pr += prCount(l); Object.keys(l.sets).forEach(function (k) { o.sets += l.sets[k].filter(function (s) { return s.done; }).length; }); });
  o.nd = Object.keys(o.days).length; return o;
}
function deltaHTML(a, b) {
  if (!b && !a) return '<span class="mu">—</span>'; if (!b) return '<span class="up">nuevo</span>';
  var p = Math.round((a - b) / b * 100); if (p === 0) return '<span class="mu">=</span>';
  return '<span class="' + (p > 0 ? 'up' : 'dn') + '">' + (p > 0 ? '▲ ' : '▼ ') + Math.abs(p) + ' %</span>';
}
function cmpRows(a, b) {
  var rows = [['Entrenos', a.n, b.n, String], ['Tiempo', a.dur / 60, b.dur / 60, function (v) { return durM(v * 60); }], ['Volumen', a.vol, b.vol, volTxt], ['Series', a.sets, b.sets, String], ['Récords', a.pr, b.pr, String]];
  return '<div class="card"><div class="cmp hd"><span></span><span>Actual</span><span>Anterior</span><span></span></div>' + rows.map(function (r) { return '<div class="cmp"><span>' + r[0] + '</span><b>' + r[3](r[1]) + '</b><span class="mu">' + r[3](r[2]) + '</span>' + deltaHTML(r[1], r[2]) + '</div>'; }).join('') + '</div>';
}
function grpZone(v, gn, mult) { var r = [GRANGE[gn][0] * mult, GRANGE[gn][1] * mult]; return !v ? 'z0' : v < r[0] * 0.6 ? 'z-lo' : v < r[0] ? 'z-mid' : v <= r[1] ? 'z-ok' : 'z-hi'; }
function bodyMap(g, mult) {
  mult = mult || 1; var COL = { 'z-lo': '#ff5a5a', 'z-mid': '#ffa63d', 'z-ok': '#34d98f', 'z-hi': '#5b9dff' };
  function fig(v, lbl) {
    var o = (window.BODYMAP ? window.BODYMAP[v] : []).map(function (m) {
      var zz = grpZone(g[m.g] || 0, m.g, mult); if (zz === 'z0') return '';
      return '<path d="' + m.d + '" transform="translate(' + m.t[0] + ' ' + m.t[1] + ')" fill="' + COL[zz] + '" class="bov" data-act="mg" data-v="' + m.g + '"/>';
    }).join('');
    return '<div class="bfig"><svg viewBox="0 0 361.1 541.9" role="img" aria-label="' + lbl + '"><image href="body/' + v + '.webp" width="361.1" height="541.9"/>' + o + '</svg><span class="bfl">' + lbl + '</span></div>';
  }
  return '<div class="card bmap"><div class="bfigs">' + fig('front', 'Frente') + fig('back', 'Espalda') + '</div><div class="leg"><span><i class="dot z-z0"></i>Sin series</span><span><i class="dot z-lo"></i>Bajo</span><span><i class="dot z-mid"></i>Casi</span><span><i class="dot z-ok"></i>Bien</span><span><i class="dot z-hi"></i>Alto</span></div><p class="mu fine" style="margin:6px 0 0">Colores según tus series frente a la meta de cada grupo. Toca un músculo para ver el detalle. Ilustración: js-rich-body-highlighter (MIT).</p></div>';
}
function groupBars(g, ref, mult) {
  var h = '<div class="card">'; mult = mult || 1;
  GROUPS.forEach(function (gn) {
    var v = g[gn] || 0, r = [Math.round(GRANGE[gn][0] * mult), Math.round(GRANGE[gn][1] * mult)], z = v < r[0] * 0.6 ? 'lo' : v < r[0] ? 'mid' : v <= r[1] ? 'ok' : 'hi', w = Math.min(100, v / (r[1] * 1.3) * 100);
    var zz = v ? z : 'z0', zl = { z0: 'Sin series', lo: 'Bajo', mid: 'Casi', ok: 'Bien', hi: 'Alto' }[zz];
    h += '<div class="gb" data-act="mg" data-v="' + gn + '"><div class="gbh"><b><span class="dot z-' + zz + '"></span>' + gn + '</b><span class="mu sm">' + nS(v) + ' series · meta ' + r[0] + '–' + r[1] + ' · <b class="zt z-' + zz + '">' + zl + '</b></span></div><div class="bar5 ' + z + '"><i style="width:' + w + '%"></i><u style="left:' + (r[0] / (r[1] * 1.3) * 100) + '%"></u><u style="left:' + (r[1] / (r[1] * 1.3) * 100) + '%"></u></div>';
    if (view.mg === gn && ref) { Object.keys(MUSC).filter(function (c) { return MUSC[c][1] === gn; }).forEach(function (c) { var x = ref.codes[c] || 0; h += '<div class="mrow2"><span>' + esc(SHORT[c]) + '</span><b>' + nS(x) + '</b></div>'; }); }
    h += '</div>';
  });
  return h + '</div>';
}

/* ---------- técnicas de intensidad, superseries y descanso inteligente ---------- */
function techById(id) { for (var i = 0; i < TECH.length; i++) if (TECH[i].id === id) return TECH[i]; return null; }
function ssPartner(k) { var a = S.draft && S.draft.ss; if (!a) return null; for (var i = 0; i < a.length; i++) { if (a[i][0] === k && S.draft.sets[a[i][1]]) return a[i][1]; if (a[i][1] === k && S.draft.sets[a[i][0]]) return a[i][0]; } return null; }
function firstUndone(k) { var a = S.draft.sets[k]; for (var i = 0; i < a.length; i++) if (!a[i].done) return i; return -1; }
function techRow(k) {
  var id = S.draft.tech && S.draft.tech[k], t = id && techById(id), p = ssPartner(k), h = '<div class="chr">';
  if (p) h += '<span class="tag">' + ii('link') + ' Superserie con ' + esc(exN(p)) + '</span>';
  if (t) { h += '<span class="tag">' + t.ico + ' ' + esc(t.n) + '</span>'; if (t.run) { var nx = firstUndone(k); if (nx >= 0) h += '<button class="mode go" data-act="tguide" data-k="' + k + '" data-i="' + nx + '">▶ Guiar serie ' + (nx + 1) + '</button>'; } }
  return h + '<button class="mode" data-act="tech" data-k="' + k + '">' + ii('bolt', 15) + (t || p ? 'Cambiar técnica' : 'Técnica') + '</button></div>';
}
function stagWarn(k) {
  var s = kindOf(k) === 'c' ? null : stagOf(baseOf(k)); if (!s) return '';
  return '<button class="warnb" data-act="stag" data-k="' + k + '">' + ii('warn') + ' Llevas ' + s.since + ' sesiones sin mejorar · ver opciones</button>';
}
function openTechPick(k) {
  mk = k; var w = isW(k), cur = S.draft.tech && S.draft.tech[k], p = ssPartner(k);
  var h = '<h2 style="margin-top:0">Técnica · ' + esc(exN(k)) + '</h2><div class="menu">';
  TECH.forEach(function (t) {
    if (t.id === 'drop' && !w) return;
    h += '<button class="mi" data-m="tech-set" data-id="' + t.id + '"><span><b>' + t.ico + ' ' + esc(t.n) + '</b><br><span class="mu sm">' + esc(t.short) + '</span></span>' + (cur === t.id || (t.id === 'ss' && p) ? ic('check', 22) : '') + '</button>';
  });
  if (cur || p) h += '<button class="mi da" data-m="tech-set" data-id="none"><span>Quitar técnica</span></button>';
  modal(h + '</div><button class="btn-w" data-m="tech-info" style="margin-top:6px">Qué hace cada técnica</button><button class="btn-w" data-m="close" style="margin-top:6px">Cerrar</button>');
}
function openSSPick(k) {
  var ks = Object.keys(S.draft.sets).filter(function (x) { return x !== k && !ssPartner(x) && kindOf(x) !== 'c'; });
  if (!ks.length) { modal('<h2 style="margin-top:0">Superserie</h2><p class="mu">Añade antes otro ejercicio a este entreno para emparejarlo.</p><button class="btn-w" data-m="close">Cerrar</button>'); return; }
  modal('<h2 style="margin-top:0">Superserie con…</h2><p class="mu sm">Haces una serie de cada ejercicio seguidas y descansas al terminar el par. Lo ideal son músculos opuestos.</p><div class="menu">' + ks.map(function (x) { return '<button class="mi" data-m="ss-do" data-k="' + x + '"><span>' + esc(exN(x)) + '</span></button>'; }).join('') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cancelar</button>');
}
function ssLink(a, b) {
  var d = S.draft; d.ss = (d.ss || []).filter(function (p) { return p.indexOf(a) < 0 && p.indexOf(b) < 0; }); d.ss.push([a, b]);
  var out = {}; Object.keys(d.sets).forEach(function (x) { if (x === b) return; out[x] = d.sets[x]; if (x === a) out[b] = d.sets[b]; }); d.sets = out;
}
function ssUnlink(k) { var d = S.draft; d.ss = (d.ss || []).filter(function (p) { return p.indexOf(k) < 0; }); }
function smartRest(k, i, s, partner) {
  var base = restEff(k); if (partner) base = Math.max(base, restEff(partner));
  if (!base) return { sec: 0, label: 'Descanso' };
  if (S.settings.smartRest === false) return { sec: base, label: 'Descanso' };
  var f = 1, why = '', arr = S.draft.sets[k], lastSet = i === arr.length - 1;
  if (s.mt) { f *= 1.25; why = 'técnica intensa'; }
  else if (isW(k) || kindOf(k) === 'b') {
    var diff = s.reps - s.tgt;
    if (diff <= -2) { f *= 1.25; why = 'te quedaste corto de reps'; }
    else if (diff >= 3) { f *= 0.85; why = 'serie fácil'; }
    else if (s.tgt && s.tgt <= 8 && isW(k)) { f *= 1.15; why = 'serie pesada'; }
  }
  if (lastSet) { f *= 0.85; why = why || 'cambio de ejercicio'; }
  var sec = Math.max(30, Math.min(240, Math.round(base * f / 5) * 5)); if (S.settings.fast) sec = Math.min(sec, 120);
  return { sec: sec, label: sec === base ? 'Descanso' : 'Descanso ' + mmss(sec) + ' · ' + why };
}
function okSet(k, i) {
  var s = S.draft.sets[k][i]; s.done = !s.done;
  var msg = '';
  if (!s.done) { delete s.pr; if (s.mt) { delete s.mt; delete s.parts; } }
  if (s.done && isW(k) && s.kg != null && ex(k).m !== 'cardio') {
    var diff = s.reps - s.tgt, rest = S.draft.sets[k].filter(function (x, j) { return j > i && !x.done; });
    if (rest.length && diff <= -3) { var lo = Core.prevWeight(s.kg, list(k)); if (lo !== null) { rest.forEach(function (x) { x.kg = lo; }); msg = 'Siguiente serie: baja a ' + wu(lo) + ' para llegar a las reps'; } }
    else if (rest.length && diff >= 3) { var hi = Core.nextWeight(s.kg, list(k)); if (hi !== null) { rest.forEach(function (x) { x.kg = hi; }); msg = 'Te sobraron reps: prueba ' + wu(hi) + ' en la siguiente'; } }
  }
  if (s.done) { var pt = livePR(k, i); if (pt) { s.pr = pt.type; msg = '🏆 ¡Récord! ' + prTxt(Object.assign({ k: k }, pt)); } }
  save(); refreshCard(k); updateStats(); if (msg) toast(msg);
  if (s.done) { hap(s.pr ? [20, 50, 20] : 14); var pr_ = document.querySelector('.srow[data-k="' + k + '"][data-i="' + i + '"]'); if (pr_) pr_.classList.add('pop'); }
  if (s.done) afterSetDone(k, i);
}
/* ---------- notificación del entreno (solo en la app instalada) ---------- */
function ntOn() { return NT.ok && S.settings.notif !== false && Notification.permission === 'granted'; }
function ntAsk() { if (NT.ok && S.settings.notif !== false && Notification.permission === 'default') { try { Notification.requestPermission().then(function () { ntSync(); }); } catch (e) {} } }
function ntCur() {
  if (!S.draft) return null; var ks = Object.keys(S.draft.sets);
  for (var a = 0; a < ks.length; a++) { var i = firstUndone(ks[a]); if (i >= 0) return { k: ks[a], i: i }; }
  return null;
}
function ntClose() {
  clearTimeout(NT.t); NT.sig = ''; if (!NT.ok) return;
  navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.getNotifications({ tag: 'wk' }).then(function (l) { l.forEach(function (n) { n.close(); }); }); }).catch(function () {});
}
function ntSync(alert) {
  if (!NT.ok) return; if (alert) NT.al = true; clearTimeout(NT.t); NT.t = setTimeout(ntPost, 250);
}
function ntBar(f, txt) {
  try {
    f = Math.max(0, Math.min(1, f)); var c = document.createElement('canvas'); c.width = 800; c.height = 120; var g = c.getContext('2d'), x = 20, y = 66, w = 760, h = 32, r = 16;
    function rr(ww) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + h, r); g.arcTo(x + ww, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); }
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 6; g.fillStyle = '#ffffff'; g.font = '700 44px Roboto, Arial, sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(txt, x, 50);
    g.shadowBlur = 0; g.fillStyle = 'rgba(128,140,134,.45)'; rr(w); g.fill();
    if (f > 0.01) { g.fillStyle = '#3ddc97'; rr(Math.max(2 * r, w * f)); g.fill(); }
    return c.toDataURL('image/png');
  } catch (e) { return null; }
}
function ntInfo() {
  var c = ntCur(); if (!c) return { name: 'Entreno completado', det: 'Abre la app para terminarlo y guardarlo.' };
  var k = c.k, s = S.draft.sets[k][c.i], e = ex(k), n = S.draft.sets[k].length;
  return { name: exN(k), det: 'Serie ' + (c.i + 1) + ' de ' + n + ' · ' + (e.m === 'cardio' ? s.reps + ' min' : (e.m === 'time' ? s.reps + ' s' : (isW(k) && s.kg != null ? wu(s.kg) + ' × ' : '') + s.reps + (isW(k) && s.kg != null ? '' : ' reps'))) };
}
function ntSw(m) { if (!NT.ok) return; try { navigator.serviceWorker.ready.then(function (r) { if (r.active) r.active.postMessage(m); }); } catch (e) {} }
function ntRestSw() { if (!S.draft || !ntOn()) return; var i = ntInfo(); ntSw({ t: 'rest', end: R.end, total: R.total, name: i.name, det: i.det }); }
function ntPost() {
  var al = NT.al && !document.hidden; NT.al = false;
  if (!S.draft) { ntClose(); return; }
  if (!ntOn()) return;
  var c = ntCur(), resting = R.end > Date.now(), t, b, acts = [], det = '', img = null, rt = '';
  if (!c) { t = 'Entreno completado'; b = 'Abre la app para terminarlo y guardarlo.'; }
  else {
    var k = c.k, s = S.draft.sets[k][c.i], e = ex(k), n = S.draft.sets[k].length;
    det = 'Serie ' + (c.i + 1) + ' de ' + n + ' · ' + (e.m === 'cardio' ? s.reps + ' min' : (e.m === 'time' ? s.reps + ' s' : (isW(k) && s.kg != null ? wu(s.kg) + ' × ' : '') + s.reps + (isW(k) && s.kg != null ? '' : ' reps')));
    if (resting) { var lf = Math.max(0, (R.end - Date.now()) / 1000), fl = Math.round(Math.min(1, lf / (R.total || 1)) * 16); t = exN(k); rt = 'Descanso ' + mmss(lf); b = rt + ' · Siguiente: ' + det; img = ntBar(lf / (R.total || 1), rt); acts = [{ action: 'skip', title: 'Saltar descanso' }]; }
    else { t = exN(k); b = det; acts = [{ action: 'done', title: '✓ Completar serie' }]; }
  }
  var sig = t + '|' + b + '|' + rt; if (sig === NT.sig) return; NT.sig = sig;
  var o = { body: b, tag: 'wk', renotify: !!al, silent: !al, requireInteraction: true, icon: 'icon-192.png', badge: 'badge-96.png', actions: acts };
  if (al) o.vibrate = [250, 100, 250];
  if (img) o.image = img;
  navigator.serviceWorker.ready.then(function (r) { return r.showNotification(t, o); }).catch(function () {});
}
function ntAct(a) {
  if (!S.draft) return;
  if (a === 'done') { if (R.end > Date.now()) return; var c = ntCur(); if (!c) return; okSet(c.k, c.i); }
  else if (a === 'skip') { stopRest(); }
  NT.sig = ''; ntSync();
}
if (NT.ok) {
  navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.t === 'nt') ntAct(e.data.a); });
}

function afterSetDone(k, i) {
  var s = S.draft.sets[k][i]; audio();
  var keys = Object.keys(S.draft.sets), lastEx = keys[keys.length - 1] === k, lastSet = i === S.draft.sets[k].length - 1;
  if (ex(k).m === 'cardio') return;
  var p = ssPartner(k);
  if (p && keys.indexOf(k) < keys.indexOf(p) && S.draft.sets[p].some(function (x) { return !x.done; })) { stopRest(); toast('Superserie: ahora ' + exN(p)); return; }
  if (lastEx && lastSet && !p) return;
  var r = smartRest(k, i, s, p && S.draft.sets[p].some(function (x) { return !x.done; }) ? p : null);
  if (lastEx && lastSet) return;
  startRest(r.sec, p ? 'Descanso · superserie' : r.label);
}

/* guiado paso a paso */
var RN = null;
function dropKg(k, kg) { var l = list(k), t = kg * 0.8, b = null; l.forEach(function (x) { if (x <= t + 1e-6) b = x; }); return b != null ? b : l[0]; }
function techSteps(t, k, kg, tgt) {
  var st = [], w = isW(k);
  function W(label, reps, fail, kg2) { st.push({ t: 'w', label: label, reps: reps, fail: !!fail, kg: w ? (kg2 != null ? kg2 : kg) : null }); }
  function Rr(sec, label, kg2) { st.push({ t: 'r', sec: sec, label: label || 'Descansa', kg: kg2 }); }
  if (t === 'p37') [3, 4, 5, 6, 7].forEach(function (n, j) { if (j) Rr(15); W(n + ' repeticiones', n, false); });
  else if (t === 'rp') { W('Serie 1 · hasta el fallo técnico', tgt, true); Rr(20); W('Serie 2 · hasta el fallo', 0, true); Rr(20); W('Serie 3 · hasta el fallo', 0, true); }
  else if (t === 'drop') { var k2 = dropKg(k, kg), k3 = dropKg(k, k2); W('Serie 1 · hasta el fallo', tgt, true, kg); Rr(10, 'Baja a ' + wu(k2) + ' (' + discText(k, k2) + ')', k2); W('Serie 2 · hasta el fallo', 0, true, k2); Rr(10, 'Baja a ' + wu(k3) + ' (' + discText(k, k3) + ')', k3); W('Serie 3 · hasta el fallo', 0, true, k3); }
  else if (t === 'myo') { W('Activación · 12–15 reps cerca del fallo', 12, true); for (var j = 0; j < 4; j++) { Rr(15); W('Mini-serie ' + (j + 1) + ' · 3–5 reps', 4, true); } }
  else if (t === 'cluster') for (var c = 0; c < 4; c++) { if (c) Rr(20); W('Bloque ' + (c + 1) + ' · 3 repeticiones', 3, false); }
  else if (t === 't21') { W('Mitad inferior del recorrido', 7, false); W('Mitad superior del recorrido', 7, false); W('Recorrido completo', 7, false); }
  return st;
}
function rnStop() { if (RN) { clearInterval(RN.iv); RN = null; cancelBeeps(); } }
function rnStart(k, i) {
  var s = S.draft.sets[k][i], t = S.draft.tech && S.draft.tech[k]; if (!t || !techById(t)) return; stopRest();
  RN = { k: k, i: i, t: t, kg: s.kg, tgt: s.tgt, steps: null, idx: -1, parts: [], iv: null, end: 0 }; rnRender();
}
function rnRender() {
  var r = RN; if (!r) return; var tc = techById(r.t), w = isW(r.k), h = '<h2 style="margin:0">' + tc.ico + ' ' + esc(tc.n) + '</h2><p class="mu sm" style="margin:2px 0 10px">' + esc(exN(r.k)) + ' · serie ' + (r.i + 1) + '</p>';
  if (r.idx < 0) {
    h += '<p>' + esc(tc.how) + '</p>';
    if (w) h += '<div class="stepper" style="margin:10px 0"><button data-m="rn-kgm">−</button><b class="bigw" style="margin:0">' + wu(r.kg) + '</b><button data-m="rn-kgp">+</button></div><p class="mu sm tc">' + esc(discText(r.k, r.kg)) + '</p>';
    if (tc.warn) h += '<p class="mu sm">' + ii('warn') + ' ' + esc(tc.warn) + '</p>';
    h += '<button class="btn-ac btn-w" data-m="rn-go" style="min-height:52px">Empezar</button><button class="btn-w" data-m="rn-x" style="margin-top:8px">Cancelar</button>'; modal(h); return;
  }
  var st = r.steps[r.idx], tot = r.steps.filter(function (x) { return x.t === 'w'; }).length, dn = r.parts.length;
  h += '<div class="dots">' + r.steps.filter(function (x) { return x.t === 'w'; }).map(function (x, j) { return '<i class="' + (j < dn ? 'on' : '') + '"></i>'; }).join('') + '</div>';
  if (!st) {
    var sum = 0; r.parts.forEach(function (p) { sum += p.reps; });
    h += '<div class="tc"><div class="bigw" style="margin:6px 0">' + sum + ' reps</div><p class="mu">' + r.parts.map(function (p) { return (w ? wd(p.kg) + '×' : '') + p.reps; }).join(' · ') + '</p></div><button class="btn-ac btn-w" data-m="rn-save" style="min-height:52px">Guardar serie</button><button class="btn-w" data-m="rn-x" style="margin-top:8px">Descartar</button>'; modal(h); return;
  }
  if (st.t === 'w') {
    h += '<div class="tc"><p class="mu" style="margin:0">' + esc(st.label) + '</p>' + (w ? '<div class="bigw" style="margin:6px 0">' + wu(st.kg) + '</div>' : '') + (st.fail ? '<p class="mu sm">Apunta cuántas hiciste</p><input type="number" inputmode="numeric" id="rnin" class="txt tc" style="font-size:28px;max-width:140px;margin:6px auto" value="' + (st.reps || '') + '">' : '<div class="bigw" style="margin:6px 0">' + st.reps + ' reps</div>') + '</div><button class="btn-ac btn-w" data-m="rn-next" style="min-height:52px;margin-top:8px">' + (st.fail ? 'Listo' : 'Hecho') + '</button>';
  } else {
    r.end = Date.now() + st.sec * 1000; beeps(st.sec); clearInterval(r.iv); r.iv = setInterval(rnTick, 250);
    h += '<div class="tc"><p class="mu" style="margin:0">' + esc(st.label) + '</p><div class="bigw" id="rnT" style="margin:6px 0">' + mmss(st.sec) + '</div></div><button class="btn-w" data-m="rn-skip" style="margin-top:8px">Saltar descanso</button>';
  }
  modal(h + '<button class="btn-w" data-m="rn-x" style="margin-top:8px">Cancelar</button>');
}
function rnTick() {
  if (!RN || !RN.end) return; var left = (RN.end - Date.now()) / 1000, e = $('#rnT');
  if (left <= 0) { clearInterval(RN.iv); vibrate(); RN.idx++; rnRender(); return; } if (e) e.textContent = mmss(left);
}
function rnSave() {
  var r = RN; if (!r) return; var s = S.draft.sets[r.k][r.i], sum = 0, mx = 0; r.parts.forEach(function (p) { sum += p.reps; if ((p.kg || 0) > mx) mx = p.kg; });
  s.parts = r.parts.slice(); s.reps = sum; if (isW(r.k)) s.kg = r.parts[0].kg; s.tgt = sum; s.mt = r.t; s.done = true; delete s.pr;
  var k = r.k, i = r.i; rnStop(); save(); closeModal(); refreshCard(k); updateStats(); afterSetDone(k, i);
}

/* ---------- pantallas: récords, ejercicio, técnicas ---------- */
function renderFza() {
  var now = Date.now(), seen = {}, rows = [];
  S.logs.forEach(function (l) { Object.keys(l.sets).forEach(function (k) { var b = baseOf(k); if (!seen[b] && kindOf(k) === 'w') seen[b] = k; }); });
  Object.keys(seen).forEach(function (b) {
    var ss = sessionsOf(b, true).filter(function (x) { return x.e1 > 0; }); if (!ss.length) return;
    var cur = 0, bef = 0, lastTs = ss[ss.length - 1].ts, cut = lastTs - 28 * 864e5;
    ss.forEach(function (x) { if (x.ts > cut) cur = Math.max(cur, x.e1); else bef = Math.max(bef, x.e1); });
    rows.push({ k: seen[b], n: exN(seen[b]), cur: cur, bef: bef, d: bef ? (cur - bef) / bef * 100 : null, last: lastTs, ses: ss.length });
  });
  var h = topbar('sub-back', 'Fuerza (1RM estimado)');
  h += '<p class="mu sm fine" style="margin-top:12px">El <b>1RM</b> es el peso máximo que podrías mover una sola vez. Aquí se estima con tus series normales (fórmula de Epley), así que no hace falta que lo pruebes. Es mejor referencia con series de 3–10 repeticiones; con muchas repeticiones sale algo optimista. Compara tus últimas 4 semanas con lo anterior.</p>';
  rows = rows.filter(function (r) { return now - r.last < 120 * 864e5; });
  if (!rows.length) { $('#main').innerHTML = h + '<div class="empty">' + ic('dumb', 44) + '<p><b>Aún no hay datos</b></p><p class="mu sm">Registra ejercicios con peso y aquí verás tu fuerza.</p></div>'; return; }
  var up = rows.filter(function (r) { return r.d != null && r.d > 1; }).length, fl = rows.filter(function (r) { return r.d != null && r.d <= 1 && r.d >= -1; }).length, dn = rows.filter(function (r) { return r.d != null && r.d < -1; }).length;
  h += '<div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><b class="up">' + up + '</b><span class="mu sm">mejoran</span></div><div class="stat"><b>' + fl + '</b><span class="mu sm">igual</span></div><div class="stat"><b class="dn">' + dn + '</b><span class="mu sm">bajan</span></div></div>';
  rows.sort(function (x, y) { return y.cur - x.cur; });
  h += '<div class="card" style="padding:4px 14px">' + rows.map(function (r) {
    var dl = r.d == null ? '<span class="mu sm">nuevo</span>' : Math.abs(r.d) <= 1 ? '<span class="mu sm">=</span>' : '<span class="' + (r.d > 0 ? 'up' : 'dn') + '">' + (r.d > 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(r.d)) + ' %</span>';
    return '<button class="rowb" data-act="xp" data-k="' + r.k + '"><span class="g">' + esc(r.n) + '<br><span class="mu sm">' + r.ses + ' sesiones · última ' + dateLbl(r.last) + '</span></span><span style="text-align:right"><b>' + wu(Math.round(r.cur * 2) / 2) + '</b><br>' + dl + '</span></button>';
  }).join('') + '</div>';
  $('#main').innerHTML = h;
}
function renderRec() {
  var h = topbar('sub-back', 'Récords') + '<button class="btn-w" data-act="fza" style="margin-top:10px">' + ii('chart') + ' Fuerza por ejercicio (1RM estimado)</button>', rp = recentPRs(8);
  h += '<h2 class="sech2">Recientes</h2>';
  if (!rp.length) h += '<div class="empty">' + ic('trophy', 44) + '<p><b>Aún no hay récords</b></p><p class="mu sm">Cuando superes tu mejor peso o tu mejor 1RM estimado en un ejercicio, aparecerá aquí.</p></div>';
  else h += '<div class="card" style="padding:4px 14px">' + rp.map(function (t) { return '<button class="rowb" data-act="xp" data-k="' + t.k + '"><span class="g">' + ii('trophy') + ' ' + esc(prTxt(t)) + '<br><span class="mu sm">' + dateLbl(t.ts) + '</span></span></button>'; }).join('') + '</div>';
  h += '<h2 class="sech2">Mejores marcas por ejercicio</h2><input type="search" class="srch" data-f="recq" placeholder="Buscar ejercicio" value="' + esc(view.recq || '') + '"><div id="reclist">' + recListHTML() + '</div>';
  $('#main').innerHTML = h;
}
function recListHTML() {
  var nq = norm(view.recq || ''), seen = {}, rows = [];
  S.logs.forEach(function (l) { Object.keys(l.sets).forEach(function (k) { var b = baseOf(k); if (seen[b] || kindOf(k) === 'c') return; seen[b] = k; }); });
  Object.keys(seen).forEach(function (b) {
    var k = seen[b]; if (nq && norm(exN(k)).indexOf(nq) < 0) return; var ss = sessionsOf(b, true); if (!ss.length) return; var kd = kindOf(k), best = null, mx = 0;
    ss.forEach(function (x) { if (x.maxW > mx || (x.maxW === mx && best && x.reps > best.reps)) { mx = x.maxW; best = x; } });
    var txt;
    if (kd === 'w') { var bs = null; ss.forEach(function (x) { x.sets.forEach(function (s) { if (!s.mt && (!bs || s.kg > bs.kg || (s.kg === bs.kg && s.reps > bs.reps))) bs = s; }); }); var e = Math.max.apply(null, ss.map(function (x) { return x.e1; })); txt = bs ? wu(bs.kg) + ' × ' + bs.reps + ' · 1RM est. ' + wu(Math.round(e * 2) / 2) : '—'; }
    else txt = 'Máx. ' + Math.max.apply(null, ss.map(function (x) { return x.reps; })) + (kd === 't' ? ' s' : ' reps');
    rows.push({ k: k, n: exN(k), txt: txt, last: ss[ss.length - 1].ts });
  });
  if (!rows.length) return '<p class="mu tc" style="padding:20px 0">Sin resultados</p>';
  rows.sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
  return rows.map(function (r) { return '<div class="prow" data-act="xp" data-k="' + r.k + '">' + animHTML(r.k, 'th2') + '<div class="g"><b>' + esc(r.n) + '</b><div class="mu sm">' + esc(r.txt) + '</div></div></div>'; }).join('');
}
function renderExp() {
  var k = view.exk, b = baseOf(k), kd = kindOf(k), ss = sessionsOf(b, true), all = sessionsOf(b, false), name = exN(k);
  var h = topbar('sub-back', 'Progreso') + '<h1 class="dtitle">' + esc(name) + '</h1>';
  if (!all.length) { $('#main').innerHTML = h + '<div class="empty">' + ic('dumb', 44) + '<p><b>Aún no has hecho este ejercicio</b></p><p class="mu sm">Cuando lo registres verás aquí tu evolución.</p></div><button class="btn-w" data-act="vid" data-k="' + k + '">Cómo se hace</button>'; return; }
  var ms = kd === 'w' ? [['e1', '1RM estimado'], ['maxW', 'Peso máx.'], ['vol', 'Volumen']] : kd === 't' ? [['reps', 'Segundos']] : [['reps', 'Reps máx.'], ['tot', 'Reps totales']];
  var m = view.em && ms.some(function (x) { return x[0] === view.em; }) ? view.em : ms[0][0], n = view.en || 12, pts = ss.filter(function (x) { return m === 'tot' || m === 'vol' ? x.n : (x[m] > 0); }).slice(-n).map(function (x) { return { x: shortD(x.ts), y: m === 'tot' ? x.sets.reduce(function (a, s) { return a + s.reps; }, 0) : (m === 'e1' ? Math.round(x.e1 * 2) / 2 : x[m]) }; });
  var unit = m === 'vol' || m === 'e1' || m === 'maxW' ? 'kg' : (m === 'reps' && kd === 't' ? 's' : '');
  h += '<div class="card"><div class="chips one" style="margin-top:0">' + ms.map(function (x) { return '<button class="chip' + (m === x[0] ? ' on' : '') + '" data-act="em" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + lineChart(pts, unit) + '<div class="chips"><button class="chip' + (n === 12 ? ' on' : '') + '" data-act="en" data-v="12">Últimas 12</button><button class="chip' + (n === 999 ? ' on' : '') + '" data-act="en" data-v="999">Todo</button></div></div>';
  var st = stagOf(b); if (st) h += '<button class="warnb" data-act="stag" data-k="' + k + '">' + ii('warn') + ' Llevas ' + st.since + ' sesiones sin mejorar · ver opciones</button>';
  var bw = Math.max.apply(null, ss.map(function (x) { return x.maxW; }).concat([0])), be = Math.max.apply(null, ss.map(function (x) { return x.e1; }).concat([0])), br = Math.max.apply(null, ss.map(function (x) { return x.reps; }).concat([0])), bv = Math.max.apply(null, all.map(function (x) { return x.vol; }));
  h += '<h2>Récords</h2><div class="stats">' + (kd === 'w' ? '<div class="stat"><b>' + wu(bw) + '</b><span class="mu sm">peso máximo</span></div><div class="stat"><b>' + wu(Math.round(be * 2) / 2) + '</b><span class="mu sm">1RM estimado</span></div><div class="stat"><b>' + br + '</b><span class="mu sm">reps en una serie</span></div><div class="stat"><b>' + volTxt(bv) + '</b><span class="mu sm">volumen en un entreno</span></div>' : '<div class="stat"><b>' + br + (kd === 't' ? ' s' : '') + '</b><span class="mu sm">' + (kd === 't' ? 'mejor tiempo' : 'reps en una serie') + '</span></div><div class="stat"><b>' + all.length + '</b><span class="mu sm">sesiones</span></div>') + '</div>';
  if (kd === 'w') h += '<p class="mu sm">El 1RM estimado es el peso máximo que podrías mover una vez según tus series (fórmula de Epley). Es una referencia, no una prueba real.</p>';
  h += '<h2>Historial</h2><div class="card" style="padding:4px 14px">' + all.slice(-10).reverse().map(function (x) { return '<div class="row"><div class="g"><b>' + dateLbl(x.ts) + '</b>' + (x.dl ? ' <span class="pill">descarga</span>' : '') + '<div class="mu sm">' + x.sets.map(function (s) { return (kd === 'w' && s.kg != null ? wd(s.kg) + '×' : '') + s.reps + (s.mt ? '*' : ''); }).join(' · ') + '</div></div></div>'; }).join('') + '</div><p class="mu sm">* serie hecha con una técnica de intensidad.</p>';
  $('#main').innerHTML = h + '<button class="btn-w" data-act="vid" data-k="' + k + '" style="margin-top:6px">Cómo se hace y músculos</button>';
}
function renderTech() {
  var h = topbar('sub-back', 'Técnicas de intensidad') + '<p class="mu sm" style="margin-top:12px">Formas de organizar las series para meter más trabajo en menos tiempo o para seguir progresando sin subir el peso. En un entreno, abre cualquier ejercicio y pulsa «Técnica» para aplicarla.</p>';
  TECH.forEach(function (t) {
    var open = view.tc === t.id;
    h += '<div class="card tcard"><button class="rowb" data-act="tc" data-v="' + t.id + '"><span class="g"><b>' + t.ico + ' ' + esc(t.n) + '</b><br><span class="mu sm">' + esc(t.short) + '</span></span><span class="mu">' + (open ? '▲' : '▼') + '</span></button>';
    if (open) h += '<div class="tbody"><p><b>En qué consiste</b><br>' + esc(t.what) + '</p><p><b>Para qué sirve</b><br>' + esc(t.why) + '</p><p><b>Qué mejora frente a una serie normal</b><br>' + esc(t.vs) + '</p><p><b>Cómo hacerla</b><br>' + esc(t.how) + '</p><p><b>Mejor en</b><br>' + esc(t.best) + '</p><p class="mu sm">' + ii('warn') + ' ' + esc(t.warn) + '</p>' + (t.run ? '<p class="mu sm">La app la guía paso a paso con temporizador durante el entreno.</p>' : '') + '</div>';
    h += '</div>';
  });
  $('#main').innerHTML = h + '<p class="mu sm">Ninguna técnica es mágica: lo que más hace crecer es entrenar cerca del fallo con un volumen suficiente y subir pesos o repeticiones con el tiempo. Estas técnicas son un complemento; úsalas en 1–2 ejercicios por entreno.</p>';
}

/* ---------- estadísticas y calendario ---------- */
var stW = 0, stM = 0, calOff = 0, calSel = null;
function monthRange(off) { var d = new Date(); var a = new Date(d.getFullYear(), d.getMonth() + off, 1), b = new Date(d.getFullYear(), d.getMonth() + off + 1, 0); return [a, b]; }
function renderStats() {
  var v = view.st || 'sem', h = topbar('sub-back', 'Estadísticas') + '<div class="seg s3">' + [['sem', 'Semana'], ['mus', 'Músculos'], ['mes', 'Mes']].map(function (x) { return '<button class="' + (v === x[0] ? 'on' : '') + '" data-act="st" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  var fm = function (d) { return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }); };
  if (v === 'mes') {
    var mr = monthRange(stM), pr = monthRange(stM - 1), la = logsIn(mr[0], mr[1]), lb = logsIn(pr[0], pr[1]), a = periodStats(la), b = periodStats(lb);
    var nm = mr[0].toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    h += '<div class="wnav"><button class="ib" data-act="stm" data-v="-1">' + ic('left', 22) + '</button><div class="t" style="text-transform:capitalize">' + nm + (stM === 0 ? ' (este mes)' : '') + '</div><button class="ib" data-act="stm" data-v="1"' + (stM >= 0 ? ' disabled' : '') + '>' + ic('right', 22) + '</button></div>';
    if (!la.length) { $('#main').innerHTML = h + '<div class="empty">' + ic('clip', 44) + '<p><b>Sin entrenos este mes</b></p></div>'; return; }
    h += '<div class="stats"><div class="stat"><b>' + a.n + '</b><span class="mu sm">entrenos</span></div><div class="stat"><b>' + nS(a.n / (mr[1].getDate() / 7)) + '</b><span class="mu sm">entrenos por semana</span></div></div>';
    h += '<h2>Frente al mes anterior</h2>' + cmpRows(a, b);
    var cnt = {}; la.forEach(function (l) { Object.keys(l.sets).forEach(function (k) { var n = l.sets[k].filter(function (s) { return s.done; }).length; if (n) { var bb = baseOf(k); cnt[bb] = cnt[bb] || { k: k, n: 0 }; cnt[bb].n += n; } }); });
    var top = Object.keys(cnt).map(function (x) { return cnt[x]; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 5);
    h += '<h2>Ejercicios más trabajados</h2><div class="card" style="padding:4px 14px">' + top.map(function (t) { return '<button class="rowb" data-act="xp" data-k="' + t.k + '"><span class="g">' + esc(exN(t.k)) + '</span><b>' + t.n + ' series</b></button>'; }).join('') + '</div>';
    var best = null; Object.keys(cnt).forEach(function (bb) { var kd = kindOf(cnt[bb].k); if (kd === 'c') return; var inM = 0, bef = 0; sessionsOf(bb, true).forEach(function (x) { var d = x.date; if (d >= Core.ymd(mr[0]) && d <= Core.ymd(mr[1])) inM = Math.max(inM, x.main); else if (d < Core.ymd(mr[0])) bef = Math.max(bef, x.main); }); if (bef > 0 && inM > bef) { var p = (inM - bef) / bef * 100; if (!best || p > best.p) best = { k: cnt[bb].k, p: p }; } });
    if (best) h += '<div class="card" style="margin-top:12px">' + ii('trend') + ' <b>Mayor mejora del mes</b><br>' + esc(exN(best.k)) + ' · +' + Math.round(best.p) + ' % respecto a tu mejor marca anterior</div>';
    h += '<h2>Series por músculo</h2>' + bodyMap(muscleSets(la).groups, mr[1].getDate() / 7) + groupBars(muscleSets(la).groups, null, mr[1].getDate() / 7);
    $('#main').innerHTML = h; return;
  }
  var rg = weekRange(stW), rp = weekRange(stW - 1), ls = logsIn(rg[0], rg[1]), lp = logsIn(rp[0], rp[1]);
  h += '<div class="wnav"><button class="ib" data-act="stw" data-v="-1">' + ic('left', 22) + '</button><div class="t">' + fm(rg[0]) + ' – ' + fm(rg[1]) + (stW === 0 ? ' (esta semana)' : '') + '</div><button class="ib" data-act="stw" data-v="1"' + (stW >= 0 ? ' disabled' : '') + '>' + ic('right', 22) + '</button></div>';
  if (v === 'sem') {
    h += '<h2 style="margin-top:6px">Frente a la semana anterior</h2>' + cmpRows(periodStats(ls), periodStats(lp));
    var ga = muscleSets(ls).groups, gb = muscleSets(lp).groups, rows = GROUPS.filter(function (g) { return ga[g] || gb[g]; });
    h += '<h2>Series por músculo</h2><div class="card">' + (rows.length ? '<div class="cmp hd"><span></span><span>Actual</span><span>Anterior</span><span></span></div>' + rows.map(function (g) { return '<div class="cmp"><span>' + g + '</span><b>' + nS(ga[g] || 0) + '</b><span class="mu">' + nS(gb[g] || 0) + '</span>' + deltaHTML(ga[g] || 0, gb[g] || 0) + '</div>'; }).join('') : '<p class="mu" style="margin:0">Sin datos de músculos esta semana.</p>') + '</div>';
    var pr2 = []; ls.forEach(function (l) { prsOf(l).forEach(function (t) { pr2.push(t); }); });
    if (pr2.length) h += '<h2>' + ii('trophy') + ' Récords de la semana</h2><div class="card">' + pr2.map(function (t) { return '<div class="row up">' + esc(prTxt(t)) + '</div>'; }).join('') + '</div>';
  } else {
    var mu = muscleSets(ls), low = GROUPS.filter(function (g) { return (mu.groups[g] || 0) < GRANGE[g][0]; });
    h += bodyMap(muscleSets(ls).groups, 1);
    h += '<p class="mu sm fine" style="margin-top:6px">Series «efectivas» por grupo: un ejercicio cuenta entera para sus músculos principales y la mitad para los secundarios. Toca un grupo para ver el detalle por músculo. Los objetivos son orientativos (≈ 10–20 series por semana para crecer en los grupos grandes).</p>' + groupBars(mu.groups, mu);
    if (ls.length && low.length) h += '<div class="card" style="margin-top:12px"><b>Por debajo del objetivo</b><p class="mu sm" style="margin:4px 0 0">' + low.join(', ') + '</p></div>';
  }
  $('#main').innerHTML = h;
}
function monthOff(d) { var n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); }
function weekOffOf(d) { return Math.round((Core.weekStart(d) - Core.weekStart(new Date())) / (7 * 864e5)); }
function calHTML(rg) {
  var d = new Date(); d = new Date(d.getFullYear(), d.getMonth() + calOff, 1); var y = d.getFullYear(), m = d.getMonth(), lead = (d.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate(), today = Core.ymd(new Date()), by = {};
  var w0 = Core.ymd(rg[0]), w1 = Core.ymd(rg[1]), lastWk = Core.ymd(weekRange(0)[1]);
  S.logs.forEach(function (l) { (by[l.date] = by[l.date] || []).push(l); });
  var nm = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  var h = '<div class="wnav" style="margin-top:14px"><button class="ib" data-act="calm" data-v="-1" aria-label="Mes anterior">' + ic('left', 22) + '</button><div class="t mo">' + nm + '</div><button class="ib" data-act="calm" data-v="1"' + (calOff >= 0 ? ' disabled' : '') + ' aria-label="Mes siguiente">' + ic('right', 22) + '</button></div>';
  h += '<div class="cal">' + ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(function (x) { return '<span class="ch">' + x + '</span>'; }).join('');
  for (var e = 0; e < lead; e++) h += '<span></span>';
  for (var j = 1; j <= dim; j++) {
    var key = y + '-' + pad2(m + 1) + '-' + pad2(j), has = by[key], inW = key >= w0 && key <= w1, fut = key > lastWk;
    h += '<button class="cd' + (has ? ' has' : '') + (key === today ? ' today' : '') + (key === calSel ? ' sel' : '') + (inW ? ' wk' : '') + (key === w0 ? ' ws' : '') + (key === w1 ? ' we' : '') + '" data-act="cald" data-v="' + key + '"' + (fut ? ' disabled' : '') + '>' + j + (has && has.length > 1 ? '<i>' + has.length + '</i>' : '') + '</button>';
  }
  h += '</div><p class="mu sm" style="margin:0 0 4px"><span class="lg"></span> día entrenado · la franja marca la semana del resumen · racha: <b>' + streakWeeks() + '</b> semanas</p>';
  if (calSel && by[calSel]) {
    h += '<h3 class="sh" style="text-transform:capitalize">' + new Date(calSel + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) + '</h3>';
    by[calSel].forEach(function (l) {
      var n = 0, ks = Object.keys(l.sets).filter(function (k) { var c = l.sets[k].filter(function (x) { return x.done; }).length; n += c; return c; }), pr = prCount(l);
      h += '<div class="card"><b>' + esc(l.dayName) + '</b>' + (l.dl ? ' <span class="pill">descarga</span>' : '') + '<div class="fstats" style="margin-top:8px"><div><span>Tiempo</span><b class="ac">' + durM(l.dur) + '</b></div><div><span>Volumen</span><b>' + volTxt(logVol(l)) + '</b></div><div><span>Series</span><b>' + n + '</b></div>' + (pr ? '<div><span>Récords</span><b class="wa">' + ic('trophy', 16) + ' ' + pr + '</b></div>' : '') + '</div><p class="mu sm" style="margin:8px 0 0">' + ks.map(exN).map(esc).join(' · ') + '</p>' + (!l.dayId && ks.length ? '<button class="btn-w" data-act="sar" data-v="' + l.id + '" style="margin-top:8px">Guardar como rutina</button>' : '') + '</div>';
    });
  }
  return h;
}
function renderCal() { renderProfile(); }
function openStag(k) {
  mk = k; var s = stagOf(baseOf(k)), alts = altsFor(k, 3), kd = kindOf(k);
  var h = '<h2 style="margin-top:0">' + ii('warn') + ' ' + esc(exN(k)) + '</h2><p>' + (s ? 'Llevas <b>' + s.since + ' sesiones</b> sin superar tu mejor marca en este ejercicio.' : 'Este ejercicio parece estancado.') + ' Es normal de vez en cuando. Prueba una de estas opciones:</p><div class="card" style="padding:4px 14px"><div class="row"><div class="g">';
  h += '<b>1. Cambia el rango de repeticiones</b><div class="mu sm">Si haces 12, prueba 8–10 con más peso (o al revés) durante 2–3 semanas.</div></div></div><div class="row"><div class="g"><b>2. Usa una técnica de intensidad</b><div class="mu sm">Tempo lento o pausa isométrica te permiten seguir progresando sin subir de disco.</div></div></div><div class="row"><div class="g"><b>3. Mira tu descanso y tu sueño</b><div class="mu sm">Un par de minutos más de descanso suele desbloquear una serie.</div></div></div><div class="row"><div class="g"><b>4. Haz una semana de descarga</b><div class="mu sm">Si varios ejercicios están parados a la vez, descarga unos días.</div></div></div></div>';
  if (alts.length) {
    h += '<h3 class="sh">5. Cambia a un ejercicio parecido</h3><p class="mu sm" style="margin:0 0 4px">Trabajan el mismo músculo principal.</p>';
    alts.forEach(function (a) { h += '<div class="prow" data-m="alt-v" data-k="' + a + '">' + animHTML(a, 'th2') + '<div class="g"><b>' + esc(exN(a)) + '</b><div class="mu sm">' + esc(musTxt(musOf(a))) + '</div></div></div>'; });
    if (S.draft && S.draft.sets[k]) h += '<p class="mu sm">Toca uno para ver cómo se hace y sustituirlo en este entreno.</p>';
  }
  modal(h + '<button class="btn-w" data-m="close" style="margin-top:10px">Cerrar</button>');
}
function swapEx(k, a) {
  var d = S.draft; if (!d || !d.sets[k] || d.sets[a]) return; var out = {}; Object.keys(d.sets).forEach(function (x) { if (x === k) out[a] = newSets(a); else out[x] = d.sets[x]; });
  d.sets = out; if (d.tech) delete d.tech[k]; ssUnlink(k); save(); render();
}


/* ---------- guardar entreno libre y rutinas recomendadas ---------- */
var sarId = null;
function openNewR() {
  modal('<h2 style="margin-top:0">Nueva rutina</h2><div class="menu"><button class="mi big" data-m="nr-gen"><span>' + ii('spark') + ' Rutina recomendada<br><span class="mu sm">Eliges músculos y nivel; la app la arma por ti</span></span></button><button class="mi big" data-m="nr-man"><span>' + ii('pencil') + ' Crearla yo<br><span class="mu sm">Eliges tú los ejercicios uno a uno</span></span></button></div><button class="btn-w" data-m="close" style="margin-top:8px">Cancelar</button>');
}
function sarOpen(id) {
  var l = S.logs.filter(function (x) { return x.id === id; })[0]; if (!l) return; sarId = id;
  modal('<h2 style="margin-top:0">Guardar como rutina</h2><p class="mu sm">Se crea una rutina con los ejercicios y repeticiones de este entreno.</p><input type="text" id="sarname" class="txt" placeholder="Nombre (ej. Brazos 30 min)" maxlength="40"><button class="btn-ac btn-w" data-m="sar-ok" style="margin-top:12px;min-height:50px">Guardar rutina</button><button class="btn-w" data-m="close" style="margin-top:8px">Cancelar</button>');
}
function sarOk() {
  var l = S.logs.filter(function (x) { return x.id === sarId; })[0]; if (!l) { closeModal(); return; }
  var nm = ($('#sarname').value || '').trim(); if (!nm) { toast('Ponle un nombre a la rutina'); return; }
  var ks = [], o = {};
  Object.keys(l.sets).forEach(function (k) { var dn = l.sets[k].filter(function (x) { return x.done; }); if (!dn.length) return; ks.push(k); if (EX[k] && EX[k].m !== 'cardio') o[k] = { r: dn.map(function (x) { return Math.max(1, Math.round(x.reps || x.tgt || 10)); }) }; });
  if (!ks.length) { closeModal(); return; }
  var id = 'c' + Date.now().toString(36); S.custom.push({ id: id, name: nm, tag: 'Personalizada', ex: ks }); S.edits[id] = { o: o }; save(); closeModal(); toast('Rutina «' + nm + '» guardada'); tab = 'train'; view.sub = null; view.detail = id; view.edit = null; render(); goTop();
}
var gen = { g: [], lvl: 1, seed: 0 };
var LVLN = ['Principiante', 'Intermedio', 'Avanzado'];
var LVLD = ['4–6 ejercicios básicos y estables, 3 series de 12 repeticiones. Descansos largos para aprender la técnica.', '6–8 ejercicios: mezcla de básicos y aislamiento, 3–4 series de 10–12 repeticiones.', '8–10 ejercicios con variantes más exigentes (a una mano, tempo…), 4 series y más carga en los básicos.'];
var GORD = ['Piernas', 'Espalda', 'Pecho', 'Glúteos', 'Hombros', 'Bíceps', 'Tríceps', 'Trapecio', 'Antebrazos', 'Core'];
var GW = { Piernas: 3, Espalda: 3, Pecho: 3, Hombros: 3, 'Glúteos': 2, 'Bíceps': 2, 'Tríceps': 2, Trapecio: 1, Antebrazos: 1, Core: 1.5 };
var G_HARD = { N_pressUnaMano: 1, N_pressHombroUna: 1, N_puenteUna: 1, N_gemelosUno: 1, N_flexPies: 1, N_cuban: 1, N_tate: 1, N_zottman: 1, N_lateralBanco: 1 };
var G_MID = { N_dividida: 1, N_zancadaAtras: 1, N_subidas: 1, N_arnold: 1, N_scaption: 1, N_rotExt: 1, N_remoMenton: 1, N_aperDeclive: 1, N_francesDecl: 1, N_curlTumbado: 1, N_extInclinado: 1 };
function genHist() {
  var now = Date.now(), ls = S.logs.filter(function (l) { return !l.dl; }), rec = ls.filter(function (l) { return l.ts >= now - 28 * 864e5; });
  var h = { ok: ls.length >= 3, vok: rec.length >= 3, wk: {}, use: {}, stag: {}, stl: [] };
  if (h.vok) { var sp = Math.min(4, Math.max(1, (now - rec[0].ts) / 864e5 / 7)), ms = muscleSets(rec); Object.keys(ms.groups).forEach(function (g) { h.wk[g] = ms.groups[g] / sp; }); }
  ls.forEach(function (l) { Object.keys(l.sets || {}).forEach(function (k) { if (!l.sets[k].some(function (s) { return s.done; })) return; var b = baseOf(k), u = h.use[b] || (h.use[b] = { n: 0, last: 0 }); u.n++; if (l.ts > u.last) u.last = l.ts; }); });
  h.stl = stagList(); h.stl.forEach(function (s) { h.stag[s.base] = s.since; });
  h.n90 = ls.filter(function (l) { return l.ts >= now - 90 * 864e5; }).length;
  h.lvl = h.n90 < 12 ? 0 : (h.n90 >= 40 && h.stl.length < 4 ? 2 : 1);
  return h;
}
function genF(g) {
  var H = gen.h; if (!H || !H.vok || GRANGE[g] == null) return 1; var v = H.wk[g] || 0, r = GRANGE[g];
  return v < r[0] * 0.6 ? 1.4 : v < r[0] ? 1.2 : v > r[1] ? 0.7 : 1;
}
function genHS(k) {
  var H = gen.h; if (!H || !H.ok) return 0; var b = baseOf(k), u = H.use[b], s = 0;
  if (u) { s += Math.min(3, u.n * 0.5); if (Date.now() - u.last > 42 * 864e5) s -= 0.5; }
  if (H.stag[b] != null) s -= 6; return s;
}
function genNote(gs) {
  var H = gen.h; if (!H || !H.ok) return '';
  var h = '<div class="card" style="margin:8px 0"><p class="mu sm fine" style="margin:0 0 4px"><b>Adaptada a tu historial</b></p>';
  if (H.vok) gs.forEach(function (g) { var v = H.wk[g] || 0, z = grpZone(v, g, 1).replace('z-', '') , lb = { z0: 'Sin series', lo: 'Bajo', mid: 'Casi', ok: 'Bien', hi: 'Alto' }[z] || 'Sin series'; h += '<div class="mrow2"><span><i class="dot ' + (z === 'z0' ? 'z-z0' : 'z-' + z) + '"></i>' + g + '</span><b>' + nS(v) + ' series/sem · ' + lb + '</b></div>'; });
  var sl = H.stl.filter(function (s) { var m = musOf(s.k); return m && gs.some(function (g) { return gScore(m, g) >= 4; }); }).slice(0, 3);
  var tx = []; if (H.vok) tx.push('Doy más peso a los músculos con pocas series en las últimas 4 semanas y menos a los que ya van altos.'); tx.push('Priorizo ejercicios que ya haces (así sigues tu progresión)' + (sl.length ? ' y evito los estancados: ' + sl.map(function (s) { return esc(EX[s.k].n); }).join(', ') : '') + '.');
  if (dlActive()) tx.push('Estás en semana de descarga: reduzco las series.');
  return h + '<p class="mu sm fine" style="margin:6px 0 0">' + tx.join(' ') + '</p></div>';
}
function genSetup(first) {
  if (first) { gen = { g: [], lvl: 1, seed: 0, h: null }; gen.h = genHist(); if (gen.h.n90) gen.lvl = gen.h.lvl; }
  modal('<h2 style="margin-top:0">Rutina recomendada</h2><p class="mu sm" style="margin-top:0">¿Qué músculos quieres trabajar? (uno o varios)</p><div class="chips">' + GROUPS.map(function (g) { return '<button class="chip' + (gen.g.indexOf(g) >= 0 ? ' on' : '') + '" data-m="gg" data-v="' + g + '">' + g + '</button>'; }).join('') + '</div><p class="mu sm">Nivel</p><div class="seg s3">' + LVLN.map(function (n, i) { return '<button class="' + (gen.lvl === i ? 'on' : '') + '" data-m="gl" data-v="' + i + '">' + n + '</button>'; }).join('') + '</div><p class="mu sm">' + LVLD[gen.lvl] + '</p><button class="btn-ac btn-w" data-m="gen-go" id="ggo" disabled style="min-height:50px;margin-top:8px">Elige al menos un músculo</button><button class="btn-w" data-m="close" style="margin-top:8px">Cancelar</button>');
  genBtn();
}
function genBtn() { var b = $('#ggo'); if (!b) return; b.disabled = !gen.g.length; b.textContent = gen.g.length ? 'Ver rutina (' + gen.g.length + ' grupo' + (gen.g.length > 1 ? 's' : '') + ')' : 'Elige al menos un músculo'; }
function genJit(k, sd) { var h = 0, x = k + ':' + sd; for (var i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0; return (Math.abs(h) % 100) / 100; }
function genSim(a, b) { var n = 0, d = 0, c = {}; Object.keys(a).forEach(function (x) { c[x] = 1; }); Object.keys(b).forEach(function (x) { c[x] = 1; }); Object.keys(c).forEach(function (x) { n += Math.min(a[x] || 0, b[x] || 0); d += Math.max(a[x] || 0, b[x] || 0); }); return d ? n / d : 0; }
function genComp(m, g) { return Object.keys(m).filter(function (c) { return m[c] >= 3; }).length >= (g === 'Piernas' || g === 'Glúteos' ? 2 : 5); }
function genPool(g, lvl) {
  var out = []; repKeys().forEach(function (k) {
    var e = EX[k]; if (!e || e.m === 'cardio') return; var m = musOf(k); if (!m) return; var t = m[topM(m)]; if (gScore(m, g) < 4 || gScore(m, g) < t) return;
    if (lvl < 2 && G_HARD[k]) return; if (lvl < 1 && G_MID[k]) return;
    out.push({ k: k, m: m });
  }); return out;
}
function genAlloc(gs, lvl) {
  var T = gs.length === 1 ? [4, 5, 6][lvl] : gs.length === 2 ? [6, 7, 8][lvl] : [6, 8, 10][lvl]; T = Math.max(T, gs.length);
  var w = {}, tot = 0; gs.forEach(function (g) {
    var x = GW[g]; if (g === 'Tríceps' && (gs.indexOf('Pecho') >= 0 || gs.indexOf('Hombros') >= 0)) x *= 0.6; if (g === 'Bíceps' && gs.indexOf('Espalda') >= 0) x *= 0.6; if (g === 'Glúteos' && gs.indexOf('Piernas') >= 0) x *= 0.7; if ((g === 'Trapecio') && (gs.indexOf('Espalda') >= 0 || gs.indexOf('Hombros') >= 0)) x *= 0.7; if (g === 'Antebrazos' && (gs.indexOf('Espalda') >= 0 || gs.indexOf('Bíceps') >= 0)) x *= 0.7;
    x *= genF(g); w[g] = x; tot += x;
  });
  var cap = {}, n = {}; gs.forEach(function (g) { cap[g] = Math.min(genPool(g, lvl).length, gs.length === 1 ? 6 : (GW[g] >= 3 ? 4 : GW[g] >= 2 ? 3 : 2)); n[g] = Math.min(cap[g], Math.max(1, Math.floor(T * w[g] / tot))); });
  var sum = function () { return gs.reduce(function (a, g) { return a + n[g]; }, 0); };
  while (sum() < T) { var best = null; gs.forEach(function (g) { if (n[g] >= cap[g]) return; var sc = w[g] / (n[g] + 0.5); if (!best || sc > best.sc) best = { g: g, sc: sc }; }); if (!best) break; n[best.g]++; }
  while (sum() > T) { var wk = null; gs.forEach(function (g) { if (n[g] <= 1) return; var sc = n[g] / w[g]; if (!wk || sc > wk.sc) wk = { g: g, sc: sc }; }); if (!wk) break; n[wk.g]--; }
  return n;
}
function genPick(g, n, lvl, sd) {
  var pool = genPool(g, lvl), picked = [], cover = {};
  for (var i = 0; i < n && pool.length; i++) {
    var best = null;
    pool.forEach(function (c) {
      if (picked.some(function (p) { return sameBase(p.k, c.k); })) return;
      var sc = gScore(c.m, g) * 2; Object.keys(c.m).forEach(function (x) { if (MUSC[x][1] === g && c.m[x] >= 3 && !cover[x]) sc += c.m[x] * 1.5; });
      if (i === 0 && genComp(c.m, g)) sc += 6; if (EX[c.k].m === 'body' && g !== 'Core') sc -= 6; if (lvl === 2 && (G_HARD[c.k] || G_MID[c.k])) sc += 2; sc += genHS(c.k);
      picked.forEach(function (p) { sc -= genSim(c.m, p.m) * 22; }); if (sd) sc += genJit(c.k, sd) * 4;
      if (!best || sc > best.sc) best = { c: c, sc: sc };
    });
    if (!best) break; picked.push(best.c); Object.keys(best.c.m).forEach(function (x) { if (MUSC[x][1] === g && best.c.m[x] >= 3) cover[x] = 1; });
  }
  picked.sort(function (a, b) { return (genComp(b.m, g) ? 1 : 0) - (genComp(a.m, g) ? 1 : 0); }); return picked;
}
function genScheme(k, m, g, lvl) {
  var e = EX[k], comp = genComp(m, g), a, rest, n;
  if (e.m === 'time') { n = [3, 3, 4][lvl]; a = []; for (var i = 0; i < n; i++) a.push([30, 40, 45][lvl]); return { r: a, rest: 30 }; }
  if (e.m === 'body' || g === 'Core') { n = [3, 3, 4][lvl]; var b = e.r[0] || 15; a = []; for (var j = 0; j < n; j++) a.push(b); return { r: a, rest: g === 'Core' ? 45 : 60 }; }
  if (lvl === 0) { a = [12, 12, 12]; rest = comp ? 90 : 60; }
  else if (lvl === 1) { a = comp ? [10, 10, 10, 10] : [12, 12, 12]; rest = comp ? 90 : 60; }
  else { a = comp ? [8, 8, 8, 8] : [12, 12, 10, 10]; rest = comp ? 120 : 75; }
  if (g === 'Piernas' || g === 'Glúteos') a = a.map(function (x) { return x + (lvl === 0 ? 3 : 2); });
  if (g === 'Piernas' && /gemelo/i.test(e.n)) a = a.map(function () { return 20; });
  return { r: a, rest: rest };
}
function genBuild() {
  var gs = GORD.filter(function (g) { return gen.g.indexOf(g) >= 0; }), n = genAlloc(gs, gen.lvl), out = [], used = {};
  gs.forEach(function (g) {
    genPick(g, n[g], gen.lvl, gen.seed).forEach(function (p) { if (used[VID[p.k] || p.k]) return; used[VID[p.k] || p.k] = 1; var sc = genScheme(p.k, p.m, g, gen.lvl); var rr = sc.r; if (dlActive()) rr = rr.slice(0, Math.max(2, Math.round(rr.length * 0.6))); out.push({ k: p.k, g: g, r: rr, rest: sc.rest }); });
  });
  return out;
}
function genTag(k) { var H = gen.h; if (!H || !H.ok) return ''; var u = H.use[baseOf(k)], la = u ? lastAny(k) : null; return '<br><b>' + (u ? 'Ya lo has hecho ' + u.n + (u.n === 1 ? ' vez' : ' veces') + (la ? ' · última ' + dateLbl(la.log.ts) : '') : 'Nuevo para ti') + '</b>'; }
function genPreview() {
  var list = genBuild(); gen.list = list; if (!list.length) { toast('No encuentro ejercicios para esa combinación'); return; }
  var mins = 5; list.forEach(function (x) { mins += x.r.length * (45 + x.rest) / 60; });
  var nm = gen.g.length > 3 ? 'Cuerpo completo' : gen.g.join(' + '), def = nm + ' · ' + LVLN[gen.lvl];
  var h = '<h2 style="margin-top:0">Tu rutina</h2><p class="mu sm" style="margin-top:0">' + LVLN[gen.lvl] + ' · ' + list.length + ' ejercicios · ≈ ' + Math.round(mins / 5) * 5 + ' min</p><input type="text" id="gname" class="txt" maxlength="40" value="' + esc(def) + '">' + genNote(gen.g.length ? GORD.filter(function (g) { return gen.g.indexOf(g) >= 0; }) : []) + '<div class="pklist" style="max-height:44vh;margin-top:8px">', last = '';
  list.forEach(function (x) {
    if (x.g !== last) { h += '<h3 class="sh">' + x.g + '</h3>'; last = x.g; }
    h += '<div class="prow" style="cursor:default">' + animHTML(x.k, 'th2') + '<div class="g"><b>' + esc(EX[x.k].n) + '</b><div class="mu sm">' + x.r.length + ' × ' + (EX[x.k].m === 'time' ? x.r[0] + ' s' : x.r[0]) + ' · descanso ' + mmss(x.rest) + '<br>' + esc(musTxt(musOf(x.k))) + genTag(x.k) + '</div></div></div>';
  });
  modal(h + '</div><button class="btn-ac btn-w" data-m="gen-ok" style="min-height:50px;margin-top:10px">Crear rutina</button><div class="two" style="margin-top:8px"><button data-m="gen-again">' + ii('shuffle') + ' Otra variante</button><button data-m="gen-back">Cambiar</button></div>');
}
function genCreate() {
  var list = gen.list || []; if (!list.length) return; var nm = ($('#gname').value || '').trim() || 'Rutina recomendada', id = 'c' + Date.now().toString(36), o = {};
  list.forEach(function (x) { o[x.k] = { r: x.r.slice(), rest: x.rest }; });
  S.custom.push({ id: id, name: nm, tag: LVLN[gen.lvl], ex: list.map(function (x) { return x.k; }) }); S.edits[id] = { o: o }; save(); closeModal(); toast('Rutina creada'); view.detail = id; view.edit = null; render(); goTop();
}

(function () { var rc = refreshCard; refreshCard = function (k) { rc(k); markCur(); }; })();
/* ---------- eventos ---------- */
function goTop() { window.scrollTo(0, 0); }
$('#modal').addEventListener('click', function (e) {
  if (e.target === $('#modal')) { closeModal(); return; }
  var b = e.target.closest('[data-m]'); if (!b) return; var a = b.dataset.m, k = b.dataset.k;
  if (a === 'close') closeModal();
  else if (a === 'sar') sarOpen(b.dataset.v);
  else if (a === 'sar-ok') sarOk();
  else if (a === 'nr-man') openPicker('new');
  else if (a === 'nr-gen') genSetup(true);
  else if (a === 'gg') { var gi = gen.g.indexOf(b.dataset.v); if (gi >= 0) gen.g.splice(gi, 1); else gen.g.push(b.dataset.v); b.classList.toggle('on', gi < 0); genBtn(); }
  else if (a === 'gl') { gen.lvl = +b.dataset.v; genSetup(false); }
  else if (a === 'gen-go') { gen.seed = 0; genPreview(); }
  else if (a === 'gen-again') { gen.seed++; genPreview(); }
  else if (a === 'gen-back') genSetup(false);
  else if (a === 'gen-ok') genCreate();
  else if (a === 'onb-plan') { S.settings.plan = +b.dataset.v; view.detail = null; view.edit = null; save(); onbOpen(0); }
  else if (a === 'onb-next') onbOpen(onbStep + 1);
  else if (a === 'onb-back') onbOpen(onbStep - 1);
  else if (a === 'onb-skip' || a === 'onb-done') onbFinish();
  else if (a === 'onb-imp') onbImport();
  else if (a === 'onb-d') { var oz = b.dataset.z; S.settings.inv[oz] = Math.max(0, (S.settings.inv[oz] || 0) + (+b.dataset.d)); save(); onbOpen(1); }
  else if (a === 'week') { closeModal(); tab = 'prof'; weekOff = 0; view.sub = null; render(); goTop(); }
  else if (a === 'dm-' || a === 'dm+') { var md = mode(dm.k) === 'pair' ? 'pair' : 'single'; dm.w = Core.step(Core.reachable(md, S.settings.inv, S.settings.bar), dm.w, a === 'dm+' ? 1 : -1); discModal(); }
  else if (a === 'duse') { S.draft.sets[dm.k].forEach(function (s) { if (!s.done) s.kg = dm.w; }); save(); closeModal(); refreshCard(dm.k); }
  else if (a === 'plan') { S.settings.plan = +b.dataset.v; view.detail = null; view.edit = null; save(); closeModal(); render(); }
  else if (a === 'fin') { closeModal(); finishWorkout(); }
  else if (a === 'fin-save') { closeModal(); finishWorkout({ save: true }); }
  else if (a === 'fin-keep') { closeModal(); finishWorkout(); }
  else if (a === 'disc-yes') discardWorkout();
  else if (a === 'logdel') { S.logs = S.logs.filter(function (l) { return l.id !== b.dataset.id; }); save(); cloudDelLog(b.dataset.id); closeModal(); render(); }
  else if (a === 'pk-t') { var i = pk.sel.indexOf(k); if (pk.mode === 'swap') { pk.sel = i >= 0 ? [] : [k]; pkRender(); pkCount(); } else { if (i >= 0) pk.sel.splice(i, 1); else pk.sel.push(k); b.classList.toggle('sel', i < 0); pkCount(); } }
  else if (a === 'pk-g') { pk.g = b.dataset.v; pkRender(); }
  else if (a === 'lib-add') { modal('<h2 style="margin-top:0">Añadir a una rutina</h2><div class="menu">' + allDays().map(function (d) { return '<button class="mi" data-m="lib-do" data-d="' + d.id + '" data-k="' + k + '"><span>' + esc(d.name + ' · ' + d.tag) + '</span></button>'; }).join('') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cancelar</button>'); }
  else if (a === 'lib-do') { addToRoutine(b.dataset.d, k); closeModal(); }
  else if (a === 'lib-wk') { if (S.draft && !S.draft.sets[k]) { S.draft.sets[k] = newSets(k); save(); toast('Añadido al entreno en curso'); } closeModal(); }
  else if (a === 'pk-ok') pickOk();
  else if (a === 'x-tech') openTechPick(mk);
  else if (a === 'x-prog' || a === 'prog') { var pk0 = a === 'prog' ? k : mk; closeModal(); view.expFrom = view.sub; view.exk = pk0; view.sub = 'exp'; view.wk = false; render(); goTop(); }
  else if (a === 'tech-set') {
    var tid = b.dataset.id;
    if (tid === 'none') { if (S.draft.tech) delete S.draft.tech[mk]; ssUnlink(mk); save(); closeModal(); render(); }
    else if (tid === 'ss') openSSPick(mk);
    else { S.draft.tech = S.draft.tech || {}; S.draft.tech[mk] = tid; save(); closeModal(); refreshCard(mk); toast(techById(tid).n + ': pulsa «Guiar serie» para empezar'); }
  }
  else if (a === 'tech-info') { closeModal(); view.wk = false; view.expFrom = null; view.sub = 'tech'; render(); goTop(); }
  else if (a === 'ss-do') { ssLink(mk, k); save(); closeModal(); render(); toast('Superserie creada'); }
  else if (a === 'rn-kgm' || a === 'rn-kgp') { RN.kg = Core.step(list(RN.k), RN.kg, a === 'rn-kgp' ? 1 : -1); rnRender(); }
  else if (a === 'rn-go') { RN.steps = techSteps(RN.t, RN.k, RN.kg, RN.tgt); RN.idx = 0; rnRender(); }
  else if (a === 'rn-next') {
    var rs = RN.steps[RN.idx], rv = rs.reps;
    if (rs.fail) { rv = Math.round(parseN(($('#rnin') || {}).value)); if (!(rv > 0)) { toast('Apunta las repeticiones'); return; } }
    RN.parts.push({ kg: rs.kg, reps: rv }); RN.idx++; rnRender();
  }
  else if (a === 'rn-skip') { clearInterval(RN.iv); cancelBeeps(); RN.idx++; rnRender(); }
  else if (a === 'rn-save') rnSave();
  else if (a === 'rn-x') { rnStop(); closeModal(); }
  else if (a === 'alt-v') { var sf = swapFrom; openVideo(k); swapFrom = sf; }
  else if (a === 'swap-do') { var sf2 = swapFrom; closeModal(); swapEx(sf2, k); toast('Ejercicio sustituido'); }
  else if (a === 'x-vid') openVideo(mk);
  else if (a === 'x-disc') openDisc(mk);
  else if (a === 'x-mode') { closeModal(); toggleMode(mk); }
  else if (a === 'x-rest') openRestPick(mk);
  else if (a === 'rest') { S.draft.rest = S.draft.rest || {}; S.draft.rest[mk] = +b.dataset.v; save(); closeModal(); refreshCard(mk); }
  else if (a === 'x-delset') { var arr = S.draft.sets[mk], kk = mk; if (arr.length > 1) { var pp = arr.pop(); undoAdd('quitar serie', function () { if (S.draft.sets[kk]) S.draft.sets[kk].push(pp); }); toastU('Serie quitada'); } save(); closeModal(); refreshCard(mk); updateStats(); }
  else if (a === 'x-swap') { closeModal(); openPicker('swap'); }
  else if (a === 'x-rm') { var rk = mk; rmEx(rk); save(); closeModal(); render(); toastU('Quitado: ' + exN(rk)); }
  else if (a === 'r-edit') { closeModal(); view.edit = mk; view.detail = null; view.resetArm = false; render(); goTop(); }
  else if (a === 'r-dup') {
    var d = dayOf(S.settings.plan, mk), nid = 'c' + Date.now().toString(36), ks = keysOf(d), ed = S.edits[mk];
    S.custom.push({ id: nid, name: d.name + ' (copia)', tag: d.tag, ex: ks.slice() });
    if (ed && ed.o) S.edits[nid] = { ex: ks.slice(), o: JSON.parse(JSON.stringify(ed.o)) };
    save(); closeModal(); view.detail = null; render(); toast('Rutina duplicada');
  }
  else if (a === 'r-reset') { delete S.edits[mk]; save(); closeModal(); render(); toast('Rutina restaurada'); }
  else if (a === 'r-del') { var dd = dayOf(S.settings.plan, mk); modal('<h2 style="margin-top:0">¿Eliminar rutina?</h2><p class="mu">Se borrará «' + esc(dd ? dd.name : '') + '». Tu historial de entrenos se conserva.</p><button class="btn-da btn-w" data-m="r-del2" style="min-height:52px;font-weight:700">Eliminar rutina</button><button class="btn-w" data-m="close" style="margin-top:8px">Cancelar</button>'); }
  else if (a === 'r-del2') { S.custom = S.custom.filter(function (c) { return c.id !== mk; }); delete S.edits[mk]; if (view.detail === mk) view.detail = null; if (view.edit === mk) view.edit = null; save(); closeModal(); render(); }
});
$('#modal').addEventListener('input', function (e) {
  var t = e.target; if (t.dataset.pk === 'q' && pk) { pk.q = t.value; pkRender(); }
});
$('#tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; view.sub = null; view.detail = null; view.edit = null; audio(); render(); goTop(); });
$('#wbar').addEventListener('click', function (e) {
  var b = e.target.closest('[data-w]'); if (!b) return; var a = b.dataset.w;
  if (a === 'open') { view.wk = true; render(); goTop(); } else if (a === 'fin') confirmFinish(); else if (a === 'del') confirmDiscard();
});
$('#restMinus').onclick = function () { adjRest(-15); };
$('#restPlus').onclick = function () { adjRest(15); };
$('#restSkip').onclick = stopRest;
$('#restVol').onclick = function () { var r = $('#restVolRow'); r.hidden = !r.hidden; $('#restVolRange').value = Math.round(S.settings.vol * 100); };
$('#restVolRange').oninput = function (e) { S.settings.vol = e.target.value / 100; save(); };
$('#restTest').onclick = function () { audio(); beeps(0); };
var main = $('#main');
main.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b) return; var a = b.dataset.act, k = b.dataset.k, i = +b.dataset.i;
  if (a === 'open') { view.detail = b.dataset.d; view.edit = null; render(); goTop(); }
  else if (a === 'dback') { view.detail = null; view.edit = null; render(); goTop(); }
  else if (a === 'rmenu') openRMenu(b.dataset.d);
  else if (a === 'plansheet') modal('<h2 style="margin-top:0">Plan semanal</h2><div class="menu">' + [5, 4, 3, 2, 1].map(function (n) { return '<button class="mi" data-m="plan" data-v="' + n + '"><span>' + PLANS[n].label + '</span>' + (S.settings.plan === n ? ic('check', 22) : '') + '</button>'; }).join('') + '</div><button class="btn-w" data-m="close" style="margin-top:6px">Cerrar</button>');
  else if (a === 'plan') { S.settings.plan = +b.dataset.v; view.detail = null; view.edit = null; save(); render(); }
  else if (a === 'coll') { view.coll = !view.coll; renderTrain(); }
  else if (a === 'empty') startEmpty();
  else if (a === 'newr') openNewR();
  else if (a === 'sar') sarOpen(b.dataset.v);
  else if (/^sub-(discs|lib|set|rec|stats|tech)$/.test(a)) { view.sub = a.slice(4); view.expFrom = null; render(); goTop(); }
  else if (a === 'sub-back') { var bk = view.sub === 'exp' ? view.expFrom : (view.sub === 'fza' ? 'rec' : null); view.expFrom = null; view.sub = bk || null; render(); goTop(); }
  else if (a === 'xp') { view.expFrom = view.sub; view.exk = k; view.sub = 'exp'; view.wk = false; render(); goTop(); }
  else if (a === 'em') { view.em = b.dataset.v; renderExp(); }
  else if (a === 'en') { view.en = +b.dataset.v; renderExp(); }
  else if (a === 'st') { view.st = b.dataset.v; renderStats(); }
  else if (a === 'stw') { stW = Math.min(0, stW + (+b.dataset.v)); renderStats(); }
  else if (a === 'stm') { stM = Math.min(0, stM + (+b.dataset.v)); renderStats(); }
  else if (a === 'mg') { view.mg = view.mg === b.dataset.v ? null : b.dataset.v; renderStats(); }
  else if (a === 'tc') { view.tc = view.tc === b.dataset.v ? null : b.dataset.v; renderTech(); }
  else if (a === 'calm') { calOff = Math.min(0, calOff + (+b.dataset.v)); calSel = null; renderCal(); }
  else if (a === 'cald') { var dd0 = new Date(b.dataset.v + 'T12:00:00'); weekOff = Math.min(0, weekOffOf(dd0)); calSel = calSel === b.dataset.v ? null : b.dataset.v; renderProfile(); }
  else if (a === 'tech') openTechPick(k);
  else if (a === 'tguide') rnStart(k, i);
  else if (a === 'stag') { swapFrom = S.draft && S.draft.sets[k] ? k : null; openStag(k); }
  else if (a === 'dl-on') { var d1 = dl(); d1.on = true; d1.start = Date.now(); save(); toast('Semana de descarga activada'); render(); }
  else if (a === 'dl-end') { var d2 = dl(); d2.on = false; d2.last = Date.now(); save(); render(); }
  else if (a === 'dl-snooze') { dl().snooze = Date.now() + 7 * 864e5; save(); render(); }
  else if (a === 'theme') { S.settings.theme = b.dataset.v; save(); applyTheme(); renderSettings(); }
  else if (a === 'unit') { S.settings.unit = b.dataset.v; save(); renderSettings(); }
  else if (a === 'rirg') rirModal();
  else if (a === 'rirs') { S.settings.rir = S.settings.rir === false; save(); renderSettings(); }
  else if (a === 'srest') { S.settings.smartRest = S.settings.smartRest === false; save(); renderSettings(); }
  else if (a === 'dlauto') { S.settings.dlAuto = S.settings.dlAuto === false; save(); renderSettings(); }
  else if (a === 'gotrain') { tab = 'train'; view.sub = null; render(); goTop(); }
  else if (a === 'goprof') { tab = 'prof'; weekOff = 0; render(); goTop(); }
  else if (a === 'more') { view.homeN += 15; renderHome(); }
  else if (a === 'exp') { expanded[b.dataset.id] = !expanded[b.dataset.id]; renderHome(); }
  else if (a === 'logmenu') modal('<h2 style="margin-top:0">Entrenamiento</h2><div class="menu">' + '<button class="mi da" data-m="logdel" data-id="' + b.dataset.id + '">' + ic('trash', 22) + '<span>Eliminar entrenamiento</span></button></div><button class="btn-w" data-m="close" style="margin-top:6px">Cancelar</button>');
  else if (a === 'metric') { view.metric = b.dataset.v; renderDetail(); }
  else if (a === 'edit') { view.edit = view.detail; view.resetArm = false; render(); goTop(); }
  else if (a === 'e-done') { view.edit = null; view.resetArm = false; render(); goTop(); }
  else if (a === 'e-rm') { var ed = ensureEdit(view.edit); if (ed.ex.length > 1) { ed.ex = ed.ex.filter(function (x) { return x !== k; }); delete ed.o[k]; save(); renderEdit(); } else toast('La rutina necesita al menos un ejercicio'); }
  else if (a === 'e-up' || a === 'e-dn') { var ed2 = ensureEdit(view.edit), ix = ed2.ex.indexOf(k), jx = ix + (a === 'e-up' ? -1 : 1); if (ix >= 0 && jx >= 0 && jx < ed2.ex.length) { var tmp = ed2.ex[ix]; ed2.ex[ix] = ed2.ex[jx]; ed2.ex[jx] = tmp; save(); renderEdit(); } }
  else if (a === 'e-add') openPicker('edit');
  else if (a === 'e-reset') { if (!view.resetArm) { view.resetArm = true; renderEdit(); } else { delete S.edits[view.edit]; view.resetArm = false; save(); renderEdit(); toast('Rutina restaurada'); } }
  else if (a === 'lib-mode') { LB.mode = b.dataset.v; LB.mu = null; renderLib(); }
  else if (a === 'lib-g') { LB.g = b.dataset.v; LB.mu = null; renderLib(); }
  else if (a === 'lib-mu') { LB.mu = b.dataset.v || null; renderLib(); }
  else if (a === 'vid') openVideo(k);
  else if (a === 'w-add') {
    var kgv = parseN($('#wkg').value), dt = $('#wdate').value || Core.ymd(new Date());
    kgv = fromU(kgv); if (!(kgv > 20 && kgv < 400)) { toast('Escribe un peso válido en ' + UL()); return; }
    var prev = S.weights.filter(function (w) { return w.date === dt; })[0];
    if (prev) prev.kg = kgv; else S.weights.push({ id: 'p' + Date.now().toString(36), date: dt, kg: kgv });
    save(); renderProfile(); toast('Peso guardado');
  }
  else if (a === 'w-del') { if (view.wdel !== b.dataset.id) { view.wdel = b.dataset.id; renderProfile(); } else { S.weights = S.weights.filter(function (w) { return w.id !== b.dataset.id; }); view.wdel = null; save(); renderProfile(); } }
  else if (a === 'w-range') { view.wrange = +b.dataset.v; renderProfile(); }
  else if (a === 'pm') { view.pm = b.dataset.v; renderProfile(); }
  else if (a === 'wk') { weekOff = Math.min(0, weekOff + (+b.dataset.v)); var th = weekRange(weekOff)[0]; th = new Date(th.getFullYear(), th.getMonth(), th.getDate() + 3); calOff = Math.min(0, monthOff(th)); calSel = null; renderProfile(); }
  else if (a === 'start') startWorkout(b.dataset.d);
  else if (a === 'undo') { undoRun(); }
  else if (a === 'min') { view.wk = false; render(); goTop(); }
  else if (a === 'finish') confirmFinish();
  else if (a === 'abandon') confirmDiscard();
  else if (a === 'addex') openPicker('wk');
  else if (a === 'exmenu') openExMenu(k);
  else if (a === 'rest') openRestPick(k);
  else if (a === 'mode') toggleMode(k);
  else if (a === 'disc') openDisc(k);
  else if (a === 'addset') { var arr0 = S.draft.sets[k], lst = arr0[arr0.length - 1]; arr0.push({ kg: lst.kg, reps: lst.tgt, tgt: lst.tgt, done: false }); save(); refreshCard(k); updateStats(); }
  else if (a === 'useprev') {
    var lsn = lastAny(k), ps = lsn && lsn.sets[i], cs = S.draft.sets[k][i];
    if (ps && ps.done && !cs.done) { if (isW(k) && ps.kg != null) cs.kg = ps.kg; cs.reps = ps.reps; save(); refreshCard(k); }
  }
  else if (a === 'kgm' || a === 'kgp') { var st = S.draft.sets[k][i]; st.kg = Core.step(list(k), st.kg, a === 'kgp' ? 1 : -1); save(); refreshCard(k); }
  else if (a === 'ok') {
    okSet(k, i);
  }
  else if (a === 'dmode') { discState.mode = b.dataset.v; var lst2 = Core.reachable(discState.mode, S.settings.inv, S.settings.bar); if (discState.w > lst2[lst2.length - 1]) discState.w = lst2[lst2.length - 1]; renderDiscs(); }
  else if (a === 'dstep') { discState.w = Core.step(Core.reachable(discState.mode, S.settings.inv, S.settings.bar), discState.w, +b.dataset.v); renderDiscs(); }
  else if (a === 'tone') { S.settings.tone = b.dataset.v; save(); renderSettings(); audio(); beeps(0); }
  else if (a === 'ntog') { S.settings.notif = S.settings.notif === false; save(); if (S.settings.notif === false) ntClose(); else { ntAsk(); NT.sig = ''; ntSync(); } renderSettings(); }
  else if (a === 'vib') { S.settings.vibrate = !S.settings.vibrate; save(); renderSettings(); if (S.settings.vibrate) vibrate(); }
  else if (a === 'fast') { S.settings.fast = !S.settings.fast; save(); renderSettings(); }
  else if (a === 'test') { audio(); beeps(0); vibrate(); }
  else if (a === 'hevy') {
    var fl = $('#hevyf').files; if (!fl || !fl.length) { toast('Elige primero los archivos CSV'); return; }
    Promise.all([].slice.call(fl).map(function (f) { return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = function () { ok(''); }; r.readAsText(f); }); })).then(function (txts) {
      var all = { logs: [], weights: [] }, miss = {}, kinds = 0;
      txts.forEach(function (t) { var p = Hevy.parse(t); if (p.kind) kinds++; all.logs = all.logs.concat(p.logs); all.weights = all.weights.concat(p.weights); p.unmatched.forEach(function (n) { miss[n] = 1; }); });
      if (!kinds) { toast('No reconozco esos archivos'); return; }
      var r = mergeHevy(all), ms = Object.keys(miss);
      modal('<h2 style="margin-top:0">Importación terminada</h2><p>' + r.nl + ' entrenos nuevos' + (r.dup ? ' (' + r.dup + ' ya estaban)' : '') + ' · ' + r.nw + ' pesos nuevos.</p>' + (ms.length ? '<p class="mu sm">Ejercicios que no reconozco y se han omitido:<br>' + ms.map(esc).join('<br>') + '</p>' : '') + '<button class="btn-ac btn-w" data-m="close">Cerrar</button>');
    });
  }
  else if (a === 'bk-file') bkFile();
  else if (a === 'bk-load') {
    var bf = $('#bkf').files; if (!bf || !bf[0]) { toast('Elige primero el archivo'); return; }
    var rd = new FileReader(); rd.onload = function () { bkImport(String(rd.result)); }; rd.readAsText(bf[0]);
  }
  else if (a === 'bk-snooze') { S.settings.bkSnooze = Date.now() + 7 * 864e5; save(); render(); }
  else if (a === 'fza') { view.sub = 'fza'; render(); goTop(); }
  else if (a === 'ss-auto') { ssAuto(); }
  else if (a === 'ss-no') { S.draft.ssNo = true; save(); renderWorkout(); }
  else if (a === 'hap') { S.settings.hap = S.settings.hap === false; save(); renderSettings(); hap(15); }
  else if (a === 'sss') { S.settings.ssSug = S.settings.ssSug === false; save(); renderSettings(); }
  else if (a === 'export') {
    var data = bkData(), ta = $('#bk'); ta.value = data; S.settings.lastBk = Date.now(); save();
    try { navigator.clipboard.writeText(data).then(function () { toast('Datos copiados'); }, function () { ta.select(); toast('Selecciona y copia el texto'); }); } catch (er) { ta.select(); toast('Selecciona y copia el texto'); }
  }
  else if (a === 'import') bkImport($('#bk').value);
});
main.addEventListener('input', function (e) {
  var t = e.target, f = t.dataset.f; if (!f) return;
  if (f === 'note') { var v = t.value; if (v) S.notes[t.dataset.k] = v; else delete S.notes[t.dataset.k]; save(); t.style.height = 'auto'; t.style.height = Math.max(34, t.scrollHeight) + 'px'; }
  else if (f === 'reps') { var s = S.draft.sets[t.dataset.k][+t.dataset.i]; s.reps = Math.max(0, Math.round(parseN(t.value))); save(); if (s.done) updateStats(); }
  else if (f === 'kg') { var s2 = S.draft.sets[t.dataset.k][+t.dataset.i]; s2.kg = fromU(parseN(t.value)); save(); if (s2.done) updateStats(); }
  else if (f === 'vol') { S.settings.vol = t.value / 100; $('#volN').textContent = t.value + ' %'; save(); }
  else if (f === 'libq') { LB.q = t.value; $('#liblist').innerHTML = libListHTML(); }
  else if (f === 'recq') { view.recq = t.value; $('#reclist').innerHTML = recListHTML(); }
});
main.addEventListener('change', function (e) {
  var t = e.target, f = t.dataset.f; if (!f) return;
  if (f === 'e-reps') { var arr = parseReps(t.value); if (arr) setOv(t.dataset.k, { r: arr }); else toast('Formato no válido. Ej.: 12,12,10 o 4x12'); renderEdit(); }
  else if (f === 'e-rest') { setOv(t.dataset.k, { rest: +t.value }); renderEdit(); }
  else if (f === 'e-kg') { var kk = fromU(parseN(t.value)); if (kk > 0) setOv(t.dataset.k, { kg: kk }); renderEdit(); }
  else if (f === 'e-min') { var mm = Math.max(1, Math.round(parseN(t.value))); setOv(t.dataset.k, { min: mm }); renderEdit(); }
  else if (f === 'e-name') { S.custom.forEach(function (c) { if (c.id === view.edit) c.name = t.value.trim() || 'Rutina'; }); save(); }
  else if (f === 'kg') refreshCard(t.dataset.k);
  else if (f === 'inv') { S.settings.inv[t.dataset.z] = Math.max(0, Math.round(parseN(t.value))); save(); }
  else if (f === 'bar') { S.settings.bar = Math.max(0, parseN(t.value)); save(); renderSettings(); }
  else if (f === 'dw') { var lst3 = Core.reachable(discState.mode, S.settings.inv, S.settings.bar); discState.w = parseN(t.value) || lst3[0]; renderDiscs(); }
  else if (f === 'vol') { audio(); beeps(0); }
});

if (!S.hevy1 && typeof HEVY_DATA !== 'undefined') { try { var h1 = Hevy.parse(HEVY_DATA.workouts), h2 = Hevy.parse(HEVY_DATA.weights); mergeHevy({ logs: h1.logs, weights: h2.weights }); S.hevy1 = true; save(); } catch (er) {} }
applyTheme();
buildTabs();
setInterval(tickClock, 1000);
render();
initCloud();
(function () { var sp = document.getElementById('splash'); if (sp) setTimeout(function () { sp.classList.add('off'); setTimeout(function () { sp.remove(); }, 450); }, 500); if (!S.settings.onb && !S.logs.length && !S.draft) setTimeout(function () { onbOpen(0); }, 700); })();
(function () { var m = /[?&]nt=(\w+)/.exec(location.search); if (m) { try { history.replaceState(null, '', location.pathname); } catch (e) {} setTimeout(function () { ntAct(m[1]); }, 400); } else if (S.draft) setTimeout(function () { ntSync(); }, 800); })();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname.indexOf('claude') < 0) { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { r.update(); }).catch(function () {}); var rl = false; navigator.serviceWorker.addEventListener('controllerchange', function () { if (rl) return; rl = true; if (!S.draft) location.reload(); }); }
})();
