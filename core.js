var Core = (function () {
  var DEF_INV = { '1': 4, '1.25': 8, '1.5': 4, '2': 4, '2.5': 8 };
  var SIZES = [2.5, 2, 1.5, 1.25, 1];
  function r2(x) { return Math.round(x * 100) / 100; }
  // máximo de discos de cada tamaño POR LADO de una mancuerna
  function limits(mode, inv) {
    var div = mode === 'pair' ? 4 : 2; // pair: 2 mancuernas x 2 lados; single: 1 mancuerna x 2 lados
    return SIZES.map(function (s) { return { size: s, max: Math.floor((Number(inv[s]) || 0) / div) }; });
  }
  function reachable(mode, inv, bar) {
    var L = limits(mode, inv), set = [0];
    L.forEach(function (l) {
      var next = {};
      set.forEach(function (v) { for (var c = 0; c <= l.max; c++) next[r2(v + c * l.size * 2)] = 1; });
      set = Object.keys(next).map(Number);
    });
    return set.map(function (v) { return r2(v + bar); }).sort(function (a, b) { return a - b; });
  }
  function solve(target, mode, inv, bar) {
    var list = reachable(mode, inv, bar), w = null, i;
    for (i = 0; i < list.length; i++) if (Math.abs(list[i] - target) < 1e-6) { w = list[i]; break; }
    var exact = w !== null;
    if (!exact) { // el más cercano por debajo (o el mínimo)
      w = list[0];
      for (i = 0; i < list.length; i++) if (list[i] <= target + 1e-6) w = list[i];
    }
    var perSide = r2((w - bar) / 2), L = limits(mode, inv), best = null;
    (function rec(idx, left, acc) {
      if (idx === L.length) { if (Math.abs(left) < 1e-6) { var n = acc.reduce(function (a, c) { return a + c.count; }, 0); if (!best || n < best.n) best = { n: n, acc: acc.slice() }; } return; }
      var l = L[idx];
      for (var c = 0; c <= l.max; c++) { if (c * l.size > left + 1e-6) break; rec(idx + 1, r2(left - c * l.size), acc.concat([{ size: l.size, count: c }])); }
    })(0, perSide, []);
    return { weight: w, exact: exact, target: target, perSide: best ? best.acc.filter(function (a) { return a.count > 0; }) : [], max: list[list.length - 1], min: list[0] };
  }
  function nearestIndex(list, w) { var bi = 0; for (var i = 0; i < list.length; i++) if (Math.abs(list[i] - w) < Math.abs(list[bi] - w)) bi = i; return bi; }
  function step(list, w, dir) { var i = nearestIndex(list, w); if (Math.abs(list[i] - w) > 1e-6) { if (dir > 0 && list[i] < w) i++; if (dir < 0 && list[i] > w) i--; return list[Math.max(0, Math.min(list.length - 1, i))]; } return list[Math.max(0, Math.min(list.length - 1, i + dir))]; }
  function jump(cur) { return Math.max(0.5, Math.round(cur * 0.04 * 2) / 2); }
  function nextWeight(cur, list) { var t = cur + jump(cur) - 1e-6; for (var i = 0; i < list.length; i++) if (list[i] >= t) return list[i]; return null; }
  function prevWeight(cur, list) { var t = cur - jump(cur) + 1e-6, b = null; for (var i = 0; i < list.length; i++) if (list[i] <= t) b = list[i]; return b; }
  // forSuggest: ignora semanas de descarga y series con técnicas especiales (3/7, drop set…), que no sirven para decidir el peso.
  function lastSession(key, logs, forSuggest) {
    for (var i = logs.length - 1; i >= 0; i--) {
      if (forSuggest && logs[i].dl) continue;
      var s = logs[i].sets && logs[i].sets[key]; if (s && forSuggest) s = s.filter(function (x) { return !x.mt; });
      if (s && s.some(function (x) { return x.done; })) return { log: logs[i], sets: s };
    }
    return null;
  }
  // Recomendación de sobrecarga progresiva para un ejercicio.
  function suggest(key, def, mode, logs, inv, bar) {
    var last = lastSession(key, logs, true);
    if (def.m === 'cardio') return { action: 'none' };
    if (def.m === 'body') return { action: 'none', last: last };
    if (def.m === 'time') {
      if (!last) return { action: 'start', t: def.r[0], last: last };
      var met = last.sets.every(function (s) { return s.done && s.reps >= (s.tgt || 0); });
      var base = Math.max.apply(null, last.sets.map(function (s) { return s.tgt || def.r[0]; }));
      return met ? { action: 'up', t: base + 5, last: last } : { action: 'keep', t: base, last: last };
    }
    var list = reachable(mode, inv, bar);
    if (!last) { var st = list[nearestIndex(list, def.kg)]; return { action: 'start', kg: st, last: last }; }
    var done = last.sets.filter(function (s) { return s.done; });
    var cur = Math.max.apply(null, done.map(function (s) { return s.kg; }));
    var allMet = last.sets.every(function (s) { return s.done && s.reps >= (s.tgt || 0); });
    var tot = 0, tg = 0; last.sets.forEach(function (s) { if (s.done) { tg += s.tgt || 0; tot += s.reps; } }); // solo cuentan las series hechas
    if (allMet) { var nx = nextWeight(cur, list); if (nx !== null) return { action: 'up', kg: nx, cur: cur, last: last }; return { action: 'keep', kg: cur, cur: cur, last: last, max: true }; }
    if (tg && tot / tg < 0.8) { var pv = prevWeight(cur, list); if (pv !== null) return { action: 'down', kg: pv, cur: cur, last: last }; }
    return { action: 'keep', kg: cur, cur: cur, last: last };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekStart(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); var wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
  function estimateMin(exKeys, EX, fast) {
    var s = 0;
    exKeys.forEach(function (k) {
      var e = typeof EX === 'function' ? EX(k) : EX[k]; if (e.m === 'cardio') { s += e.min * 60; return; }
      var rest = e.rest || 0; if (fast) rest = Math.min(rest, 120);
      var work = e.m === 'time' ? (e.r[0] + 10) : (e.m === 'body' ? 40 : 45);
      s += e.r.length * (work + rest);
    });
    return Math.round(s / 60 / 5) * 5;
  }
  function fmt(n) { return String(r2(n)).replace('.', ','); }
  return { DEF_INV: DEF_INV, SIZES: SIZES, reachable: reachable, solve: solve, step: step, nextWeight: nextWeight, prevWeight: prevWeight, suggest: suggest, lastSession: lastSession, ymd: ymd, weekStart: weekStart, estimateMin: estimateMin, fmt: fmt, jump: jump, limits: limits, r2: r2 };
})();
if (typeof module !== 'undefined') module.exports = Core;
