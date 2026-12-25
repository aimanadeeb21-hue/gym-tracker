// Every icon is one line drawn on a 24 by 24 grid.
export const ICONS = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', tick: 'M5 12.5l4.5 4.5L19 7.5', close: 'M6 6l12 12M18 6L6 18', next: 'M9 5l7 7-7 7', drop: 'M6 9l6 6 6-6', prev: 'M15 5l-7 7 7 7',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', same: 'M5 12h14', stuck: 'M9 6v12M15 6v12',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', skip: 'M5 5l9 7-9 7zM19 5v14', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', more: 'M12 5h.01M12 12h.01M12 19h.01',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'
};

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
  el.append(...kids.filter(k => k !== null && k !== undefined));
  return el;
}
export function icon(name, color, size = 20, weight) {
  const heavy = name === 'grip' || name === 'more' ? 2.8 : 1.8;
  return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color || 'currentColor', 'stroke-width': weight || heavy, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
}
