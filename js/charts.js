/* Gráficas y figura corporal en SVG. Los textos que vienen de datos entran ya escapados o con textContent. */
(function (root) {
  const fmt = (v, d = 1) => v == null ? '—' : Number(v).toLocaleString('es-EC', { minimumFractionDigits: 0, maximumFractionDigits: d });
  const day = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('es-EC', { day: 'numeric', month: 'short' }).replace('.', ''); };
  /* series: [{name, color, pts:[{x:'AAAA-MM-DD', y}]}] ; opt: {goal, unit, dec, from, to} */
  function line(el, series, opt = {}) {
    series = series.filter(s => s.pts.length);
    const W = el.clientWidth, H = el.clientHeight; if (!W || !series.length) return;
    const T = d => Date.parse(d), all = series.flatMap(s => s.pts), ys = all.map(p => p.y).concat(opt.goal ?? []);
    let x0 = Math.min(...all.map(p => T(p.x)), T(opt.from || all[0].x)), x1 = Math.max(...all.map(p => T(p.x)), T(opt.to || all[0].x));
    if (x1 - x0 < 864e5) { x0 -= 7 * 864e5; x1 += 7 * 864e5; }
    let a = Math.min(...ys), b = Math.max(...ys); const pad = Math.max((b - a) * .18, .5); a -= pad; b += pad;
    const step = [.1, .2, .5, 1, 2, 5, 10, 20, 50].find(s => (b - a) / s <= 5) || 100, L = 40, R = 14, Tp = 12, B = 28;
    const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => Tp + (b - v) / (b - a) * (H - Tp - B);
    let g = '';
    for (let v = Math.ceil(a / step) * step; v <= b; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#343b78"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    const n = W > 480 ? 4 : 2, iso = t => new Date(t).toISOString().slice(0, 10);
    for (let i = 0; i <= n; i++) g += `<text x="${X(x0 + (x1 - x0) * i / n)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n ? 'end' : 'middle'}">${day(iso(x0 + (x1 - x0) * i / n))}</text>`;
    if (opt.goal != null) g += `<line x1="${L}" x2="${W - R}" y1="${Y(opt.goal)}" y2="${Y(opt.goal)}" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/><text x="${W - R}" y="${Y(opt.goal) - 7}" text-anchor="end" style="fill:#fff">Objetivo ${fmt(opt.goal)}</text>`;
    series.forEach(s => {
      g += `<path fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" d="M${s.pts.map(p => X(T(p.x)) + ' ' + Y(p.y)).join('L')}"/>`;
      s.pts.forEach(p => g += `<circle cx="${X(T(p.x))}" cy="${Y(p.y)}" r="5" fill="${s.color}" stroke="#1b2050" stroke-width="2"/>`);
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tendencia por fecha"><g>${g}</g><line class="cur" y1="${Tp}" y2="${H - B}" stroke="#fff" opacity="0"/></svg><div class="tip" hidden></div>`;
    const tip = el.querySelector('.tip'), cur = el.querySelector('.cur'), dates = [...new Set(all.map(p => p.x))];
    const hide = () => { tip.hidden = true; cur.setAttribute('opacity', 0); };
    el.onpointermove = el.onpointerdown = e => {
      const px = e.clientX - el.getBoundingClientRect().left;
      const d = dates.reduce((m, k) => Math.abs(X(T(k)) - px) < Math.abs(X(T(m)) - px) ? k : m), cx = X(T(d));
      cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.setAttribute('opacity', .5);
      tip.replaceChildren(); const h = document.createElement('b'); h.textContent = day(d); tip.append(h);
      series.forEach(s => s.pts.filter(p => p.x === d).forEach(p => { const r = document.createElement('div'), i = document.createElement('i'); i.className = 'dot'; i.style.setProperty('--c', s.color); r.append(i, `${s.name}: ${fmt(p.y, 2)} ${opt.unit || ''}`); tip.append(r); }));
      tip.hidden = false; tip.style.top = '6px'; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, cx - tip.offsetWidth / 2)) + 'px';
    };
    el.onpointerleave = hide;
  }
  root.Charts = { line, fmt, day };
})(window);
