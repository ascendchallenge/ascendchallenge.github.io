/* Asistente para registrar datos escribiendo. Reconoce frases con reglas fijas, en el dispositivo: no usa IA ni envía el texto a ningún servicio.
   parse(texto, hoy) -> { kind: 'measure'|'goal'|'activity'|'points'|'cut'|'help'|'number'|'none', vals, date, phase, ... } */
(function (root) {
  const TENS = { diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100 };
  const UNIT = { uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const RANGE = { bf: [3, 60], ffm: [30, 120], waist: [50, 160], fold: [2, 80], weight: [35, 200] };
  const KEY = /(masa (?:libre de|sin|magra)(?: grasa)?|masa magra|grasa visceral|grasa|cintura|pliegue(?: abdominal)?|peso|pese)\b/g;
  const keyOf = t => t === 'grasa visceral' ? 'skip' : /^masa/.test(t) ? 'ffm' : /^grasa/.test(t) ? 'bf' : /^cintura/.test(t) ? 'waist' : /^pliegue/.test(t) ? 'fold' : 'weight';
  const NUM = '\\d+(?:[.,]\\d+)?', num = t => parseFloat(t.replace(',', '.'));
  const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 ? x.toISOString().slice(0, 10) : null; };
  const clean = t => { let s = ' ' + t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ') + ' ';
    s = s.replace(new RegExp(`\\b(${Object.keys(TENS).join('|')})(?: y (${Object.keys(UNIT).join('|')}))?\\b`, 'g'), (_, a, b) => TENS[a] + (b ? UNIT[b] : 0));
    s = s.replace(new RegExp(`(\\d+) (?:punto|coma) (\\d+|${Object.keys(UNIT).join('|')})\\b`, 'g'), (_, a, b) => `${a}.${UNIT[b] ?? b}`);
    return s.replace(new RegExp(`\\bpor ciento\\b`, 'g'), '%'); };
  /* Fecha dicha en la frase. Sin año, la más cercana que no sea futura para medidas. */
  function dateOf(s, today, future) {
    const back = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10), Y = +today.slice(0, 4);
    let m = /\b(anteayer|antier|ayer|hoy)\b/.exec(s); if (m) return { date: back({ hoy: 0, ayer: 1 }[m[1]] ?? 2), s: s.replace(m[0], ' ') };
    m = new RegExp(`\\b(?:el |del )?(?:dia )?(\\d{1,2}) (?:de )?(${MES.join('|')})[a-z]*(?: (?:de |del )?(\\d{4}))?\\b`).exec(s) || /\b(?:el |del )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(s); if (!m) return { date: null, s };
    const mo = MES.indexOf(m[2]) + 1 || +m[2]; let d = iso(+m[3] || Y, mo, +m[1]); if (!d) return { date: null, s };
    if (!m[3]) { if (!future && d > today) d = iso(Y - 1, mo, +m[1]); if (future && d < back(200)) d = iso(Y + 1, mo, +m[1]); }
    return { date: d, s: s.replace(m[0], ' ') };
  }
  function values(s) {
    const T = [], out = {}, rel = {}; let m;
    KEY.lastIndex = 0; while ((m = KEY.exec(s))) T.push({ i: m.index, e: m.index + m[0].length, k: keyOf(m[1]) });
    const N = new RegExp(NUM, 'g'); while ((m = N.exec(s))) T.push({ i: m.index, e: m.index + m[0].length, n: num(m[0]) });
    T.sort((a, b) => a.i - b.i); const loose = [];
    for (let i = 0; i < T.length; i++) {
      if (T[i].k) continue; let j = i; while (T[j + 1] && !T[j + 1].k && /^[^a-z]*(y|e|luego|despues|cm|mm|kg|kilos?|centimetros?|milimetros?|%|[\s,;/])*$/.test(s.slice(T[j].e, T[j + 1].i))) j++;
      const nums = T.slice(i, j + 1).map(x => x.n), after = s.slice(T[j].e, T[j + 1]?.i ?? s.length), next = T[j + 1]?.k, prev = [...T.slice(0, i)].reverse().find(x => x.k)?.k, unit = /^\s*(%|kg|kilos?|cm|centimetros?|mm|milimetros?)/.exec(after)?.[1];
      const by = !unit ? null : unit === '%' ? 'bf' : /^c/.test(unit) ? 'waist' : /^m/.test(unit) ? 'fold' : null;
      const k = next && /^\s*(%|kg|kilos?|cm|centimetros?|mm|milimetros?)?\s*(?:de|en)\s*(?:la|el|mi|los|las)?\s*$/.test(after) ? next : prev || by;
      const before = s.slice(0, T[i].i); if (k && k !== 'skip') { (out[k] ||= []).push(...nums); if (/\b(bajar|reducir|perder|subir|ganar)\s*(?:unos |otros )?$/.test(before)) rel[k] = /(subir|ganar)\s*(?:unos |otros )?$/.test(before) ? 1 : -1; if (/\b(bajar|reducir|perder)\s+(?:la |el |mi )?(?:cintura|grasa|pliegue|peso)(?: abdominal)?\s*(?:en |unos )?$/.test(before)) rel[k] = -1; } else if (k !== 'skip') loose.push(...nums);
      i = j;
    }
    return { vals: out, rel, loose };
  }
  const SPORT = [[/media maraton|\b21 ?k(m|ilometros)?\b/, 'RUN_HALF', 'Media maratón'], [/\b42 ?k(m|ilometros)?\b|maraton\b/, 'RUN_MARATHON', 'Maratón'], [/hyrox|hyrun/, '', 'Competencia híbrida'], [/triatlon/, '', 'Triatlón'], [/ciclismo|bicicleta|\bbici\b/, '', 'Ciclismo'], [/nade|natacion|nadar|aguas abiertas/, '', 'Natación'], [/cotopaxi|illiniza/, 'MON_CUMBRE_AVANZADA', 'Cumbre'], [/chimborazo/, 'MON_CUMBRE_EXTREMA', 'Chimborazo'], [/carihuairazo/, 'MON_CUMBRE_INICIAL', 'Carihuairazo'], [/trekking|caminata/, 'MON_TREKKING', 'Trekking'], [/apnea/, 'APNEA_2', 'Salida de apnea'], [/jiu|combate|pelea/, '', 'Torneo'], [/torneo|partido|campeonato/, '', 'Torneo']];
  function activity(s) {
    const km = /\b(\d+(?:[.,]\d+)?) ?(?:k|km|kilometros)\b/.exec(s), trail = /trail|montana|sendero/.test(s), hit = SPORT.find(x => x[0].test(s)), other = hit && !/^RUN/.test(hit[1]);
    if (km && !other) { const n = num(km[1]), k = trail ? n < 3 ? '' : n <= 5 ? 'TRAIL_3_5' : n <= 10 ? 'TRAIL_GT5_10' : 'TRAIL_GT10' : n < 3 ? '' : n < 10 ? 'RUN_3_LT10' : n < 21 ? 'RUN_10_LT21' : n < 42 ? 'RUN_HALF' : n < 50 ? 'RUN_MARATHON' : 'RUN_ULTRA50'; return { key: k, name: `${trail ? 'Trail' : 'Carrera'} ${km[1]}K`, detail: `${km[1]} km` }; }
    if (hit) return { key: hit[1], name: hit[2], detail: '' };
    return /\b(corri|correr|carrera|competi|competencia|reto deportivo|expedicion|cumbre)\b/.test(s) ? { key: '', name: '', detail: '' } : null;
  }
  function parse(text, today) {
    let s = clean(text); const phase = /\binicial|primera (?:medicion|valoracion)\b/.test(s) ? 'inicial' : /\b(?:medicion|valoracion) final\b/.test(s) ? 'final' : /\bcontrol\b/.test(s) ? 'control' : null;
    const goal = /\b(objetivos?|metas?|quiero (?:llegar|bajar|reducir|perder|tener|terminar)|llegar a|quisiera)\b/.test(s), act = activity(s), hasKey = (KEY.lastIndex = 0, KEY.test(s));
    if (act && !hasKey) { const d = dateOf(s, today, true); return { kind: 'activity', ...act, date: d.date }; }
    if (/\?|\bcuant|\bcomo voy|\bque (?:me|necesito)|\bcuando\b/.test(s) && !new RegExp(NUM).test(s)) return { kind: /corte|cierr|cierre|falta|termina|cuando/.test(s) && !/puntos/.test(s) ? 'cut' : /punto|como voy|gan/.test(s) ? 'points' : 'help' };
    if (/\b(ayuda|que puedes|como funciona|hola|buenas)\b/.test(s) && !hasKey) return { kind: 'help' };
    const d = goal ? { date: null, s } : dateOf(s, today, false), v = values(d.s.replace(/\b(?:tres|dos|3|2) (?:lecturas|medidas|tomas)\b/g, ' ')), odd = Object.entries(v.vals).filter(([k, a]) => !v.rel[k] && a.some(n => n < RANGE[k][0] || n > RANGE[k][1])).map(x => x[0]);
    if (Object.keys(v.vals).length) return { kind: goal ? 'goal' : 'measure', vals: v.vals, rel: v.rel, date: d.date, phase, odd };
    if (v.loose.length) return { kind: 'number', nums: v.loose, date: d.date, phase };
    return { kind: hasKey ? 'key' : phase || d.date ? 'when' : 'none', date: d.date, phase };
  }
  const api = { parse, RANGE };
  if (typeof module !== 'undefined') module.exports = api; else root.Chat = api;
})(this);
