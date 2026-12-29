/* Figura corporal con la forma de cada persona.
   El dibujo de partida es un cuerpo en el valor estándar del equipo. Cada zona se ensancha o se afina según su músculo y su grasa:
   el ancho sale de la raíz del volumen, porque el largo no cambia, y la diferencia se amplía GAIN veces para que se vea.
   El mismo aumento vale para todos y para todas las fechas. Es un dibujo de referencia: no puntúa ni predice cómo se ve alguien. */
(function (root) {
  const GAIN = 3, ZONES = ['bi', 'bd', 't', 'pi', 'pd'];
  const DELT = 'M200 104C222 104 236 120 236 142C228 146 220 140 214 132C208 124 202 114 200 104Z', UPPER = 'M214 137C224 145 233 149 236 158C238 176 238 190 234 204C226 200 218 184 214 166Z', FORE = 'M225 208C232 212 240 208 243 206C250 226 252 250 249 284L238 286C230 260 225 236 225 208Z';
  const MUS = {
    front: { arm: [DELT, UPPER, FORE],
      torso: ['M152 92L164 91C172 98 186 100 196 104C184 108 166 108 152 107Z', 'M152 114C166 108 186 108 198 114C206 124 208 136 202 148C190 160 166 160 152 152Z', 'M152 161H172Q176 161 176 165V177Q176 181 172 181H152Z', 'M152 185H172Q176 185 176 189V203Q176 207 172 207H152Z', 'M152 211H172Q176 211 176 215V227Q176 231 172 231H152Z', 'M152 235H176C174 256 166 274 152 286Z', 'M180 163C190 161 198 157 202 153C204 176 208 200 206 226C200 232 190 234 180 232Z', 'M180 237C190 239 198 238 203 235C199 252 199 262 199 274L171 284C178 270 180 254 180 237Z'],
      leg: ['M187 296C198 291 202 288 203 292C208 322 205 356 198 384C190 380 186 372 184 360C180 336 182 314 187 296Z', 'M164 303C172 299 178 298 183 298C178 318 176 340 180 368C174 378 170 374 168 366C162 344 160 322 164 303Z', 'M154 307L160 305C156 326 160 350 166 374C168 386 166 394 164 396C158 370 154 338 154 307Z', 'M168 412C164 446 166 482 172 512L180 512C178 478 176 444 178 412Z', 'M183 412C190 408 196 408 198 412C202 436 198 468 188 512L184 512C182 478 180 444 183 412Z'] },
    back: { arm: [DELT, UPPER, FORE],
      torso: ['M152 86L163 92C174 100 188 102 198 106C186 116 172 124 164 140C158 154 154 170 152 190Z', 'M168 140C174 126 188 116 200 110C208 122 208 136 204 148C192 154 178 152 168 146Z', 'M165 151C178 159 194 160 203 154C206 180 210 204 207 222C196 228 184 232 172 240C162 222 156 206 155 194C160 178 162 164 165 151Z', 'M152 202C158 222 166 236 171 246C168 258 162 264 152 268Z', 'M152 274C164 266 186 254 198 248C202 262 203 282 200 298C188 308 166 310 152 302Z'],
      leg: ['M180 314C190 312 200 306 203 302C207 330 203 362 196 390C188 386 182 380 180 370Z', 'M155 312C164 316 172 316 176 315L176 372C174 386 168 392 165 392C158 366 154 338 155 312Z', 'M183 404C192 398 200 404 201 416C202 440 196 462 186 474C182 452 181 428 183 404Z', 'M166 410C170 400 178 402 179 408C180 432 178 456 174 474C166 456 163 432 166 410Z', 'M172 482L188 482L185 516L174 516Z'] },
  };
  const BASE = { arm: 'M205 103C228 105 238 126 237 152L243 205C252 226 253 250 251 288L255 316C254 328 244 330 240 319L236 290C228 262 225 238 224 212L211 160C204 142 200 120 205 103Z', leg: 'M153 300L200 284C209 322 206 368 197 404C205 432 201 470 189 516L190 530C200 538 205 545 201 549L170 549C166 540 168 528 169 516C162 482 160 446 164 410C156 376 153 338 153 300Z', torso: 'M136 80L136 90C126 99 110 100 97 104C92 122 95 142 100 158C107 184 111 206 109 228C104 246 100 262 100 279L147 296L153 296L200 279C200 262 196 246 191 228C189 206 193 184 200 158C205 142 208 122 203 104C190 100 174 99 164 90L164 80Z' };
  /* Kilos por m² de estatura que el equipo toma como 100 %, y parte del volumen que es grasa en ese cuerpo */
  const STD = { muscle: { a: 1.065, t: 8.6, l: 3 }, fat: { a: .213, t: 1.42, l: .554 } }, FATV = { a: .19, t: .16, l: .176 }, WAIST = .47;
  const kind = z => z === 't' ? 't' : z[0] === 'b' ? 'a' : 'l', lim = (v, a, b) => Math.max(a, Math.min(b, v));
  /* De una medición a la forma: músculo y grasa por zona, donde 1 es el estándar. waist: razón frente a la cintura de partida */
  function shape(m, height, useWaist = true) {
    if (!m) return null; const h2 = ((height || 170) / 100) ** 2, S = m.seg || {}, out = { m: {}, f: {}, real: true };
    const fat = m.bf != null && m.weight != null ? m.weight * m.bf / 100 : null;
    for (const z of ZONES) for (const [k, q] of [['muscle', 'm'], ['fat', 'f']]) {
      const p = S[k]?.pct?.[z], g = S[k]?.kg?.[z], std = STD[k][kind(z)] * h2;
      out[q][z] = p != null ? p / 100 : g != null ? g / std : k === 'muscle' ? (m.ffm != null ? m.ffm / (19 * h2) : null) : (fat != null ? fat / (2.94 * h2) : null);
      if (p == null && g == null) out.real = false;
      if (out[q][z] == null) return null;
      out[q][z] = lim(out[q][z], .5, 4);
    }
    out.w = useWaist && m.waist && height ? lim(m.waist / height / WAIST, .7, 1.7) : null;
    return out;
  }
  const mix = (a, b, t) => { const o = { m: {}, f: {}, w: a.w && b.w ? a.w + (b.w - a.w) * t : null, real: a.real && b.real }; for (const z of ZONES) for (const q of ['m', 'f']) o[q][z] = a[q][z] + (b[q][z] - a[q][z]) * t; return o; };
  /* Interpolación suave entre puntos [y, valor] */
  const curve = p => y => { if (y <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (y <= p[i][0]) { const [a, u] = p[i - 1], [b, v] = p[i], t = (y - a) / (b - a); return u + (v - u) * t * t * (3 - 2 * t); } return p[p.length - 1][1]; };
  const PM = { t: curve([[84, .35], [108, 1], [150, 1], [205, .35], [240, .2], [290, .55]]), a: curve([[104, .8], [135, 1.25], [170, 1.2], [205, .7], [225, 1], [280, .45], [300, .15]]), l: curve([[290, .7], [340, 1.15], [385, .75], [405, .6], [440, 1.15], [500, .35], [530, .1]]) };
  const PF = { t: curve([[84, .2], [120, .45], [170, .75], [225, 1.25], [250, 1.2], [290, .6]]), a: curve([[104, .5], [165, 1.2], [215, .9], [280, .4], [300, .1]]), l: curve([[290, .8], [330, 1.2], [385, .9], [440, .8], [500, .3], [530, .1]]) };
  const axis = curve([[104, 208], [160, 222], [205, 233], [290, 245], [330, 247]]), inner = curve([[290, 153], [385, 160], [470, 166], [530, 170]]);
  /* Devuelve la función que mueve cada punto. soft: solo músculo, para que el contorno muestre la grasa por encima */
  function warp(s, left, muscleOnly) {
    if (!s) return { t: (x, y) => x, a: (x, y) => x, l: (x, y) => x };
    const a = left ? 'bi' : 'bd', l = left ? 'pi' : 'pd', dm = z => GAIN * (Math.sqrt(s.m[z]) - 1), df = z => GAIN * (Math.sqrt(1 + FATV[kind(z)] * (s.f[z] - 1)) - 1), belly = curve([[165, 0], [225, 1], [250, 1], [292, .1]]);
    const kt = (y, only) => { const f = df('t') * PF.t(y) * (only ? .55 : 1), g = 1 + dm('t') * PM.t(y) + f; return s.w ? g + (1 + GAIN * .6 * (s.w - 1) - g) * belly(y) * (only ? .8 : 1) : g; };
    const ka = y => 1 + dm(a) * PM.a(y) + df(a) * PF.a(y) * (muscleOnly ? .3 : 1), kl = y => 1 + dm(l) * PM.l(y) + df(l) * PF.l(y) * (muscleOnly ? .3 : 1);
    const T = (x, y) => 150 + (x - 150) * lim(kt(y, muscleOnly), .7, 1.7), sh = 52 * (lim(kt(112), .7, 1.7) - 1), hip = Math.max(sh, 44 * (lim(kt(245), .7, 1.7) - 1) + 2), away = curve([[120, sh], [270, hip]]);
    const L = (x, y) => { const i = inner(y); return i + (x - i) * lim(kl(y), .7, 1.8); }, blend = curve([[284, 0], [335, 1]]);
    return { t: T, a: (x, y) => axis(y) + (x - axis(y)) * lim(ka(y), .65, 1.9) + away(y), l: (x, y) => { const b = blend(y); return T(x, y) * (1 - b) + L(x, y) * b; } };
  }
  const cache = {};
  const parse = d => cache[d] ||= (() => { let x = 0, y = 0; const o = []; for (const [, c, r] of d.matchAll(/([MLCQHVZ])([^MLCQHVZ]*)/g)) { const n = (r.match(/-?[\d.]+/g) || []).map(Number); if (c === 'H') { x = n[0]; o.push(['L', [x, y]]); } else if (c === 'V') { y = n[0]; o.push(['L', [x, y]]); } else { o.push([c, n]); if (n.length) [x, y] = n.slice(-2); } } return o; })();
  const bend = (d, f) => parse(d).map(([c, n]) => c + n.map((v, i) => i % 2 ? v : Math.round(f(v, n[i + 1]) * 10) / 10).join(' ')).join('');
  const PART = { t: ['t', 'torso'], bi: ['a', 'arm'], bd: ['a', 'arm'], pi: ['l', 'leg'], pd: ['l', 'leg'] }, MIR = 'transform="matrix(-1 0 0 1 300 0)"';
  const HEAD = '<ellipse class="skin" cx="150" cy="46" rx="23" ry="29"/>';
  const neck = s => { const k = s ? lim(1 + GAIN * .7 * (Math.sqrt(s.m.t) - 1), .85, 1.3) : 1, w = 12 * k; return `<path class="skin" d="M${150 - w} 62C${150 - w} 84 ${148 - w * 1.7} 91 ${146 - w * 2.6} 100H${154 + w * 2.6}C${152 + w * 1.7} 91 ${150 + w} 84 ${150 + w} 62Z"/>`; };
  /* Medio torso izquierdo y derecho comparten forma */
  const skin = (s, z) => { const [k, p] = PART[z], left = z[1] === 'i', w = warp(s, left); if (z === 't') return `<path class="skin" d="${bend(BASE.torso, w.t)}"/>`; return `<path class="skin" d="${bend(BASE[p], w[k])}" ${left ? MIR : ''}/>`; };
  let uid = 0;
  /* pct: color por zona, en % del estándar. mode 'muscle' | 'fat'. o: {back, zone, tap, shape, ghost, label} */
  function figure(pct, mode, m, o = {}) {
    const s = o.shape || null, id = 'fg' + ++uid, hue = mode === 'fat' ? [255, 122, 178] : [46, 242, 200], lo = mode === 'fat' ? 80 : 85, hi = mode === 'fat' ? 240 : 118;
    const f = k => { const v = pct && pct[k]; if (v == null) return '#4a5296'; const t = .3 + .7 * lim((v - lo) / (hi - lo), 0, 1); return `rgb(${hue.map((c, i) => Math.round([38, 44, 99][i] + (c - [38, 44, 99][i]) * t))})`; };
    const M = MUS[o.back ? 'back' : 'front'];
    /* Más grasa sobre una zona deja ver menos el músculo de debajo */
    const seen = z => s ? lim(1.12 - .2 * (s.f[z] - 1), .55, 1) : 1;
    const zone = z => { const [k, p] = PART[z], left = z[1] === 'i', w = warp(s, left, true)[k], d = M[p].map(q => `<path d="${bend(q, w)}"/>`).join(''), half = `<g fill="${f(z)}">${d}</g><g class="vol" fill="url(#${id})">${d}</g>`;
      return `<g class="zone ${o.zone === z ? 'sel' : ''}" ${o.tap ? `data-act="zone:${z}"` : ''}>${skin(s, z)}<g class="mus" opacity="${seen(z).toFixed(2)}">${z === 't' ? half + `<g ${MIR}>${half}</g>` : `<g ${left ? MIR : ''}>${half}</g>`}</g></g>`; };
    const wt = warp(s, false).t, x0 = wt(192, 236), belt = `M${300 - x0} 233C${300 - x0 + 18} 243 ${x0 - 18} 243 ${x0} 233`;
    const ghost = o.ghost ? `<filter id="${id}g" x="-10%" y="-5%" width="120%" height="110%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="d"/><feComposite in="d" in2="SourceAlpha" operator="out" result="e"/><feFlood flood-color="#fff"/><feComposite in2="e" operator="in"/></filter>` : '';
    return `<svg class="fig" viewBox="18 8 264 550" role="img" aria-label="${o.label || `Figura corporal ${o.back ? 'de espalda' : 'de frente'} con cinco zonas`}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0c1130" stop-opacity=".5"/></linearGradient>${ghost}</defs>${neck(s)}${HEAD}
    ${ZONES.slice().sort(a => a === 't' ? -1 : 0).map(zone).join('')}
    ${o.back || o.plain ? '' : `<g class="mk"><path d="${belt}" fill="none" stroke="#fff" stroke-width="3" ${m && m.waist ? '' : 'stroke-dasharray="4 6"'}/><circle cx="168" cy="238" r="6" fill="${m && m.fold ? '#fff' : '#1b2050'}" stroke="#fff" stroke-width="2.5"/></g>`}
    ${o.ghost ? `<g class="ghostb" filter="url(#${id}g)">${ZONES.map(z => skin(o.ghost, z)).join('')}</g>` : ''}</svg>`;
  }
  root.Figure = { figure, shape, mix, GAIN, ZONES };
})(window);
