// Small building blocks used on every screen.
import { icon } from './icons.js';

export const $ = id => document.getElementById(id);
/** Makes an element. Text always goes in as text, so nothing you type can turn into code. */
export function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
export const button = (cls, text, onclick, more) => el('button', Object.assign({ class: cls, type: 'button', onclick }, more), text);
export const card = (cls, ...kids) => el('section', { class: 'card ' + (cls || '') }, ...kids);
export const between = (...kids) => el('div', { class: 'between' }, ...kids);

let n = 0;
export function field(text, props, help) {
  const id = 'f' + (++n);
  return el('div', {}, el('label', { for: id }, text), el('input', Object.assign({ id, class: 'field', type: 'text' }, props)), help && el('p', { class: 'small help' }, help));
}
export function smallField(text, props) {
  const id = 'f' + (++n);
  return el('div', { class: 'between slim' }, el('label', { for: id }, text), el('input', Object.assign({ id, class: 'field tiny', type: 'text' }, props)));
}
/** A row of buttons where one is picked. */
export function choice(options, picked, pick, label) {
  const box = el('div', { class: 'seg', role: 'group', 'aria-label': label });
  box.style.gridTemplateColumns = `repeat(${options.length}, minmax(0, 1fr))`;
  box.append(...options.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === picked), onclick: e => { for (const o of box.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); pick(k); } }, t)));
  return box;
}

const LOOK = { up: ['up', '#3FCF97', 'Up'], down: ['down', '#FF7B7B', 'Down'], same: ['same', '#A5A3B3', 'Same'], stuck: ['stuck', '#4FC3F7', 'Stuck'], new: ['tick', '#8468F5', 'First time'], reset: ['tick', '#8468F5', 'Lighter, more reps'] };
export function mark(way) {
  const s = el('span', { class: 'mark', role: 'img', 'aria-label': (LOOK[way] || [0, 0, way === 'part' ? 'Started' : 'Not done'])[2] });
  if (LOOK[way]) s.append(icon(LOOK[way][0], LOOK[way][1], 20, 2.6)); else s.append(el('i', { class: 'ring ' + way }));
  return s;
}

/* ---------- toast and slide-up panel ---------- */

let toastTimer = 0;
export function toast(text, undo) {
  const [span, btn] = $('toast').children;
  span.textContent = text; btn.hidden = !undo; btn.onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 3000);
}
export function open(title, ...body) {
  $('sheet-title').textContent = title;
  $('sheet-body').replaceChildren(el('div', { class: 'stack' }, ...body));
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
}
export const shut = () => { if ($('sheet').open) $('sheet').close(); };
$('sheet-close').append(icon('close'));
$('sheet-close').onclick = shut;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) shut(); });
$('sheet').addEventListener('close', () => $('sheet-body').replaceChildren());

/** A small form in the panel. go() returns a message if something is wrong. */
export function form(go, text, ...kids) {
  const err = el('p', { class: 'error', role: 'alert' });
  return el('form', { class: 'stack', autocomplete: 'off', onsubmit: e => { e.preventDefault(); const bad = go(); err.textContent = bad || ''; if (!bad) shut(); } }, ...kids, err, el('button', { class: 'main', type: 'submit' }, text));
}

/** Lets you drag rows by their handle, or move them with the arrow keys. */
export function sortable(box, done) {
  const rows = () => [...box.children];
  const finish = () => done(rows().map(r => r.dataset.id));
  for (const row of rows()) {
    const grip = row.querySelector('.grip');
    grip.addEventListener('keydown', e => {
      const to = e.key === 'ArrowUp' ? row.previousElementSibling : e.key === 'ArrowDown' ? row.nextElementSibling : null;
      if (!to) return;
      e.preventDefault(); if (e.key === 'ArrowUp') to.before(row); else to.after(row);
      grip.focus(); finish();
    });
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); row.classList.add('held'); let moved = false;
      const move = m => {
        const over = rows().find(r => { const b = r.getBoundingClientRect(); return r !== row && m.clientY > b.top && m.clientY < b.bottom; });
        if (!over) return;
        const b = over.getBoundingClientRect(), half = m.clientY > b.top + b.height / 2, list = rows(), below = list.indexOf(over) > list.indexOf(row);
        // The held row never leaves the page, because the browser would let go of it. The others move around it.
        if (below && half) { for (let n; n !== over;) { n = row.nextElementSibling; row.before(n); } moved = true; }
        if (!below && !half) { for (let n; n !== over;) { n = row.previousElementSibling; row.after(n); } moved = true; }
      };
      const up = () => { grip.removeEventListener('pointermove', move); row.classList.remove('held'); if (moved) finish(); };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up, { once: true }); grip.addEventListener('pointercancel', up, { once: true });
    });
  }
}
