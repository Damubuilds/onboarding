import { h } from './ui.js';

export const svg = (tag, attrs, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) el.setAttribute(k, attrs[k]); el.append(...kids.flat(Infinity)); return el; };
const day = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** One series over time: [{ date, n }]. Hover or arrow keys read a day; the table carries the same numbers. */
export function timeline(series, unit) {
  const W = 720, H = 220, L = 34, B = 26, T = 12, R = 10, top = Math.max(4, ...series.map(p => p.n)), step = Math.ceil(top / 4), max = step * 4;
  const x = i => L + i * (W - L - R) / Math.max(1, series.length - 1), y = n => T + (H - T - B) * (1 - n / max);
  const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.n).toFixed(1)}`).join('');
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross' }), dot = svg('circle', { r: 5, class: 'dot' }), tip = h('div.tip', { hidden: true });
  const ticks = [0, Math.floor((series.length - 1) / 2), series.length - 1];
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': `${unit} per day. ${series.reduce((a, p) => a + p.n, 0)} in total, most on one day ${Math.max(...series.map(p => p.n))}.` },
    [0, 1, 2, 3, 4].map(i => [svg('line', { x1: L, x2: W - R, y1: y(i * step), y2: y(i * step), class: 'rule' }), svg('text', { x: L - 8, y: y(i * step) + 4, 'text-anchor': 'end' }, String(i * step))]),
    ticks.map((i, k) => svg('text', { x: x(i), y: H - 6, 'text-anchor': ['start', 'middle', 'end'][k] }, day(series[i].date))),
    svg('path', { d: `${line}L${x(series.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'area' }), svg('path', { d: line, class: 'line' }), cross, dot);
  let at = series.length - 1;
  const read = i => {
    at = Math.max(0, Math.min(series.length - 1, i)); const p = series[at], px = x(at);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); dot.setAttribute('cx', px); dot.setAttribute('cy', y(p.n));
    tip.hidden = false; plot.classList.add('on'); tip.textContent = `${day(p.date)}: ${p.n}`; tip.style.left = `${Math.min(88, Math.max(12, px / W * 100))}%`;
  };
  const off = () => { tip.hidden = true; plot.classList.remove('on'); };
  plot.addEventListener('pointermove', e => { const r = plot.getBoundingClientRect(); read(Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (series.length - 1))); });
  plot.addEventListener('pointerleave', off); plot.addEventListener('blur', off); plot.addEventListener('focus', () => read(at));
  plot.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); read(at + d); } });
  const days = series.filter(p => p.n);
  return h('div.chart', null, tip, plot, h('details', null, h('summary', null, 'Show as a table'), days.length ? h('table', null, h('tbody', null, days.map(p => h('tr', null, h('td', null, day(p.date)), h('td.num', null, p.n))))) : h('p.muted', null, 'Nothing in this period.')));
}

/** How far along something is, as a ring. */
export function ring(pct, size = 132, wide = 11) {
  const r = (size - wide) / 2, all = 2 * Math.PI * r, c = { cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': wide };
  return h('div.ring', { style: `width:${size}px;height:${size}px` }, svg('svg', { viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, svg('circle', { ...c, class: 'track' }), svg('circle', { ...c, class: 'part', 'stroke-linecap': 'round', 'stroke-dasharray': `${all * pct / 100} ${all}`, ...(!pct && { opacity: 0 }), transform: `rotate(-90 ${size / 2} ${size / 2})` })), h('b', null, `${pct}%`));
}
/** Steps where each keeps part of the one before: [{ label, n, href }]. */
export function funnel(rows) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return h('ol.funnel', null, rows.map((r, i) => h('li', null, h('div', { style: `width:${Math.max(4, r.n / max * 100)}%`, 'aria-hidden': 'true' }), h('span', null, r.label), h('b', null, r.n), i > 0 && h('small', null, rows[i - 1].n ? `${Math.min(100, Math.round(r.n / rows[i - 1].n * 100))}% of the step before` : ''))));
}

/** Counts by category, one hue, every bar labelled with its value. */
export function bars(rows, total) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return h('ul.bars', null, rows.map(r => h('li', { title: `${r.label}: ${r.n}` }, h('span', null, r.label), h('div', null, h('i', { style: `width:${r.n / max * 100}%` })), h('b', null, total ? `${r.n} (${Math.round(r.n / total * 100)}%)` : r.n))));
}
