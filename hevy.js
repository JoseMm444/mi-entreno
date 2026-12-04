// Importador de datos exportados de Hevy (CSV de entrenamientos y de medidas).
var Hevy = (function () {
  var P = { LUNES: 'L', MARTES: 'M', MIERCOLES: 'W', JUEVES: 'J', VIERNES: 'V' };
  var DAY = { LUNES: ['5L', 'Lunes · Tirón, brazos y core'], MARTES: ['5M', 'Martes · Empuje'], MIERCOLES: ['5X', 'Miércoles · Core y bici'], JUEVES: ['5J', 'Jueves · Tirón, brazos y core'], VIERNES: ['5V', 'Viernes · Empuje y hombros'] };
  var MON = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, sept: 8, oct: 9, nov: 10, dic: 11 };
  var giro = { def: 'J_giro', W: 'W_giro' }, pat = { def: 'V_patada' }, pull = { def: 'J_pullover' }, lat = { def: 'M_lateral', V: 'V_lateral' };
  var MAP = {
    'abdominal corto (con peso anadido)': { def: 'L_abdPeso', W: 'W_abdPeso' }, 'abdominales toque al talon': { def: 'L_toque', W: 'W_toque' },
    'dead bug': { def: 'L_deadbug', W: 'W_deadbug', J: 'J_deadbug' }, 'levantamiento de piernas tumbado': { def: 'L_elev', W: 'W_elev', J: 'J_elev' },
    'plancha': { def: 'J_plancha', W: 'W_plancha' }, 'bicicleta': { def: 'W_bici' },
    'russian twist (con peso anadido)': giro, 'giro ruso (con peso anadido)': giro,
    'aperturas (mancuerna)': { def: 'M_aperturas' }, 'aperturas inclinadas (mancuerna)': { def: 'V_aperInc' },
    'elevacion laterales (mancuerna)': lat, 'elevacion lateral (mancuerna)': lat, 'encogimiento de hombros (mancuerna)': { def: 'V_encog' },
    'extension de triceps (mancuerna)': { def: 'M_extTri' }, 'extension de triceps de un brazo (mancuerna)': { def: 'X_extTri1' }, 'flexiones': { def: 'X_flex' },
    'patada de triceps': pat, 'patada de triceps (mancuerna)': pat,
    'press frances (mancuerna)': { def: 'M_frances', V: 'V_frances' }, 'press de banca (mancuerna)': { def: 'M_banca', V: 'V_banca' },
    'press de banca inclinado (mancuerna)': { def: 'M_bancaInc' }, 'press de banca en declive (mancuerna)': { def: 'V_declive' },
    'press de hombros (mancuerna)': { def: 'M_pressH', V: 'V_pressH' }, 'press de apreton con mancuernas': { def: 'X_apreton' },
    'elevacion en y con soporte en el pecho (mancuerna)': { def: 'X_elevY' }, 'curl martillo (mancuerna)': { def: 'J_martillo' },
    'curl de biceps (mancuerna)': { def: 'X_curl' }, 'curl de biceps inclinado (mancuerna)': { def: 'L_curlInc' },
    'curl de extension de muneca (barra)': { def: 'J_extMuneca' }, 'curl de muneca palmas arriba': { def: 'L_muneca' },
    'curl predicador (mancuerna)': { def: 'L_curlPred', J: 'J_curlPred' }, 'curl arana (mancuerna)': { def: 'X_curlAr' },
    'curl de biceps detras de espalda (barra)': { def: 'X_curlBarra' }, 'peso muerto rumano (mancuerna)': { def: 'L_rdl' },
    'pull over': pull, 'pullover (mancuerna)': pull, 'remo inclinado con apoyo de pecho (mancuerna)': { def: 'L_remoInc' },
    'remo con mancuerna': { def: 'L_remo', J: 'J_remo' }, 'remo inclinado (mancuerna)': { def: 'X_remoMan' }, 'remo inclinado (barra)': { def: 'X_remoBarra' },
    'vuelos posteriores con apoyo de pecho (mancuerna)': { def: 'J_vuelos' }
  };
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }
  function csv(text) {
    var rows = [], row = [], f = '', q = false, i, c;
    text = String(text).replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
      else if (c !== '\r') f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    var h = rows.shift() || [];
    return rows.filter(function (r) { return r.length > 1; }).map(function (r) { var o = {}; h.forEach(function (k, j) { o[k] = r[j] === undefined ? '' : r[j]; }); return o; });
  }
  function dt(s) {
    var m = /(\d+)\s+([a-zñ]+)\.?\s+(\d{4}),?\s+(\d+):(\d+)/i.exec(String(s)); if (!m) return null;
    var mo = MON[m[2].toLowerCase()]; if (mo === undefined) return null;
    return new Date(+m[3], mo, +m[1], +m[4], +m[5]);
  }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; }
  function parse(text) {
    var rows = csv(text), out = { logs: [], weights: [], unmatched: [], kind: '' };
    if (!rows.length) return out;
    if ('weight_kg' in rows[0] && !('exercise_title' in rows[0])) {
      out.kind = 'weights';
      rows.forEach(function (r) { var d = dt(r.date), kg = num(r.weight_kg); if (d && kg) out.weights.push({ id: 'h' + Core.ymd(d), date: Core.ymd(d), kg: kg }); });
      return out;
    }
    if (!('exercise_title' in rows[0])) return out;
    out.kind = 'workouts';
    var groups = {}, order = [], miss = {};
    rows.forEach(function (r) { var k = r.title + '|' + r.start_time + '|' + r.end_time; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(r); });
    order.forEach(function (gk) {
      var g = groups[gk], r0 = g[0], s = dt(r0.start_time), e = dt(r0.end_time); if (!s) return;
      var T = norm(r0.title).toUpperCase(), pre = P[T], sets = {};
      g.forEach(function (r) {
        var m = MAP[norm(r.exercise_title)]; if (!m) { miss[r.exercise_title] = 1; return; }
        var key = (pre && m[pre]) || m.def, def = EX[key]; if (!def) return;
        var reps = num(r.reps), secs = num(r.duration_seconds), kg = num(r.weight_kg), i = (sets[key] || (sets[key] = [])).length, tgt, rp;
        if (def.m === 'cardio') { rp = Math.round((secs || 0) / 60); tgt = def.min || rp; if (!rp) return; kg = null; }
        else if (def.m === 'time') { rp = secs; tgt = def.r[Math.min(i, def.r.length - 1)]; kg = null; }
        else { rp = reps; tgt = def.r[Math.min(i, def.r.length - 1)]; if (def.m === 'body') kg = null; else if (kg === null) kg = 0; }
        if (rp === null || rp === undefined) return;
        sets[key].push({ kg: kg, reps: rp, tgt: tgt, done: true });
      });
      Object.keys(sets).forEach(function (k) { if (!sets[k].length) delete sets[k]; });
      if (!Object.keys(sets).length) return;
      var dd = DAY[T];
      out.logs.push({ id: 'h' + s.getTime().toString(36), date: Core.ymd(s), ts: s.getTime(), plan: 5, dayId: dd ? dd[0] : null, dayName: dd ? dd[1] : (r0.title || 'Entrenamiento'), dur: e ? Math.max(60, Math.round((e - s) / 1000)) : 3600, sets: sets, src: 'hevy' });
    });
    out.logs.sort(function (a, b) { return a.ts - b.ts; });
    out.unmatched = Object.keys(miss);
    return out;
  }
  return { parse: parse, csv: csv, norm: norm };
})();
if (typeof module !== 'undefined') module.exports = Hevy;
