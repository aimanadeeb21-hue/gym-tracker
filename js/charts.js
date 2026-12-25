// The charts, drawn at the real width of the card so text stays the same size on a phone and a PC.
import { svg } from './icons.js';
const INK = '#F5F4FA', SOFT = '#A5A3B3', LINE = '#24242C', CARD = '#131318', ISH = '#F2B94B', TREND = '#A48DFF';

function ticks(min, max, want) {
  const raw = (max - min || 1) / want, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw - 1e-9), out = [];
  for (let v = Math.floor(min / step + 1e-9) * step; v < max + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
const text = (x, y, s, more) => svg('text', Object.assign({ x, y, fill: SOFT, 'font-size': 12 }, more), s);

/** points: [{ label, value, ish }] */
export function line(host, points, label, least) {
  const W = Math.max(240, host.clientWidth), H = W > 480 ? 200 : 160, bottom = H - 28, left = 40, vals = points.map(p => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  // Keeps a small change from looking like a huge one.
  const room = Math.max(least || 2, hi * 0.03) - (hi - lo); if (room > 0) { lo -= room / 2; hi += room / 2; }
  const t = ticks(Math.max(0, lo), hi, 3), a = t[0], b = t[t.length - 1];
  const y = v => bottom - 4 - (v - a) / (b - a) * (bottom - 18), x = i => points.length === 1 ? (left + W) / 2 : left + 14 + i * (W - left - 34) / (points.length - 1);
  const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  for (const v of t) s.append(svg('path', { d: `M${left} ${y(v)}H${W}`, stroke: LINE }), text(0, y(v) + 4, String(v)));
  const at = points.map((p, i) => [x(i), y(p.value)]), d = at.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  if (at.length > 1) s.append(svg('path', { d: `${d}V${y(a)}H${at[0][0].toFixed(1)}Z`, fill: TREND, opacity: 0.14 }), svg('path', { d, fill: 'none', stroke: TREND, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  at.forEach((p, i) => s.append(svg('circle', { cx: p[0], cy: p[1], r: points[i].ish || i === at.length - 1 ? 6 : 4, fill: points[i].ish ? CARD : TREND, stroke: points[i].ish ? ISH : TREND, 'stroke-width': 2.5 })));
  const skip = Math.ceil(points.length * 48 / (W - left));
  points.forEach((p, i) => { if ((points.length - 1 - i) % skip === 0) s.append(text(x(i), H - 6, p.label, { 'text-anchor': i === points.length - 1 && points.length > 1 ? 'end' : 'middle', ...(i === points.length - 1 && points.length > 1 ? { x: Math.min(W, x(i) + 16) } : {}) })); });
  host.replaceChildren(s);
}

/** points: [{ label, value }]. With a goal, bars that reach it are brighter. */
export function bars(host, points, goal, label) {
  const W = Math.max(240, host.clientWidth), H = W > 480 ? 190 : 156, bottom = H - 28, left = 26;
  const top = Math.max(goal || 1, ...points.map(p => p.value)), y = v => bottom - v / top * (bottom - 22);
  const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label + ': ' + points.map(p => p.label + ' ' + p.value).join(', ') });
  s.append(svg('path', { d: `M${left} ${bottom}H${W}`, stroke: LINE }));
  const each = (W - left) / points.length, w = Math.min(34, each * 0.6);
  points.forEach((p, i) => {
    const mid = left + each * (i + 0.5), h = bottom - y(p.value);
    if (p.value) s.append(svg('rect', { x: mid - w / 2, y: y(p.value), width: w, height: Math.max(3, h), rx: 5, fill: !goal || p.value >= goal ? '#8468F5' : '#4B3E86' }));
    if (!goal && p.value) s.append(text(mid, y(p.value) - 6, String(p.value), { 'text-anchor': 'middle', fill: INK }));
    s.append(text(mid, H - 6, p.label, { 'text-anchor': 'middle' }));
  });
  if (goal) s.append(svg('path', { d: `M${left} ${y(goal)}H${W}`, stroke: INK, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }), text(0, y(goal) + 4, String(goal), { fill: INK }));
  host.replaceChildren(s);
}
