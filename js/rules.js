/* Reglas del reto. Fuente: docs 02, 03 y 04. Sin DOM ni datos: se prueba con `node tests/rules.test.js`. */
(function (root) {
  const BASE = {
    version: '1.1', cap: 15, bfPerPp: 2.5, waistPerCm: 3, foldPerMm: 1.5,
    ffmTolerance: 0.5, ffmPerKg: 4, bodyCap: 75, sportCap: 25, maxRepeats: 2, abandonPoints: 1, tiebreak: true, readings: 3, priorEvents: false,
    bfRanges: [[12, 15], [15, 12], [18, 8], [Infinity, 4]],
  };
  /* Reglas de trabajo de la v1.1 que faltan ratificar 4/4. Si alguien vota no, `back` devuelve el valor de la v1.0. */
  const PROPOSALS = [
    { id: 'calibracion', title: 'Cómo se llega a 15 puntos en grasa, masa sin grasa y cintura', text: 'Bajar 6 puntos porcentuales de grasa, conservar la masa sin grasa y reducir 5 cm de cintura dan 15 puntos cada uno.', back: {} },
    { id: 'pliegue10', title: 'Cómo se llega a 15 puntos en el pliegue abdominal', text: 'Cada mm que baja vale 1,5 puntos y con 10 mm se llega a 15. Antes eran 2,5 puntos por mm y se llegaba con 6 mm.', back: { foldPerMm: 2.5 } },
    { id: 'lecturas', title: 'Tres lecturas en la inicial y la final', text: 'En bioimpedancia vale completo el informe con la grasa del medio. En cintura y pliegue vale la mediana. Con menos de tres lecturas no puntúa.', back: { readings: 1 } },
    { id: 'abandono', title: 'Expedición iniciada y abandonada por seguridad: 1 punto', text: 'Si la salida empezó y hubo que regresar, suma 1 punto. Se trabaja como que ocupa uno de los dos cupos de su categoría.', back: { abandonPoints: 0 } },
    { id: 'apnea', title: 'Cada salida de apnea es independiente', text: 'Aunque sean parte del mismo viaje. Solo puntúan dos por categoría.', back: {} },
    { id: 'desempate', title: 'Desempate por deporte', text: 'Si dos totales quedan iguales, va primero quien tenga más puntos deportivos brutos, contando lo que pasó de 25. Si siguen iguales, deciden actividades extra que no suman al total.', back: { tiebreak: false } },
    { id: 'retiro', title: 'Retiro', text: 'Quien se retira pierde, queda sin posición y paga su parte. No frena el resultado de los demás.', back: {} },
    { id: 'previos', title: 'Eventos ya realizados desde el 14 de diciembre', text: 'Los que ocurrieron antes de tener esta app valen si los cuatro los aprueban, aunque voten después. Hasta que los cuatro acepten esta regla, no puntúan.', back: {}, optIn: { priorEvents: true } },
  ];
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  /* 1e-9: evita que 21 - 17.8 = 3.1999… cambie un redondeo */
  const clean = v => Math.round(v * 1e9) / 1e9;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));

  function paramsFor(rejected = [], approved = []) {
    return PROPOSALS.reduce((a, p) => ({ ...a, ...(rejected.includes(p.id) ? p.back : {}), ...(p.optIn && approved.includes(p.id) ? p.optIn : {}) }), { ...BASE });
  }
  function bfRange(bf, P = BASE) { return P.bfRanges.find(([max]) => bf <= max)[1]; }

  /* Devuelve null en lo que falte. Nunca convierte un dato ausente en 0. */
  function body(a, b, P = BASE) {
    a = a || {}; b = b || {};
    const both = k => num(a[k]) && num(b[k]);
    const s = {
      bfDrop: both('bf') ? r2(clamp(clean(P.bfPerPp * (a.bf - b.bf)), P.cap)) : null,
      bfRange: num(b.bf) ? bfRange(b.bf, P) : null,
      ffm: both('ffm') ? r2(clamp(clean(P.cap - P.ffmPerKg * Math.max(0, clean(a.ffm - b.ffm - P.ffmTolerance))), P.cap)) : null,
      waist: both('waist') ? r2(clamp(clean(P.waistPerCm * (a.waist - b.waist)), P.cap)) : null,
      fold: both('fold') ? r2(clamp(clean(P.foldPerMm * (a.fold - b.fold)), P.cap)) : null,
    };
    const vals = Object.values(s);
    return { ...s, total: vals.every(num) ? r2(vals.reduce((x, y) => x + y, 0)) : null, missing: Object.keys(s).filter(k => s[k] === null) };
  }

  function validateMeasure(m) {
    const e = {};
    const pos = (k, label) => { if (m[k] != null && !(num(m[k]) && m[k] > 0)) e[k] = label + ' debe ser mayor que 0.'; };
    pos('weight', 'El peso'); pos('ffm', 'La masa libre de grasa'); pos('waist', 'La cintura'); pos('fold', 'El pliegue');
    if (m.bf != null && !(num(m.bf) && m.bf > 0 && m.bf < 100)) e.bf = 'La grasa debe estar entre 0 y 100 %.';
    if (num(m.ffm) && num(m.weight) && m.ffm > m.weight) e.ffm = 'La masa libre de grasa no puede superar el peso.';
    if (!m.date) e.date = 'Falta la fecha.';
    return e;
  }
  const isComplete = m => !!m && ['bf', 'ffm', 'waist', 'fold'].every(k => num(m[k]));

  /* Base que gana una actividad ya realizada, antes de contar repeticiones. */
  function effectiveBase(ev, P = BASE) {
    const res = ev.result;
    if (!res) return 0;
    if (ev.format === 'torneo') {
      const planned = res.planned, played = res.played || 0;
      if (played < 1 || res.outcome === 'abandoned') return 0;
      const max = Math.min(ev.base, planned < 3 ? 2 : Infinity);
      return Math.min(max, played === 1 ? 2 : played === 2 ? 3 : max);
    }
    if (res.outcome === 'completed') return ev.base;
    if (res.outcome === 'abandoned' && ev.type === 'expedicion') return P.abandonPoints;
    return 0;
  }
  function podium(ev) {
    const res = ev.result;
    if (!res || ev.type !== 'competicion' || !(res.field >= 5) || res.outcome === 'abandoned') return 0;
    if (ev.format === 'torneo' && !(res.played >= 1)) return 0;
    if (ev.format !== 'torneo' && res.outcome !== 'completed') return 0;
    return res.place === 1 ? 3 : res.place === 2 || res.place === 3 ? 1 : 0;
  }
  /* events: solo los de un participante. Cada uno llega con `eligible` ya resuelto. */
  function sport(events, P = BASE) {
    const used = {}, rows = [];
    [...events].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.seq || 0) - (b.seq || 0)).forEach(ev => {
      if (!ev.eligible) { rows.push({ id: ev.id, eligible: false, base: 0, bonus: 0, points: 0 }); return; }
      const eff = effectiveBase(ev, P), bonus = podium(ev);
      if (!eff && !bonus) { rows.push({ id: ev.id, eligible: true, ordinal: null, base: 0, bonus: 0, points: 0 }); return; }
      const ordinal = used[ev.key] = (used[ev.key] || 0) + 1;
      const base = ordinal <= P.maxRepeats ? eff : 0;
      rows.push({ id: ev.id, eligible: true, ordinal, base, bonus, points: base + bonus, repeated: ordinal > P.maxRepeats });
    });
    const raw = rows.reduce((s, r) => s + r.points, 0);
    return { rows, raw, points: Math.min(P.sportCap, raw), excess: Math.max(0, raw - P.sportCap) };
  }
  /* Empates comparten posición; sin total no hay posición. Con el desempate aprobado decide el deporte bruto. */
  function rank(list, P = BASE) {
    const ok = list.filter(x => num(x.total));
    const cmp = (y, x) => y.total - x.total || (P.tiebreak ? (y.raw || 0) - (x.raw || 0) : 0);
    return list.map(x => ({ ...x, pos: num(x.total) ? 1 + ok.filter(y => cmp(y, x) > 0).length : null, tie: num(x.total) && ok.filter(y => cmp(y, x) === 0).length > 1 }));
  }
  const median = a => { const s = a.filter(num).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : clean((s[n / 2 - 1] + s[n / 2]) / 2)) : null; };

  /* Informe completo cuya grasa es la mediana; si se repite, el primero que se tomó. */
  function officialBia(list) {
    const s = list.filter(r => num(r.bf)).map(r => r.bf).sort((a, b) => a - b);
    return s.length ? list.find(r => r.bf === s[Math.floor((s.length - 1) / 2)]) : list[0] || null;
  }
  const readingsOk = (m, P = BASE) => { const r = m && m.readings; return !!r && [r.bia, r.waist, r.fold].every(l => (l || []).length >= P.readings) && r.bia.every(x => num(x.bf)); };

  /* Avance frente al objetivo personal, comparado con un ritmo parejo entre la inicial y la final. */
  function pace(start, now, goal, d0, dNow, d1) {
    if (![start, now, goal].every(num)) return { state: 'none' };
    if (start === goal) return { state: Math.abs(now - goal) < 1e-9 ? 'done' : 'behind', done: 0, expected: 0 };
    const done = (now - start) / (goal - start);
    const span = Date.parse(d1) - Date.parse(d0);
    const expected = span > 0 ? clamp((Date.parse(dNow) - Date.parse(d0)) / span, 1) : 0;
    if (!(Date.parse(dNow) > Date.parse(d0))) return { state: 'start', done: 0, expected: 0 };
    return { done, expected, state: done >= 1 ? 'done' : done < -0.02 ? 'away' : done >= expected - 0.1 ? 'ok' : 'behind' };
  }
  const api = { BASE, PROPOSALS, paramsFor, body, bfRange, validateMeasure, isComplete, effectiveBase, podium, sport, rank, median, officialBia, readingsOk, pace, num, r2 };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
