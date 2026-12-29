(() => {
const { fmt, day } = Charts, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mem = { get: k => { try { return localStorage.getItem('ascend:' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('ascend:' + k, v); } catch { } } };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });

/* ---------- datos ---------- */
const ROSTER = [['P01', 'Kevin', '#14b896'], ['P02', 'Ricardo', '#f0605a'], ['P03', 'Alexis', '#8b7cf6'], ['P04', 'Abner', '#c98a12']].map(([id, name, color]) => ({ id, name, color }));
const DEFAULTS = { sportStart: '2026-12-14', initFrom: '2027-01-04', initTo: '2027-01-07', finalDate: '2027-05-01', finalFrom: '2027-04-30', tripFrom: '2027-05-21', tripTo: '2027-05-29', flight: 490, appStart: '2026-12-30' };
const raw = Object.fromEntries(Store.COLLS.map(c => [c, []]));
const S = { view: 'inicio', me: mem.get('me'), who: null, bodyMode: 'muscle', metric: 'bf', cmp: 'bf', filter: 'todos', tab: 'registro', lvl: 'todos', guide: null, simTab: 'deporte', status: 'loading', dlg: null };
let store = null, reader = null;
const METRICS = {
  bf: { name: 'Grasa corporal', short: 'Grasa', unit: '%', dec: 1 }, ffm: { name: 'Masa libre de grasa', short: 'Masa sin grasa', unit: 'kg', dec: 2 },
  waist: { name: 'Cintura', short: 'Cintura', unit: 'cm', dec: 1 }, fold: { name: 'Pliegue abdominal', short: 'Pliegue', unit: 'mm', dec: 1 }, weight: { name: 'Peso', short: 'Peso', unit: 'kg', dec: 2 },
};
const IND = [['bfDrop', 'Reducción de grasa'], ['bfRange', 'Rango final de grasa'], ['ffm', 'Masa libre de grasa'], ['waist', 'Reducción de cintura'], ['fold', 'Reducción de pliegue']];
const PHASE = { preliminar: 'Preliminar', inicial: 'Inicial oficial', control: 'Control', final: 'Final' };
/* De dónde sale cada medida. Solo las cuatro primeras puntúan; el resto del informe es referencial. */
const SCORED = ['bf', 'ffm', 'waist', 'fold'], TOOL = { waist: 'Cinta métrica', fold: 'Plicómetro' };
const srcKey = k => k === 'waist' || k === 'fold' ? k : 'bia';
const srcOf = (m, k) => { const q = srcKey(k), v = m?.src?.[q]; return q === 'bia' ? v || 'Bioimpedancia, equipo sin anotar' : (v || TOOL[q]) + ', técnica ISAK'; };
const SEG = [['bi', 'Brazo izq.'], ['bd', 'Brazo der.'], ['t', 'Torso'], ['pi', 'Pierna izq.'], ['pd', 'Pierna der.']];

const cfg = () => ({ ...DEFAULTS, ...(raw.config.find(c => c.id === 'edition') || {}) });
const person = id => { const b = ROSTER.find(p => p.id === id); return b && { ...b, goals: {}, ...(raw.participants.find(p => p.id === id) || {}) }; };
const people = () => ROSTER.map(p => person(p.id));
const doc = p => { const { id, name, color, ...o } = person(p); return o; };
const votesFor = id => ROSTER.map(p => ({ ...person(p.id), vote: raw.votes.find(v => v.rule === id && v.pid === p.id) }));
const approvedRules = () => Rules.PROPOSALS.filter(r => votesFor(r.id).every(v => v.vote?.yes)).map(r => r.id);
const params = () => Rules.paramsFor(approvedRules());
/* Ratificado: los cuatro votaron todo y la calibración tiene 4/4 */
const ratified = () => approvedRules().length === Rules.PROPOSALS.length;
const byDate = (a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0);
const measures = pid => raw.measurements.filter(m => m.pid === pid && m.date).sort(byDate);
/* Quien registra una sola medida no pierde las demás: se completa con lo último que se midió */
const filled = l => l.reduce((a, m) => { const o = { ...m }; if (a) for (const k of ['weight', 'bf', 'ffm', 'waist', 'fold']) o[k] ??= a[k]; return o; }, undefined);
function bodyOf(pid) {
  const ms = measures(pid), ini = ms.filter(m => m.phase === 'inicial').pop(), pre = filled(ms.filter(m => m.phase === 'preliminar')), base = ini || pre;
  const later = ms.filter(m => (m.phase === 'control' || m.phase === 'final') && base && m.date > base.date), fin = later.filter(m => m.phase === 'final').pop(), now = fin || filled(later);
  const Q = params(), c = cfg(), rdIni = !ini || Rules.readingsOk(ini, Q), rdNow = !now || now.phase !== 'final' || Rules.readingsOk(now, Q), sc = ini && now && rdIni && rdNow ? Rules.body(ini, now, Q) : null;
  const official = !!(sc && sc.total != null && fin && ini.verified && fin.verified && ini.date >= c.initFrom && ini.date <= c.initTo && fin.date >= c.finalFrom && fin.date <= c.finalDate);
  const why = !ini ? 'Falta la medición inicial oficial' : !rdIni ? 'La inicial necesita tres lecturas de cada prueba' : !now ? 'Falta el primer control' : !rdNow ? 'La final necesita tres lecturas de cada prueba' : sc.total == null ? 'Faltan medidas: ' + sc.missing.map(k => IND.find(i => i[0] === k)[1].toLowerCase()).join(', ') : '';
  return { ms, ini, pre, base, now, latest: now && base ? filled([base, now]) : base, sc, official, why };
}
function actState(a) {
  const c = cfg(), v = ROSTER.map(p => raw.approvals.find(x => x.aid === a.id && x.pid === p.id && x.rev === a.rev));
  const yes = v.filter(x => x?.yes).length, last = v.reduce((m, x) => x && x.date > m ? x.date : m, '');
  const o = { yes, votes: v, eligible: false };
  if (a.cancelled) return { ...o, k: 'cancelada', label: 'Cancelada', cls: 'mut' };
  if (a.reported && !a.date) return { ...o, k: 'datos', label: 'Por confirmar: falta la fecha y la evidencia', cls: 'warn' };
  if (v.some(x => x && !x.yes)) return { ...o, k: 'rechazada', label: 'Rechazada', cls: 'badc' };
  if (a.date < c.sportStart || a.date > c.finalDate) return { ...o, k: 'fuera', label: 'Fuera del periodo', cls: 'badc' };
  if (yes < 4) return { ...o, k: 'propuesta', label: `Por confirmar: ${yes} de 4 votos a favor`, cls: 'warn' };
  if (last > a.date && !(a.date < c.appStart && params().priorEvents)) return { ...o, k: 'tardia', label: a.date < c.appStart ? 'Falta aceptar los indicadores deportivos' : 'Aprobada después del evento', cls: a.date < c.appStart ? 'warn' : 'badc' };
  if (!a.result) return { ...o, k: 'aprobada', label: a.date > today() ? 'Aprobada' : 'Falta el resultado', cls: a.date > today() ? 'ok' : 'warn' };
  if (!a.verifiedBy) return { ...o, k: 'verificar', label: 'Por verificar', cls: 'warn' };
  return { ...o, k: 'verificada', label: 'Verificada', cls: 'ok', eligible: true };
}
const acts = pid => raw.activities.filter(a => (a.date || a.reported) && Catalog.byKey(a.key) && (!pid || a.pid === pid)).map(a => { const c = Catalog.byKey(a.key); return { ...a, date: a.date || '', c, type: c.type, format: c.format, base: c.base, st: actState(a) }; });
const sportOf = pid => Rules.sport(acts(pid).map(a => ({ ...a, eligible: a.st.eligible })), params());
/* ok: verificada. wait: ya se hizo y falta confirmarla. plan: aún no ocurre. no: ya no puede puntuar. */
function stage(a) {
  if (a.st.eligible) return 'ok';
  const k = a.st.k, prior = k === 'datos' || a.date < cfg().appStart;
  if (['cancelada', 'rechazada', 'fuera'].includes(k) || (!prior && !(k === 'aprobada' || k === 'verificar' || (k === 'propuesta' && a.date >= today())))) return 'no';
  return k === 'datos' || a.result || a.date < today() ? 'wait' : 'plan';
}
const DONE = { outcome: 'completed', planned: 3, played: 3 };
/* Puntos verificados, por confirmar y cupos usados. Lo que falta confirmar se cuenta como completado y sin podio. */
function tally(pid) {
  const list = acts(pid).map(a => ({ ...a, stage: stage(a) })), all = Rules.sport(list.map(a => ({ ...a, eligible: a.stage === 'ok' || a.stage === 'wait', result: a.result || DONE })), params()), ok = sportOf(pid), used = {};
  all.rows.forEach(r => { if (r.ordinal) { const k = list.find(a => a.id === r.id).key; used[k] = (used[k] || 0) + 1; } });
  return { list, ok: ok.points, wait: all.points - ok.points, sum: all.points, raw: all.raw, used, rows: Object.fromEntries(all.rows.map(r => [r.id, r])) };
}
function standings() {
  const list = people().map(p => { const b = bodyOf(p.id), s = sportOf(p.id), t = b.sc?.total; return { p, b, s, t: tally(p.id), raw: s.raw, total: p.withdrawn || t == null ? null : Rules.r2(t + s.points) }; });
  return Rules.rank(list, params()).sort((a, b) => (a.p.withdrawn ? 1 : 0) - (b.p.withdrawn ? 1 : 0) || (a.pos || 9) - (b.pos || 9) || b.t.raw - a.t.raw);
}
const definitive = st => ratified() && st.filter(x => !x.p.withdrawn).every(x => x.b.official) && !acts().some(a => ['propuesta', 'aprobada', 'verificar', 'datos'].includes(a.st.k)) && today() >= cfg().finalDate;
function paceOf(pid, k) {
  const b = bodyOf(pid), p = person(pid), g = p.goals?.[k];
  return { ...Rules.pace(b.base?.[k], b.latest?.[k], g, b.base?.date, b.latest?.date, cfg().finalDate), goal: g, from: b.base?.[k], now: b.latest?.[k] };
}
const PACE = { done: ['Objetivo cumplido', 'ok', 'check'], ok: ['En ritmo', 'ok', 'up'], behind: ['Atrasado', 'warn', 'clock'], away: ['Se aleja del objetivo', 'badc', 'alert'], start: ['Punto de partida', 'mut', 'flag'], none: ['Sin objetivo', 'mut', 'flag'] };

/* ---------- piezas ---------- */
const P = { chat: 'M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 9.500h8M8 13h5', send: 'M5 12h14M13 6l6 6-6 6', phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 7v6M9 10h6M11 18.500h2', home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', body: 'M12 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM5 10c4 1.500 10 1.500 14 0M9.500 11v11M14.500 11v11M9.500 16h5', flag: 'M5 22V3h12l-2 4.500L17 12H5', group: 'M8 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 0 1 0 6.500M17 14.500c3 .5 5 2.500 5 5.500', sim: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M4 12.500l5.500 5.500L20 7', up: 'M4 17l6-6 4 4 6-8M15 7h5v5', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', alert: 'M12 3l10 18H2zM12 10v5M12 18v.01', cup: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 15v4M8 21h8', run: 'M14 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM6 10l4-3 4 1-3 6 4 3v5M11 14l-2 4H5M14 8l2 3h4', wave: 'M2 9c3-3 5-3 7 0s4 3 6 0 4-3 7 0M2 16c3-3 5-3 7 0s4 3 6 0 4-3 7 0', gym: 'M2 12h20M6 7v10M18 7v10M3 9.500v5M21 9.500v5', bike: 'M6 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM18 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM6 16l4-8h5l3 8M9 11h7M14 5h3', ball: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8l4 3-1.500 4.500h-5L8 11zM12 3v5M16 11l5-1M14.500 15.500L17 20M9.500 15.500L7 20M8 11l-5-1', racket: 'M14 15a6.500 6.500 0 1 0-5-5c.5 3 2 4.500 5 5zM9.500 14.500L3 21M11 6l7 7M9 9l6 6M14 4l5 5', belt: 'M2 8h20v4H2zM10 12l-4 9M14 12l4 9M10 8h4v5h-4z', mount: 'M2 20L9 7l4 7 3-4 6 10z', star: 'M12 3l2.800 5.800 6.200.900-4.500 4.400 1.100 6.300-5.600-3-5.600 3 1.100-6.300L3 9.700l6.200-.900z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6', file: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', ruler: 'M3 16L16 3l5 5L8 21zM8 11l2.500 2.500M12 7l2.500 2.500', bell: 'M18 9a6 6 0 0 0-12 0c0 6-2.500 7.500-2.500 7.500h17S18 15 18 9M10 20a2.300 2.300 0 0 0 4 0', cam: 'M4 7.500h3.500L9 5h6l1.500 2.500H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', plane: 'M10.500 13.500L3 11l1.500-1.500 7.500.500 4.500-4.500c1-1 3-1.500 3.500-1s0 2.500-1 3.500L14.500 12.500l.500 7.500L13.500 21.500z', shield: 'M12 3l7.500 3v5.500c0 4.500-3 7.800-7.500 9.500-4.500-1.700-7.500-5-7.500-9.500V6zM8.500 12l2.500 2.500 4.500-5', next: 'M9 5l7 7-7 7', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6' };
/* Cada módulo tiene su color: guía el menú, los encabezados y las gráficas de esa pantalla */
const MOD = { inicio: '#2ef2c8', cuerpo: '#ff7ab2', retos: '#ff9a4d', grupo: '#5cc4ff', simular: '#a996ff', reglas: '#2ef2c8', conoce: '#2ef2c8' };
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const orb = (n, c = '') => `<span class="orb ${c}">${ic(n)}</span>`;
/* Nivel de exigencia, de una a cinco barras */
const lvBar = b => { const l = Object.keys(Catalog.LEVELS).map(Number).sort((x, y) => x - y), n = l.indexOf(+b) + 1; return `<span class="sig" aria-hidden="true">${l.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`; };
const av = (p, x = '', tag = 'span') => { const u = Store.fileUrl(p.photo); return `<${tag} class="av" style="--c:${p.color}" ${x}>${u ? `<img src="${h(u)}" alt="">` : h(p.name.slice(0, 2))}</${tag}>`; };
const st = ([t, c, i]) => `<span class="st ${c}">${ic(i)}${t}</span>`;
const btn = (t, act, c = '', i = '') => `<button class="btn ${c}" data-act="${h(act)}">${i ? ic(i) : ''}${t}</button>`;
const val = (m, k) => m?.[k] == null ? '—' : `${fmt(m[k], METRICS[k].dec)} <small>${METRICS[k].unit}</small>`;
const delta = (a, b, k) => a == null || b == null ? '' : (d => (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(Math.abs(d), 2) + ' ' + (k === 'bf' ? 'pp' : METRICS[k].unit))(Rules.r2(b - a));
const empty = (t, b = '') => `<p class="mut">${t}</p>${b ? `<div class="row" style="margin-top:14px">${b}</div>` : ''}`;
const tabs = (cur, act, items) => `<div class="chips" role="group">${items.map(([k, t]) => `<button aria-pressed="${k === cur}" data-act="${act}:${k}">${t}</button>`).join('')}</div>`;
const pTabs = cur => tabs(cur, 'who', people().map(p => [p.id, av(p) + h(p.name)]));
const fullDate = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' }); };

/* Cuenta regresiva a medianoche de Guayaquil (UTC−5) */
function left(date) {
  const now = new Date(Date.now() - 5 * 36e5), [y, m, d] = date.split('-').map(Number), end = Date.UTC(y, m - 1, d);
  if (now >= end) return null;
  let mo = (y - now.getUTCFullYear()) * 12 + m - 1 - now.getUTCMonth();
  const at = n => { const t = new Date(now), dd = t.getUTCDate(); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() + n); t.setUTCDate(Math.min(dd, new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate())); return +t; };
  while (mo > 0 && at(mo) > end) mo--;
  let r = end - at(mo); const f = u => { const q = Math.floor(r / u); r -= q * u; return q; };
  return [[mo, 'mes', 'meses'], [f(864e5), 'día', 'días'], [f(36e5), 'hora', 'horas'], [f(6e4), 'min', 'min'], [f(1e3), 'seg', 'seg']];
}
const many = (n, a, b) => `${n} ${n === 1 ? a : b}`;
/* Una sola línea: meses, días y horas */
const leftText = date => { const l = left(date); if (!l) return 'Llegó el día'; const u = l.slice(0, 3).filter((x, i) => x[0] || i === 2).map(x => many(x[0], x[1], x[2])); return u.length > 1 ? `${u.slice(0, -1).join(', ')} y ${u[u.length - 1]}` : u[0]; };
const countLine = (icon, label, date) => `<p class="cd1">${ic(icon)}<span>${label}</span><b class="num" role="timer" data-left="${date}">${leftText(date)}</b></p>`;
/* Una marca por punto: llenas las verificadas, rayadas las que faltan confirmar */
const ticks = (max, ok, wait = 0, c = '') => `<div class="ticks" style="${c ? `--c:${c};` : ''}--n:${max}" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < Math.round(ok) ? 'on' : i < Math.round(ok + wait) ? 'w' : ''}" style="--i:${i}"></i>`).join('')}</div>`;
function roadmap(c) {
  const m = [[c.sportStart, 'Arranque'], [c.initFrom, 'Primera medición oficial'], [c.finalDate, 'Fecha de corte'], [c.tripFrom, 'Viaje']], a = Date.parse(m[0][0]), z = Date.parse(m[3][0]), at = d => Math.max(0, Math.min(100, (Date.parse(d) - a) / (z - a) * 100)), T = today();
  return `<div class="road" style="--p:${at(T)}%"><div class="line"><i></i></div><span class="now" style="left:${at(T)}%"></span>${m.map(([d, t], i) => `<div class="stop ${d <= T ? 'past' : ''} ${i > 1 ? 'end' : i < 2 ? 'first' : ''}" style="left:${at(d)}%"><b>${t}</b><small>${day(d)}</small></div>`).join('')}</div>`;
}
/* ---------- fotos de progreso ---------- */
const ANG = { frente: 'De frente', lado: 'De lado', espalda: 'De espalda' }, EVERY = { 2: 'Cada 2 semanas', 3: 'Cada 3 semanas', 4: 'Cada mes' };
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const shots = pid => raw.progress.filter(x => x.pid === pid && x.date && Store.fileUrl(x.file)).sort(byDate);
const every = p => EVERY[p.every] ? +p.every : 3;
const nextShot = pid => { const l = shots(pid), p = person(pid); return l.length ? addDays(l[l.length - 1].date, every(p) * 7) : null; };
const weekOf = (d, first) => { const n = Math.round((Date.parse(d) - Date.parse(first)) / 6048e5); return n ? `Semana ${n}` : 'Inicio'; };
const daysTo = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);

/* ---------- pendientes ---------- */
function todo(pid) {
  const b = bodyOf(pid), c = cfg(), t = [], p = person(pid), T = today();
  if (!b.ini) t.push(['ruler', T > c.initTo ? 'badc' : 'warn', `Tu primera medición oficial es del ${day(c.initFrom)} al ${day(c.initTo)}`, T > c.initTo ? 'La fecha ya pasó. Sin ella no hay puntaje corporal.' : 'Desde ahí se comparan tus medidas.', 'dlg:guide', 'Cómo medir']);
  else if (!Rules.isComplete(b.ini) || !Rules.readingsOk(b.ini, params())) t.push(['ruler', 'warn', 'Tu inicial está incompleta', 'Lleva tres lecturas de bioimpedancia, cintura y pliegue.', 'dlg:measure:' + b.ini.id, 'Completar']);
  Rules.PROPOSALS.filter(r => !raw.votes.some(v => v.rule === r.id && v.pid === pid)).slice(0, 1).forEach(() => { const n = Rules.PROPOSALS.filter(r => !raw.votes.some(v => v.rule === r.id && v.pid === pid)).length; t.push(['shield', 'warn', n === 1 ? 'Te falta un acuerdo por votar' : 'Vota los dos acuerdos del reto', 'Indicadores corporales y deportivos. Valen cuando los cuatro están de acuerdo.', 'go:reglas', 'Leer y votar']); });
  const vote = acts().filter(a => a.st.k === 'propuesta' && !a.st.votes[ROSTER.findIndex(x => x.id === pid)]);
  if (vote.length) t.push(['flag', 'warn', vote.length === 1 ? `Revisa el reto ${h(vote[0].name)}` : `${vote.length} retos esperan tu aprobación`, [...new Set(vote.map(a => `${h(a.name)} de ${h(person(a.pid).name)}`))].join(', '), 'reg', 'Revisar']);
  acts().filter(a => a.st.k === 'verificar' && a.pid !== pid).forEach(a => t.push(['cam', 'warn', `Revisa la foto de ${h(person(a.pid).name)}`, h(a.name), 'go:retos', 'Revisar']));
  acts(pid).filter(a => a.st.k === 'datos').forEach(a => t.push(['flag', 'warn', `Completa los datos de ${h(a.name)}`, 'Con la fecha y la evidencia el grupo puede confirmar tus puntos.', 'dlg:activity:' + a.id, 'Completar']));
  acts(pid).filter(a => a.date && !a.result && a.date <= T && stage(a) === 'wait').forEach(a => t.push(['cam', 'warn', `Sube la foto de ${h(a.name)}`, `Del ${day(a.date)}. Sin prueba no se confirman tus puntos.`, 'dlg:result:' + a.id, 'Subir foto']));
  const nx = nextShot(pid), last = shots(pid).pop(); if (!nx) t.push(['cam', 'warn', 'Sube tu primera foto de progreso', 'Es tu punto de partida para ver el cambio.', 'dlg:progress', 'Subir foto']); else if (nx <= T) t.push(['cam', 'warn', 'Toca tu foto de progreso', `La última es del ${day(last.date)}. Elegiste subirla ${EVERY[every(p)].toLowerCase()}.`, 'dlg:progress', 'Subir foto']);
  if (b.ini && b.ms.length && addDays(b.ms[b.ms.length - 1].date, 30) <= T) t.push(['ruler', 'mut', '¿Ya tienes otra valoración?', `La última es del ${day(b.ms[b.ms.length - 1].date)}.`, 'dlg:measure', 'Registrar']);
  if (!p.photo) t.push(['user', 'mut', 'Pon tu foto de perfil', 'Así te reconocen en el ranking y en los retos.', 'go:perfil', 'Subir foto']);
  if (!Object.values(p.goals || {}).some(v => v != null)) t.push(['up', 'mut', 'Define tus objetivos', 'Con ellos la app te dice si vas en ritmo o atrasado.', 'go:meta', 'Elegir']);
  Object.keys(METRICS).forEach(k => { const x = paceOf(pid, k); if (x.state === 'behind' || x.state === 'away') t.push([PACE[x.state][2], PACE[x.state][1], `${METRICS[k].name}: ${PACE[x.state][0].toLowerCase()}`, `Llevas ${fmt(Math.max(0, x.done) * 100, 0)} % del cambio; a ritmo parejo sería ${fmt(x.expected * 100, 0)} %.`, 'go:cuerpo', 'Ver']); });
  return t;
}
const todoItem = x => `<li>${orb(x[0], x[1])}<div class="g"><b>${x[2]}</b><small>${x[3]}</small></div><button class="btn sm soft" data-act="${h(x[4])}">${x[5]}</button></li>`;
const todoList = t => `<ul class="alerts">${t.map(todoItem).join('')}</ul>`;
const logList = l => `<ul class="list">${l.map(x => { const w = person(x.by); return `<li>${w ? av(w) : ''}<span class="g">${h(x.text)}</span><small>${new Date(x.at).toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></li>`; }).join('')}</ul>`;

/* ---------- puntos ---------- */
const pts = n => `${fmt(n, 2)} ${n === 1 ? 'punto' : 'puntos'}`;
const cell = (t, ok, wait, max, none, c = '') => `<div class="${c}"><span class="k">${t}</span>${ok == null ? `<b class="mut">—</b><small>${none}</small>` : `<b>${fmt(ok + (wait || 0), 2)}<i>/${max}</i></b><small>${wait ? `<span class="warn">${ok ? fmt(wait, 2) + ' ' : ''}por confirmar</span>` : '&nbsp;'}</small>`}</div>`;
function board(all) {
  return all.map(x => { const c = x.b.sc?.total; return `<div class="pt ${all.some(y => y.pos) ? '' : 'np'}"><span class="pos num">${x.pos || '–'}</span>${av(x.p, `data-act="prof:${x.p.id}" aria-label="Ver el perfil de ${h(x.p.name)}"`, 'button')}<div class="who"><h3><button data-act="prof:${x.p.id}">${h(x.p.name)}</button>${x.tie ? ' <span class="tag">Empate</span>' : ''}</h3>${x.p.withdrawn ? '<small>Retirado del reto</small>' : ''}<button class="link" data-act="prof:${x.p.id}" aria-hidden="true" tabindex="-1">Ver perfil</button></div>
    <div class="cells num">${cell('Medidas', c, 0, 75, x.b.ini ? 'Falta otra medición' : 'Desde enero')}${cell('Deportes', x.t.ok, x.t.wait, 25)}${cell('Total', Rules.r2((c || 0) + x.t.ok), x.t.wait, 100, '', 'tot')}</div>
    <div class="stack" style="--c:${x.p.color}"><i style="width:${c || 0}%"></i><i style="width:${x.t.ok}%"></i><i class="w" style="width:${x.t.wait}%"></i></div></div>`; }).join('');
}
const slots = n => `<span class="slots" role="img" aria-label="${Math.min(n, 2)} de 2 veces usadas">${[0, 1].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const nextText = (c, n) => n === 0 ? `Da ${c.base} puntos, hasta dos veces` : n === 1 ? `Ya la hiciste una vez. Te da ${c.base} puntos una vez más` : c.type === 'competicion' ? 'Ya la hiciste dos veces. Ahora solo suma si quedas entre los tres primeros' : 'Ya la hiciste dos veces. Ya no suma más';
/* Nombre corto y detalle de una categoría, para quien no conoce el reglamento */
const plain = c => { const m = c.modality.match(/^([^(]+)\((.+)\)$/); const t = (m ? m[1] : c.modality).trim(); return { t: c.discipline === 'Running urbano' && /^\d/.test(t) ? 'Carrera de ' + t : t, d: m ? m[2][0].toUpperCase() + m[2].slice(1) : '' }; };
const DISC = { 'Running urbano': ['Carreras en ciudad', 'run'], 'Trail running': ['Carreras de montaña', 'mount'], HYROX: ['HYROX', 'gym'], 'Triatlón': ['Triatlón', 'star'], 'Duatlón': ['Duatlón', 'star'], 'Acuatlón': ['Acuatlón', 'star'], 'Natación en piscina': ['Natación en piscina', 'wave'], 'Natación en aguas abiertas': ['Natación en mar o lago', 'wave'], 'Ciclismo de ruta': ['Ciclismo de ruta', 'bike'], CrossFit: ['CrossFit', 'gym'], 'Jiu-jitsu y artes marciales': ['Artes marciales', 'belt'], 'Deportes colectivos': ['Deportes de equipo', 'ball'], 'Deportes de raqueta': ['Deportes de raqueta', 'racket'], 'Montañismo y trekking': ['Montaña y trekking', 'mount'], 'Apnea en aguas abiertas': ['Apnea', 'wave'] };
function myslots(t) {
  const k = Object.keys(t.used); if (!k.length) return empty('Aún no tienes retos. Cada categoría da puntos hasta dos veces.');
  return `<ul class="list">${k.map(q => { const c = Catalog.byKey(q); return `<li><div class="g"><b style="font-weight:600">${plain(c).t}</b><br><small>${nextText(c, t.used[q])}</small></div>${slots(t.used[q])}</li>`; }).join('')}</ul>`;
}
const HOW = () => [['Por participar', 'De 2 a 15 puntos. Mientras más exigente la actividad, más puntos.'], ['Por quedar entre los primeros', 'Primer lugar +3. Segundo o tercero +1. Deben competir cinco o más.'], ['Hasta dos veces', 'Cada categoría da puntos dos veces. Desde la tercera, solo si quedas entre los tres primeros.'], ['Máximo 25', 'Lo que pase de 25 no suma, pero sirve para desempatar.'], ['Montaña y apnea', `No hay premio por puesto.${params().abandonPoints ? ` Si la salida empezó y regresan por seguridad, vale ${params().abandonPoints} punto.` : ''}`], ['Para que cuente', 'Los cuatro la aprueban antes, subes una foto y otra persona la confirma.']];

/* Insignias de participación. No dan puntos ni premian cambios corporales. */
function badges(pid) {
  const p = person(pid), ok = acts(pid).filter(a => a.st.eligible), rows = sportOf(pid).rows, b = bodyOf(pid);
  return [['user', 'Perfil listo', 'Foto y objetivos', p.photo && Object.values(p.goals || {}).some(v => v != null)], ['ruler', 'Primera medición', 'Tienes una medición', b.ms.length], ['check', 'Inicial oficial', 'Completa y verificada', b.ini?.verified && Rules.isComplete(b.ini) && Rules.readingsOk(b.ini, params())], ['group', 'Acuerdos votados', 'Votaste los dos', Rules.PROPOSALS.every(r => raw.votes.some(v => v.rule === r.id && v.pid === pid))], ['flag', 'Primer reto', 'Uno verificado', ok.length], ['star', 'Tres disciplinas', 'Distintas y verificadas', new Set(ok.map(a => a.c.discipline)).size >= 3], ['mount', 'Expedición', 'Montaña o apnea', ok.some(a => a.type === 'expedicion' && a.result.outcome === 'completed')], ['cup', 'Podio', 'Primero, segundo o tercero', rows.some(r => r.bonus)]].map(([i, t, d, on]) => ({ i, t, d, on: !!on }));
}
const badgeGrid = l => `<ul class="bdg">${l.map(x => `<li class="${x.on ? 'on' : ''}"><span>${ic(x.i)}</span><b>${x.t}</b><small>${x.on ? 'Conseguida' : x.d}</small></li>`).join('')}</ul>`;
const TROPHY = `<svg class="trophy" viewBox="0 0 160 160" aria-hidden="true"><g fill="none" stroke="url(#gEdge)" stroke-width="1.6" stroke-linejoin="round"><path d="M43 30H20l8 32 27 12M117 30h23l-8 32-27 12"/><path fill="url(#gGlass)" d="M42 18h76l-9 58-29 24-29-24z"/><path fill="url(#gGlass)" d="M42 18l38 26 38-26M80 44v56M51 76l29-32 29 32M73 96l-3 26h20l-3-26"/><path fill="url(#gGlass)" d="M50 122h60l8 22H42zM50 122l30 10 30-10M80 132v12"/></g></svg>`;
/* Los 100 puntos del reto en sus dos partes, siempre con nombre y máximo */
const scoreBar = (body, sport, wait = 0) => `<div class="score">${[['Medidas', 75, body || 0, 0], ['Deportes', 25, sport, wait]].map(([t, m, a, w]) => `<div style="flex:${m}"><p><b>${t}</b><span>${fmt(a + w, 2)} de ${m}</span></p>${ticks(m, a, w)}</div>`).join('')}</div>`;
/* Sección cerrada que se despliega al tocarla. Recuerda si quedó abierta. */
const fold = (k, icon, t, sub, body) => `<details class="card fold" data-k="${k}" ${S.open?.has(k) ? 'open' : ''}><summary>${orb(icon)}<span class="g"><b>${t}</b><small>${sub}</small></span><i class="chev">${ic('next')}</i></summary><div class="in2">${body}</div></details>`;
/* El premio y qué paga cada uno */
const prize = c => `<section class="card prize1"><div class="row">${orb('plane')}<div class="g"><h2>El premio: vuelo a Río</h2><p class="s">Quien gana no paga su vuelo. Los otros tres lo cubren: cerca de $${Math.round(c.flight / 3)} cada uno, además del suyo. Valor por confirmar.</p></div></div>${countLine('clock', `Viaje, ${day(c.tripFrom)}`, c.tripFrom)}</section>`;
const reasons = T => T.list.filter(a => T.rows[a.id]?.points && (a.stage === 'ok' || a.stage === 'wait')).map(a => `${pts(T.rows[a.id].points)} por ${h(a.name)}${a.date ? `, del ${day(a.date)}` : ''}${a.stage === 'wait' ? ' (por confirmar)' : ''}`);
const GAIN = P => ({ bfDrop: ['Bajar tu % de grasa', `${fmt(P.bfPerPp)} puntos por cada 1 % que bajes`], bfRange: ['Terminar con poca grasa', 'De 4 a 15 puntos, según tu % final'], ffm: ['Conservar tu músculo', '15 si no pierdes masa sin grasa'], waist: ['Reducir tu cintura', `${fmt(P.waistPerCm)} puntos por cada cm`], fold: ['Reducir tu pliegue abdominal', `${fmt(P.foldPerMm)} puntos por cada mm`] });
const TOOLS = { bfDrop: 'Máquina RENPHO', bfRange: 'Máquina RENPHO', ffm: 'Máquina RENPHO', waist: 'Cinta métrica, ISAK', fold: 'Plicómetro, ISAK' };
const bodyPoints = (sc, b) => fold('bp', 'ruler', `Puntos por medidas: ${fmt(sc?.total || 0, 2)} de 75`, 'Qué se mide y cuánto vale cada cosa', `<p class="s" style="margin:0 0 16px">${sc?.total == null ? `Se comparan dos mediciones: la primera y la última. ${b.ini ? 'Falta la siguiente para empezar a sumar.' : `La primera oficial es del ${day(cfg().initFrom)} al ${day(cfg().initTo)}.`}` : 'Se comparan tu primera medición oficial y la última. Cada fila vale hasta 15.'}</p><div class="five">${Object.entries(GAIN(params())).map(([k, [t, d]]) => `<div><b class="big num">${sc?.[k] == null ? '0' : fmt(sc[k], 2)} <small>de 15</small></b><div class="bar"><i style="width:${(sc?.[k] || 0) / 15 * 100}%"></i></div><h3>${t}</h3><small>${d}.<br>Se mide con: ${TOOLS[k].toLowerCase().replace('renpho', 'RENPHO').replace('isak', 'ISAK')}.</small></div>`).join('')}</div>`);


/* ---------- comparativa de medidas entre los cuatro ---------- */
function compare() {
  const k = S.cmp, M = METRICS[k], vals = people().map(p => { const b = bodyOf(p.id); return { p, b, v: b.latest?.[k], a: b.base !== b.latest ? b.base?.[k] : null }; }), has = vals.filter(v => v.v != null), all = has.flatMap(v => [v.v, v.a].filter(x => x != null));
  let lo = Math.min(...all), hi = Math.max(...all); const pad = Math.max((hi - lo) * .15, .5); lo -= pad; hi += pad; const at = v => (v - lo) / (hi - lo) * 100;
  return `<section class="card"><div class="head"><div><h2>Comparar a los cuatro: ${M.name.toLowerCase()}</h2><p class="s">Cada foto está sobre su última medida.${vals.some(v => v.a != null) ? ' El punto pequeño es de dónde partió.' : ''}</p></div></div>${tabs(k, 'cmp', Object.entries(METRICS).map(([q, v]) => [q, v.short]))}
    ${has.length ? `<div class="vs"><div class="race">${vals.map(v => `<div style="--c:${v.p.color}"><b class="n"><button data-act="prof:${v.p.id}">${h(v.p.name)}</button></b><div class="lane">${v.v == null ? '' : `${v.a != null ? `<u style="left:${at(v.a)}%"></u><s style="left:${Math.min(at(v.a), at(v.v))}%;width:${Math.abs(at(v.a) - at(v.v))}%"></s>` : ''}<span style="left:${at(v.v)}%">${av(v.p, `data-act="prof:${v.p.id}" aria-label="Ver el perfil de ${h(v.p.name)}"`, 'button')}</span>`}</div><p class="num">${v.v == null ? '<small>Sin medir</small>' : `<b>${fmt(v.v, 2)}</b> <small>${M.unit}</small>`}${v.a != null ? `<br><small>${delta(v.a, v.v, k)}</small>` : ''}</p></div>`).join('')}<div class="ax"><span></span><p class="num"><small>${fmt(lo)} ${M.unit}</small><small>${fmt(hi)} ${M.unit}</small></p><span></span></div></div>
    <div><h3>Cómo ha cambiado</h3><div class="leg" style="margin:8px 0">${vals.map(v => `<span><i style="--c:${v.p.color}"></i>${h(v.p.name)}</span>`).join('')}</div><div class="chart" data-chart="group"></div></div></div>${srcLine(raw.measurements, k)}` : `<div style="margin-top:16px">${empty(`Nadie tiene ${M.name.toLowerCase()} registrada todavía. Se toma en la primera medición oficial.`)}</div>`}</section>`;
}
/* Forma de la figura: última medición por zonas y, si ya se midió, la cintura */
const zoned = pid => measures(pid).filter(m => m.seg?.muscle?.pct);
function shapeOf(pid) {
  const ms = measures(pid), z = zoned(pid).pop() || ms.filter(m => m.ffm != null && m.bf != null).pop(), w = ms.filter(m => m.waist != null).pop();
  return z ? Figure.shape({ ...z, waist: w?.waist }, person(pid).height) : null;
}
const FIGNOTE = `Es un dibujo de referencia y no da puntos. La forma sale del músculo y la grasa de cada zona, y las diferencias están ampliadas ${Figure.GAIN} veces para que se noten.`;
/* Antes y ahora: dos mediciones por zonas de la misma persona */
function morphPair(pid) {
  const l = zoned(pid); if (l.length < 2) return null; const f = id => l.find(x => x.id === id); let a = f(S.ma) || l[0], b = f(S.mb) || l[l.length - 1]; if (a === b) { a = l[0]; b = l[l.length - 1]; } if (a.date > b.date) [a, b] = [b, a];
  const H = person(pid).height, both = !!(a.waist && b.waist); return { l, a, b, A: Figure.shape(a, H, both), B: Figure.shape(b, H, both), both };
}
const morphFig = (q, t) => { const k = S.mreal ? 1 : 3, z = q.b.seg.muscle.pct, y = q.a.seg.muscle.pct, pct = {}; for (const i of Figure.ZONES) pct[i] = y[i] + (z[i] - y[i]) * t; return Figure.figure(pct, 'muscle', {}, { shape: Figure.mix(q.A, q.B, t * k), ghost: t > .02 ? q.A : null, plain: 1, label: 'Figura corporal de antes a ahora' }); };
function morph(pid) {
  const p = person(pid), mine = pid === S.me, q = morphPair(pid);
  if (!q) return `<section class="card"><h2>${mine ? 'Cómo cambia tu cuerpo' : `Cómo cambia el cuerpo de ${h(p.name)}`}</h2><p class="s" style="margin-top:8px">${zoned(pid).length ? 'Ya está la primera medición. Con la siguiente' : 'Con dos mediciones que traigan músculo y grasa por zona,'} aquí se verá la figura pasar de antes a ahora, con los kilos que cambió cada zona.</p></section>`;
  const sel = (k, c, t) => `<label class="f"><span>${t}</span><select data-pick="${k}">${q.l.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${day(x.date)} ${x.date.slice(0, 4)}</option>`).join('')}</select></label>`;
  const d = (z, k) => { const a = q.a.seg[z]?.kg?.[k], b = q.b.seg[z]?.kg?.[k]; return a == null || b == null ? '—' : delta(a, b, 'weight'); }, src = srcOf(q.a, 'bf') !== srcOf(q.b, 'bf');
  return `<section class="card"><div class="head"><div><h2>${mine ? 'Cómo cambia tu cuerpo' : `Cómo cambia el cuerpo de ${h(p.name)}`}</h2><p class="s">Mueve la barra para pasar de antes a ahora. La línea blanca es el contorno de antes.</p></div></div>
    <div class="morph"><div><div id="mfig">${morphFig(q, 1)}</div><input type="range" min="0" max="100" value="100" data-morph="${pid}" aria-label="Pasar de antes a ahora"><div class="ends"><span>Antes<br><b>${day(q.a.date)}</b></span><span style="text-align:right">Ahora<br><b>${day(q.b.date)}</b></span></div></div>
    <div class="ctl">${tabs(S.mreal ? '1' : '0', 'mreal', [['0', 'Cambio ampliado'], ['1', 'Cambio normal']])}<div class="form">${sel('ma', q.a, 'Antes')}${sel('mb', q.b, 'Ahora')}</div>
      <table class="dz"><thead><tr><th>Zona</th><th>Músculo</th><th>Grasa</th></tr></thead><tbody>${SEG.map(([k, t]) => `<tr><td>${t}</td><td>${d('muscle', k)}</td><td>${d('fat', k)}</td></tr>`).join('')}${q.both ? `<tr><td>Cintura</td><td colspan="2">${delta(q.a.waist, q.b.waist, 'waist')}</td></tr>` : ''}</tbody></table>
      <p class="s">Los kilos son los reales del informe. El dibujo es de referencia${S.mreal ? '.' : ': el cambio entre las dos fechas está ampliado 3 veces más para que se vea.'} Un cambio pequeño puede venir del agua, la comida o la propia máquina.${src ? ' <b>Son equipos distintos, así que parte del cambio puede venir del equipo.</b>' : ''}</p><div class="row">${btn('Ver el cambio', 'playMorph:' + pid, 'soft', 'next')}</div></div></div></section>`;
}
function bodies() {
  const l = people().map(p => ({ p, m: [...measures(p.id)].reverse().find(q => q.seg?.[S.bodyMode]?.pct) })); if (!l.some(x => x.m)) return ''; const tall = Math.max(...l.map(x => x.p.height || 170));
  return `<section class="card"><div class="head"><div><h2>${S.bodyMode === 'fat' ? 'Grasa' : 'Músculo'} por zona de los cuatro</h2><p class="s">Más intenso es más ${S.bodyMode === 'fat' ? 'grasa' : 'músculo'} frente al estándar del equipo. Cada figura tiene la forma y la estatura de su dueño. ${FIGNOTE}</p></div>${tabs(S.bodyMode, 'bodyMode', [['muscle', 'Músculo'], ['fat', 'Grasa']])}</div><div class="four">${l.map(({ p, m }) => { const q = m?.seg[S.bodyMode].pct || {}; return `<button data-act="see:${p.id}" aria-label="Ver las medidas de ${h(p.name)}">${Figure.figure(q, S.bodyMode, m, { shape: shapeOf(p.id) }).replace('class="fig"', `class="fig" style="width:${Math.round((p.height || 170) / tall * 100)}%"`)}<span class="row">${av(p)}<b>${h(p.name)}</b></span><small class="num">${m ? `Brazos ${fmt((q.bi + q.bd) / 2, 0)} %<br>Torso ${fmt(q.t, 0)} %<br>Piernas ${fmt((q.pi + q.pd) / 2, 0)} %` : 'Sin datos'}</small></button>`; }).join('')}</div></section>`;
}

/* ---------- perfil ---------- */
function docsOf(pid) {
  return [...measures(pid).flatMap(m => (m.files || []).map(f => ({ d: m.date, t: `Informe de medición, ${PHASE[m.phase].toLowerCase()}`, u: Store.fileUrl(f), i: 'doc' }))), ...acts(pid).flatMap(a => evid(a).map(f => ({ d: a.date, t: `Prueba de ${a.name}`, u: f.u, i: 'cam' })))].filter(x => x.u).sort((a, b) => b.d.localeCompare(a.d));
}
/* Muro: lo que ha hecho cada persona, de lo más nuevo a lo más viejo */
function wall(p, mine) {
  const T = tally(p.id), one = f => f.pdf ? '' : `<a href="${h(f.u)}" target="_blank" rel="noopener"><img src="${h(f.u)}" alt="Foto del reto" loading="lazy"></a>`;
  const l = [...T.list.filter(a => !a.cancelled).map(a => { const r = T.rows[a.id], pt = a.stage === 'plan' ? a.base : a.stage === 'no' ? 0 : r?.points || 0; return { d: a.date, i: DISC[a.c.discipline][1], t: h(a.name), x: `${DISC[a.c.discipline][0]}. ${a.stage === 'ok' ? `Sumó ${pts(pt)}` : a.stage === 'no' ? 'No suma puntos' : `Daría ${pts(pt)}`}.`, s: st([a.st.label, a.st.cls, a.st.cls === 'ok' ? 'check' : a.st.cls === 'warn' ? 'clock' : 'x']), ph: evid(a).map(one).join('') }; }),
    ...measures(p.id).map(m => ({ d: m.date, i: 'ruler', t: m.phase === 'preliminar' ? 'Medición preliminar' : m.phase === 'inicial' ? 'Primera medición oficial' : m.phase === 'final' ? 'Medición final' : 'Medición de control', x: Object.keys(METRICS).filter(k => m[k] != null).map(k => `${METRICS[k].short} ${fmt(m[k], 2)} ${METRICS[k].unit}`).join(' · ') })),
    ...(mine || p.shareProgress ? Object.values(shots(p.id).reduce((o, x) => { (o[x.date] ||= { d: x.date, i: 'cam', t: 'Fotos de progreso', x: '', ph: '' }).ph += `<img src="${h(Store.fileUrl(x.file))}" alt="${ANG[x.angle] || 'Foto de progreso'}, ${fullDate(x.date)}" loading="lazy">`; return o; }, {})).map(x => mine && !p.shareProgress ? { ...x, x: 'Solo tú las ves en tu perfil.' } : x) : [])].sort((a, b) => (b.d || '9').localeCompare(a.d || '9'));
  return `<section class="card"><h2 style="margin-bottom:14px">${mine ? 'Tu muro' : `Muro de ${h(p.name)}`}</h2>${l.length ? `<ul class="wall">${l.map(x => `<li>${orb(x.i)}<div class="g"><b>${x.t}</b><small>${x.d ? fullDate(x.d) : 'Fecha por completar'}</small>${x.x ? `<p class="s">${x.x}</p>` : ''}${x.s || ''}</div>${x.ph ? `<div class="ph">${x.ph}</div>` : ''}</li>`).join('')}</ul>` : empty('Aquí saldrán sus retos, mediciones y fotos.')}</section>`;
}
/* Resumen del cuerpo en el perfil */
function bodyCard(p, b, mine) {
  const m = b.latest, z = zoned(p.id).pop(), from = b.base && b.base !== m ? b.base : null, keys = ['bf', 'ffm', 'waist', 'weight'];
  return `<section class="card c7"><div class="head"><h2>${mine ? 'Tu cuerpo hoy' : 'Su cuerpo hoy'}</h2><button class="link" data-act="see:${p.id}">Ver todas las medidas</button></div>${m ? `<div class="bodyc">${Figure.figure(z?.seg.muscle.pct, 'muscle', m, { shape: shapeOf(p.id), plain: 1 })}<div><div class="stats">${keys.map(k => `<div><b>${val(m, k)}</b><small>${METRICS[k].short}${m[k] == null ? '<br>Sin medir' : from && from[k] != null ? '<br>' + delta(from[k], m[k], k) : ''}</small></div>`).join('')}</div><p class="s" style="margin-top:12px">${fullDate(m.date)}. ${FIGNOTE}</p></div></div>` : empty('Todavía no hay mediciones.')}</section>`;
}
/* Medición más cercana a una foto, solo si está a 15 días o menos */
const near = (pid, d) => measures(pid).filter(m => m.bf != null).map(m => [Math.abs(Date.parse(m.date) - Date.parse(d)) / 864e5, m]).filter(x => x[0] <= 15).sort((a, b) => a[0] - b[0])[0]?.[1];
const pair = l => { const f = id => l.find(x => x.id === id); let a = f(S.pa) || l[0], b = f(S.pb) || l[l.length - 1]; return a.date > b.date ? [b, a] : [a, b]; };
function progressView(p, mine) {
  const all = shots(p.id), counts = k => all.filter(x => x.angle === k).length, ang = S.ang && counts(S.ang) ? S.ang : Object.keys(ANG).find(k => counts(k) > 1) || Object.keys(ANG).find(counts) || 'frente', l = all.filter(x => x.angle === ang), nx = nextShot(p.id), dd = nx && daysTo(nx);
  if (!mine && !p.shareProgress) return `<section class="card"><h2>Fotos de progreso</h2><p class="s" style="margin-top:8px">${h(p.name)} no las comparte con el grupo.</p></section>`;
  const sel = (k, c, t) => `<label class="f"><span>${t}</span><select data-pick="${k}">${l.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${day(x.date)} ${x.date.slice(0, 4)}</option>`).join('')}</select></label>`;
  let stageH = `<div class="blank">${Object.keys(ANG).map(k => `<div>${Figure.figure({}, 'muscle', null, { back: k === 'espalda' })}<b>${ANG[k]}</b></div>`).join('')}</div>`, side = `<p>${mine ? 'Tómate tres fotos: de frente, de lado y de espalda. Desde la segunda vez podrás compararlas aquí y verlas como video.' : 'Todavía no hay fotos.'}</p>`;
  if (l.length) {
    const [a, b] = pair(l), one = a.id === b.id, m0 = near(p.id, a.date), m1 = near(p.id, b.date), rows = one || !m0 || !m1 || m0.id === m1.id ? [] : ['bf', 'ffm', 'waist'].filter(k => m0[k] != null && m1[k] != null);
    stageH = S.film && l.length > 1 ? `<div class="stage"><canvas id="film" width="720" height="960" aria-label="Video de progreso"></canvas></div>` : one ? `<div class="stage"><img src="${h(Store.fileUrl(b.file))}" alt="${ANG[ang]}, ${fullDate(b.date)}"><span class="lb r">${weekOf(b.date, l[0].date)}</span></div>`
      : `<div class="stage ba" style="--k:50%"><img src="${h(Store.fileUrl(b.file))}" alt="Después, ${fullDate(b.date)}"><img class="top2" src="${h(Store.fileUrl(a.file))}" alt="Antes, ${fullDate(a.date)}"><i class="knob">${ic('sim')}</i><span class="lb l">${weekOf(a.date, l[0].date)}<small>${day(a.date)}</small></span><span class="lb r">${weekOf(b.date, l[0].date)}<small>${day(b.date)}</small></span><input type="range" min="0" max="100" value="50" data-ba aria-label="Mover para comparar antes y después"></div>`;
    side = `${tabs(ang, 'ang', Object.keys(ANG).filter(counts).map(k => [k, `${ANG[k]}, ${counts(k)}`]))}${l.length > 1 ? `<div class="form">${sel('pa', a, 'Antes')}${sel('pb', b, 'Después')}</div>${rows.length ? `<div class="stats">${rows.map(k => `<div><small>${METRICS[k].short}</small><b>${delta(m0[k], m1[k], k)}</b></div>`).join('')}</div>` : ''}<div class="row">${S.film ? btn('Volver a comparar', 'film:0', 'soft') : btn('Ver como video', 'film:1', '', 'next')}${mine ? btn('Descargar video', 'saveFilm', 'soft') + btn('Descargar antes y después', 'saveCard', 'soft') : ''}</div>` : `<p>${mine ? 'Esta es tu primera foto. Cuando subas la siguiente podrás deslizar para comparar y verlas como video.' : 'Hay una sola foto por ahora.'}</p>`}
      <ul class="strip">${l.map(x => `<li><button data-act="shot:${x.id}" aria-label="Comparar con la foto del ${fullDate(x.date)}"><img src="${h(Store.fileUrl(x.file))}" alt="" loading="lazy"></button><small>${day(x.date)}</small>${mine ? `<button class="link" data-act="delShot:${x.id}">Quitar</button>` : ''}</li>`).join('')}</ul>`;
  }
  return `<section class="card prog2"><div class="head"><div><h2>${mine ? 'Tu progreso en fotos' : `Progreso de ${h(p.name)}`}</h2><p class="s">Desliza sobre la foto para ver el antes y el después. No da puntos.</p></div>${mine ? btn('Subir fotos', 'dlg:progress', '', 'cam') : ''}</div>
    <div class="pv">${stageH}<div class="ctl">${side}${mine ? `<div class="rem"><div class="row">${orb('bell', nx && dd <= 0 ? 'warn' : '')}<div class="g"><b>${!nx ? 'Tu próxima foto es la primera' : dd <= 0 ? 'Ya te toca subir foto' : `Próxima foto: ${fullDate(nx)}`}</b><small>${nx && dd > 0 ? `${dd === 1 ? 'Falta 1 día' : `Faltan ${dd} días`}. ` : ''}El aviso sale en tus pendientes al abrir la app.</small></div></div>${tabs(String(every(p)), 'every', Object.entries(EVERY))}<button class="link" data-act="ics">Agregar el recordatorio a mi calendario</button></div>
    <label class="chk"><input type="checkbox" data-share ${p.shareProgress ? 'checked' : ''}><span>Mostrar mis fotos de progreso al grupo<br><small>${p.shareProgress ? 'Los otros tres las ven en tu perfil.' : 'Ahora solo salen en tu perfil. La app no usa contraseñas: alguien con acceso podría entrar con tu nombre y verlas.'}</small></span></label>` : ''}</div></div></section>`;
}
let film = { stop: null };
const reelOf = async (pid, ang) => { const l = shots(pid).filter(x => x.angle === ang), out = []; for (const x of l) { const img = await Progress.load(Store.fileUrl(x.file)), m = near(pid, x.date); if (img) out.push({ id: x.id, img, date: fullDate(x.date), week: weekOf(x.date, l[0].date), note: m ? `${fmt(m.bf)} % de grasa` : '' }); } return out; };
const curAng = () => { const l = shots(S.prof || S.me), n = k => l.filter(x => x.angle === k).length; return S.ang && n(S.ang) ? S.ang : Object.keys(ANG).find(k => n(k) > 1) || Object.keys(ANG).find(n) || 'frente'; };
async function filmStart() { film.stop?.(); film.stop = null; const c = $('#film'); if (!c) return; const id = S.prof || S.me, r = await reelOf(id, curAng()); if (r.length > 1 && c.isConnected) film.stop = Progress.play(c, r, person(id).name); }

/* ---------- pantallas ---------- */
/* ---------- instalar en el teléfono ---------- */
const LIVE = window.ASCEND || {}, standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const installNote = () => LIVE.live ? (store?.mode === 'cloud' ? '' : `La app se instala desde <a href="${h(LIVE.app)}" target="_blank" rel="noopener">su enlace en GitHub</a>.`) : 'Podrás seguir estos pasos cuando la app esté en su enlace de GitHub.';
const installCard = () => `<section class="card instc">${orb('phone')}<span class="g"><b>Cómo agregarla como app en tu iPhone</b><small>${standalone() ? 'Ya la tienes instalada aquí. Úsalo para ayudar a los demás.' : 'Tutorial de cinco pasos para tener su botón en la pantalla de inicio. También sirve en Android.'}${installNote() ? ' ' + installNote() : ''}</small></span>${btn('Ver cómo', 'dlg:install')}</section>`;


/* ---------- conoce el reto: introducción, medidas y deportes ---------- */
const PARTS = [['reto', 'El reto'], ['cuerpo', 'Cuerpo: 75 puntos'], ['deporte', 'Deportes: 25 puntos']];
/* Los cinco indicadores, siempre calculados con las reglas vigentes. eg: ejemplo del máximo. pt: puntos para un valor. */
const INDI = () => { const Q = params(), pct = 15 / Q.bfPerPp, cm = 15 / Q.waistPerCm, mm = 15 / Q.foldPerMm, B = (k, a, x) => Rules.body({ [k]: a }, { [k]: a - x }, Q); return [
  { id: 'bfDrop', t: 'Reducir grasa corporal', what: 'Cuánto baja tu porcentaje de grasa entre la primera medición y la última.', max: `Bajar ${fmt(pct)} puntos porcentuales`, eg: `Ejemplo: empezar en 22 % y terminar en ${fmt(22 - pct)} %.`, rule: `Cada punto porcentual que bajas vale ${fmt(Q.bfPerPp)} puntos. Un punto porcentual es pasar, por ejemplo, de 22 % a 21 %.`, tool: 'Máquina RENPHO', xs: [0, 1, 2, 4, pct], u: '%', lb: 'Si tu grasa baja', un: 'puntos porcentuales', hi: 8, st: .5, pt: x => B('bf', 40, x).bfDrop },
  { id: 'bfRange', t: 'Rango final de grasa', what: 'En qué porcentaje de grasa terminas, sin importar dónde empezaste.', max: 'Terminar en 12 % o menos', eg: 'Aquí nadie queda en cero: con cualquier porcentaje final sumas al menos 4 puntos.', rule: 'Se mira solo la última medición y se busca en qué rango cae.', tool: 'Máquina RENPHO', tiers: [['Más de 18 %', 20], ['Más de 15 y hasta 18 %', 17], ['Más de 12 y hasta 15 %', 14], ['12 % o menos', 11]], lb: 'Si terminas con', un: '% de grasa', lo: 8, hi: 30, st: .5, at: 19, pt: x => Rules.bfRange(x, Q) },
  { id: 'ffm', t: 'Conservar masa sin grasa', what: 'Que no la pierdas al bajar de peso. Es todo tu peso menos la grasa: músculo, huesos y agua.', max: `No perder, o perder hasta ${fmt(Q.ffmTolerance)} kg`, eg: 'Ejemplo: empezar en 60 kg y terminar en 59,5 kg o más. Ganar no da puntos extra.', rule: `Empiezas con 15 puntos. Se perdonan los primeros ${fmt(Q.ffmTolerance)} kg y, desde ahí, cada kilo perdido resta ${fmt(Q.ffmPerKg)}.`, tool: 'Máquina RENPHO', xs: [.5, 1, 1.5, 2, 3], u: 'kg', neg: 1, lb: 'Si pierdes', un: 'kg de masa sin grasa', hi: 5, st: .25, at: 1, pt: x => B('ffm', 60, x).ffm },
  { id: 'waist', t: 'Reducir cintura', what: 'Cuántos centímetros baja el contorno de tu cintura.', max: `Reducir ${fmt(cm)} cm`, eg: `Ejemplo: empezar en 85 cm y terminar en ${fmt(85 - cm)} cm.`, rule: `Cada centímetro que bajas vale ${fmt(Q.waistPerCm)} puntos.`, tool: 'Cinta métrica, técnica ISAK', xs: [0, 1, 2, 3, cm], u: 'cm', lb: 'Si tu cintura baja', un: 'cm', hi: 8, st: .5, pt: x => B('waist', 90, x).waist },
  { id: 'fold', t: 'Reducir pliegue abdominal', what: 'Cuántos milímetros baja el pliegue de piel y grasa del abdomen.', max: `Reducir ${fmt(mm)} mm`, eg: `Ejemplo: empezar en 25 mm y terminar en ${fmt(25 - mm)} mm.`, rule: `Cada milímetro que bajas vale ${fmt(Q.foldPerMm)} puntos.`, tool: 'Plicómetro, técnica ISAK', xs: [0, 2, 4, 6, mm], u: 'mm', lb: 'Si tu pliegue baja', un: 'mm', hi: 15, st: .5, pt: x => B('fold', 40, x).fold },
].map(i => ({ at: i.id === 'fold' ? 4 : 2, lo: 0, ...i })); };
const bars15 = l => `<div class="b15" style="--n:${l.length}">${l.map(([t, v]) => `<div><b class="num">${fmt(v, 2)}</b><i style="--h:${v / 15}" class="${v === 15 ? 'mx15' : ''}"></i><small>${t}</small></div>`).join('')}</div>`;
const tryOut = i => { const v = S.tryv?.[i.id] ?? i.at; return `<b>${i.lb} ${fmt(v, 2)} ${i.un}</b>, sumas <strong>${fmt(i.pt(v), 2)} de 15</strong>`; };
const indCard = (i, n) => `<section class="card ind5"><div class="tt5"><span class="nm num">${n}</span><div><h2>${i.t}</h2><p class="s">${i.what}</p></div><p class="mx"><small>Máximo</small><b class="num">15 puntos</b></p></div>
  <div class="two5"><div><div class="goal5"><small>Para llegar a 15 puntos</small><b>${i.max}</b><p>${i.eg}</p></div><p><b>Cómo se cuenta.</b> ${i.rule}</p><p class="s">Se mide con: ${i.tool}.</p></div>
  <div><p class="s">${i.tiers ? 'Puntos según tu grasa final' : i.neg ? 'Puntos según los kilos que pierdas' : 'Puntos según cuánto bajes'}</p>${bars15(i.tiers ? i.tiers.map(([t, x]) => [t, i.pt(x)]) : i.xs.map(x => [`${fmt(x, 2)} ${i.id === 'bfDrop' ? 'pts. porc.' : i.u}`, i.pt(x)]))}
  <div class="try5"><p id="try-${i.id}">${tryOut(i)}</p><input type="range" min="${i.lo}" max="${i.hi}" step="${i.st}" value="${S.tryv?.[i.id] ?? i.at}" data-try="${i.id}" aria-label="${i.lb}, ${i.un}"></div></div></div></section>`;

/* Todo lo que se acepta con cada voto. Si cambia una regla, cambia aquí y se vuelve a votar. */
const EXPL = {
  corporal: { part: 'cuerpo', p: 'Con un solo voto dices que estás de acuerdo con cómo se cuentan los 75 puntos del cuerpo:', l: [['Reducir grasa', '2,5 puntos por cada punto porcentual. Los 15 se alcanzan al bajar 6, por ejemplo de 22 % a 16 %.'], ['Rango final de grasa', 'Hasta 12 %: 15 puntos. Hasta 15 %: 12. Hasta 18 %: 8. Más de 18 %: 4.'], ['Conservar masa sin grasa', '15 puntos si pierdes 0,5 kg o menos. Después, cada kilo resta 4: si pierdes 1,5 kg te quedan 11.'], ['Reducir cintura', '3 puntos por cada centímetro. Los 15 se alcanzan con 5 cm, por ejemplo de 85 a 80 cm.'], ['Reducir pliegue', '1,5 puntos por cada mm. Los 15 se alcanzan con 10 mm, por ejemplo de 25 a 15 mm. Antes se llegaba con 6 mm.'], ['Tres lecturas', 'En la primera medición y en la última se toman tres de cada prueba y vale la del medio. Ejemplo: 82, 81,6 y 81,8 cm, vale 81,8. Con menos de tres, no da puntos.']] },
  deportivo: { part: 'deporte', p: 'Con un solo voto dices que estás de acuerdo con cómo se cuentan los 25 puntos de deportes y cómo se cierra el reto:', l: [['Puntos por nivel', 'Básico 2, intermedio 3, avanzado 5, extremo 10 y élite 15.'], ['Quedar entre los primeros', 'Primer lugar suma 3 extra. Segundo o tercero, 1 extra. Deben competir cinco o más.'], ['Máximos', 'Cada categoría da puntos dos veces y en total se suman hasta 25.'], ['Lo que ya hicieron', 'Los eventos desde el 14 de diciembre valen si los cuatro los aprueban, aunque voten después. Ejemplo: el 5K del 20 de diciembre.'], ['Montaña y apnea', 'Si la salida empezó y regresan por seguridad, vale 1 punto y usa una de las dos veces. Cada salida de apnea cuenta por separado.'], ['Deporte que no está en la lista', 'Se conversa entre los cuatro antes del evento y se decide cuánto vale.'], ['Si hay empate', 'Va primero quien tenga más puntos de deportes, contando lo que pasó de 25. Si siguen iguales, deciden actividades extra.'], ['Si alguien se retira', 'Pierde, queda sin puesto y paga su parte del vuelo. Los demás siguen.']] },
};
function voteItem(r) {
  const v = votesFor(r.id), mine = v.find(x => x.id === S.me).vote, n = v.filter(x => x.vote?.yes).length, no = v.filter(x => x.vote && !x.vote.yes), e = EXPL[r.id];
  return `<section class="card vt"><h2>${r.title}</h2><p>${e.p}</p><dl>${e.l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${S.view === 'conoce' ? '' : `<button class="link" data-act="conoce:${e.part}" style="justify-self:start">Ver la explicación con ejemplos</button>`}<p class="s"><b>Si no estás de acuerdo con algo,</b> vota no y conversen qué cambiar. Mientras tanto la app cuenta con estos valores.</p>
    <div class="ask5"><p><b>¿Estás de acuerdo con ${r.id === 'corporal' ? 'los indicadores corporales' : 'los indicadores deportivos'}?</b></p><div class="row">${btn(mine?.yes ? 'Votaste sí' : 'Sí, estoy de acuerdo', `vote:${r.id}:1`, mine?.yes ? '' : 'soft', mine?.yes ? 'check' : '')}${btn(mine && !mine.yes ? 'Votaste no' : 'No', `vote:${r.id}:0`, 'soft')}</div>
    <div class="row"><span class="vote">${v.map(x => av(x, `title="${h(x.name)}"`).replace('class="av"', `class="av ${x.vote?.yes ? '' : 'no'}"`)).join('')}</span>${n === 4 ? st(['Aceptados por los cuatro', 'ok', 'check']) : no.length ? st(['No está de acuerdo: ' + no.map(x => h(x.name)).join(', '), 'badc', 'x']) : `<small>${n} de 4 de acuerdo</small>`}</div></div></section>`;
}
const voteBlock = id => voteItem(Rules.PROPOSALS.find(r => r.id === id));
const introStrip = () => `<section class="card win6"><div class="wt6"><span class="tag6">${ic('cup')}Empieza por aquí</span><h2>Cómo funciona y cómo ganar</h2><p>Gana quien junte más puntos. El premio es el vuelo a Río de Janeiro.</p><button class="btn go6" data-act="dlg:bienvenida">Ver cómo ganar${ic('next')}</button></div>
  <div class="pt6"><button class="a" data-act="conoce:cuerpo"><b class="num">75</b><span>puntos por tu cuerpo<small>Grasa, músculo, cintura y pliegue</small></span>${ic('next')}</button><button class="d" data-act="conoce:deporte"><b class="num">25</b><span>puntos por deportes<small>Carreras, torneos y montaña</small></span>${ic('next')}</button><button class="r" data-act="conoce:reto"><span>Leer las reglas del reto</span>${ic('next')}</button></div></section>`;
/* Todas las valoraciones: hechas y por venir */
const valCard = pid => { const c = cfg(), b = bodyOf(pid), T = today(), mine = pid === S.me, hechas = b.ms.map(m => [day(m.date), m.phase === 'preliminar' ? 'Preliminar' : PHASE[m.phase], ['bf', 'ffm', 'waist', 'fold'].filter(k => m[k] != null).map(k => `${METRICS[k].short} ${fmt(m[k], 1)} ${METRICS[k].unit}`).join('<br>'), 'ok']);
  const l = [...hechas, ...(b.ini ? [] : [[`${day(c.initFrom)} al ${day(c.initTo)}`, 'Primera oficial', T < c.initFrom ? 'Desde aquí se cuentan tus puntos' : T <= c.initTo ? 'Es esta semana' : 'Está atrasada', 'next']]), ['Cuando quieras', 'Controles', 'Opcionales, para ver cómo vas', ''], ...(b.ms.some(m => m.phase === 'final') ? [] : [[day(c.finalDate), 'Final', c.finalSet ? 'Cierra tus puntos' : 'Fecha provisional. Cierra tus puntos', 'end']])];
  return `<section class="card"><div class="head"><h2>Valoraciones</h2>${mine ? btn('Registrar', 'dlg:measure', 'sm') : ''}</div><div class="rail5"><ul class="val5" tabindex="0" aria-label="Valoraciones">${l.map(x => `<li class="${x[3]}"><span>${x[3] === 'ok' ? `${ic('check')} Hecha` : x[3] === 'next' ? 'La que sigue' : x[3] === 'end' ? 'Última' : 'Entre medio'}</span><b>${x[1]}</b><strong>${x[0]}</strong><small>${x[2]}</small></li>`).join('')}</ul></div></section>`; };
const startCard = slim => slim ? introStrip() : `<section class="card start"><div>${mem.get('intro') ? '' : '<span class="tag">Empieza aquí</span>'}<h2>Conoce el reto</h2><p class="s">De qué va, qué se mide y qué necesitas para cada punto.</p></div><div class="s3">${[['reto', 'cup', 'De qué va', 'Cuatro amigos, 100 puntos y un vuelo'], ['cuerpo', 'ruler', 'Cuerpo: 75', 'Cinco indicadores de 15 puntos'], ['deporte', 'run', 'Deportes: 25', 'Modalidades, niveles y puntos']].map(x => `<button data-act="conoce:${x[0]}">${orb(x[1])}<span><b>${x[2]}</b><small>${x[3]}</small></span></button>`).join('')}</div></section>`;
const nextPart = k => { const i = PARTS.findIndex(x => x[0] === k), n = PARTS[i + 1]; return `<div class="card bare row" style="justify-content:space-between">${i ? btn('Anterior', `conoce:${PARTS[i - 1][0]}`, 'soft') : '<span></span>'}${n ? btn(`Seguir con ${n[1].split(':')[0].toLowerCase()}`, `conoce:${n[0]}`, '', 'next') : btn('Ir a mi resumen', 'go:inicio', '', 'home')}</div>`; };
/* Una línea por persona, para Inicio */
const mini = l => `<ul class="mini5">${l.map(x => { const b = x.b.sc?.total || 0, n = Rules.r2(b + x.t.sum); return `<li><button data-act="prof:${x.p.id}">${av(x.p)}<span class="g"><b>${h(x.p.name)}</b><small>${x.p.withdrawn ? 'Se retiró' : `Medidas ${fmt(b, 2)} · Deportes ${x.t.sum}`}</small></span><b class="num">${fmt(n, 2)}<small> de 100</small></b></button></li>`; }).join('')}</ul>`;
/* ---------- próximas competencias ---------- */
const EV = window.EVENTS?.items || [];
const upcoming = () => EV.filter(e => (e.end || e.date) >= today() && e.date <= cfg().finalDate).sort((a, b) => a.date.localeCompare(b.date));
const evWhen = e => e.end && e.end !== e.date ? `${day(e.date)} al ${day(e.end)}` : day(e.date);
const evPts = e => { const l = e.opts.map(o => Catalog.byKey(o.k)?.base).filter(Boolean); return !l.length ? '' : Math.min(...l) === Math.max(...l) ? `${l[0]} puntos` : `${Math.min(...l)} a ${Math.max(...l)} puntos`; };
const evIn = e => `${h(e.city)}${e.end && e.end !== e.date ? `, ${evWhen(e)}` : ''}. ${evPts(e) ? `Da ${evPts(e)}` : 'Los puntos los definen los cuatro'}`;
const evDate = e => { const [, mo, d] = e.date.split('-'); return `<span class="dt5"><b class="num">${+d}</b><small>${new Date(2027, mo - 1, 1).toLocaleDateString('es-EC', { month: 'short' }).replace('.', '')}</small></span>`; };
const evGrp = e => /^Ciclismo/.test(e.kind) ? 'Ciclismo' : /HYRUN|híbrida/.test(e.kind) ? 'HYRUN e híbridas' : /^Natación/.test(e.kind) ? 'Natación' : DISC[e.kind]?.[0] || e.kind;
const evMine = e => raw.activities.some(a => a.pid === S.me && !a.cancelled && a.event === e.id);
/* Foto de referencia según el deporte, repartida para que no se repita seguida */
const PH = window.EVENT_PHOTOS || [], phGrp = e => e.kind === 'Running urbano' ? 'ciudad' : e.kind === 'Trail running' ? 'trail' : e.kind === 'Ciclismo de montaña' ? 'mtb' : e.kind === 'Ciclismo de ruta' ? 'ruta' : /^Nata/.test(e.kind) ? 'agua' : /HYRUN|híbrida/.test(e.kind) ? 'hibrida' : /trail/i.test(e.name) ? 'trail' : 'ciudad';
const evSport = e => { const g = phGrp(e), l = PH.filter(x => x.f.startsWith(g + '-')), n = EV.filter(x => phGrp(x) === g).indexOf(e); return l.length ? `img/${l[n % l.length].f}` : ''; };
const evPhoto = e => e.photo ? (/^https/.test(e.photo) ? '' : 'img/') + e.photo : evSport(e);
const evTile = e => `<li><button class="tk5" data-act="dlg:event:${e.id}"><span class="im5"><img src="${evPhoto(e)}" data-alt="${evSport(e)}" referrerpolicy="no-referrer" alt="" loading="lazy" width="720" height="450">${evDate(e)}${evMine(e) ? st(['Propuesto', 'ok', 'check']) : ''}</span><span class="tx5"><b>${h(e.name)}</b><small>${h(e.city)}</small><span class="lvl">${e.date > cfg().finalDate ? 'Después del corte' : evPts(e) || 'Puntos por definir'}</span></span></button></li>`;
const rail = (l, name) => `<div class="rail5"><ul tabindex="0" aria-label="${name}">${l.join('')}</ul>${l.length > 1 ? `<button class="ar5 l" data-act="rail:-1" aria-label="Anteriores">${ic('next')}</button><button class="ar5" data-act="rail:1" aria-label="Siguientes">${ic('next')}</button>` : ''}</div>`;
const evBody = e => `<img class="hero5" src="${evPhoto(e)}" data-alt="${evSport(e)}" referrerpolicy="no-referrer" alt="" width="720" height="450"><div class="in5"><p class="big5"><b>${evWhen(e)}</b>, ${h(e.city)}</p>
  ${e.date > cfg().finalDate ? '<p class="s warnt">Es después de la fecha de corte: no suma puntos en este reto.</p>' : e.opts.length ? `<p><b>Toca la que te interesa para proponerla:</b></p><div class="chips wrap5">${e.opts.map((o, i) => { const c = Catalog.byKey(o.k); return `<button data-act="evAdd:${e.id}:${i}">${h(o.t)}<small>${c ? `${c.base} puntos` : 'por definir'}</small></button>`; }).join('')}</div><small>Los puntos son estimados: suman cuando los cuatro aprueban el reto y subes tu foto.</small>` : `<div class="row">${btn('Proponer al grupo', `evAdd:${e.id}:0`, 'sm')}</div>`}
  ${e.date === cfg().finalDate ? '<p class="s warnt">Es el mismo día del corte: los cuatro deben decidir si cuenta.</p>' : ''}
  ${e.opts.filter(o => o.n).map(o => `<small>${h(o.t)}: ${h(o.n)}.</small>`).join('')}
  ${e.note ? `<p class="s warnt">${h(e.note)}</p>` : ''}
  <dl>${[['Inscripción', e.reg], ['Precio', e.price], ['Organiza', e.org]].filter(x => x[1]).map(x => `<div><dt>${x[0]}</dt><dd>${h(x[1])}</dd></div>`).join('')}</dl>
  <div class="row">${linkOf(e.link, 'Ver página del evento')}<button class="link" data-act="evIcs:${e.id}">Agregar a mi calendario</button></div><small>Datos consultados el ${day(e.seen)}. La foto es de referencia, no de este evento.</small></div>`;
function eventsView() {
  const all = upcoming(), kinds = [...new Set(all.map(evGrp))], k = kinds.includes(S.evKind) ? S.evKind : '', l = all.filter(e => !k || evGrp(e) === k), later = EV.filter(e => e.date > cfg().finalDate).sort((a, b) => a.date.localeCompare(b.date));
  const months = [...new Set(l.map(e => e.date.slice(0, 7)))];
  return `<section class="card"><h2>${l.length} ${l.length === 1 ? 'competencia' : 'competencias'} hasta el ${day(cfg().finalDate)}</h2><p class="s" style="margin:6px 0 14px">Solo las cercanas: Quito, la Costa y Baños. Desliza hacia la derecha y toca una tarjeta para ver distancias, precio e inscripción.</p>
    <div class="chips wrap5" role="group" aria-label="Filtrar por deporte">${[['', 'Todas'], ...kinds.map(x => [x, x])].map(x => `<button data-act="evKind:${x[0]}" aria-pressed="${x[0] === k}" class="${x[0] === k ? 'on' : ''}">${h(x[1])}</button>`).join('')}</div>
    ${months.map(m => `<h3 class="mo5">${new Date(+m.slice(0, 4), m.slice(5) - 1, 1).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' })}</h3>${rail(l.filter(e => e.date.startsWith(m)).map(evTile), 'Competencias del mes')}`).join('') || empty('No hay competencias cargadas por ahora.')}
    <div class="row" style="margin-top:14px">${btn('Agregar una que no está', 'dlg:activity', 'soft', 'plus')}</div></section>
  ${later.length ? `<section class="card"><h2>Novedades después del corte</h2><p class="s" style="margin:6px 0 14px">Ya no suman puntos en este reto, pero quizá quieran ir.</p>${rail(later.map(evTile), 'Novedades')}</section>` : ''}<p class="card bare s">Lista revisada el ${fullDate(window.EVENTS?.updated || today())}. Fechas y precios pueden cambiar: confirma en la página del evento.</p><details class="card bare s"><summary>Autores de las fotos</summary><p>Son fotos de referencia del lugar o del deporte, no las oficiales de cada evento. Se recortaron. ${PH.map(x => `<a class="link" href="${h(x.u)}" target="_blank" rel="noopener">${h(x.by)}</a> (${h(x.lic || 'CC BY 2.0')})`).join(', ')}. Licencias: <a class="link" href="https://creativecommons.org/licenses/" target="_blank" rel="noopener">creativecommons.org</a>.</p></details>`;
}
/* Plan: una cada dos semanas o más, de menor a mayor exigencia, sin pasar de nivel 5 ni de dos por categoría */
function sportPlan(T) {
  const used = { ...T.used }, out = []; let n = T.sum, free = addDays(today(), 10);
  for (const e of upcoming()) {
    if (n >= 25) break; if (e.full || evMine(e) || e.date < free || e.date >= cfg().finalDate) continue;
    const max = out.length < 2 ? 3 : 5, o = e.opts.map((o, i) => ({ e, o, i, b: Catalog.byKey(o.k)?.base || 0 })).filter(x => x.b && x.b <= max && (used[x.o.k] || 0) < 2).sort((a, b) => b.b - a.b || a.i - b.i)[0];
    if (o) { used[o.o.k] = (used[o.o.k] || 0) + 1; n += o.b; out.push(o); free = addDays(e.date, 14); }
  }
  return out;
}
/* Puntos que darían los objetivos propios, solo con lo que ya está medido */
function goalPoints(a, g) {
  const x = a ? Rules.body(a, g, params()) : {}, list = [['Reducir grasa', 'bfDrop'], ['Rango final', 'bfRange'], ['Masa sin grasa', 'ffm'], ['Cintura', 'waist'], ['Pliegue', 'fold']].filter(k => x[k[1]] != null).map(k => [k[0], x[k[1]]]);
  return { n: list.length, of: list.length * 15, sum: Rules.r2(list.reduce((n, k) => n + k[1], 0)), list };
}
const goalLine = g => { const b = bodyOf(S.me), G = goalPoints(b.ini || b.base, g); return G.n ? `Con estos objetivos sumarías <b>${fmt(G.sum, 2)} de ${G.of} puntos</b>. ${G.list.map(x => `${x[0]}: ${fmt(x[1], 2)}`).join(' · ')}.` : 'Escribe un objetivo para ver cuántos puntos te daría.'; };
/* ---------- mi objetivo ---------- */
const metaState = () => S.meta ||= { ...Object.fromEntries(Object.entries(person(S.me).goals || {}).filter(x => x[1] != null)) };
const r1 = n => Math.round(n * 10) / 10;
/* La barra llega hasta donde dejan de sumarse puntos */
function metaRange(k, now, v) {
  const [lo, hi, step] = k === 'bf' ? [Math.max(6, Math.min(now - 6, 12)), now, .1] : k === 'ffm' ? [now - 4, now + 4, .1] : k === 'waist' ? [now - 5, now, .1] : [Math.max(2, now - 10), now, .5];
  return [r1(Math.min(lo, v ?? lo)), r1(Math.max(hi, v ?? hi)), step];
}
const metaPts = () => { const b = bodyOf(S.me); return goalPoints(b.ini || b.base, metaState()); };
function metaTop() {
  const G = metaPts(), T = tally(S.me), sum = Rules.r2(G.sum + T.sum), top = Math.max(...standings().map(x => (x.b.sc?.total || 0) + x.t.sum));
  return `<h2>${G.n ? 'Con este objetivo llegarías a' : 'Mueve una barra para empezar'}</h2><p class="total num"><b>${fmt(sum, 2)}</b> de 100 puntos</p>${scoreBar(G.sum, T.ok, T.wait)}<p class="s" style="margin-top:10px">${G.n ? `${fmt(G.sum, 2)} por tus medidas y ${T.sum} por tus deportes. ${G.of < 75 ? `Faltan medidas que darían hasta ${75 - G.of} puntos más. ` : ''}${T.sum < 25 ? `En deportes puedes sumar ${25 - T.sum} más. ` : ''}` : ''}Hoy quien va primero tiene ${pts(top)}.</p>`;
}
function metaRow(k) {
  const b = bodyOf(S.me), a = b.ini || b.base, M = metaState(), m = METRICS[k], v = M[k], d = v == null ? 0 : r1(v - a[k]), L = metaPts().list.filter(x => ({ bf: ['Reducir grasa', 'Rango final'], ffm: ['Masa sin grasa'], waist: ['Cintura'], fold: ['Pliegue'] })[k].includes(x[0]));
  return `<p class="mv5"><b class="num">${v == null ? 'Sin elegir' : `${fmt(v, 1)} ${m.unit}`}</b><span>${v == null ? 'Mueve la barra' : !d ? 'Igual que hoy' : `${d < 0 ? 'Bajar' : 'Subir'} ${fmt(Math.abs(d), 1)} ${k === 'bf' ? 'puntos porcentuales' : m.unit}`}</span></p>${v == null ? '' : `<div class="pp5">${L.map(x => `<span>${x[0]} <b>${fmt(x[1], 2)} de 15</b></span>`).join('')}</div>`}`;
}
const GUIDE = {
  reto() {
    const c = cfg();
    return `<section class="card lead5"><h2>De qué va</h2><p class="big5">Kevin, Ricardo, Alexis y Abner compiten hasta el ${fullDate(c.finalDate)}. Cada uno suma hasta <b>100 puntos</b> cuidando su cuerpo y haciendo deporte. Quien más sume viaja a Río con el vuelo pagado por los otros tres.</p>
      <div class="hund" role="img" aria-label="75 puntos de cuerpo en cinco indicadores de 15 y 25 puntos de deportes"><div style="flex:75"><p><b>Cuerpo</b> 75 puntos</p><div>${INDI().map(i => `<i>15</i>`).join('')}</div></div><div style="flex:25" class="d"><p><b>Deportes</b> 25 puntos</p><div><i>25</i></div></div></div>
      <div class="pair5"><button data-act="conoce:cuerpo">${orb('ruler')}<b>Apartado corporal</b><p>Te miden al inicio y al final. Se comparan cinco cosas: ${INDI().map(i => i.t.toLowerCase()).join(', ')}.</p><span class="go">Ver cada indicador</span></button><button data-act="conoce:deporte">${orb('run')}<b>Apartado deportivo</b><p>Sumas por participar en carreras, torneos, montaña o apnea. Mientras más exigente, más puntos.</p><span class="go">Ver modalidades y puntos</span></button></div></section>
    <section class="card"><h2 style="margin-bottom:14px">Paso a paso</h2><ol class="flow">${[['ruler', `${day(c.initFrom)} al ${day(c.initTo)}`, 'Primera medición', 'Es tu punto de partida oficial. Se mide grasa, masa sin grasa, cintura y pliegue.'], ['run', `Desde el ${day(c.sportStart)}`, 'Haces deporte', 'Propones un evento, los cuatro lo aprueban, participas y subes la foto. Otra persona la confirma.'], ['ruler', `Hasta el ${day(c.finalDate)}`, 'Última medición', 'Se compara con la primera y ahí salen tus puntos del cuerpo. Ese día se cierra todo.'], ['cup', 'Al cierre', 'Gana quien sume más', 'No paga su vuelo a Río. Lo cubren los otros tres en partes iguales.']].map(x => `<li>${orb(x[0])}<small>${x[1]}</small><b>${x[2]}</b><p>${x[3]}</p></li>`).join('')}</ol></section>
    <section class="card"><h2>Para cerrar el reto</h2><ul class="list">${EXPL.deportivo.l.slice(-2).map(x => `<li><div class="g"><b>${x[0]}</b><br><small>${x[1]}</small></div></li>`).join('')}</ul></section>
    <section class="card"><h2 style="margin-bottom:14px">Fechas</h2>${roadmap(c)}</section>`;
  },
  cuerpo() {
    return `<section class="card lead5"><h2>Cinco indicadores, 15 puntos cada uno</h2><p class="big5">Se compara tu <b>primera medición oficial</b> con la <b>última</b>. Cada indicador da de 0 a 15 puntos y entre los cinco suman 75.</p><ol class="idx5">${INDI().map((i, n) => `<li><span class="nm num">${n + 1}</span><span><b>${i.t}</b><small>15 puntos: ${i.max[0].toLowerCase() + i.max.slice(1)}</small></span></li>`).join('')}</ol>
      <p class="note">Los máximos son la forma de contar puntos del reto, no metas para tu cuerpo. No hace falta llegar a 15 en todo. Tus objetivos defínelos con tu nutricionista.</p></section>
    ${INDI().map((i, n) => indCard(i, n + 1)).join('')}
    <section class="card"><h2>Un ejemplo completo</h2><p class="s" style="margin:6px 0 12px">Una persona inventada, para ver cómo se suman los cinco.</p>${(() => { const a = { bf: 22, ffm: 60, waist: 86, fold: 24 }, b = { bf: 19, ffm: 59, waist: 83, fold: 18 }, x = Rules.body(a, b, params()); return `<table class="ex5"><tr><th>Indicador</th><th>Inicio</th><th>Final</th><th>Puntos</th></tr>${[['Reducir grasa', '22 %', '19 %', x.bfDrop], ['Rango final de grasa', '', '19 %', x.bfRange], ['Conservar masa sin grasa', '60 kg', '59 kg', x.ffm], ['Reducir cintura', '86 cm', '83 cm', x.waist], ['Reducir pliegue', '24 mm', '18 mm', x.fold]].map(q => `<tr><td>${q[0]}</td><td>${q[1]}</td><td>${q[2]}</td><td><b>${fmt(q[3], 2)}</b></td></tr>`).join('')}<tr><td colspan="3"><b>Total del cuerpo</b></td><td><b>${fmt(x.total, 2)} de 75</b></td></tr></table>`; })()}<div class="row" style="margin-top:14px">${btn('Cómo se toma cada medida', 'dlg:guide', 'soft', 'ruler')}</div></section>
    ${voteBlock('corporal')}`;
  },
  deporte() {
    const L = Object.entries(Catalog.LEVELS).map(([n, l]) => [+n, l[0]]), eg = { 2: '5K, HYROX Relay, trekking', 3: '10K, triatlón sprint, apnea en Galápagos', 5: 'Media maratón, Cotopaxi', 10: 'Maratón, Triatlón 70.3', 15: 'Ironman, ultra de 50 km' };
    return `<section class="card lead5"><h2>Hasta 25 puntos por hacer deporte</h2><p class="big5">Sumas por <b>participar y terminar</b>, no solo por ganar. Cada actividad tiene un nivel, y el nivel dice cuántos puntos vale.</p>
      <div class="lv5">${L.map(([n, t]) => `<div>${lvBar(n)}<b class="num">${n}</b><small>puntos</small><strong>${t}</strong><p>${eg[n]}</p></div>`).join('')}</div>
      <p class="note">Nadie tiene que hacer algo extremo. También se llega con varias actividades pequeñas. Ningún punto vale un riesgo.</p></section>
    <section class="card"><h2 style="margin-bottom:4px">Cómo se suma</h2><ul class="list rul5">${[['flag', 'Por participar', 'De 2 a 15 puntos, según el nivel de la actividad.'], ['cup', 'Por quedar entre los primeros', 'Primer lugar suma 3 extra. Segundo o tercero, 1 extra. Deben competir cinco o más.'], ['check', 'Hasta dos veces', 'Cada categoría da puntos dos veces. Dos 5K suman 4; el tercero ya no suma, salvo que quedes entre los tres primeros.'], ['ruler', 'Máximo 25', 'Lo que pase de 25 no se suma al total, pero sirve para desempatar.'], ['shield', 'Se aprueba antes', 'Los cuatro aceptan la actividad y su nivel. Después subes la foto o el resultado y otra persona lo confirma.']].map(x => `<li>${orb(x[0])}<div class="g"><b>${x[1]}</b><br><small>${x[2]}</small></div></li>`).join('')}</ul></section>
    <section class="card c6"><h2>Qué cuenta como competencia</h2><p style="margin-top:8px">Un evento con organizador, fecha, inscripción y resultado: una carrera, un torneo del club o un campeonato.</p><p class="s" style="margin-top:8px">No cuentan un entrenamiento, un partido entre amigos ni una salida propia en Strava.</p>
      <h3 style="margin:18px 0 8px">Torneos por encuentros</h3><p class="s">En artes marciales, deportes de equipo y raqueta, los puntos dependen de cuánto juegues:</p><table class="ex5"><tr><th>Juegas</th>${[2, 3, 5].map(n => `<th>Nivel de ${n}</th>`).join('')}</tr>${[[1, '1 encuentro'], [2, '2 encuentros'], [3, '3 o más']].map(([k, t]) => `<tr><td>${t}</td>${[2, 3, 5].map(b => `<td><b>${Rules.effectiveBase({ format: 'torneo', base: b, result: { outcome: 'completed', planned: 3, played: k } }, params())}</b></td>`).join('')}</tr>`).join('')}</table></section>
    <section class="card c6"><h2>Montaña y apnea</h2><p style="margin-top:8px">Son salidas organizadas, no competencias. Se planifican, se aprueban antes y se comprueban con foto, GPS o el guía.</p><ul class="list">${[['No hay puntos por puesto', 'Solo cuenta completar la salida.'], [params().abandonPoints ? 'Regresar por seguridad vale 1 punto' : 'Regresar por seguridad vale 0', 'Si la salida ya había empezado.'], ['Nunca apnea en solitario', 'Siempre con instructor u operador.']].map(x => `<li><div class="g"><b>${x[0]}</b><br><small>${x[1]}</small></div></li>`).join('')}</ul></section>
    <section class="card"><h2>Modalidades y puntos</h2><p class="s" style="margin:6px 0 14px">Toca un deporte para ver qué distancias o categorías tiene y cuánto vale cada una.</p><p class="note" style="margin-bottom:14px"><b>¿Tu deporte no está?</b> Aquí van los principales. Si aparece otro, lo conversan entre los cuatro antes del evento y deciden cuánto vale.</p>${Catalog.disciplines.map(d => { const it = Catalog.items.filter(i => i.discipline === d.name); return `<details class="cat" data-k="g-${h(d.name)}" ${S.open?.has('g-' + d.name) ? 'open' : ''}><summary><span class="row">${ic(DISC[d.name][1])}${DISC[d.name][0]}</span><small>${it[0].base} a ${Math.max(...it.map(i => i.base))} puntos</small></summary><ul class="list">${it.map(i => `<li><span class="lvl">${i.base}</span><div class="g"><b>${i.modality}</b><br><small>${lvBar(i.base)} ${Catalog.LEVELS[i.base][0]}</small></div></li>`).join('')}</ul>${d.note ? `<p class="s" style="padding:0 0 12px">${d.note}</p>` : ''}</details>`; }).join('')}<div class="row" style="margin-top:16px">${btn('Probar en el simulador', 'simSport', 'soft', 'sim')}</div></section>
    ${voteBlock('deportivo')}`;
  },
};

const VIEWS = {
  conoce() { const k = S.part || 'reto'; return { title: 'Conoce el reto', sub: 'De qué va, qué se mide y cómo se gana cada punto.', html: `<div class="card bare">${tabs(k, 'conoce', PARTS)}<div class="row" style="margin-top:12px">${btn('Ver la bienvenida', 'dlg:bienvenida', 'sm soft')}</div></div>${GUIDE[k]()}${nextPart(k)}` }; },
  inicio() {
    const p = person(S.me), c = cfg(), all = standings(), r = all.find(x => x.p.id === S.me), t = todo(S.me), sc = r.b.sc, T = r.t, total = Rules.r2((sc?.total || 0) + T.sum), m = r.b.latest, wait = T.list.filter(a => a.stage === 'wait'), top = Math.max(...all.map(x => (x.b.sc?.total || 0) + x.t.sum));
    const G = goalPoints(r.b.ini || r.b.base, p.goals || {}), ev = upcoming().slice(0, 10);
    return { title: `Hola, ${h(p.name)}`, sub: 'Así vas en el reto.', html: `
    ${startCard(true)}
    ${t.length ? `<section class="card pend1"><button class="cnt num" data-act="dlg:notes" aria-label="Ver los ${t.length} pendientes">${t.length}</button><button class="g" data-act="dlg:notes"><small>${t.length === 1 ? 'Pendiente' : 'Pendientes'}</small><b>${t[0][2]}</b></button>${btn(t[0][5], t[0][4], 'sm soft')}</section>` : ''}
    <section class="card hero one1"><div class="ht"><div><h2>Tu avance</h2><p class="total num"><b>${fmt(total, 2)}</b> de 100 puntos</p><p class="s">${!top ? 'Todos están en cero.' : total === top ? all.filter(x => (x.b.sc?.total || 0) + x.t.sum === top).length > 1 ? 'Compartes el primer lugar.' : 'Vas en primer lugar.' : `Estás a ${pts(Rules.r2(top - total))} de quien va primero.`}</p></div>${TROPHY}</div>
      ${scoreBar(sc?.total, T.ok, T.wait)}
      ${countLine('clock', `Corte, ${day(c.finalDate)}`, c.finalDate).replace('cd1', 'cd1 hot5')}
      <div class="now2"><div>${orb('ruler')}<div class="g"><b>${m ? `Última valoración: ${day(m.date)}` : 'Aún sin valoración'}</b><small>${m ? '¿Ya tienes una nueva? Regístrala aquí' : 'Registra tu primera medición aquí'}</small></div>${btn('Registrar', 'dlg:measure', 'sm')}</div>
      <div>${orb('run')}<div class="g"><b>${T.list.length ? many(T.list.filter(a => a.stage !== 'no').length, 'reto deportivo', 'retos deportivos') : 'Aún sin retos deportivos'}</b><small>${wait.length ? `${wait.map(a => h(a.name)).slice(0, 2).join(', ')}: por confirmar` : T.ok ? `${pts(T.ok)} confirmados` : 'Suma con una carrera o un torneo'}</small></div>${wait.length ? btn('Ver', 'reg', 'sm soft') : btn('Agregar', 'dlg:activity', 'sm soft')}</div></div>
      <div class="now2"><button data-act="go:meta">${orb('up')}<span class="g"><b>${G.n ? `Mi objetivo: ${fmt(G.sum, 2)} de ${G.of} puntos` : 'Elegir mi objetivo'}</b><small>${G.n ? 'Lo que sumarían las metas que pusiste' : 'Mueve tus medidas y mira cuántos puntos te darían'}</small></span>${ic('next')}</button><button data-act="go:plan">${orb('flag')}<span class="g"><b>Qué me conviene hacer</b><small>Competencias para llegar a los 25 puntos</small></span>${ic('next')}</button></div></section>
    ${valCard(S.me)}
    ${ev.length ? `<section class="card"><div class="head"><h2>Próximas competencias</h2><button class="link" data-act="evGo">Ver todas</button></div>${rail(ev.map(evTile), 'Próximas competencias')}</section>` : ''}
    <section class="card"><div class="head"><h2>Puntos de los cuatro</h2><button class="link" data-act="go:grupo">Ver el ranking</button></div>${mini(all)}</section>
    ${prize(c)}
    ${installCard()}` };
  },
  meta() {
    const b = bodyOf(S.me), a = b.ini || b.base, M = metaState();
    return { title: 'Mi objetivo', sub: 'Elige a dónde quieres llegar y mira cuántos puntos te daría.', html: `
    <section class="card hero one1 mt5"><div id="mt-top">${metaTop()}</div><div class="row">${btn('Guardar mi objetivo', 'metaSave', '', 'check')}${btn('Calcular en el simulador', 'simBody', 'soft')}${btn('Ver competencias para sumar', 'go:plan', 'soft')}</div></section>
    ${['bf', 'ffm', 'waist', 'fold'].map(k => { const m = METRICS[k], now = a?.[k]; if (now == null) return `<section class="card mt6 off"><h2>${m.name}</h2><p>Todavía no está medida. ${k === 'waist' ? 'Cada cm que bajes suma 3 puntos.' : k === 'fold' ? 'Cada mm que baje suma 1,5 puntos.' : ''} Regístrala y aquí podrás elegir tu objetivo.</p><div class="row">${btn('Registrar medida', 'dlg:measure', 'sm soft')}</div></section>`; const [lo, hi, step] = metaRange(k, now, M[k]); return `<section class="card mt6"><div class="head"><h2>${m.name}</h2><small>Hoy: ${fmt(now, 1)} ${m.unit}</small></div><div id="mt-${k}">${metaRow(k)}</div><input type="range" data-meta="${k}" min="${lo}" max="${hi}" step="${step}" value="${M[k] ?? now}" aria-label="Objetivo de ${m.name.toLowerCase()}"><div class="ends"><small>${fmt(lo, 1)} ${m.unit}</small><small>${fmt(hi, 1)} ${m.unit}</small></div></section>`; }).join('')}
    <p class="card bare note">${a ? `Se calcula desde tu medición del ${day(a.date)}${b.ini ? '' : ', que es preliminar. Se ajusta con la oficial de enero'}. ` : ''}La app cuenta puntos, no recomienda una meta: elígela con la nutricionista. Los extremos de cada barra son para la cuenta y no hace falta llegar a ellos.</p>` };
  },
  plan() {
    const P = params(), T = tally(S.me), b = bodyOf(S.me), a = b.ini || b.base, g = person(S.me).goals || {}, G = goalPoints(a, g), need = Math.max(0, 25 - T.sum), pick = sportPlan(T), end = Math.min(25, T.sum + pick.reduce((n, x) => n + x.b, 0));
    return { title: 'Qué me conviene hacer', sub: 'Formas de sumar hasta la fecha de corte. Tú eliges.', html: `
    <section class="card lead5"><h2>Deportes: ${need ? `te faltan ${need} para los 25` : 'ya llegaste a 25'}</h2>${ticks(25, T.ok, T.wait)}
      ${pick.length ? `<p>Con estas competencias llegarías a <b>${end} de 25</b>. Van con al menos dos semanas entre una y otra, de menor a mayor exigencia, y cuentan solo por participar.</p><ul class="evs">${pick.map(x => `<li><span class="lvl">+${x.b}</span><div class="g"><b>${h(x.e.name)}</b><small>${h(x.o.t)}. ${evWhen(x.e)}, ${h(x.e.city)}</small></div>${btn('Proponer', `evAdd:${x.e.id}:${x.i}`, 'sm soft')}</li>`).join('')}</ul>` : `<p>${need ? 'Todavía no hay competencias publicadas con puntos definidos para armar tu plan. Mientras tanto, mira cuánto vale cada deporte.' : 'Lo que hagas de más sirve para desempatar.'}</p>`}
      <p class="note">Es una sugerencia con las competencias publicadas. Respeta el máximo de dos veces por categoría. Cambia las que te queden lejos o para las que no estés preparado.</p><div class="row">${btn('Ver competencias', 'evGo', 'soft', 'flag')}${btn('Cuánto vale cada deporte', 'conoce:deporte', 'soft')}</div></section>
    <section class="card lead5"><h2>Cuerpo: cuánto suma cada avance</h2>${a ? `<p class="s">Partes de tu medición del ${fullDate(a.date)}${b.ini ? '' : ', que es preliminar. Se ajusta con la oficial de enero'}.</p>` : ''}
      <div class="gain5">${[['Grasa', a?.bf, '%', `+${fmt(P.bfPerPp)}`, 'por cada punto porcentual que baje', '15 al bajar 6'], ['Masa sin grasa', a?.ffm, 'kg', '+15', 'si no pierdes más de 0,5 kg', 'Es la forma más directa de sumar 15'], ['Cintura', a?.waist, 'cm', `+${fmt(P.waistPerCm)}`, 'por cada cm que baje', '15 al bajar 5'], ['Pliegue', a?.fold, 'mm', `+${fmt(P.foldPerMm)}`, 'por cada mm que baje', '15 al bajar 10']].map(x => `<div><small>${x[0]}: ${x[1] == null ? 'sin medir' : `hoy ${fmt(x[1], 1)} ${x[2]}`}</small><b class="num">${x[3]}</b><p>${x[4]}</p><small>${x[5]}</small></div>`).join('')}</div>
      ${G.n ? `<div class="goal5"><small>Con los objetivos que pusiste</small><b>Sumarías ${fmt(G.sum, 2)} de ${G.of} puntos</b><p>${G.list.map(x => `${x[0]}: ${fmt(x[1], 2)}`).join(' · ')}</p></div>` : `<p>Elige tus objetivos y aquí verás cuántos puntos te darían.</p>`}
      <p class="note">La app te muestra los puntos, pero no te dice cuánto bajar: esa meta la eliges tú y la confirmas con la nutricionista. Los máximos son para contar puntos y no hacen falta para competir.</p><div class="row">${btn(G.n ? 'Cambiar mi objetivo' : 'Elegir mi objetivo', 'go:meta', '', 'up')}${btn('Probar con otros valores', 'simBody', 'soft', 'sim')}</div></section>` };
  },
  cuerpo() {
    const id = S.who || S.me, p = person(id), b = bodyOf(id), m = b.latest, mine = id === S.me, sm = [...b.ms].reverse().find(q => q.seg?.[S.bodyMode]?.pct), seg = sm?.seg[S.bodyMode], kg = seg?.kg || {}, pct = seg?.pct || {}, x = paceOf(id, S.metric), M = METRICS[S.metric], from = b.base && b.base !== m ? b.base : null;
    const Z = S.zone || 't', zn = SEG.find(q => q[0] === Z)[1];
    const cell = k => `<div class="z ${Z === k ? 'sel' : ''}" data-act="zone:${k}"><dt>${SEG.find(s => s[0] === k)[1]}</dt><dd>${kg[k] == null ? '—' : fmt(kg[k], 2) + ' <small>kg</small>'}</dd><small>${pct[k] == null ? '' : fmt(pct[k], 0) + ' %'}</small></div>`;
    const met = k => `<div class="m"><dt>${METRICS[k].short}</dt><dd>${val(m, k)}</dd><small>${m?.[k] == null ? 'Sin medir' : from ? delta(from[k], m[k], k) : ''}</small><small class="src">${TOOL[k]}, ISAK</small></div>`;
    return { title: mine ? 'Tus medidas' : `Medidas de ${h(p.name)}`, sub: m ? `Última medición: ${fullDate(m.date)}, ${PHASE[m.phase].toLowerCase()}.` : 'Todavía no hay mediciones.', act: mine ? btn('Agregar medición', 'dlg:measure', '', 'plus') : '', html: `
    <div class="card bare">${pTabs(id)}</div>
    <div class="c7 col2"><section class="card"><div class="head">${tabs(S.bodyMode, 'bodyMode', [['muscle', 'Músculo'], ['fat', 'Grasa']])}${tabs(S.side || 'front', 'side', [['front', 'Frente'], ['back', 'Espalda']])}</div>
      <div class="body3"><dl class="col">${cell('bi')}${met('waist')}${cell('pi')}</dl>${Figure.figure(pct, S.bodyMode, m, { back: S.side === 'back', zone: Z, tap: true, shape: shapeOf(id) })}<dl class="col">${cell('bd')}${met('fold')}${cell('pd')}</dl></div>
      <div class="chips" role="group" aria-label="Zona" style="margin-top:14px">${SEG.map(([k, t]) => `<button aria-pressed="${k === Z}" data-act="zone:${k}">${t}</button>`).join('')}</div>
      <div class="zonebox"><div><small>${zn}, ${S.bodyMode === 'fat' ? 'grasa' : 'músculo'}</small><b>${kg[Z] == null ? 'Sin dato' : fmt(kg[Z], 2) + ' <small>kg</small>'}</b></div>${pct[Z] == null ? '' : `<div style="flex:1"><small>${fmt(pct[Z], 0)} % del estándar del equipo</small><div class="scale"><i style="width:${Math.min(100, pct[Z] / 2.5)}%"></i><u></u></div></div>`}</div>
      <p class="s" style="margin-top:12px">${FIGNOTE} ${sm ? `Fuente: ${h(srcOf(sm, 'bf'))}, ${fullDate(sm.date)}. ` : ''}El equipo mide cinco zonas, no cada músculo por separado. La marca blanca es el 100 %.</p></section>
    <section class="card"><div class="head"><h2>Tendencia: ${M.name.toLowerCase()}</h2>${st(PACE[x.state])}</div>${tabs(S.metric, 'metric', Object.entries(METRICS).map(([k, v]) => [k, v.short]))}
      <div style="margin-top:16px">${b.ms.some(q => q[S.metric] != null) ? '<div class="chart" data-chart="trend"></div>' : empty(`Aún no hay registros de ${M.name.toLowerCase()}.`)}</div>${srcLine(b.ms, S.metric)}</section></div>
    <div class="c5"><section class="card"><h2>Medidas que dan puntos</h2><p class="s" style="margin:4px 0 14px">Entre las cuatro suman hasta 75.</p><div class="meds">${SCORED.map(k => { const mx = k === 'bf' ? 30 : 15, got = b.sc ? k === 'bf' ? b.sc.bfDrop == null ? null : b.sc.bfDrop + b.sc.bfRange : b.sc[k] : null; return `<div class="${m?.[k] == null ? 'off' : ''}"><h3>${METRICS[k].short}</h3><b class="num">${m?.[k] == null ? 'Sin medir' : val(m, k)}</b>${from && delta(from[k], m[k], k) ? `<span class="tag">${delta(from[k], m[k], k)}</span>` : ''}<p>${got == null ? `Vale hasta <strong>${mx} puntos</strong>` : `<strong>${fmt(got, 2)}</strong> de ${mx} puntos`}</p><small>${m?.[k] == null ? k === 'waist' || k === 'fold' ? `Se toma con ${TOOL[k].toLowerCase()}, ISAK` : 'Sale del informe RENPHO' : 'Fuente: ' + h(srcOf(m, k))}</small></div>`; }).join('')}</div>
      <h3 style="margin:20px 0 4px">Otros datos, no dan puntos</h3><p class="s" style="margin-bottom:10px">${m ? `Fuente: ${h(srcOf(m, 'weight'))}` : 'Sale del informe de bioimpedancia.'}</p><div class="stats"><div><b>${val(m, 'weight')}</b><small>Peso${from ? '<br>' + delta(from.weight, m.weight, 'weight') : ''}</small></div><div><b>${m?.smm == null ? '—' : fmt(m.smm, 2) + ' <small>kg</small>'}</b><small>Músculo esquelético</small></div><div><b>${m?.visceral == null ? '—' : fmt(m.visceral)}</b><small>Grasa visceral</small></div></div>
      <div class="head" style="margin:22px 0 6px"><h2>Frente a ${mine ? 'tus' : 'sus'} objetivos</h2>${mine ? '<button class="link" data-act="go:meta">Elegir objetivo</button>' : ''}</div>
      ${Object.keys(METRICS).map(k => { const q = paceOf(id, k); return q.goal == null ? '' : `<div class="ind"><span>${METRICS[k].name}: ${fmt(q.now, 2)} → <b>${fmt(q.goal, 2)} ${METRICS[k].unit}</b></span>${st(PACE[q.state])}<div class="bar"><i style="width:${Math.max(0, Math.min(1, q.done || 0)) * 100}%"></i><b style="left:${(q.expected || 0) * 99}%"></b></div></div>`; }).join('') || empty('Sin objetivos definidos.')}
      ${Object.values(p.goals || {}).some(v => v != null) ? '<small>La marca blanca es donde estaría a ritmo parejo hasta la final.</small>' : ''}</section></div>
    ${morph(id)}
    ${compare()}
    ${bodies()}
    ${bodyPoints(b.sc, b)}
    ${fold('hist', 'doc', 'Historial de mediciones', b.ms.length ? `${many(b.ms.length, 'medición', 'mediciones')}, con fecha y fuente` : 'Todavía no hay mediciones', `<button class="link" data-act="dlg:guide">Cómo medir</button>${b.ms.length ? `<ul class="list">${[...b.ms].reverse().map(q => `<li class="wrap"><div class="g"><b style="font-weight:600">${fullDate(q.date)}</b><br><small>${PHASE[q.phase]}${q.verified ? `, verificada por ${h(q.evaluator)}` : q.phase === 'preliminar' ? ', no puntúa' : ', sin verificar'}<br>${Object.keys(METRICS).filter(k => q[k] != null).map(k => `${METRICS[k].short} ${fmt(q[k], 2)} ${METRICS[k].unit}`).join(' · ')}<br>Fuente: ${[...new Set(Object.keys(METRICS).filter(k => q[k] != null).map(k => srcOf(q, k)))].map(h).join(' · ')}</small></div><div class="row">${(q.files || []).map((f, i) => Store.fileUrl(f) ? `<a class="link" style="display:flex;align-items:center" href="${h(Store.fileUrl(f))}" target="_blank" rel="noopener">Archivo ${i + 1}</a>` : '').join('')}${q.pid === S.me ? `<button class="link" data-act="dlg:measure:${q.id}">Editar</button>` : q.phase !== 'preliminar' && !q.verified ? `<button class="link" data-act="dlg:verifyM:${q.id}">Verificar</button>` : ''}</div></li>`).join('')}</ul>` : empty('No hay mediciones registradas.')}`)}` };
  },
  retos() {
    const T = Object.fromEntries(ROSTER.map(p => [p.id, tally(p.id)])), head = people().map(p => { const s = T[p.id]; return `<section class="card quad"><div class="row">${av(p)}<div><h3>${h(p.name)}</h3><small>${many(s.list.filter(a => a.stage === 'ok' || a.stage === 'wait').length, 'reto hecho', 'retos hechos')}</small></div></div><p class="big" style="margin:14px 0 8px">${s.sum} <small>de 25</small></p>${ticks(25, s.ok, s.wait, p.color)}${s.wait ? `<small class="warn">${pts(s.wait)} por confirmar</small>` : s.raw > 25 ? `<small>${s.raw} brutos. El excedente solo desempata.</small>` : ''}</section>`; }).join('');
    return { title: 'Retos deportivos', sub: 'Cada carrera, torneo o expedición te da puntos. Máximo 25 por persona.', act: btn('Agregar reto', 'dlg:activity', '', 'plus'), html: `${S.tab === 'eventos' ? '' : head}
    <div class="card bare">${tabs(S.tab, 'tab', [['registro', 'Retos registrados'], ['eventos', 'Próximas competencias'], ['guia', '¿Cuánto vale cada deporte?']])}</div>${S.tab === 'guia' ? guideView(T) : S.tab === 'eventos' ? eventsView() : registry()}` };
  },
  grupo() {
    const all = standings(), def = definitive(all);
    return { title: 'Ranking del grupo', sub: 'Gana quien sume más puntos al llegar a la fecha de corte.', html: `
    <section class="card"><div class="head"><h2>Posiciones</h2><span class="tag ${def ? 't' : ''}">${def ? 'Resultado definitivo' : 'Provisional'}</span></div>${board(all)}
      <div class="leg s" style="margin-top:12px"><span><i style="--c:#b4bae0"></i>Medidas, hasta 75</span><span><i style="--c:#b4bae0;opacity:.55"></i>Deportes, hasta 25</span><span><i class="w" style="--c:#b4bae0"></i>Por confirmar</span></div></section>
    <section class="card"><h2 style="margin-bottom:14px">¿Van bien con sus objetivos?</h2><div class="goals4">${people().map(p => { const g = Object.keys(METRICS).map(q => [q, paceOf(p.id, q)]).filter(q => q[1].goal != null); return `<div class="ind" style="grid-template-columns:44px minmax(0,1fr);align-items:center">${av(p)}<div>${g.length ? g.map(q => `<div class="row" style="justify-content:space-between;gap:4px 10px"><span class="s">${METRICS[q[0]].short}</span>${st(PACE[q[1].state])}</div>`).join('') : `<b style="font-weight:600">${h(p.name)}</b><br><small>Sin objetivos definidos</small>`}</div></div>`; }).join('')}</div></section>
    <section class="card"><div class="head"><h2>¿De dónde salen los puntos?</h2></div><div class="from">${all.map(x => { const w = x.t.list.filter(a => x.t.rows[a.id]?.points && (a.stage === 'ok' || a.stage === 'wait')); return `<div><div class="row">${av(x.p)}<h3>${h(x.p.name)}</h3></div>${x.b.sc?.total ? `<p><span>Medidas</span><b>+${fmt(x.b.sc.total, 2)}</b></p>` : ''}${w.map(a => `<p><span>${h(a.name)}${a.stage === 'wait' ? '<br><small class="warn">Por confirmar</small>' : ''}</span><b>+${x.t.rows[a.id].points}</b></p>`).join('')}${!w.length && !x.b.sc?.total ? '<small>Aún sin puntos.</small>' : ''}</div>`; }).join('')}</div></section>
    <section class="card"><div class="head"><div><h2>Comparar las medidas</h2><p class="s">Grasa, músculo, cintura, pliegue y peso de los cuatro, lado a lado.</p></div>${btn('Ver la comparativa', 'cmpGo', 'soft')}</div></section>
    <section class="card"><div class="head"><h2>Reglas del grupo</h2><button class="link" data-act="go:reglas">Ver reglas</button></div><p>${approvedRules().length} de ${Rules.PROPOSALS.length} acuerdos ya tienen el sí de los cuatro.</p></section>` };
  },
  simular() { return { title: 'Simulador', sub: 'Prueba sin miedo: nada cambia en el reto. Si te gusta, lo guardas como tus objetivos.', html: `<div class="card bare">${tabs(S.simTab, 'simTab', [['deporte', 'Con un reto deportivo'], ['total', 'Con mis medidas y objetivos']])}</div><section class="card c7" id="simIn"></section><section class="card c5" id="simOut" style="align-self:start"></section>`, after: simDraw }; },
  perfil() {
    const id = S.prof || S.me, p = person(id), mine = id === S.me, x = standings().find(q => q.p.id === id), b = x.b, d = docsOf(id), total = Rules.r2((b.sc?.total || 0) + x.t.sum), bd = badges(id), goals = Object.keys(METRICS).map(k => [k, paceOf(id, k)]).filter(q => q[1].goal != null), n = x.t.list.filter(a => a.stage === 'ok' || a.stage === 'wait').length;
    return { title: mine ? 'Tu perfil' : `Perfil de ${h(p.name)}`, sub: mine ? 'Tu información, tu progreso y tus documentos.' : 'Su información y su avance en el reto.', html: `
    <div class="card bare">${tabs(id, 'profOf', people().map(q => [q.id, av(q) + h(q.name)]))}</div>
    <section class="card idc"><div class="face">${av(p).replace('class="av" style="', 'class="av" style="--s:132px;')}${mine ? `<label class="btn sm">${ic('cam')}${p.photo ? 'Cambiar foto' : 'Subir foto'}<input type="file" accept="image/*" id="p-photo" aria-label="Subir mi foto de perfil"></label>` : ''}</div>
      <div class="idb"><h2>${h(p.name)}</h2><div class="stats"><div><b>${fmt(total, 2)} <small>de 100</small></b><small>Puntaje del reto</small></div><div><b>${n}</b><small>${n === 1 ? 'Reto hecho' : 'Retos hechos'}</small></div><div><b>${b.ms.length}</b><small>${b.ms.length === 1 ? 'Medición' : 'Mediciones'}</small></div><div><b>${x.pos ? x.pos + '.º' : '—'}</b><small>${x.pos ? 'Puesto' : 'Sin puesto todavía'}</small></div></div>${mine ? `<div class="row">${btn('Mis objetivos', 'dlg:goals', 'sm soft')}${btn('Subir medición', 'dlg:measure', 'sm soft')}${btn('Reglas y ajustes', 'go:reglas', 'sm soft')}${btn('Cambiar de persona', 'dlg:who', 'sm soft')}</div>` : ''}</div></section>
    ${bodyCard(p, b, mine)}
    <section class="card c5"><div class="head"><h2>Objetivos</h2>${mine ? '<button class="link" data-act="go:meta">Elegir objetivo</button>' : ''}</div>${goals.length ? goals.map(([k, q]) => `<div class="ind"><span>${METRICS[k].name}: ${fmt(q.now, 2)} → <b>${fmt(q.goal, 2)} ${METRICS[k].unit}</b></span>${st(PACE[q.state])}<div class="bar"><i style="width:${Math.max(0, Math.min(1, q.done || 0)) * 100}%"></i></div></div>`).join('') : empty('Sin objetivos definidos.')}</section>
    ${morph(id)}
    ${progressView(p, mine)}
    ${wall(p, mine)}
    <section class="card"><div class="head"><h2>Documentos cargados</h2>${mine ? '<button class="link" data-act="dlg:measure">Subir informe</button>' : ''}</div>${d.length ? `<ul class="list">${d.map(q => `<li>${orb(q.i)}<div class="g"><b style="font-weight:600">${h(q.t)}</b><br><small>${fullDate(q.d)}</small></div><a class="btn sm soft" href="${h(q.u)}" target="_blank" rel="noopener">Abrir</a></li>`).join('')}</ul>` : empty('Aquí quedan los informes del nutricionista y las pruebas de los retos.')}</section>
    ${fold('bdg', 'star', 'Insignias', `${bd.filter(q => q.on).length} de ${bd.length}. Son un reconocimiento, no dan puntos`, badgeGrid(bd))}`, after: filmStart };
  },
  reglas() {
    const c = cfg(), log = [...raw.log].sort((a, b) => b.at - a.at).slice(0, 10);
    return { title: 'Reglas y ajustes', sub: '100 puntos: 75 de composición corporal y 25 de deporte.', html: `
    ${startCard()}
    ${Rules.PROPOSALS.map(voteItem).join('')}
    <section class="card c5"><div class="head"><h2>Fechas y premio</h2>${btn('Cambiar fecha de corte', 'dlg:cut', 'sm soft')}</div><table>${[['Deporte cuenta desde', fullDate(c.sportStart)], ['Medición inicial', `${day(c.initFrom)} al ${day(c.initTo)}`], ['Medición final', `${fullDate(c.finalDate)}${c.finalSet ? '' : ', provisional'}`], ['Viaje', `${day(c.tripFrom)} al ${day(c.tripTo)}`], ['Premio', `Vuelo del ganador, cerca de $${fmt(c.flight)}, dividido entre los otros tres`], ['Vuelo', 'Valor exacto por confirmar']].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('')}</table>
      <p class="note" style="margin-top:14px">Por definir: ${c.finalSet ? '' : 'el día exacto de la final, '} quién evalúa, si una lesión permite aplazar la final y hasta cuándo valen las actividades extra de un desempate.</p></section>
    <section class="card c7"><h2 style="margin-bottom:10px">Cómo se calcula</h2><table><tr><th>Indicador</th><th>Puntos, máximo 15 cada uno</th></tr>${(q => [['Reducción de grasa', '2,5 por cada punto porcentual'], ['Rango final de grasa', 'Hasta 12 %: 15. Hasta 15 %: 12. Hasta 18 %: 8. Más de 18 %: 4'], ['Masa libre de grasa', '15 si se conserva. Resta 4 por kg perdido después de 0,5 kg'], ['Cintura', '3 por cada cm reducido'], ['Pliegue', `${fmt(q.foldPerMm)} por cada mm reducido`]])(params()).map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table><p class="s" style="margin-top:12px">Son reglas del juego, no metas de salud. Ante una lesión, enfermedad o dato dudoso, la medición se detiene hasta aclararlo.</p></section>
    <section class="card c5"><h2 style="margin-bottom:12px">Tu perfil y los datos</h2><div class="row">${btn('Ponla como app', 'dlg:install', 'sm line')}${btn('Foto y objetivos', 'dlg:goals', 'sm line')}${btn('Cambiar de persona', 'dlg:who', 'sm line')}${btn('Exportar todo', 'export', 'sm line')}<label class="btn sm line" style="position:relative;cursor:pointer">Importar<input type="file" accept=".json,application/json" data-import style="position:absolute;inset:0;opacity:0;width:100%;cursor:pointer"></label></div>
      <p class="s" style="margin-top:14px">${store?.mode === 'cloud' ? 'Los datos, fotos y PDF se guardan en la base compartida del grupo. Entra quien tenga la clave.' : store?.mode === 'shared' ? 'Los datos se guardan en la base compartida de esta app. Entran las personas a quienes la compartas.' : 'Estás en modo local: los datos quedan solo en este navegador y no se sincronizan. Usa exportar e importar.'} La elección de persona no lleva contraseña.</p>${store?.mode === 'cloud' ? `<div class="row" style="margin-top:12px">${btn('Cambiar la clave del grupo', 'dlg:rekey', 'sm line')}${btn('Salir en este dispositivo', 'lock', 'sm line')}</div>` : ''}</section>
    ${fold('log', 'clock', 'Últimos cambios', 'Lo que ha hecho el grupo', log.length ? logList(log) : empty('Sin cambios todavía.'))}` };
  },
};
/* Quienes hicieron la misma actividad el mismo día salen juntos en una tarjeta */
function events(list) {
  const g = new Map(); list.forEach(a => { const k = a.date ? [a.key, a.date, a.name.trim().toLowerCase()].join('|') : a.id; g.has(k) ? g.get(k).push(a) : g.set(k, [a]); });
  return [...g.values()].map(l => l.sort((a, b) => a.pid.localeCompare(b.pid)));
}
const evid = a => (a.result?.files || (a.result?.file ? [{ id: a.result.file }] : [])).map(f => ({ ...f, u: Store.fileUrl(f.id) })).filter(f => f.u);
const photosOf = l => { const s = new Set(); return l.flatMap(a => evid(a).map(f => ({ ...f, a }))).filter(f => !s.has(f.id) && s.add(f.id)); };
const eventOf = id => events(acts()).find(l => l.some(a => a.id === id)) || [];
function registry() {
  const T = Object.fromEntries(ROSTER.map(p => [p.id, tally(p.id)])), ev = events(acts()).filter(l => S.filter === 'todos' || l.some(a => a.pid === S.filter)).sort((a, b) => (b[0].date || '9').localeCompare(a[0].date || '9'));
  return `${fold('conf', 'shield', 'Cómo se confirma un reto', 'Agregas, los cuatro aprueban, subes la foto y otra persona la revisa', `<ol class="line3">${[['1', 'Agregas el reto', 'Antes de la fecha'], ['2', 'Los cuatro aprueban', 'Están de acuerdo en que cuente'], ['3', 'Subes la foto', 'Es la prueba de que se hizo'], ['4', 'Otra persona la revisa', 'Y los puntos quedan confirmados']].map(x => `<li><b class="num">${x[0]}</b><div><h3>${x[1]}</h3><small>${x[2]}</small></div></li>`).join('')}</ol>`)}
    <div class="card bare">${tabs(S.filter, 'filter', [['todos', 'Todos'], ...people().map(p => [p.id, h(p.name)])])}</div>
    ${ev.length ? ev.map(l => eventCard(l, T)).join('') : `<section class="card">${empty('Todavía no hay retos registrados. Agrega el primero: carrera, torneo, cumbre o salida de apnea.', btn('Agregar reto', 'dlg:activity', '', 'plus'))}</section>`}`;
}
function guideView(T) {
  const id = S.guide || S.me, p = person(id), t = T[id], mine = id === S.me, lv = Object.entries(Catalog.LEVELS), show = i => S.lvl === 'todos' || i.base === +S.lvl;
  return `<section class="card c7"><h2 style="margin-bottom:14px">Cómo se ganan los puntos</h2><dl class="how">${HOW().map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')}</dl></section>
    <section class="card c5"><div style="margin-bottom:16px">${tabs(id, 'guideOf', people().map(q => [q.id, h(q.name)]))}</div><h2 style="margin-bottom:4px">${mine ? 'Te faltan' : `A ${h(p.name)} le faltan`} ${fmt(25 - t.sum)} puntos para el máximo de 25</h2><p class="s" style="margin-bottom:14px">${t.wait ? `Contando ${pts(t.wait)} por confirmar.` : 'Con lo verificado hasta hoy.'}</p>${myslots(t)}</section>
    <section class="card"><h2 style="margin-bottom:12px">Toca un deporte para ver sus puntos</h2>${tabs(S.lvl, 'lvl', [['todos', 'Todas'], ...lv.map(([n, l]) => [n, `${lvBar(n)}${l[0]}, ${n}`])])}
    <div style="margin-top:14px">${Catalog.disciplines.map(d => { const it = Catalog.items.filter(i => i.discipline === d.name && show(i)); if (!it.length) return ''; const u = it.reduce((m, i) => m + (t.used[i.key] || 0), 0);
      return `<details class="cat" data-k="${h(d.name)}" ${S.lvl !== 'todos' || u || S.open?.has(d.name) ? 'open' : ''}><summary><span class="row">${ic(DISC[d.name][1])}${DISC[d.name][0]}</span><small>${it.length > 1 ? `${it[0].base} a ${Math.max(...it.map(i => i.base))}` : it[0].base} puntos</small></summary><ul class="list">${it.map(i => { const n = t.used[i.key] || 0; return `<li class="wrap"><span class="lvl">${i.base}</span><div class="g"><b style="font-weight:600">${plain(i).t}</b><br><small>${plain(i).d ? plain(i).d + '<br>' : ''}${lvBar(i.base)} ${Catalog.LEVELS[i.base][0]}. ${nextText(i, n)}</small></div>${slots(n)}<button class="link" data-act="simAdd:${i.key}" aria-label="Simular ${i.modality}">Simular</button></li>`; }).join('')}</ul>${d.note ? `<p class="s" style="padding:0 0 12px">${d.note}</p>` : ''}</details>`; }).join('')}</div>
    <p class="note" style="margin-top:14px">En torneos por encuentros cuenta hasta dónde llegas: perder el primero vale 2, el segundo hasta 3 y desde el tercero el puntaje completo. Otro deporte entra si los cuatro lo aprueban.</p></section>`;
}
function eventCard(l, T) {
  const a = l[0], ph = photosOf(l), first = ph.find(f => !f.pdf), live = l.filter(x => !['cancelada', 'rechazada'].includes(x.st.k)), n = live.length ? Math.min(...live.map(x => x.st.yes)) : 0, me = l.find(x => x.pid === S.me), can = me && me.date && me.date <= today() && ['wait', 'plan'].includes(stage(me));
  const mine = x => x.st.votes[ROSTER.findIndex(q => q.id === S.me)], open = l.filter(x => x.st.k === 'propuesta' && !mine(x)), shot = live.length && live.every(x => evid(x).length || x.result?.link), rev = live.length && live.every(x => x.verifiedBy);
  const nodes = [[n === 4, n === 4 ? 'Aprobado por los cuatro' : `${n} de 4 lo aprobaron`], [shot, shot ? 'Prueba cargada' : (k => k && live.length > 1 ? `${k} de ${live.length} subieron la prueba` : 'Falta la foto')(live.filter(x => evid(x).length || x.result?.link).length)], [rev, rev ? `Revisado por ${[...new Set(live.map(x => h(person(x.verifiedBy)?.name)))].join(' y ')}` : 'Falta que otra persona la revise']];
  return `<article class="card ev"><div class="shot">${first ? `<button data-act="dlg:photo:${a.id}" aria-label="Ver la foto de ${h(a.name)}"><img src="${h(first.u)}" alt="Evidencia de ${h(a.name)}" loading="lazy">${ph.length > 1 ? `<span class="tag">${ph.length} archivos</span>` : ''}</button>` : `<div>${orb(DISC[a.c.discipline][1], 'xl')}<b>${ph.length ? 'Evidencia en PDF' : 'Aún sin foto'}</b>${ph.length ? `<button class="btn sm soft" data-act="dlg:photo:${a.id}">Abrir</button>` : can ? btn('Subir foto', 'dlg:result:' + me.id, 'sm', 'cam') : ''}</div>`}</div>
    <div class="info"><div class="ttl"><div><h2>${h(a.name)}</h2><p>${a.date ? fullDate(a.date) : 'Fecha por completar'}</p><small>${lvBar(a.base)} ${DISC[a.c.discipline][0]}: ${a.c.modality}${a.org ? '. Organiza ' + h(a.org) : ''}${a.detail ? '. ' + h(a.detail) : ''} ${linkOf(a.link, 'Convocatoria')}</small></div><p class="worth"><b class="num">${a.base}</b><small>puntos${l.length > 1 ? ' cada uno' : ''}</small></p></div>
    <ol class="prog">${nodes.map(x => `<li class="${x[0] ? 'on' : ''}">${ic(x[0] ? 'check' : 'clock')}<span>${x[1]}</span></li>`).join('')}</ol>
    ${open.length > 1 ? `<div class="ask"><p><b>¿Estás de acuerdo en que cuente?</b><br><small>Es tu aprobación para ${open.map(x => h(person(x.pid).name)).join(', ')}.</small></p><div class="row">${btn('Aprobar a todos', `apprAll:${a.id}`, 'sm')}</div></div>` : ''}
    <h3 class="sub">Quiénes participaron</h3><ul class="crew">${l.map(x => crew(x, T[x.pid].rows[x.id], mine(x))).join('')}</ul></div></article>`;
}
function crew(a, r, my) {
  const p = person(a.pid), me = a.pid === S.me, k = a.st.k, R = a.result, sg = stage(a), b = [];
  const res = R && (R.outcome === 'dnf' ? 'No completado' : R.outcome === 'abandoned' ? a.type === 'expedicion' ? 'Regreso por seguridad' : 'No terminado' : a.format === 'torneo' ? `${R.played} de ${R.planned} encuentros` : 'Completado') + (R.place ? `, puesto ${R.place} entre ${R.field}` : '');
  if (k === 'propuesta' || (k === 'rechazada' && my && !my.yes)) b.push(btn(my?.yes ? 'Aprobaste' : 'Aprobar', `appr:${a.id}:1`, 'sm ' + (my?.yes ? 'line' : '')), !my || my.yes ? btn('Rechazar', `appr:${a.id}:0`, 'sm line') : '');
  if (me && a.date && a.date <= today() && ['wait', 'plan'].includes(sg)) b.push(btn(R ? 'Editar resultado' : 'Registrar resultado y foto', 'dlg:result:' + a.id, 'sm soft'));
  if (!me && k === 'verificar') b.push(btn('Ver la prueba', 'dlg:photo:' + a.id, 'sm soft'), btn('Está bien, confirmar', 'verify:' + a.id, 'sm'));
  if (me && !a.cancelled && k !== 'verificada') b.push(`<button class="link" data-act="dlg:activity:${a.id}">${k === 'datos' ? 'Completar datos' : 'Editar'}</button>`);
  return `<li>${av(p, `data-act="prof:${p.id}" aria-label="Ver el perfil de ${h(p.name)}"`, 'button')}<div class="g"><b>${h(p.name)}</b>${res ? `<small>${res}${a.st.eligible && r ? `. ${r.base} por participar${r.bonus ? `, ${r.bonus} por el puesto` : ''}${r.repeated ? ' (ya la había hecho dos veces)' : ''}` : ''}</small>` : ''}${st([a.st.label, a.st.cls, a.st.cls === 'ok' ? 'check' : a.st.cls === 'warn' ? 'clock' : 'x'])}</div>
    <span class="vote" role="img" aria-label="${a.st.yes} de 4 aprobaron">${ROSTER.map((q, i) => av(person(q.id), `title="${h(q.name)}: ${a.st.votes[i] ? a.st.votes[i].yes ? 'aprobó' : 'rechazó' : 'sin votar'}"`).replace('class="av"', `class="av ${a.st.votes[i]?.yes ? '' : 'no'}"`)).join('')}</span><strong class="num ${a.st.eligible ? 'ok' : ''}">${sg === 'no' ? '0' : '+' + (sg === 'plan' ? a.base : r?.points || 0)}</strong>${b.length ? `<div class="row acts">${b.join('')}</div>` : ''}</li>`;
}
const srcLine = (ms, k) => { const l = [...new Set(ms.filter(m => m[k] != null).map(m => srcOf(m, k)))]; return l.length ? `<p class="s" style="margin-top:10px">Fuente: ${l.map(h).join(' · ')}.${l.length > 1 ? ' Son equipos distintos: el cambio puede venir del equipo.' : ''}${k === 'weight' ? ' El peso es referencial, no puntúa.' : ''}</p>` : ''; };
const linkOf = (u, t) => /^https:\/\//.test(u || '') ? `<a class="link" href="${h(u)}" target="_blank" rel="noopener">${t}</a>` : '';

/* ---------- simulador (privado, solo este dispositivo) ---------- */
let sim = null;
const saveGoals = async g => { const e = Object.values(Rules.validateMeasure({ ...g, date: 'x' })); if (e.length) throw new Error(e.join(' ')); const d = doc(S.me); await put('participants', S.me, { ...d, goals: { ...d.goals, ...g } }); S.meta = null; log('actualizó sus objetivos'); };
function simLoad() {
  if (sim?.me === S.me) return; try { sim = JSON.parse(mem.get('sim:' + S.me)); } catch { sim = null; }
  if (sim) return; const b = bodyOf(S.me).base || {}; sim = { me: S.me, a: {}, b: {}, ev: [], };
  ['bf', 'ffm', 'waist', 'fold'].forEach(k => { sim.a[k] = b[k] ?? null; sim.b[k] = b[k] ?? null; });
}
const SR = { bf: [5, 40, .1], ffm: [40, 90, .1], waist: [60, 120, .1], fold: [3, 50, .5] };
const SIMR = { directo: [['', 'Participo y termino', 'Llego a la meta o completo la prueba'], ['1', 'Quedo en primer lugar', 'Suma 3 puntos extra'], ['2', 'Quedo segundo o tercero', 'Suma 1 punto extra'], ['x', 'No la termino', 'No da puntos']], torneo: [['', 'Juego tres partidos o combates, o más', 'Da el puntaje completo'], ['p1', 'Pierdo en el primero', 'Da 2 puntos'], ['p2', 'Pierdo en el segundo', 'Da hasta 3 puntos'], ['1', 'Quedo en primer lugar', 'Suma 3 puntos extra'], ['2', 'Quedo segundo o tercero', 'Suma 1 punto extra']], expedicion: [['', 'La completo', 'Llego al objetivo aprobado'], ['r', 'Regreso por seguridad', 'La salida empezó, pero no se pudo seguir']] };
const simRes = r => ({ planned: 3, played: r === 'p1' ? 1 : r === 'p2' ? 2 : 3, outcome: r === 'x' ? 'dnf' : r === 'r' ? 'abandoned' : 'completed', place: +r || null, field: 10 });
const simCode = e => e.r ?? (e.place ? String(Math.min(e.place, 2)) : '');
/* Parte de tus retos reales que todavía pueden puntuar y les suma los simulados */
function simSport() {
  const real = tally(S.me).list.filter(a => a.stage !== 'no').map(a => ({ ...a, eligible: true, result: a.result || DONE }));
  const ev = sim.ev.map((e, i) => ({ ...Catalog.byKey(e.key), id: 's' + i, date: '9999', seq: i, eligible: true, result: simRes(simCode(e)) }));
  return { real, ev, s: Rules.sport([...real, ...ev], params()) };
}
const step = (n, t, x = '') => `<div class="head"><small>Paso ${n} de 3</small>${n > 1 ? '<button class="link" data-act="wzBack">Atrás</button>' : ''}</div><div class="steps3" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div><h2 style="margin:16px 0 4px">${t}</h2><p class="s" style="margin-bottom:16px">${x}</p>`;
function verdict(c, r, code) {
  if (code === 'x') return ['No sumarías puntos', 'Si no terminas la competencia, no da puntos.'];
  const twice = r.repeated ? 'Sería al menos la tercera vez que haces esta actividad, y participar ya no suma.' : '';
  if (!r.points) return ['No sumarías puntos', twice + (c.type === 'competicion' ? ' Solo sumarías si quedas entre los tres primeros.' : '')];
  if (code === 'r') return [`Sumarías ${pts(r.points)}`, 'Es lo que vale empezar la salida y regresar por seguridad.'];
  return [`Sumarías ${pts(r.points)}`, `${r.base ? `${r.base} por participar${r.bonus ? ` y ${r.bonus} por quedar entre los tres primeros` : ''}` : `${twice} Solo cuenta ${r.bonus} por quedar entre los tres primeros`}.${r.ordinal === 2 ? ' Es la segunda vez que haces esta actividad: la próxima ya no te dará puntos por participar.' : r.ordinal === 1 ? ' Podrías hacerla una vez más y volver a sumar por participar.' : ''}`.replace('..', '.')];
}
function wizard() {
  const w = S.wz || {}, used = tally(S.me).used;
  if (w.done && sim.ev.length) {
    const { ev, s } = simSport(), c = ev[ev.length - 1], code = simCode(sim.ev[sim.ev.length - 1]), v = verdict(c, s.rows.find(x => x.id === c.id), code), P = plain(c);
    return `<div class="res"><p class="plus num"><b>${s.rows.find(x => x.id === c.id).points ? '+' + s.rows.find(x => x.id === c.id).points : '0'}</b><small>puntos</small></p><div><small>${DISC[c.discipline][0]}: ${P.t}. ${SIMR[c.type === 'expedicion' ? 'expedicion' : c.format].find(x => x[0] === code)?.[1] || ''}</small><h2>${v[0]}</h2><p>${v[1]}</p></div></div><div class="row" style="margin-top:20px">${btn('Probar otra actividad', 'wzNew')}${btn('Proponerla al grupo', 'propose:' + c.key, 'line')}</div>`;
  }
  if (w.key) { const c = Catalog.byKey(w.key); return step(3, '¿Cómo crees que te iría?', `${DISC[c.discipline][0]}: ${plain(c).t}.`) + `<div class="opts">${SIMR[c.type === 'expedicion' ? 'expedicion' : c.format].map(([v, t, d]) => `<button data-act="wzR:${v}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`; }
  if (w.d) return step(2, '¿Cuál de estas harías?', 'Mientras más exigente, más puntos.') + `<div class="opts">${Catalog.items.filter(i => i.discipline === w.d).map(i => `<button data-act="wzK:${i.key}"><b>${plain(i).t}</b><small>${plain(i).d ? plain(i).d + '. ' : ''}${used[i.key] ? used[i.key] > 1 ? 'Ya la hiciste dos veces.' : 'Ya la hiciste una vez.' : ''}</small><em>${i.base} puntos</em></button>`).join('')}</div>`;
  return step(1, '¿Qué actividad te gustaría hacer?', 'Elige una y te decimos cuántos puntos te daría.') + `<div class="disc">${Catalog.disciplines.map((d, i) => `<button data-act="wzD:${i}">${ic(DISC[d.name][1])}<b>${DISC[d.name][0]}</b></button>`).join('')}</div>`;
}
function simDraw() {
  simLoad();
  $('#simIn').innerHTML = S.simTab === 'deporte' ? wizard() : `<div class="head"><h2>Calcula tus objetivos</h2><button class="link" data-act="simReset">Empezar de nuevo</button></div><p class="s">Mueve cada barra hasta donde quieres llegar y mira cuántos puntos te daría. Cuando te guste, guárdalo como tus objetivos.</p>
    ${Object.keys(SR).map(k => { const [lo, hi, s] = SR[k]; return `<div class="sim"><label for="s-b-${k}">${METRICS[k].name}, ${METRICS[k].unit}</label>${sim.a[k] == null ? `<small>Todavía no te han tomado esta medida. Escribe un valor para probar.</small><input type="number" id="s-a-${k}" data-sa="${k}" step="${s}" min="0" inputmode="decimal" aria-label="Medida de hoy de ${METRICS[k].name}">` : `<input type="range" id="s-b-${k}" data-sb="${k}" min="${lo}" max="${hi}" step="${s}" value="${sim.b[k]}"><input type="number" id="s-n-${k}" data-sb="${k}" step="${s}" value="${sim.b[k]}" inputmode="decimal" aria-label="Medida a probar de ${METRICS[k].name}"><small>Hoy: <button class="link" style="min-height:24px;padding:0" data-act="simClear:${k}">${fmt(sim.a[k], 2)} ${METRICS[k].unit}, cambiar</button></small><small id="sd-${k}" class="sd6"></small>`}</div>`; }).join('')}`;
  simOut();
}
const simGoals = () => Object.fromEntries(Object.keys(SR).filter(k => sim.a[k] != null && sim.b[k] != null).map(k => [k, sim.b[k]]));
const simMove = k => { const d = Rules.r2(sim.b[k] - sim.a[k]), u = k === 'bf' ? 'puntos porcentuales' : METRICS[k].unit; return sim.b[k] == null ? 'Sin valor' : !d ? 'Igual que hoy' : `${d < 0 ? 'Bajar' : 'Subir'} ${fmt(Math.abs(d), 1)} ${u}`; };
const simPts = b => { const t = n => n == null ? '' : `Da ${fmt(n, 2)} puntos.`; return { bf: b.bfDrop == null ? '' : t(Rules.r2(b.bfDrop + (b.bfRange || 0))), ffm: t(b.ffm), waist: t(b.waist), fold: t(b.fold) }; };
function simOut() {
  mem.set('sim:' + S.me, JSON.stringify(sim));
  const b = Rules.body(sim.a, sim.b, params()), { real, ev, s } = simSport(), now = Rules.sport(real, params()), row = id => s.rows.find(x => x.id === id);
  if (S.simTab === 'deporte') {
    $('#simOut').innerHTML = `<h2>Tus puntos por deportes</h2><p class="total num" style="margin:10px 0 14px"><b>${s.points}</b> de 25 puntos</p><div class="bar two"><i style="width:${now.points * 4}%"></i><i class="w" style="width:${(s.points - now.points) * 4}%"></i></div>
      <h3 style="margin:22px 0 4px">Lo que ya hiciste: ${pts(now.points)}</h3>${real.length ? `<ul class="list plan">${real.map(a => `<li><span class="g">${h(a.name)}<br><small>${{ ok: 'Confirmado', wait: 'Por confirmar', plan: 'Aún no ocurre' }[a.stage]}</small></span><b>+${row(a.id).points}</b></li>`).join('')}</ul>` : '<p class="s">Todavía nada.</p>'}
      <h3 style="margin:22px 0 4px">Lo que estás probando: ${pts(s.points - now.points)}</h3>${ev.length ? `<ul class="list plan">${ev.map((c, i) => `<li><span class="g">${plain(c).t}<br><small>${DISC[c.discipline][0]}</small></span><b>+${row(c.id).points}</b><button class="x" data-act="simDel:${i}" aria-label="Quitar ${plain(c).t}">${ic('x')}</button></li>`).join('')}</ul>` : '<p class="s">Sigue los pasos para agregar una actividad.</p>'}
      ${s.excess ? `<p class="note" style="margin-top:14px">Pasas el máximo por ${s.excess}. Esos puntos no suman, pero sirven para desempatar.</p>` : ''}<p class="s" style="margin-top:16px">Ningún punto vale un riesgo: elige según tu preparación.</p>`;
  } else { const g = GAIN(params()), total = Rules.r2(Object.keys(g).reduce((a, k) => a + (b[k] || 0), 0)); const G = person(S.me).goals || {}, P1 = simPts(b), ch = simGoals(), same = Object.keys(ch).length && Object.keys(ch).every(k => G[k] === ch[k]);
    Object.keys(SR).forEach(k => { const e = $('#sd-' + k); if (e) e.innerHTML = `${simMove(k)}. <b>${P1[k]}</b>${G[k] != null && G[k] !== sim.b[k] ? ` Tu objetivo guardado: ${fmt(G[k], 1)} ${METRICS[k].unit}.` : ''}`; });
    $('#simOut').innerHTML = `<h2>Con esto llegarías a</h2><p class="total num" style="margin:10px 0 14px"><b>${fmt(Rules.r2(total + s.points), 2)}</b> de 100 puntos</p>${scoreBar(total, s.points)}<div style="margin-top:18px">${Object.keys(g).map(k => `<div class="head" style="margin:0;padding:8px 0"><span>${g[k][0]}</span><b>${b[k] == null ? '<small>Falta la medida</small>' : '+' + fmt(b[k], 2)}</b></div>`).join('')}<div class="head" style="margin:0;padding:8px 0"><span>Deportes, contando lo que probaste</span><b>+${s.points}</b></div></div><div class="save6">${same ? `<p>${st(['Estos son tus objetivos guardados', 'ok', 'check'])}</p>${btn('Ver mis objetivos', 'go:meta', 'soft')}` : btn('Guardar como mis objetivos', 'simSave', '', 'check')}</div><p class="s" style="margin-top:10px">La app hace la cuenta, no recomienda una meta. Cualquier cambio corporal conviene verlo con tu nutricionista.</p>`; }
}

/* ---------- diálogos ---------- */
const field = (id, label, v, o = {}) => `<label class="f ${o.w ? 'w' : ''}"><span>${label}</span><input id="${id}" name="${id}" type="${o.type || 'text'}" value="${h(v)}" ${o.type === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} ${o.req ? 'required' : ''} ${o.x || ''}>${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
const lastSrc = q => measures(S.me).reduce((v, m) => m.src?.[q] || v, '');
const srcField = (q, m) => field('m-src-' + q, 'Fuente: equipo usado', m.src?.[q] || lastSrc(q) || (q === 'bia' ? 'RENPHO' : TOOL[q]), { x: 'maxlength="60"' });
const DLG = {
  who: () => ({ t: '¿Quién eres?', b: `<div class="people">${people().map(p => `<button data-act="me:${p.id}">${av(p)}${h(p.name)}</button>`).join('')}</div><p class="s">Este dispositivo recordará tu elección. Puedes cambiarla en Reglas y ajustes.</p>` }),
  rekey: () => ({ t: 'Cambiar la clave del grupo', b: `<form id="fk" class="form"><p class="w s">Los cuatro entran con esta clave. Al cambiarla, los demás tendrán que escribir la nueva en sus teléfonos.</p><input type="text" name="username" autocomplete="username" value="ascend" hidden><label class="f w">Clave nueva<input id="n-key" type="password" autocomplete="new-password" required minlength="12" maxlength="72"><small>Mínimo 12 caracteres. Una frase de cuatro palabras funciona bien.</small></label><label class="f w">Escríbela otra vez<input id="n-key2" type="password" autocomplete="new-password" required></label><p id="ferr" class="err w" role="alert"></p><button class="btn w">Cambiar la clave</button></form>` }),
  install: () => ({ t: 'Instala la app', wide: 1, b: Install.view(S.phone || (/Android/.test(navigator.userAgent) ? 'android' : 'ios'), S.step || 0) }),
  notes() { const t = todo(S.me), l = [...raw.log].filter(x => x.by !== S.me).sort((a, b) => b.at - a.at).slice(0, 8); return { t: 'Notificaciones', b: `<h3>Pendientes tuyos</h3>${t.length ? todoList(t) : empty('Estás al día. No tienes nada pendiente.')}<h3>Lo último del grupo</h3>${l.length ? logList(l) : empty('Aquí verás lo que hagan los demás.')}` }; },
  photo(id) { const l = eventOf(id), a = l.find(x => x.id === id); if (!a) return null; const ph = photosOf(l), v = l.filter(x => x.st.k === 'verificar' && x.pid !== S.me); return { t: h(a.name), wide: 1, b: `${ph.map(f => f.pdf ? `<a class="btn soft" href="${h(f.u)}" target="_blank" rel="noopener">Abrir el PDF de ${h(person(f.a.pid).name)}</a>` : `<img class="full" src="${h(f.u)}" alt="Evidencia de ${h(a.name)}">`).join('') || '<p class="mut">No hay foto cargada.</p>'}${l.map(x => linkOf(x.result?.link, 'Ver el enlace de ' + h(person(x.pid).name))).join('')}
    <dl class="facts"><div><dt>Fecha</dt><dd>${a.date ? fullDate(a.date) : 'Por completar'}</dd></div><div><dt>Participaron</dt><dd>${l.map(x => h(person(x.pid).name)).join(', ')}</dd></div><div><dt>Puntos</dt><dd>${a.base}${l.length > 1 ? ' cada uno' : ''}</dd></div></dl>${v.length ? `<div class="row">${v.map(x => btn(`Confirmar a ${h(person(x.pid).name)}`, 'verify:' + x.id, 'sm')).join('')}</div>` : ''}` }; },
  guide: () => ({ t: 'Cómo medir', b: `<p>La inicial y la final llevan tres lecturas de cada prueba. La cintura y el pliegue los toma alguien con formación ISAK. Confirma con esa persona los detalles de esta guía.</p><section class="note"><h3>Antes de medirte</h3><ul class="steps" style="margin-top:8px"><li>En la mañana, en ayunas, después de ir al baño y con ropa ligera.</li><li>Sin entrenamiento intenso, alcohol ni sauna el día anterior, y con hidratación normal.</li><li>Mismo evaluador, mismos equipos y hora parecida en la inicial y en la final.</li></ul></section>
    ${[['1. Bioimpedancia multifrecuencia', 'Fuente: máquina RENPHO. Da el % de grasa y la masa libre de grasa, que puntúan.', ['Descalzo, sin objetos metálicos y con la misma postura.', 'Tres lecturas seguidas.', 'Vale el informe con el % de grasa del medio. De ese mismo informe sale la masa libre de grasa.', 'Peso, músculo por zona, grasa visceral y lo demás del informe quedan como referencia.']], ['2. Perímetro de cintura', 'Fuente: cinta métrica, técnica ISAK, en cm. No se toma del informe de la máquina.', ['De pie, relajado y con los brazos cruzados sobre el pecho.', 'En la parte más estrecha entre la última costilla y la cresta ilíaca. Si no se distingue, en el punto medio.', 'Cinta horizontal, sin apretar, al final de una exhalación normal.', 'Tres medidas. Vale la mediana.']], ['3. Pliegue abdominal', 'Fuente: plicómetro, técnica ISAK, en mm. No se toma del informe de la máquina.', ['Pliegue vertical, 5 cm a la derecha del centro del ombligo, con el punto marcado.', 'Se lee dos segundos después de aplicar el plicómetro.', 'El mismo plicómetro en la inicial y en la final. Suelta el pliegue entre una medida y otra.', 'Tres medidas. Vale la mediana.']]].map(g => `<section class="note"><h3>${g[0]}</h3><p class="s" style="margin-bottom:8px">${g[1]}</p><ul class="steps">${g[2].map(x => `<li>${x}</li>`).join('')}</ul></section>`).join('')}
    <section class="note"><h3>Ejemplo de mediana</h3><p>Tres informes marcan 19,7 %, 20,6 % y 19,9 % de grasa. El del medio es 19,9 %, y de ese informe salen también el peso y la masa libre de grasa. La lectura rara de 20,6 % ya no decide.</p></section>
    <p class="s">Si una lectura sale muy distinta, se repite la prueba. No se elige la más favorable. No restrinjas agua ni comida para cambiar el resultado.</p>` }),
  progress() {
    const l = shots(S.me); return { t: 'Subir fotos de progreso', wide: 1, b: `<form id="fp" class="form"><p class="w s">Para que se note el cambio: misma ropa, mismo lugar, misma luz y la cámara a la misma distancia. Puedes subir una, dos o las tres.</p>${Object.keys(ANG).length ? `<div class="w slots3">${Object.entries(ANG).map(([k, t]) => { const u = [...l].reverse().find(x => x.angle === k); return `<div class="drop"><input type="file" accept="image/*" data-shot="${k}" id="p-${k}" aria-label="Foto ${t.toLowerCase()}"><div class="pvw">${u ? `<img class="ghost" src="${h(Store.fileUrl(u.file))}" alt="">` : Figure.figure({}, 'muscle', null, { back: k === 'espalda' })}</div><b>${t}</b><small>${u ? `Anterior: ${day(u.date)}` : 'Toca para elegir'}</small></div>`; }).join('')}</div>` : ''}${field('p-date', 'Fecha de las fotos', today(), { type: 'date', req: 1, x: `max="${today()}"` })}<p class="err w" id="ferr" role="alert"></p><div class="w"><button class="btn">Guardar fotos</button></div></form>` };
  },
  measure(id) {
    const m = raw.measurements.find(x => x.id === id && x.pid === S.me) || {}, c = cfg(), T = today(), ph = m.phase || (T >= c.finalFrom ? 'final' : bodyOf(S.me).ini ? 'control' : T >= c.initFrom ? 'inicial' : 'preliminar');
    const bia = m.readings?.bia?.length ? m.readings.bia : [m], g = (k, i) => m.readings?.[k]?.length ? m.readings[k][i] : i ? null : m[k];
    const sec = (n, t, x, b) => `<fieldset class="w sec"><legend><b class="num">${n}</b>${t}</legend>${x ? `<p class="s">${x}</p>` : ''}${b}</fieldset>`;
    return { t: id ? 'Editar medición' : 'Agregar medición', wide: 1, b: `<form id="fm" class="form two"><div class="fields">
      <div class="drop w"><input type="file" id="m-file" accept="application/pdf,image/*" aria-label="Cargar informe">${ic('file')}<b>Sube el PDF o la captura del informe</b><small>La app llena los datos y tú los revisas. También puedes escribirlos a mano.</small></div><div class="w" id="m-msg" hidden></div>
      <label class="f"><span>Tipo</span><select id="m-phase">${Object.entries(PHASE).map(([k, v]) => `<option value="${k}" ${k === ph ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${field('m-date', 'Fecha', m.date || T, { type: 'date', req: 1, x: `max="${T}"` })}
      ${sec(1, 'Grasa y masa sin grasa', 'Salen del informe RENPHO. Son tres lecturas y vale la del medio.', `${srcField('bia', m)}<div class="rd head3"><span></span><span>Peso, kg</span><span>Grasa, %</span><span>Masa sin grasa, kg</span></div>${[0, 1, 2].map(i => `<div class="rd"><span id="m-u${i}">${i + 1}</span>${['weight', 'bf', 'ffm'].map(k => `<input type="number" step="any" min="0" inputmode="decimal" id="m-${k}${i}" value="${h(bia[i]?.[k])}" aria-label="${METRICS[k].name}, lectura ${i + 1}">`).join('')}</div>`).join('')}`)}
      ${['waist', 'fold'].map((k, j) => sec(j + 2, k === 'waist' ? 'Cintura, en cm' : 'Pliegue abdominal, en mm', `Con ${TOOL[k].toLowerCase()} y técnica ISAK. No lo copies del informe de la máquina.`, `<div class="rd tri3">${[0, 1, 2].map(i => `<input type="number" step="any" min="0" inputmode="decimal" id="m-${k}${i}" value="${h(g(k, i))}" placeholder="Lectura ${i + 1}" aria-label="${METRICS[k].name}, lectura ${i + 1}">`).join('')}</div>${srcField(k, m)}`)).join('')}
      <details class="w"><summary>Datos referenciales del informe (opcional, no puntúan)</summary><div class="form">${field('m-smm', 'Músculo esquelético, kg', m.smm, { type: 'number' })}${field('m-visceral', 'Grasa visceral', m.visceral, { type: 'number' })}</div>
        ${[['muscle', 'Músculo por zona'], ['fat', 'Grasa por zona']].map(([z, t]) => `<p style="margin:14px 0 8px;font-weight:500">${t}</p>${SEG.map(([s, n]) => `<div class="rd" style="grid-template-columns:minmax(0,1fr) repeat(2,minmax(0,1fr));margin-bottom:8px"><span>${n}</span><input type="number" step="any" min="0" id="m-${z}-kg-${s}" value="${h(m.seg?.[z]?.kg?.[s])}" placeholder="kg" aria-label="${t}, ${n}, kg"><input type="number" step="any" min="0" id="m-${z}-pct-${s}" value="${h(m.seg?.[z]?.pct?.[s])}" placeholder="%" aria-label="${t}, ${n}, % del estándar"></div>`).join('')}`).join('')}</details></div>
      <aside class="sum"><h3>Lo que se va a guardar</h3><div id="m-off"></div><p class="err" id="ferr" role="alert"></p><div class="row"><button class="btn" type="submit">Guardar medición</button>${id ? btn('Eliminar', 'delM:' + id, 'bad') : ''}<button type="button" class="link" data-act="dlg:guide">Cómo medir</button></div></aside></form>`, after: official };
  },
  verifyM(id) { const m = raw.measurements.find(x => x.id === id); if (!m) return null; return { t: 'Verificar medición', b: `<p>${h(person(m.pid).name)}, ${fullDate(m.date)}. ${Object.keys(METRICS).filter(k => m[k] != null).map(k => `${METRICS[k].short} ${fmt(m[k], 2)} ${METRICS[k].unit}`).join(', ')}.</p>${Rules.isComplete(m) ? '' : '<p class="note">Está incompleta: faltan medidas para puntuar.</p>'}<form id="fv" class="form" data-id="${h(id)}">${field('v-ev', 'Evaluador que tomó la medición', m.evaluator, { w: 1, req: 1 })}<label class="chk w"><input type="checkbox" id="v-ok" required><span>Revisé la evidencia. Los valores coinciden y el evaluador no reportó ningún problema de salud.</span></label><p class="err w" id="ferr" role="alert"></p><div class="w"><button class="btn">Marcar como verificada</button></div></form>` }; },
  goals() {
    const p = person(S.me), b = bodyOf(S.me).latest;
    return { t: 'Tus objetivos', b: `<label class="me">${av(p).replace('class="av" style="', 'class="av" style="--s:104px;')}<span><b>${h(p.name)}</b><small>Tu foto sale en el ranking, los retos y las comparativas.</small><span class="btn sm">${ic('cam')}${p.photo ? 'Cambiar mi foto' : 'Subir mi foto'}</span></span><input type="file" accept="image/*" id="g-photo" aria-label="Subir mi foto"></label><p class="err" id="perr" role="alert"></p>
    <form id="fg" class="form"><p class="w s">Tus objetivos los decides tú, mejor junto a tu nutricionista. La app solo compara tu avance con ellos. Puedes dejar vacíos los que quieras.</p>${field('g-height', 'Tu estatura, cm', p.height, { type: 'number', hint: 'Para la figura de tu cuerpo' })}${Object.entries(METRICS).map(([k, M]) => field('g-' + k, `${M.name}, ${M.unit}`, p.goals?.[k], { type: 'number', hint: b?.[k] == null ? 'Sin medir' : `Hoy: ${fmt(b[k], 2)}` })).join('')}<p class="note w" id="g-pts">${goalLine(p.goals || {})}</p><p class="err w" id="ferr" role="alert"></p><div class="row w"><button class="btn">Guardar objetivos</button></div></form>
    <details><summary>Retirarme del reto</summary><p class="s" style="margin-bottom:10px">Según lo acordado, quien se retira pierde y paga su parte del premio.</p>${btn(p.withdrawn ? 'Volver al reto' : 'Retirarme', 'withdraw', 'bad sm')}</details>` };
  },
  activity(id) {
    const a = raw.activities.find(x => x.id === id) || {}, c = Catalog.byKey(a.key), d = c?.discipline || Catalog.disciplines[0].name;
    return { t: id ? 'Editar reto' : 'Agregar un reto', b: `<form id="fa" class="form" data-id="${h(id || '')}">${field('a-name', 'Nombre del evento o salida', a.name, { w: 1, req: 1, x: 'maxlength="90"' })}<label class="f"><span>Disciplina</span><select id="a-disc">${Catalog.disciplines.map(x => `<option ${x.name === d ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label><label class="f"><span>Modalidad</span><select id="a-key" data-v="${h(a.key || '')}"></select></label>
      <p class="note w" id="a-info"></p>${field('a-date', 'Fecha', a.date || '', { type: 'date', req: 1, x: `min="${cfg().sportStart}" max="${cfg().finalDate}"` })}${field('a-org', 'Organizador u operador', a.org, { req: 1, x: 'maxlength="90"' })}${field('a-detail', 'Formato, distancias o ruta', a.detail, { w: 1, x: 'maxlength="160"', hint: 'Ayuda al grupo a decidir el nivel' })}${field('a-link', 'Enlace de la convocatoria (opcional)', a.link, { w: 1, type: 'url', x: 'placeholder="https://"' })}
      ${id ? '' : `<fieldset class="w"><legend>¿Quiénes participan?</legend><div class="pick">${people().map(p => `<label><input type="checkbox" id="a-w-${p.id}" ${p.id === S.me ? 'checked disabled' : ''}>${av(p)}<span>${h(p.name)}</span></label>`).join('')}</div></fieldset>`}
      <p class="s w">${id ? 'Si cambias algo, los cuatro vuelven a votar.' : 'Los cuatro deben aprobarlo antes de la fecha del evento. Tu voto se registra al proponerlo.'}${a.reported ? ' Como ya pasó, también hace falta que los cuatro acepten la regla de eventos ya realizados. Después sube la evidencia.' : ''}</p><p class="err w" id="ferr" role="alert"></p><div class="row w"><button class="btn">${id ? 'Guardar cambios' : 'Enviar al grupo'}</button>${id ? btn('Cancelar reto', 'cancelA:' + id, 'bad') : ''}</div></form>`, after: actInfo };
  },
  result(id) {
    const a = acts(S.me).find(x => x.id === id); if (!a) return null; const r = a.result || {}, t = a.format === 'torneo';
    const own = evid(a), sh = photosOf(eventOf(id)).filter(f => f.a.id !== id && !own.some(o => o.id === f.id));
    return { t: 'Resultado y foto', b: `<p><b>${h(a.name)}</b>, ${fullDate(a.date)}</p><form id="fr" class="form" data-id="${h(id)}"><div class="drop w"><input type="file" id="r-file" accept="image/*,application/pdf" multiple aria-label="Subir foto o PDF">${ic('cam')}<b>${own.length ? 'Cambiar la foto' : 'Sube la foto'}</b><small>Con la medalla, el número o la llegada. También sirve un PDF.</small><div id="r-prev" class="thumbs">${own.filter(f => !f.pdf).map(f => `<img src="${h(f.u)}" alt="">`).join('')}</div></div>${sh.length ? `<label class="chk w"><input type="checkbox" id="r-share"><span>Usar la misma foto que subió ${h(person(sh[0].a.pid).name)}</span></label>` : ''}${t ? field('r-planned', 'Encuentros que prevé el formato', r.planned, { type: 'number', req: 1 }) + field('r-played', 'Encuentros que disputaste', r.played, { type: 'number', req: 1, hint: 'Sin contar pases directos' }) : `<label class="f w"><span>¿Cómo terminó?</span><select id="r-out"><option value="completed">Lo completé</option><option value="abandoned" ${r.outcome === 'abandoned' ? 'selected' : ''}>${a.type === 'expedicion' ? 'Empezó, pero regresamos por seguridad' : 'No lo terminé'}</option>${a.type === 'expedicion' ? `<option value="dnf" ${r.outcome === 'dnf' ? 'selected' : ''}>No empezó, o no se completó por otro motivo</option>` : ''}</select></label>`}
      ${a.type === 'competicion' ? field('r-place', 'Puesto oficial (opcional)', r.place, { type: 'number' }) + field('r-field', 'Competidores en tu categoría', r.field, { type: 'number', hint: 'El podio cuenta desde cinco' }) : ''}
      ${field('r-link', 'O pega un enlace (opcional)', r.link, { w: 1, type: 'url', x: 'placeholder="https://"', hint: 'Resultados oficiales, Strava o registro GPS' })}<p class="err w" id="ferr" role="alert"></p><div class="w"><button class="btn">Enviar a revisión</button></div></form>` };
  },
};
/* ---------- bienvenida: primera entrada, y desde "Conoce el reto" cuando quieran ---------- */
const WIND = () => { const q = params(); return [['Reducir grasa', `${fmt(q.bfPerPp)} puntos por cada punto porcentual que bajes. Bajar de 22 % a 16 % da los 15.`], ['Rango final de grasa', 'Según con cuánto termines: hasta 12 % da 15, hasta 15 % da 12, hasta 18 % da 8 y más de 18 % da 4.'], ['Conservar masa sin grasa', 'Si no pierdes más de 0,5 kg, ganas los 15 completos. Aquí entra el músculo.'], ['Reducir cintura', `${fmt(q.waistPerCm)} puntos por cada centímetro. Bajar 5 cm da los 15.`], ['Reducir pliegue', `${fmt(q.foldPerMm)} puntos por cada milímetro. Bajar 10 mm da los 15.`]]; };
function slides() {
  const c = cfg(), im = f => `<img class="wbg" src="img/${f}.jpg" alt="">`;
  return [
    `${im('trail-2')}<div class="wv">${TROPHY}</div><h2>${h(person(S.me).name)}, te damos la bienvenida al reto ASCEND</h2><p>Kevin, Ricardo, Alexis y Abner. Cuatro amigos, 100 puntos y un vuelo a Río de Janeiro.</p>`,
    `<div class="wv"><div class="w100"><div style="flex:75"><b class="num">75</b><span>Cuerpo</span></div><div style="flex:25"><b class="num">25</b><span>Deportes</span></div></div></div><h2>Gana quien sume más puntos, de 100 posibles</h2><p>75 salen de cómo cambia tu cuerpo y 25 de las competencias que hagas hasta el ${fullDate(c.finalDate)}${c.finalSet ? '' : ', fecha todavía provisional'}.</p>`,
    `<div class="wv w5">${WIND().map((x, i) => `<button data-act="wind:${i}" aria-pressed="${!i}"><b>${x[0]}</b><span class="num">15</span></button>`).join('')}</div><h2>El cuerpo: cinco indicadores de 15 puntos</h2><p class="wx" id="wind" aria-live="polite">${WIND()[0][1]}</p><small>Toca cada indicador para ver cómo se gana.</small>`,
    `<div class="wv wt">${[['Primera oficial', `${day(c.initFrom)} al ${day(c.initTo)}`, 'Tu punto de partida'], ['Controles', 'Cuando quieras', 'Para ver cómo vas'], ['Final', day(c.finalDate), c.finalSet ? 'Se cierran los puntos' : 'Fecha provisional. Se cierran los puntos']].map((x, i) => `<div style="--i:${i}"><i></i><b>${x[0]}</b><strong>${x[1]}</strong><small>${x[2]}</small></div>`).join('')}</div><h2>Se compara tu primera medición con la última</h2><p>La grasa y la masa sin grasa salen del informe RENPHO. La cintura se mide con cinta y el pliegue con plicómetro. En la primera y la última se toman tres lecturas y vale la del medio.</p>`,
    `${im('ciudad-1')}<div class="wv wl">${[[2, '5K, trekking'], [3, '10K, triatlón sprint'], [5, 'Media maratón, Cotopaxi'], [10, 'Maratón, Chimborazo'], [15, 'Ironman']].map((x, i) => `<div style="--h:${20 + x[0] * 5}%;--i:${i}"><i><b class="num">${x[0]}</b></i><small>${x[1]}</small></div>`).join('')}</div><h2>Los deportes: más exigente, más puntos</h2><p>Cada categoría suma hasta dos veces y el máximo total es 25. Quedar entre los tres primeros da puntos extra. Si tu deporte no está en la lista, lo deciden entre los cuatro.</p>`,
    `<div class="wv wp">${[['flag', 'Propones la competencia'], ['group', 'Los cuatro la aprueban'], ['cam', 'Subes tu foto'], ['check', 'Alguien la revisa y suma']].map((x, i) => `<div style="--i:${i}">${orb(x[0])}<b>${x[1]}</b></div>`).join('')}</div><h2>Para que una competencia cuente</h2><p>Los cuatro ven las mediciones, los retos y los puntos de todos. Sin foto, los puntos quedan por confirmar.</p>`,
    `<div class="wv">${orb('plane', 'xl')}<div class="wz"><div><small>Quien gana paga</small><b class="num">$0</b></div><div><small>Los otros tres</small><b class="num">$${Math.round(c.flight / 3)}</b><small>cada uno, además de su vuelo</small></div></div></div><h2>El premio: tu vuelo a Río</h2><p>El viaje es del ${day(c.tripFrom)} al ${day(c.tripTo)}. El valor está por confirmar. Quien se retira pierde y paga su parte.</p>`,
    `${im('ciudad-3')}<div class="wv w3">${[['check', 'Vota los dos acuerdos', 'go:reglas'], ['up', 'Elige tu objetivo', 'go:meta'], ['flag', 'Mira las competencias', 'evGo']].map((x, i) => `<button data-act="wgo:${x[2]}">${orb(x[0])}<b>${i + 1}. ${x[1]}</b>${ic('next')}</button>`).join('')}</div><h2>Ya puedes empezar</h2><p>Estos son tus tres primeros pasos. Puedes volver a ver esta bienvenida en Conoce el reto.</p>`,
  ];
}
DLG.bienvenida = () => {
  const l = slides();
  return { t: 'Bienvenida al reto', cls: 'welc', after: welStart, b: `<div class="wtop"><div class="wdots" aria-hidden="true">${l.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><button class="link" data-act="wend">Saltar</button></div>
    <div class="wtrack" id="wtrack" tabindex="0" aria-label="Bienvenida, desliza para avanzar">${l.map((x, i) => `<section class="wsl ${i ? '' : 'on'}" aria-label="${i + 1} de ${l.length}">${x}</section>`).join('')}</div>
    <div class="wnav"><button class="btn soft" data-act="wmove:-1" id="wprev" hidden>Atrás</button><button class="btn" data-act="wmove:1" id="wnext">Siguiente</button></div>` };
};
function welStart() {
  const t = $('#wtrack'), sl = [...t.children], dots = [...$('.wdots').children]; mem.set('bienvenida', '1'); S.wi = 0;
  const mark = i => { if (i === S.wi) return; S.wi = i; sl.forEach((x, j) => { x.classList.toggle('on', j === i); x.inert = j !== i; }); dots.forEach((x, j) => x.classList.toggle('on', j <= i)); $('#wprev').hidden = !i; $('#wnext').textContent = i === sl.length - 1 ? 'Entrar a la app' : 'Siguiente'; };
  sl.forEach((x, j) => { x.inert = !!j; }); t.scrollLeft = 0; t.focus({ preventScroll: true });
  t.addEventListener('scroll', () => mark(Math.max(0, Math.min(sl.length - 1, Math.round(t.scrollLeft / t.clientWidth)))), { passive: true });
}
/* Se abre sola una vez por dispositivo, también a quienes ya habían entrado */
const welcome = () => { if (S.me && S.status !== 'loading' && S.status !== 'key' && !mem.get('bienvenida') && !dlg.open) openDlg('bienvenida'); };
DLG.event = id => { const e = EV.find(x => x.id === id); return e && { t: h(e.name), b: evBody(e) }; };
DLG.cut = () => { const c = cfg(); return { t: 'Fecha de corte', b: `<form id="fx" class="form"><p class="w s">Es el día de la última valoración y del cierre de puntos. Al cambiarla se actualiza en toda la app para los cuatro.</p>${field('x-date', 'Fecha de corte', c.finalDate, { type: 'date', req: 1, x: `min="${c.initTo}" max="${c.tripFrom}"` })}<label class="chk w"><input type="checkbox" id="x-set" ${c.finalSet ? 'checked' : ''}><span>Los cuatro ya la confirmamos</span></label><p class="err w" id="ferr" role="alert"></p><div class="row w"><button class="btn">Guardar fecha</button></div></form>` }; };
function openDlg(name, arg, vals) {
  S.fromEv = null; S.evAsk = false;
  const d = DLG[name](arg); if (!d) return; S.dlg = { name, arg };
  dlg.className = d.cls || (d.wide ? 'wide' : '');
  dlg.innerHTML = `<div class="dh"><h2 id="dt">${d.t}</h2>${name === 'who' && !S.me ? '' : `<button class="x" data-act="close" aria-label="Cerrar">${ic('x')}</button>`}</div><div class="db">${d.b}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; files = [];
  if (vals) for (const [k, v] of vals) { const e = document.getElementById(k); if (e && e.type !== 'file') { if (e.type === 'checkbox') e.checked = v; else e.value = v; if (k === 'a-disc') actInfo(); } }
  d.after?.();
}
/* ---------- asistente: registrar datos escribiendo. js/chat.js lee la frase; aquí se muestra y se guarda solo al confirmar ---------- */
const QEX = ['De cintura tengo 82', '19,9 % de grasa y 62 kg de masa sin grasa', 'Mi meta es 16 % de grasa', 'Corrí un 5K ayer', '¿Cuántos puntos tengo?', '¿Cuánto falta para el corte?'];
const ARTI = { bf: 'tu grasa', ffm: 'tu masa sin grasa', waist: 'tu cintura', fold: 'tu pliegue', weight: 'tu peso' }, QSRC = { bf: 'bia', ffm: 'bia', weight: 'bia', waist: 'waist', fold: 'fold' };
const bot = (t, x) => { (S.chat ||= []).push({ t, ...x }); };
const phaseFor = d => { const c = cfg(); return d >= c.finalFrom ? 'final' : bodyOf(S.me).ini ? 'control' : d >= c.initFrom ? 'inicial' : 'preliminar'; };
const draftDoc = d => raw.measurements.find(m => m.pid === S.me && m.phase === d.phase && (m.date === d.date || d.phase === 'inicial'));
const KS = ['bf', 'ffm', 'weight', 'waist', 'fold'], nums = l => l.map(n => fmt(n, 2)).join(', ');
/* Junta lo escrito con la medición de ese día, si ya existe */
function draftMeasure(d) {
  const old = draftDoc(d), o = old?.readings || {}, had = o.bia?.length ? o.bia : old && ['weight', 'bf', 'ffm'].some(k => old[k] != null) ? [{ weight: old.weight, bf: old.bf, ffm: old.ffmDerived ? null : old.ffm }] : [];
  const B = ['weight', 'bf', 'ffm'], len = Math.max(had.length, ...B.map(k => d.vals[k]?.length || 0)), touch = B.some(k => d.vals[k]);
  const bia = Array.from({ length: Math.min(3, len) }, (_, i) => ({ i, ...Object.fromEntries(B.map(k => [k, (d.vals[k] ? d.vals[k][i] : had[i]?.[k]) ?? null])) })), l = k => (d.vals[k] || (o[k]?.length ? o[k] : old?.[k] != null ? [old[k]] : [])).slice(0, 3);
  const { used, n, ...v } = sumRead(touch ? bia : had.map((r, i) => ({ i, ...r })), l('waist'), l('fold')), src = { ...old?.src }; for (const k in d.vals) src[QSRC[k]] ||= lastSrc(QSRC[k]) || (QSRC[k] === 'bia' ? 'RENPHO' : TOOL[QSRC[k]]);
  const { id, ...rest } = old || { seq: Date.now(), files: [], evaluator: '', smm: null, visceral: null, seg: {} };
  return { old, m: { ...rest, ...v, src, pid: S.me, date: d.date, phase: d.phase, verified: false } };
}
function draftCard() {
  const d = S.draft; if (!d) return '';
  if (d.kind === 'goal') { const b = bodyOf(S.me), G = goalPoints(b.ini || b.base, { ...person(S.me).goals, ...d.vals }); return `<section class="dr6"><small>Mis objetivos</small><ul>${Object.entries(d.vals).map(([k, v]) => `<li><span>${METRICS[k].short}</span><b>${fmt(v, 2)} ${METRICS[k].unit}</b><small>${b.latest?.[k] != null ? `Hoy: ${fmt(b.latest[k], 2)} ${METRICS[k].unit}` : 'Todavía no está medida'}</small></li>`).join('')}</ul>${G.n ? `<p class="s">Con todos tus objetivos sumarías ${fmt(G.sum, 2)} de ${G.of} puntos.</p>` : ''}<div class="row">${btn('Guardar objetivo', 'qsave', 'sm', 'check')}${btn('No guardar', 'qno', 'sm soft')}</div><p id="ferr" class="err" role="alert"></p></section>`; }
  if (d.kind === 'activity') { const c = Catalog.byKey(d.key); return `<section class="dr6"><small>Reto deportivo</small><ul><li><span>${h(d.name || 'Actividad')}</span><b>${c ? pts(c.base) : 'Por elegir'}</b><small>${d.date ? fullDate(d.date) : 'Falta la fecha'}</small></li></ul><p class="s">Revisa los datos y envíalo al grupo. Suma cuando los cuatro lo aprueben y subas tu foto.</p><div class="row">${btn('Completar y proponer', 'qform', 'sm')}${btn('No registrar', 'qno', 'sm soft')}</div></section>`; }
  const { old, m } = draftMeasure(d), few = (d.phase === 'inicial' || d.phase === 'final') && [m.readings.bia.filter(r => r.bf != null).length, m.readings.waist.length, m.readings.fold.length].some(n => n < 3);
  return `<section class="dr6"><small>${old ? `Se agrega a tu medición del ${day(old.date)}` : 'Medición nueva'}</small><ul>${KS.filter(k => d.vals[k]).map(k => `<li><span>${METRICS[k].short}</span><b>${nums(d.vals[k])} ${METRICS[k].unit}</b><small>${h(m.src[QSRC[k]])}${d.vals[k].length > 1 && m[k] != null ? `. Vale ${fmt(m[k], 2)}` : ''}${old?.[k] != null ? `. Reemplaza ${fmt(old[k], 2)}` : ''}</small></li>`).join('')}</ul>
    <div class="q6"><label>Fecha<input type="date" id="q-date" value="${d.date}" max="${today()}"></label><div class="chips wrap5" role="group" aria-label="Tipo de medición">${Object.entries(PHASE).map(([k, v]) => `<button data-act="qphase:${k}" aria-pressed="${k === d.phase}">${v}</button>`).join('')}</div></div>
    ${few ? `<p class="s warnt">La ${d.phase} necesita tres lecturas de grasa, cintura y pliegue para dar puntos. Puedes guardar lo que tienes y agregar el resto después.</p>` : ''}<div class="row">${btn('Guardar', 'qsave', 'sm', 'check')}${btn('Corregir', 'qform', 'sm soft')}${btn('No guardar', 'qno', 'sm soft')}</div><p id="ferr" class="err" role="alert"></p></section>`;
}
DLG.chat = () => { if (!S.chat) bot(`Hola, ${h(person(S.me).name)}. Escríbeme una medida, un objetivo o un reto y lo preparo. Nada se guarda hasta que lo confirmes.`); return { t: 'Asistente', cls: 'chat6', b: `<div id="qlog" class="log6" role="log" aria-live="polite"></div><form id="fq" class="in6"><input id="q-in" autocomplete="off" enterkeyhint="send" maxlength="240" placeholder="Ej.: de cintura tengo 82" aria-label="Escribe tu mensaje"><button class="btn" aria-label="Enviar">${ic('send')}</button></form>`, after: chatDraw }; };
function chatDraw() {
  const l = $('#qlog'); if (!l) return; const last = S.chat[S.chat.length - 1];
  l.innerHTML = S.chat.slice(-30).map(m => `<p class="${m.me ? 'me' : ''}">${m.t}</p>${m === last && m.opts ? `<div class="chips wrap5">${m.opts.map(o => `<button data-act="${o[1]}">${o[0]}</button>`).join('')}</div>` : ''}`).join('') + draftCard() + (S.draft || S.chat.length > 1 ? '' : `<div class="chips wrap5">${QEX.map((q, i) => `<button data-act="qsay:${i}">${q}</button>`).join('')}</div>${btn('Subir el PDF o la foto del informe', 'dlg:measure', 'sm soft', 'file')}<p class="s">También puedes dictar con el micrófono de tu teclado. Reconoce frases sencillas como estas; no usa inteligencia artificial ni envía lo que escribes a otro servicio.</p>`);
  dlg.scrollTop = dlg.scrollHeight;
}
const chatDrop = t => { S.draft = null; S.qask = S.qnum = null; bot(t); };
function chatUse(vals, x = {}) {
  const keep = S.draft?.kind === 'measure' ? S.draft : null, date = x.date || keep?.date || today(); S.qask = null;
  S.draft = { kind: 'measure', vals: { ...keep?.vals, ...vals }, date, phase: x.phase || (x.date ? phaseFor(date) : keep?.phase) || phaseFor(date) };
  const long = Object.entries(vals).find(q => q[1].length > 3); if (long) S.draft.vals[long[0]] = long[1].slice(0, 3);
  bot(long ? 'Son tres lecturas como máximo, así que tomé las tres primeras. Revisa y confirma:' : 'Esto fue lo que entendí. Revisa y confirma:');
}
async function chatSay(t) {
  S.chat.push({ me: 1, t: h(t) }); const low = t.toLowerCase().trim(), T = today(), r = Chat.parse(t, T), HELP = 'Puedo registrar tus medidas, tus objetivos y tus retos, y decirte cómo vas. Prueba así:', ex = QEX.map((q, i) => [q, 'qsay:' + i]), none = !['measure', 'goal', 'activity'].includes(r.kind);
  if (S.draft && none && /^(s[ií]|ok|okay|dale|listo|confirm\w*|gu[aá]rd\w*|agr[eé]ga\w*|correcto|de una)(?![\wáéíóúñ])/.test(low)) { if (S.draft.kind === 'activity') return ACT.qform(); try { await chatSave(); } catch (e) { bot(h(e.message)); chatDraw(); } return; }
  if (S.draft && none && /^(no|cancel\w*|borra\w*|olv[ií]da\w*)(?![\wáéíóúñ])/.test(low)) { ACT.qno(); return; }
  if (r.kind === 'measure') {
    if (r.odd.length) { const k = r.odd[0]; bot(`${fmt(r.vals[k][0], 2)} ${METRICS[k].unit} no parece posible para ${ARTI[k]}. Escríbelo otra vez.`); S.qask = k; }
    else if (r.date > T) bot('Esa fecha todavía no llega. Dime cuándo te mediste.');
    else chatUse(r.vals, r);
  } else if (r.kind === 'number') {
    if (S.qask) { const k = S.qask, [lo, hi] = Chat.RANGE[k]; if (r.nums.some(n => n < lo || n > hi)) bot(`Ese número no parece posible para ${ARTI[k]}. Escríbelo otra vez.`); else chatUse({ [k]: r.nums }, r); }
    else if (!KS.some(k => r.nums.every(n => n >= Chat.RANGE[k][0] && n <= Chat.RANGE[k][1]))) bot('No entendí esa frase. Prueba con una como estas:', { opts: ex });
 else { S.qnum = r.nums; bot(`¿De qué medida es ${nums(r.nums)}?`, { opts: KS.filter(k => r.nums.every(n => n >= Chat.RANGE[k][0] && n <= Chat.RANGE[k][1])).map(k => [METRICS[k].short, 'qset:' + k]) }); }
  } else if (r.kind === 'goal') {
    const b = bodyOf(S.me).latest || {}, vals = {}; let bad = ''; for (const [k, l] of Object.entries(r.vals)) { if (k === 'weight') { bad = 'El peso no da puntos en el reto, así que no tiene objetivo. Puedes ponerlo en grasa, masa sin grasa, cintura o pliegue.'; continue; } const v = r.rel[k] ? b[k] == null ? null : r1(b[k] + r.rel[k] * l[0]) : l[0], [lo, hi] = Chat.RANGE[k]; if (v == null) bad = `Todavía no tengo ${ARTI[k]} de hoy para hacer esa cuenta. Dime a cuánto quieres llegar.`; else if (v < lo || v > hi) bad = `${fmt(v, 2)} ${METRICS[k].unit} no parece posible para ${ARTI[k]}. Escríbelo otra vez.`; else vals[k] = v; }
    if (Object.keys(vals).length) { S.draft = { kind: 'goal', vals: { ...(S.draft?.kind === 'goal' ? S.draft.vals : {}), ...vals } }; bot('Este sería tu objetivo. Revisa y confirma:'); } else bot(bad || HELP);
  } else if (r.kind === 'activity') { S.draft = { kind: 'activity', key: r.key, name: r.name, detail: r.detail, date: r.date }; bot('Preparé este reto:'); }
  else if (r.kind === 'when' && S.draft?.kind === 'measure') { if (r.date > T) bot('Esa fecha todavía no llega.'); else { if (r.date) S.draft.date = r.date; S.draft.phase = r.phase || phaseFor(S.draft.date); bot('Cambiado. Revisa y confirma:'); } }
  else if (r.kind === 'points') { const x = standings().find(q => q.p.id === S.me), b = x.b.sc?.total || 0; bot(`Tienes <b>${fmt(Rules.r2(b + x.t.sum), 2)} de 100 puntos</b>: ${fmt(b, 2)} por tus medidas y ${x.t.sum} por deportes${x.t.wait ? `, de los que ${x.t.wait} están por confirmar` : ''}.${x.b.sc ? '' : ` ${x.b.why}.`}`); }
  else if (r.kind === 'cut') { const c = cfg(); bot(`El corte es el ${fullDate(c.finalDate)}${c.finalSet ? '' : ', fecha provisional'}. Faltan ${leftText(c.finalDate)}.`); }
  else if (r.kind === 'key') bot('¿Qué medida quieres registrar?', { opts: KS.map(k => [METRICS[k].short, 'qask:' + k]) });
  else bot(r.kind === 'help' ? HELP : S.draft ? 'No entendí eso. Puedes confirmar o corregir lo que está abajo.' : 'No entendí esa frase. Prueba con una como estas:', S.draft ? {} : { opts: ex });
  chatDraw();
}
async function chatSave() {
  const d = S.draft; if (!d) return;
  if (d.kind === 'goal') { await saveGoals(d.vals); chatDrop('Guardado en Mis objetivos.'); }
  else {
    const { old, m } = draftMeasure(d), e = Object.values(Rules.validateMeasure(m)); for (const b of m.readings.bia) Object.values(Rules.validateMeasure({ ...b, date: 'x' })).forEach(t => e.includes(t) || e.push(t)); if (e.length) throw new Error(e.join(' '));
    await put('measurements', old?.id || Store.uid(), m); log(`${old ? 'editó' : 'registró'} una medición ${PHASE[m.phase].toLowerCase()} del ${day(m.date)}`); chatDrop(`Guardado: ${KS.filter(k => d.vals[k]).map(k => `${METRICS[k].short.toLowerCase()} ${fmt(m[k], 2)} ${METRICS[k].unit}`).join(', ')}, ${fullDate(m.date)}. ¿Algo más?`);
  }
  chatDraw();
}
const chatForm = () => {
  const d = S.draft; if (d.kind === 'activity') { const c = Catalog.byKey(d.key); return ['activity', '', [['a-name', d.name], ...(c ? [['a-disc', c.discipline], ['a-key', c.key]] : []), ...(d.date ? [['a-date', d.date]] : []), ['a-detail', d.detail]]]; }
  const { old, m } = draftMeasure(d), v = [['m-phase', d.phase], ['m-date', d.date]]; m.readings.bia.forEach((b, i) => ['weight', 'bf', 'ffm'].forEach(k => b[k] != null && v.push([`m-${k}${i}`, b[k]]))); ['waist', 'fold'].forEach(k => m.readings[k].forEach((x, i) => v.push([`m-${k}${i}`, x]))); return ['measure', old?.id, v];
};
const closeDlg = () => { S.dlg = null; if (dlg.open) dlg.close(); };
dlg.addEventListener('cancel', e => { if (!S.me && S.status !== 'key') e.preventDefault(); }); dlg.addEventListener('close', () => { S.dlg = null; if (!S.me && S.status !== 'key') openDlg('who'); });
let files = [];
const nv = id => { const e = document.getElementById(id), v = e?.value.trim(); return v ? parseFloat(v.replace(',', '.')) : null; };
/* Lectura oficial: informe con la grasa del medio; mediana en cintura y pliegue */
const sumRead = (bia, w, f) => {
  const s = bia.filter(r => r.bf != null), use = Rules.officialBia(bia) || {}; let ffm = use.ffm ?? null, derived = false;
  if (ffm == null && use.weight && use.bf) { ffm = Rules.r2(use.weight * (1 - use.bf / 100)); derived = true; }
  return { weight: use.weight ?? null, bf: use.bf ?? null, ffm, ffmDerived: derived, waist: Rules.median(w), fold: Rules.median(f), used: use.i, n: s.length, readings: { bia: bia.map(({ i, ...r }) => r), waist: w, fold: f } };
};
function readForm() {
  const bia = [0, 1, 2].map(i => ({ i, weight: nv('m-weight' + i), bf: nv('m-bf' + i), ffm: nv('m-ffm' + i) })).filter(r => r.weight != null || r.bf != null || r.ffm != null), l = k => [0, 1, 2].map(i => nv('m-' + k + i)).filter(v => v != null);
  return sumRead(bia, l('waist'), l('fold'));
}
function official() {
  const r = readForm(), ph = $('#m-phase').value, need = (ph === 'inicial' || ph === 'final') && [r.n, r.readings.waist.length, r.readings.fold.length].some(n => n < 3);
  [0, 1, 2].forEach(i => $('#m-u' + i).className = i === r.used && r.n > 1 ? 'used' : '');
  $('#m-off').innerHTML = `<dl class="sv">${['bf', 'ffm', 'waist', 'fold', 'weight'].map(k => `<div class="${r[k] == null ? '' : 'on'}"><dt>${METRICS[k].short}${k === 'weight' ? '<small>No da puntos</small>' : ''}</dt><dd class="num">${r[k] == null ? '<small>Falta</small>' : `${fmt(r[k], 2)} <small>${METRICS[k].unit}</small>`}</dd></div>`).join('')}</dl>${[r.ffmDerived && 'Masa sin grasa calculada con peso y % de grasa. Si el informe la trae, escríbela.', r.n === 2 && 'Con dos lecturas se toma la de menor grasa. Agrega la tercera.', need && 'Para dar puntos, la inicial y la final llevan tres lecturas de cada prueba.'].filter(Boolean).map(t => `<p class="s">${t}</p>`).join('')}`;
}
function actInfo() {
  const d = $('#a-disc').value, s = $('#a-key'), cur = s.value || s.dataset.v, it = Catalog.items.filter(i => i.discipline === d);
  const ask = S.evAsk && !cur;
  s.required = true; s.innerHTML = (ask ? '<option value="">Elige la más parecida</option>' : '') + it.map(i => `<option value="${i.key}" ${i.key === cur ? 'selected' : ''}>${i.modality}</option>`).join(''); const i = Catalog.byKey(s.value); if (!i) { $('#a-info').textContent = 'Esta competencia aún no tiene puntos definidos. Elige la modalidad más parecida: vale cuando los cuatro aprueban ese nivel.'; return; }
  const n = acts(S.me).filter(a => a.key === i.key && !['cancelada', 'rechazada'].includes(a.st.k) && a.id !== $('#fa').dataset.id).length;
  $('#a-info').textContent = `${Catalog.LEVELS[i.base][0]}: vale ${i.base} puntos. ${n >= 2 ? `Ya tienes ${n} de este tipo: ${i.type === 'competicion' ? 'esta solo sumaría si quedas entre los tres primeros.' : 'esta no sumaría.'}` : n ? 'Sería la segunda y última vez que te da puntos por participar.' : ''} ${i.note}`;
}

/* ---------- guardar ---------- */
/* Referencias a archivos dentro de los registros: photo, file y files[].id */
const fileRefs = (v, out = new Set()) => { const go = (x, k, up) => { if (typeof x === 'string') { if (k === 'photo' || k === 'file' || (k === 'id' && up === 'files')) x && out.add(x); } else if (Array.isArray(x)) x.forEach(y => go(y, k, up)); else if (x && typeof x === 'object') Object.entries(x).forEach(([q, y]) => go(y, q, k)); }; go(v); return [...out]; };
const swapRefs = (v, map) => { const refs = new Set(Object.keys(map)), go = (x, k, up) => typeof x === 'string' ? (refs.has(x) && (k === 'photo' || k === 'file' || (k === 'id' && up === 'files')) ? map[x] : x) : Array.isArray(x) ? x.map(y => go(y, k, up)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([q, y]) => [q, go(y, q, k)])) : x; return go(v); };
const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
const toast = t => { const e = $('#toast'); e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => e.textContent = '', 3800); };
const put = (c, id, v) => { const { id: _, ...o } = v; return store.set(c, id, JSON.parse(JSON.stringify(o))); };
const log = text => put('log', Store.uid(), { at: Date.now(), by: S.me, text: `${person(S.me).name} ${text}` }).catch(() => { });
async function busy(el, fn) { if (!store) return toast('Los datos aún se están abriendo.'); if (S.status !== 'ready' && el?.form?.id !== 'key') return toast(S.status === 'offline' ? 'Sin conexión. Intenta cuando vuelva el internet.' : 'Espera a que carguen los datos para guardar.'); if (el) el.disabled = true; try { await fn(); } catch (e) { const f = (dlg.open || S.status === 'key') && $('#ferr'); if (f) f.textContent = e.message; else toast(e.message); } finally { if (el) el.disabled = false; } }
async function shrink(file, max, square) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('No se pudo abrir esa imagen. Prueba con JPG o PNG.'); }), c = document.createElement('canvas');
  if (square) { const s = Math.min(img.width, img.height); c.width = c.height = Math.min(max, s); c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, c.width, c.height); }
  else { const k = Math.min(1, max / Math.max(img.width, img.height)); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); }
  return new Promise(r => c.toBlob(r, 'image/jpeg', .85));
}
const upload = async f => { const b = f.type.startsWith('image/') ? await shrink(f, store.mode === 'local' ? 900 : 1600) : f, id = await store.upload(b); if (!id) toast('El archivo no se pudo guardar aquí. Los datos sí.'); return id; };
const fill = (i, d) => { const s = (id, v) => { if (v != null) document.getElementById(id).value = v; };['weight', 'bf', 'ffm'].forEach(k => s('m-' + k + i, d[k])); if (d.waist != null && nv('m-waist0') == null) s('m-waist0', d.waist); if (d.fold != null && nv('m-fold0') == null) s('m-fold0', d.fold); s('m-smm', d.smm); s('m-visceral', d.visceral); s('m-date', d.date); if (d.src) s('m-src-bia', d.src); official(); };
async function importFile(file) {
  const msg = $('#m-msg'), say = t => { msg.hidden = false; msg.innerHTML = t; }; say('<p class="s">Leyendo el informe…</p>'); files.push(file);
  const slot = [0, 1, 2].find(i => ['weight', 'bf', 'ffm'].every(k => nv('m-' + k + i) == null)) ?? 2;
  try {
    const r = await Importer.read(file, t => say(`<p class="s">${t}</p>`)); if (!dlg.open || !$('#m-msg')) return; fill(slot, r.data);
    const got = Object.keys(r.data).filter(k => k !== 'date' && k !== 'src').length, d = r.data, miss = [['weight', 'peso'], ['bf', '% de grasa'], ['ffm', 'masa libre de grasa']].filter(([k]) => d[k] == null).map(x => x[1]), odd = !miss.length && Math.abs(d.weight * (1 - d.bf / 100) - d.ffm) > .15, u = r.image && URL.createObjectURL(r.image);
    say(`<p>${odd ? 'Se llenaron los datos, pero no cuadran entre sí: un número pudo leerse mal. Compáralos con el informe.' : !miss.length ? `Se llenó la lectura ${slot + 1}. Compara con el informe antes de guardar.` : got ? `Se llenó una parte. Falta: ${miss.join(', ')}. Míralo aquí y complétalo.` : 'No se pudieron leer los datos del archivo. Míralo aquí y cópialos.'}</p>${reader && r.image && miss.length ? `<div class="row" style="margin:10px 0">${btn('Leer con Claude', 'claude', 'sm line')}<small>Envía esta imagen a Claude con tu cuenta.</small></div>` : ''}${u ? `<details ${miss.length || odd ? 'open' : ''}><summary>Ver el informe</summary><img src="${u}" alt="Informe cargado" style="width:100%;border-radius:14px"></details>` : ''}`);
    importFile.img = r.image; importFile.slot = slot;
  } catch (e) { say(`<p class="err">${h(e.message || 'No se pudo leer el archivo.')} Puedes escribir los datos a mano.</p>`); }
}
const SUBMIT = {
  async fq() { const q = $('#q-in'), t = q.value.trim(); if (!t) return; q.value = ''; await chatSay(t); $('#q-in')?.focus(); },
  async fk() { const k = $('#n-key').value.trim(); checkKey(k, $('#n-key2').value.trim()); await store.rekey(k); closeDlg(); toast('Clave cambiada. Pásala al grupo.'); },
  async key() {
    const k = $('#k-key').value.trim(), code = setupCode();
    if (code) { checkKey(k, $('#k-key2').value.trim()); await store.create(code, k); history.replaceState(null, '', location.pathname); }
    await store.unlock(k);
  },
  async fp() {
    const f = [...document.querySelectorAll('[data-shot]')].filter(e => e.files[0]), date = $('#p-date').value; if (!f.length) throw new Error('Elige al menos una foto.'); if (date > today()) throw new Error('La fecha no puede ser futura.');
    let n = 0; for (const e of f) { const file = await store.upload(await shrink(e.files[0], store.mode === 'local' ? 700 : 1400)); if (!file) throw new Error('Tu acceso no permite subir fotos. Pide que te inviten como editor.'); await put('progress', Store.uid(), { pid: S.me, date, angle: e.dataset.shot, file, seq: Date.now() + n++ }); }
    S.pa = S.pb = null; S.film = false; closeDlg(); S.view = 'perfil'; S.prof = S.me; render(); toast(n > 1 ? 'Fotos guardadas' : 'Foto guardada');
  },
  async fm() {
    const id = S.dlg.arg, old = raw.measurements.find(x => x.id === id) || {}, r = readForm(), seg = {};
    for (const z of ['muscle', 'fat']) for (const u of ['kg', 'pct']) for (const [s] of SEG) { const v = nv(`m-${z}-${u}-${s}`); if (v != null) ((seg[z] ||= {})[u] ||= {})[s] = v; }
    const { used, n, ...v } = r, src = {}; for (const q of ['bia', 'waist', 'fold']) if (r.readings[q].length) src[q] = $('#m-src-' + q).value.trim(); const m = { ...v, src, pid: S.me, date: $('#m-date').value, phase: $('#m-phase').value, smm: nv('m-smm'), visceral: nv('m-visceral'), seg, seq: old.seq || Date.now(), files: old.files || [], verified: false, evaluator: old.evaluator || '' };
    const e = Object.values(Rules.validateMeasure(m)); if (m.date > today()) e.push('La fecha no puede ser futura.'); if (m.weight == null && m.bf == null && m.waist == null && m.fold == null) e.push('Escribe al menos una medida.');
    for (const b of m.readings.bia) Object.values(Rules.validateMeasure({ ...b, date: 'x' })).forEach(t => e.includes(t) || e.push(t));
    if (m.phase === 'inicial' && raw.measurements.some(x => x.pid === S.me && x.phase === 'inicial' && x.id !== id)) e.push('Ya tienes una inicial oficial. Edítala en el historial.');
    if (e.length) throw new Error(e.join(' '));
    for (const f of files) { const i = await upload(f); if (i) m.files = [...m.files, i]; } files = [];
    await put('measurements', id || Store.uid(), m); log(`${id ? 'editó' : 'registró'} una medición ${PHASE[m.phase].toLowerCase()} del ${day(m.date)}`); closeDlg(); toast('Medición guardada');
  },
  async fv(f) { const m = raw.measurements.find(x => x.id === f.dataset.id); await put('measurements', m.id, { ...m, evaluator: $('#v-ev').value.trim(), verified: true, verifiedBy: S.me, verifiedAt: Date.now() }); log(`verificó la medición de ${person(m.pid).name} del ${day(m.date)}`); closeDlg(); toast('Medición verificada'); },
  async fx() { const d = $('#x-date').value, c = cfg(); if (!d || d <= c.initTo || d >= c.tripFrom) throw new Error('Elige un día entre la primera medición y el viaje.'); const { id: _, ...o } = raw.config.find(x => x.id === 'edition') || {}; await put('config', 'edition', { ...o, finalDate: d, finalFrom: addDays(d, -1), finalSet: $('#x-set').checked }); log(`puso la fecha de corte el ${day(d)}`); closeDlg(); toast('Fecha de corte guardada'); },
  async fg() { const goals = {}; for (const k in METRICS) goals[k] = nv('g-' + k); const e = Object.values(Rules.validateMeasure({ ...goals, date: 'x' })); const height = nv('g-height'); if (height != null && (height < 120 || height > 230)) e.push('Escribe tu estatura en centímetros, por ejemplo 170.'); if (e.length) throw new Error(e.join(' ')); await put('participants', S.me, { ...doc(S.me), goals, height }); log('actualizó sus objetivos'); closeDlg(); toast('Objetivos guardados'); },
  async fa(f) {
    const id = f.dataset.id || Store.uid(), old = raw.activities.find(x => x.id === id), a = { ...(S.fromEv ? { event: S.fromEv } : old?.event ? { event: old.event } : {}), pid: S.me, name: $('#a-name').value.trim(), key: $('#a-key').value, date: $('#a-date').value, org: $('#a-org').value.trim(), detail: $('#a-detail').value.trim(), link: $('#a-link').value.trim(), rev: (old?.rev || 0) + 1, seq: old?.seq || Date.now(), ...(old?.reportedBy ? { reportedBy: old.reportedBy } : {}) };
    if (a.link && !/^https:\/\//.test(a.link)) throw new Error('El enlace debe empezar con https://');
    if (/^(DUA|ACUA)_/.test(a.key) && !a.detail) throw new Error('Duatlón y acuatlón no tienen distancias definidas. Escríbelas para que los cuatro aprueben el nivel.');
    const all = [[id, a], ...(old ? [] : ROSTER.filter(p => p.id !== S.me && $('#a-w-' + p.id)?.checked).map(p => [Store.uid(), { ...a, pid: p.id, reportedBy: S.me }]))];
    for (const [i, x] of all) { await put('activities', i, x); await put('approvals', `${i}_${S.me}`, { aid: i, pid: S.me, rev: a.rev, yes: true, date: today(), at: Date.now() }); }
    log(`${old ? 'editó' : 'agregó'} ${a.name}${all.length > 1 ? ` con ${all.slice(1).map(x => person(x[1].pid).name).join(' y ')}` : ''}`); closeDlg(); S.view = 'retos'; S.tab = 'registro'; S.filter = 'todos'; render(); toast('Reto enviado al grupo para aprobación');
  },
  async fr(f) {
    const a = raw.activities.find(x => x.id === f.dataset.id), c = Catalog.byKey(a.key), t = c.format === 'torneo', r = { outcome: t ? 'completed' : $('#r-out').value, link: $('#r-link').value.trim(), files: a.result?.files || (a.result?.file ? [{ id: a.result.file }] : []) };
    if (t) { r.planned = nv('r-planned'); r.played = nv('r-played'); if (![r.planned, r.played].every(Number.isInteger) || r.planned < 1 || r.played > r.planned) throw new Error('Los encuentros disputados no pueden superar los previstos.'); }
    if (c.type === 'competicion') { r.place = nv('r-place'); r.field = nv('r-field'); if (r.place != null && (!Number.isInteger(r.place) || r.place < 1 || !(r.field >= r.place))) throw new Error('Revisa el puesto y el número de competidores.'); }
    if (r.link && !/^https:\/\//.test(r.link)) throw new Error('El enlace debe empezar con https://');
    const up = []; for (const f of [...$('#r-file').files].slice(0, 5)) { const i = await upload(f); if (i) up.push({ id: i, ...(f.type === 'application/pdf' ? { pdf: true } : {}) }); }
    if (up.length) r.files = up; else if ($('#r-share')?.checked) r.files = photosOf(eventOf(a.id)).filter(x => x.a.id !== a.id).map(({ id, pdf }) => ({ id, ...(pdf ? { pdf } : {}) }));
    if (!r.link && !r.files.length) throw new Error('Sube una foto o pega un enlace como prueba.');
    await put('activities', a.id, { ...a, result: r, verifiedBy: null }); log(`registró el resultado de ${a.name}`); closeDlg(); toast('Listo. Ahora otra persona revisa la prueba.');
  },
};
const armed = (el, t) => { if (el.dataset.arm) return true; el.dataset.arm = 1; el.textContent = t; setTimeout(() => { if (el.isConnected) { delete el.dataset.arm; } }, 5000); return false; };
const ACT = {
  go(v) { S.view = v; if (v === 'meta') S.meta = null; S.ma = S.mb = null; if (v === 'cuerpo') S.who = S.me; if (v === 'perfil') { S.prof = S.me; S.film = false; } closeDlg(); render(); scrollTo(0, 0); }, dlg: (n, a) => openDlg(n, a), close: closeDlg,
  me(id) { S.me = id; S.who = id; mem.set('me', id); closeDlg(); render(); scrollTo(0, 0); welcome(); },
  wmove(n) { const t = $('#wtrack'), to = S.wi + +n; if (to >= t.children.length) return ACT.wend(); t.scrollTo({ left: to * t.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  wend() { mem.set('intro', '1'); closeDlg(); render(); scrollTo(0, 0); }, wgo(a, b) { mem.set('intro', '1'); closeDlg(); ACT[a](b); },
  wind(i) { document.querySelectorAll('.w5 button').forEach((x, j) => x.setAttribute('aria-pressed', j === +i)); $('#wind').textContent = WIND()[i][1]; }, who(id) { S.who = id; S.ma = S.mb = null; render(); }, prof(id) { S.view = 'perfil'; S.prof = id; S.film = false; S.pa = S.pb = S.ang = S.ma = S.mb = null; closeDlg(); render(); scrollTo(0, 0); }, mreal(v) { S.mreal = v === '1'; render(); }, playMorph(id) { const r = document.querySelector('[data-morph]'); if (!r) return; const t0 = performance.now(), go = () => { if (!r.isConnected) return; const t = Math.min(1, (performance.now() - t0) / 2200); r.value = t * 100; const q = morphPair(id); $('#mfig').innerHTML = morphFig(q, t); if (t < 1) requestAnimationFrame(go); }; go(); },
  see(id) { S.ma = S.mb = null; S.who = id; S.view = 'cuerpo'; render(); scrollTo(0, 0); },
  bodyMode(v) { S.bodyMode = v; render(); }, metric(v) { S.metric = v; render(); }, cmp(v) { S.cmp = v; render(); }, filter(v) { S.filter = v; render(); }, tab(v) { S.tab = v; render(); }, lvl(v) { S.lvl = v; render(); }, guideOf(v) { S.guide = v; render(); }, simTab(v) { S.simTab = v; render(); }, side(v) { S.side = v; render(); }, zone(v) { S.zone = v; render(); },
  reg() { S.tab = 'registro'; S.filter = 'todos'; ACT.go('retos'); }, level(n) { S.lvl = n; ACT.guide(); },
  guide() { S.tab = 'guia'; S.guide = S.me; ACT.go('retos'); }, simSport() { S.simTab = 'deporte'; ACT.go('simular'); },
  simAdd(k) { S.wz = { d: Catalog.byKey(k).discipline, key: k }; ACT.simSport(); },
  wzD(i) { S.wz = { d: Catalog.disciplines[i].name }; simDraw(); }, wzK(k) { S.wz.key = k; simDraw(); }, wzR(r) { sim.ev.push({ key: S.wz.key, r }); S.wz = { done: true }; simDraw(); }, wzNew() { S.wz = null; simDraw(); }, wzBack() { S.wz = S.wz.key ? { d: S.wz.d } : null; simDraw(); },
  propose(k) { openDlg('activity', undefined, [['a-disc', Catalog.byKey(k).discipline], ['a-key', k]]); },
  conoce(k) { S.part = k; S.view = 'conoce'; mem.set('intro', '1'); closeDlg(); render(); scrollTo(0, 0); },
  vote: (r, y, el) => busy(el, async () => { await put('votes', `${r}_${S.me}`, { rule: r, pid: S.me, yes: y === '1', at: Date.now() }); log(`votó ${y === '1' ? 'sí' : 'no'} a "${Rules.PROPOSALS.find(p => p.id === r).title}"`); }),
  appr: (id, y, el) => busy(el, async () => { const a = raw.activities.find(x => x.id === id); await put('approvals', `${id}_${S.me}`, { aid: id, pid: S.me, rev: a.rev, yes: y === '1', date: today(), at: Date.now() }); log(`${y === '1' ? 'aprobó' : 'rechazó'} ${a.name}`); }),
  apprAll: (id, _, el) => busy(el, async () => { const i = ROSTER.findIndex(x => x.id === S.me), l = eventOf(id).filter(a => a.st.k === 'propuesta' && !a.st.votes[i]); for (const a of l) await put('approvals', `${a.id}_${S.me}`, { aid: a.id, pid: S.me, rev: a.rev, yes: true, date: today(), at: Date.now() }); log(`aprobó ${l[0].name} de ${l.map(a => person(a.pid).name).join(', ')}`); toast('Aprobado'); }),
  profOf(v) { S.prof = v; S.film = false; S.pa = S.pb = S.ang = S.ma = S.mb = null; render(); }, ang(v) { S.ang = v; S.pa = S.pb = null; render(); }, film(v) { S.film = v === '1'; render(); }, shot(id) { S.film = false; S.pb = id; render(); },
  every: (v, _, el) => busy(el, () => put('participants', S.me, { ...doc(S.me), every: +v })),
  delShot: (id, _, el) => { if (armed(el, '¿Seguro?')) busy(el, async () => { await store.del('progress', id); toast('Foto quitada'); }); },
  ics: (_, __, el) => busy(el, () => { const n = every(person(S.me)) * 7, d = nextShot(S.me), at = (!d || d < today() ? addDays(today(), 1) : d).replace(/-/g, ''); return store.save('recordatorio-foto.ics', new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ASCEND//Reto//ES', 'BEGIN:VEVENT', `UID:${Store.uid()}@ascend`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${at}T120000Z`, 'DURATION:PT10M', `RRULE:FREQ=DAILY;INTERVAL=${n};UNTIL=${cfg().finalDate.replace(/-/g, '')}T235959Z`, 'SUMMARY:Subir mi foto de progreso', 'DESCRIPTION:Misma ropa\\, mismo lugar y misma luz.', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Subir mi foto de progreso', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' })); }),
  saveFilm: (_, __, el) => busy(el, async () => { if (!Progress.canRecord()) throw new Error('Este navegador no puede crear el video. Prueba en Chrome.'); const t = el.innerHTML; el.textContent = 'Creando el video…'; try { const r = await reelOf(S.me, curAng()); if (r.length < 2) throw new Error('Hacen falta dos fotos.'); const v = await Progress.record(r, person(S.me).name, document.createElement('canvas')); await store.save(`mi-progreso.${v.ext}`, v.blob); } finally { el.innerHTML = t; } }),
  saveCard: (_, __, el) => busy(el, async () => { const l = shots(S.me).filter(x => x.angle === curAng()), [a, b] = pair(l), r = await reelOf(S.me, curAng()), f = x => r.find(q => q.id === x.id); if (!f(a) || !f(b)) throw new Error('No se pudo abrir una de las fotos.'); const m0 = near(S.me, a.date), m1 = near(S.me, b.date), rows = m0 && m1 && m0.id !== m1.id ? ['bf', 'ffm', 'waist'].filter(k => m0[k] != null && m1[k] != null).map(k => [METRICS[k].short, delta(m0[k], m1[k], k), `${fmt(m0[k])} a ${fmt(m1[k])} ${METRICS[k].unit}`]) : []; await store.save('antes-y-despues.jpg', await Progress.card(f(a), f(b), person(S.me).name, rows)); }),
  evGo() { S.tab = 'eventos'; S.evKind = ''; ACT.go('retos'); }, rail(n, _, el) { const u = el.parentElement.querySelector('ul'); u.scrollBy({ left: +n * u.clientWidth * .85, behavior: 'smooth' }); }, metaSave: (_, __, el) => busy(el, async () => { const d = doc(S.me); await put('participants', S.me, { ...d, goals: { ...d.goals, ...S.meta } }); S.meta = null; log('actualizó sus objetivos'); toast('Objetivo guardado'); render(); }), evKind(k) { S.evKind = k || ''; render(); }, simBody() { S.simTab = 'total'; ACT.go('simular'); },
  evAdd(id, i) { const e = EV.find(x => x.id === id), o = e.opts[+i], c = o && Catalog.byKey(o.k); S.fromEv = id; openDlg('activity', '', [['a-name', e.name], ['a-disc', c?.discipline || e.disc || e.kind], ...(c ? [['a-key', c.key]] : []), ['a-date', e.date], ['a-org', e.org], ['a-detail', o?.t || ''], ['a-link', e.link || '']]); $('#a-key').value = c?.key || ''; $('#a-key').dataset.v = c?.key || ''; S.fromEv = id; S.evAsk = !c; actInfo(); },
  evIcs: (id, _, el) => busy(el, () => { const e = EV.find(x => x.id === id), T = x => String(x || '').replace(/([,;\\])/g, '\\$1'); return store.save('competencia.ics', new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ASCEND//Reto//ES', 'BEGIN:VEVENT', `UID:${e.id}@ascend`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(e.end || e.date, 1).replace(/-/g, '')}`, `SUMMARY:${T(e.name)}`, `LOCATION:${T(e.city)}`, ...(e.link ? [`URL:${e.link}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')], { type: 'text/calendar' })); }),
  cmpGo() { ACT.go('cuerpo'); $('.race,.vs')?.closest('.card').scrollIntoView(); },
  verify: (id, _, el) => { if (armed(el, 'Vi la evidencia, confirmar')) busy(el, async () => { const a = raw.activities.find(x => x.id === id); await put('activities', id, { ...a, verifiedBy: S.me, verifiedAt: Date.now() }); log(`revisó y confirmó ${a.name} de ${person(a.pid).name}`); if (S.dlg?.name === 'photo') closeDlg(); toast('Puntos confirmados'); }); },
  delM: (id, _, el) => { if (armed(el, 'Toca otra vez para eliminar')) busy(el, async () => { const m = raw.measurements.find(x => x.id === id); await store.del('measurements', id); log(`eliminó su medición del ${day(m.date)}`); closeDlg(); toast('Medición eliminada'); }); },
  cancelA: (id, _, el) => { if (armed(el, 'Toca otra vez para cancelar')) busy(el, async () => { const a = raw.activities.find(x => x.id === id); await put('activities', id, { ...a, cancelled: true }); log(`canceló ${a.name}`); closeDlg(); }); },
  withdraw: (_, __, el) => { if (armed(el, 'Toca otra vez para confirmar')) busy(el, async () => { const w = !person(S.me).withdrawn; await put('participants', S.me, { ...doc(S.me), withdrawn: w }); log(w ? 'se retiró del reto' : 'volvió al reto'); closeDlg(); }); },
  simSave: (_, __, el) => busy(el, async () => { const g = simGoals(); if (!Object.keys(g).length) throw new Error('Escribe primero tus medidas de hoy.'); await saveGoals(g); toast('Guardado en Mis objetivos'); simOut(); }),
  simReset() { mem.set('sim:' + S.me, ''); sim = null; S.wz = null; simDraw(); }, simClear(k) { sim.a[k] = sim.b[k] = null; simDraw(); $('#s-a-' + k).focus(); }, simDel(i) { sim.ev.splice(i, 1); if (S.wz?.done) S.wz = null; simDraw(); },
  claude: (_, __, el) => busy(el, async () => { el.textContent = 'Leyendo…'; try { const d = await reader(importFile.img); fill(importFile.slot, d); el.textContent = Object.keys(d).length ? 'Listo, revisa los datos' : 'No encontró datos'; } catch { el.textContent = 'No se pudo leer'; } }),
  qsay: (i, _, el) => busy(el, () => chatSay(QEX[+i])), qset(k) { const d = S.qnum; S.qnum = null; chatUse({ [k]: d }); chatDraw(); }, qask(k) { S.qask = k; bot(`¿Cuánto marcó ${ARTI[k]}, en ${METRICS[k].unit}? Escribe solo el número.`); chatDraw(); $('#q-in').focus(); },
  qsave: (_, __, el) => busy(el, chatSave), qno() { chatDrop('Listo, no guardé nada.'); chatDraw(); }, qform() { const f = chatForm(); S.draft = null; openDlg(...f); }, qphase(v) { S.draft.phase = v; chatDraw(); },
  phone(k) { S.phone = k; ACT.step(0); }, step(i) { S.step = +i; const t = dlg.querySelector('.tut'); if (!t) return openDlg('install'); const x = document.createElement('div'); x.innerHTML = DLG.install().b; t.replaceWith(x.firstElementChild); dlg.querySelector('.tut-btns .btn:last-child').focus({ preventScroll: true }); },
  lock: (_, __, el) => { if (armed(el, 'Toca otra vez para salir')) store.lock(); },
  /* La copia lleva también las fotos y PDF, para poder pasarla a otra base */
  export: (_, __, el) => busy(el, async () => {
    const files = {}, lost = [], t = el.textContent; el.textContent = 'Preparando la copia…';
    try { for (const id of fileRefs(raw)) { const b = await fetch(Store.fileUrl(id)).then(r => r.ok ? r.blob() : null).catch(() => null); if (b) files[id] = await dataUrl(b); else lost.push(id); } await store.save(`ascend-${today()}.json`, JSON.stringify({ app: 'ascend-challenge', version: 2, data: raw, files })); } finally { el.textContent = t; }
    toast(lost.length ? `Copia lista, pero faltaron ${lost.length} archivos que no se pudieron leer.` : `Copia lista, con ${Object.keys(files).length} archivos.`);
  }),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; e.preventDefault(); const [a, x, y] = b.dataset.act.split(':'); y === undefined ? ACT[a](x, undefined, b) : ACT[a](x, y, b); });
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) (S.open ||= new Set())[e.target.open ? 'add' : 'delete'](k); }, true);
/* Si una foto no carga, se cambia por la del deporte; si tampoco, queda el fondo de color */
document.addEventListener('error', e => { const t = e.target; if (!t.dataset || !('alt' in t.dataset)) return; if (t.dataset.alt && t.getAttribute('src') !== t.dataset.alt) t.src = t.dataset.alt; else t.style.opacity = 0; t.dataset.alt = ''; }, true);
document.addEventListener('submit', e => { e.preventDefault(); busy(e.submitter, () => SUBMIT[e.target.id](e.target)); });
document.addEventListener('input', e => {
  if (e.target.dataset.try) { const i = INDI().find(x => x.id === e.target.dataset.try); (S.tryv ||= {})[i.id] = +e.target.value; $('#try-' + i.id).innerHTML = tryOut(i); return; }
  if (e.target.dataset.morph) { const q = morphPair(e.target.dataset.morph); if (q) $('#mfig').innerHTML = morphFig(q, e.target.value / 100); return; }
  if ('ba' in e.target.dataset) e.target.parentElement.style.setProperty('--k', e.target.value + '%');
  const t = e.target; if (t.dataset.sb) { const v = parseFloat(t.value); sim.b[t.dataset.sb] = Number.isFinite(v) && v > 0 ? v : null; document.querySelectorAll(`[data-sb=${t.dataset.sb}]`).forEach(o => { if (o !== t) o.value = t.value; }); simOut(); }
  if (t.dataset.meta) { const k = t.dataset.meta; metaState()[k] = +t.value; $('#mt-' + k).innerHTML = metaRow(k); $('#mt-top').innerHTML = metaTop(); }
  if (/^g-(bf|ffm|waist|fold)$/.test(t.id)) $('#g-pts').innerHTML = goalLine(Object.fromEntries(SCORED.map(k => [k, nv('g-' + k)])));
  if (/^m-(weight|bf|ffm|waist|fold)\d$/.test(t.id)) official();
});
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.sa) { const v = parseFloat(t.value); if (v > 0) { sim.a[t.dataset.sa] = sim.b[t.dataset.sa] = v; simDraw(); } }
  if (t.id === 'q-date' && S.draft && t.value) { S.draft.date = t.value > today() && S.draft.kind === 'measure' ? today() : t.value; chatDraw(); }
  if (t.id === 'm-phase') official(); if (t.id === 'a-disc') { $('#a-key').value = ''; $('#a-key').dataset.v = ''; actInfo(); } if (t.id === 'a-key') actInfo();
  if (t.id === 'm-file' && t.files[0]) { importFile(t.files[0]); t.value = ''; }
  if ((t.id === 'g-photo' || t.id === 'p-photo') && t.files[0]) busy(t, async () => { const id = await store.upload(await shrink(t.files[0], 480, true)); if (!id) throw new Error('Tu acceso no permite subir fotos. Pide que te inviten como editor.'); await put('participants', S.me, { ...doc(S.me), photo: id }); if (t.id === 'g-photo') openDlg('goals'); toast('Foto actualizada'); });
  if (t.dataset.pick) { S[t.dataset.pick] = t.value; render(); }
  if ('share' in t.dataset) busy(t, () => put('participants', S.me, { ...doc(S.me), shareProgress: t.checked }));
  if (t.dataset.shot && t.files[0]) { const i = new Image(); i.src = URL.createObjectURL(t.files[0]); i.alt = ''; t.parentElement.querySelector('.pvw').replaceChildren(i); }
  if (t.id === 'r-file') $('#r-prev').replaceChildren(...[...t.files].map(f => { if (!f.type.startsWith('image/')) { const x = document.createElement('span'); x.className = 'tag'; x.textContent = f.name; return x; } const x = new Image(); x.src = URL.createObjectURL(f); x.alt = ''; return x; }));
  if ('import' in t.dataset && t.files[0]) busy(t, async () => { let j; try { j = JSON.parse(await t.files[0].text()); } catch { } t.value = ''; if (j?.app !== 'ascend-challenge') throw new Error('Ese archivo no es una exportación de esta app.'); let n = 0, k = 0, bad = 0; const map = {}, l = t.parentElement.firstChild, l0 = l.textContent;
    try {
      for (const c of Store.COLLS) for (const x of j.data[c] || []) if (/^[\w.-]{1,80}$/.test(x.id) && !raw[c].some(o => o.id === x.id)) {
        for (const id of fileRefs(x)) if (!(id in map) && typeof j.files?.[id] === 'string' && /^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(j.files[id])) { l.textContent = `Subiendo archivo ${k + 1}…`; const u = await store.upload(await (await fetch(j.files[id])).blob()); if (u) { map[id] = u; k++; } }
        const lost = fileRefs(x).filter(id => !(id in map) && !id.startsWith('data:')); bad += lost.length; await put(c, x.id, swapRefs(x, map)); n++;
      }
    } finally { l.textContent = l0; }
    toast(`${n} registros y ${k} archivos agregados. Lo que ya existía no cambió.${bad ? ` Faltaron ${bad} archivos.` : ''}`); });
});

/* ---------- pintar ---------- */
const NAV = [['inicio', 'Inicio', 'home'], ['cuerpo', 'Medidas', 'ruler'], ['retos', 'Retos', 'flag'], ['grupo', 'Ranking', 'cup'], ['simular', 'Simular', 'sim'], ['perfil', 'Mi perfil', 'user']];
function charts() {
  document.querySelectorAll('[data-chart]').forEach(el => {
    if (el.dataset.chart === 'trend') { const id = S.who || S.me, p = person(id); Charts.line(el, [{ name: p.name, color: p.color, pts: measures(id).filter(m => m[S.metric] != null).map(m => ({ x: m.date, y: m[S.metric] })) }], { goal: p.goals?.[S.metric] ?? null, unit: METRICS[S.metric].unit, to: cfg().finalDate }); }
    else Charts.line(el, people().map(p => ({ name: p.name, color: p.color, pts: measures(p.id).filter(m => m[S.cmp] != null).map(m => ({ x: m.date, y: m[S.cmp] })) })), { unit: METRICS[S.cmp].unit });
  });
}
let shown = '';
const checkKey = (a, b) => { if (a.length < 12) throw new Error('Usa al menos 12 caracteres.'); if (/^\d+$/.test(a) || new Set(a.toLowerCase()).size < 6) throw new Error('Esa clave es fácil de adivinar. Combina varias palabras.'); if (a !== b) throw new Error('Las dos claves no son iguales.'); };
const setupCode = () => /^#crear=([0-9a-f]{32})$/.exec(location.hash)?.[1];
function render() {
  document.documentElement.style.setProperty('--m', MOD[S.view]);
  main.classList.toggle('in', shown !== S.view + S.me); shown = S.view + S.me;
  $('#nav').innerHTML = NAV.map(([k, t, i]) => `<button ${k === 'perfil' ? 'class="deskonly"' : ''} data-act="go:${k}" ${S.view === k && (k !== 'perfil' || !S.prof || S.prof === S.me) ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span></button>`).join('');
  document.body.classList.toggle('gate', S.status === 'key');
  if (S.status === 'key') {
    if ($('#key')) return; if (dlg.open && S.dlg?.name !== 'install') closeDlg();
const made = setupCode(), box = (id, t, ac) => `<label class="w">${t}<input id="${id}" type="password" autocomplete="${ac}" required ${made ? 'minlength="12" maxlength="72"' : ''}></label>`;
    main.innerHTML = `<section class="card lockc"><svg class="logo" viewBox="0 0 786 106" role="img" aria-label="ASCEND"><use href="#logo" width="786" height="106"/></svg><h1>${made ? 'Crea la clave del grupo' : 'Entra al reto'}</h1><p>${made ? 'Es la clave que usarán los cuatro para entrar. Elige una frase larga que puedan recordar y guárdala: solo se crea una vez.' : 'Escribe la clave del grupo. Este dispositivo la recuerda y no la vuelve a pedir.'}</p><form id="key" class="form"><input type="text" name="username" autocomplete="username" value="ascend" hidden>${box('k-key', made ? 'Clave nueva, mínimo 12 caracteres' : 'Clave del grupo', made ? 'new-password' : 'current-password')}${made ? box('k-key2', 'Escríbela otra vez', 'new-password') : ''}<p id="ferr" class="err w" role="alert"></p><button class="btn w">${made ? 'Crear y entrar' : 'Entrar'}</button></form>${made ? '' : `<p class="s">¿No la tienes? Pídela en el grupo.</p>${btn('Cómo agregarla como app en tu iPhone', 'dlg:install', 'sm line')}`}</section>`; return;
  }
  if (S.status === 'loading' && LIVE.url && !S.me) { main.innerHTML = '<h1>ASCEND Challenge</h1><p class="s" style="margin-top:10px">Abriendo los datos del reto…</p>'; return; }
  if (!S.me || !person(S.me)) { S.me = null; if (!dlg.open) openDlg('who'); return; }
  welcome();
  const N = todo(S.me).length, v = VIEWS[S.view](), warn = { loading: 'Cargando los datos…', slow: 'Los datos tardan en llegar. Lo que ves puede estar desactualizado.', error: 'Se perdió la conexión con los datos. Vuelve a abrir la app.', offline: 'Sin conexión. Lo que ves puede estar desactualizado.' }[S.status];
  main.innerHTML = `<div class="top"><div><svg class="logo" viewBox="0 0 786 106" role="img" aria-label="ASCEND"><use href="#logo" width="786" height="106"/></svg><h1>${v.title}</h1><p class="s" style="margin-top:6px">${v.sub}</p></div>${v.act || ''}<div class="tools"><button class="x bell" data-act="dlg:notes" aria-label="Notificaciones: ${N} pendientes">${ic('bell')}${N ? `<i class="num">${N}</i>` : ''}</button><button class="mebtn" data-act="go:perfil" aria-label="Tu perfil">${av(person(S.me))}${person(S.me).photo ? '' : `<i>${ic('cam')}</i>`}</button></div></div>${warn ? `<p class="note" style="margin-bottom:16px">${warn}</p>` : ''}${store?.mode === 'local' && S.view === 'inicio' ? '<p class="note" style="margin-bottom:16px">Modo local: lo que registres queda solo en este navegador.</p>' : ''}<div class="grid">${v.html}</div>`;
  if (!$('#fab')) document.body.insertAdjacentHTML('beforeend', `<button id="fab" class="fab6" data-act="dlg:chat">${ic('chat')}<span>Asistente</span></button>`);
  v.after?.(); charts(); main.querySelectorAll('.chips').forEach(c => { const b = c.querySelector('[aria-pressed=true]'); if (b && c.scrollWidth > c.clientWidth) c.scrollLeft = b.offsetLeft - c.offsetLeft - 40; });
}
main.addEventListener('pointermove', e => { const c = e.target.closest('.card,.tile'); if (!c || e.pointerType === 'touch') return; const r = c.getBoundingClientRect(); c.style.setProperty('--x', e.clientX - r.left + 'px'); c.style.setProperty('--y', e.clientY - r.top + 'px'); });
let q; const later = () => { clearTimeout(q); q = setTimeout(() => { if (S.view === 'simular' && $('#simIn')?.childElementCount && S.status === 'ready' && !document.querySelector('main>.note')) return; render(); }, 40); };
addEventListener('resize', (() => { let w = innerWidth; return () => { if (innerWidth !== w) { w = innerWidth; charts(); } }; })());
setInterval(() => document.querySelectorAll('[data-left]').forEach(e => { e.textContent = leftText(e.dataset.left); }), 30000);

/* Si hay una versión nueva publicada, la app se actualiza sola al volver a abrirla, sin interrumpir a quien está escribiendo */
const build = document.querySelector('meta[name=build]')?.content; let looked = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || store?.mode !== 'cloud' || Date.now() - looked < 60000) return; looked = Date.now();
  const v = /name="build" content="(\w+)"/.exec(await fetch(location.pathname, { cache: 'no-store' }).then(r => r.text()).catch(() => ''))?.[1];
  if (v && v !== build && mem.get('build') !== v && !dlg.open && S.view !== 'simular') { mem.set('build', v); location.reload(); }
});

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ view: S.view, who: S.who, me: S.me, dlg: S.dlg && { ...S.dlg, vals: [...dlg.querySelectorAll('input[id]:not([type=file]),select[id]')].map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]) } }));
const boot = d => {
  if (VIEWS[d?.view]) S.view = d.view; if (d?.me) S.me = d.me; if (d?.who) S.who = d.who; render(); if (d?.dlg && S.me) openDlg(d.dlg.name, d.dlg.arg, d.dlg.vals);
  Store.open((c, docs) => { raw[c] = docs; later(); }, s => { if (S.status !== s) { S.status = s; later(); } }).then(s => { store = s; later(); });
  Importer.claudeReader().then(r => { reader = r; });
};
hot?.ready ? hot.ready(boot) : boot(hot?.data);
})();
