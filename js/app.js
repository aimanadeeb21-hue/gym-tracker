// What is on each screen, and what each button does.
import * as S from './store.js';
import * as T from './timer.js';
import * as G from './gym.js';
import * as W from './session.js';
import * as Chart from './charts.js';
import { icon } from './icons.js';
import { $, el, button, card, between, field, smallField, choice, mark, toast, open, shut, form, sortable } from './ui.js';

const { state } = S;
const go = h => { if (location.hash.slice(1) === h) draw(); else location.hash = h; };
const link = (hash, cls, ...kids) => el('a', { href: '#' + hash, class: cls }, ...kids);
const head = (title, back, right) => el('header', { class: back === undefined ? '' : 'top' }, el('div', { class: 'headline' }, back !== undefined && el('a', { class: 'iconlink back', href: '#' + back, 'aria-label': 'Back' }, icon('prev', undefined, 24, 2)), el('h1', {}, title)), right);
const ways = { up: 'Up from last time', same: 'Same as last time', down: 'Down from last time', new: 'Saved. This is your starting point.', reset: 'Lighter, more reps. This is your new starting point.' };
const wayText = m => m.way === 'stuck' ? `Same for ${m.run} workouts` : ways[m.way];

/* ---------- sets in words ---------- */

const kgText = (ex, w) => ex.bw ? (w ? '+' + G.num(w) + ' kg' : 'Body weight') : G.num(w || 0) + ' kg';
function reps(list) { return list.flatMap((x, i) => [(i ? ', ' : '') + x.reps, x.feel === 'Ish' && el('span', { class: 'ish' }, ' ish')]); }
function words(ex, sets) {
  const groups = [];
  for (const x of sets) { const g = groups[groups.length - 1]; if (g && g.w === x.weight) g.list.push(x); else groups.push({ w: x.weight, list: [x] }); }
  return groups.flatMap((g, i) => [i ? ', ' : '', kgText(ex, g.w) + ' × ', ...reps(g.list)]);
}
const sideOf = (sets, s) => sets.filter(x => x.side === s);
/** One line for a whole exercise. Left and right are kept apart. */
function summary(ex, sets) {
  const l = sideOf(sets, 'Left'), r = sideOf(sets, 'Right');
  if (!l.length && !r.length) return words(ex, sets);
  const same = new Set(sets.map(x => x.weight)).size === 1;
  return same ? [kgText(ex, sets[0].weight), l.length ? ' · L ' : '', ...reps(l), r.length ? ' · R ' : '', ...reps(r)] : [l.length ? 'L ' : '', ...words(ex, l), r.length ? ' · R ' : '', ...words(ex, r)];
}

/* ---------- home ---------- */

function week() {
  const from = G.monday(S.today()), done = G.sessions(W.liveId()).filter(w => w.date >= from);
  return { done, of: id => done.find(w => G.more(w).w === id) };
}
let chosen = '';
function nextUp() {
  if (chosen && G.workout(chosen)) return G.workout(chosen);
  const list = G.routine().workouts, wk = week(), left = list.find(w => !wk.of(w.id));
  if (left) return left;
  const last = G.sessions(W.liveId()).sort((a, b) => a.started < b.started ? 1 : -1)[0], i = last ? list.findIndex(w => w.id === G.more(last).w) : -1;
  return list[(i + 1) % list.length];
}
const countText = w => { const n = w.items.length, o = w.items.filter(i => i.optional).length; return `${n} ${n === 1 ? 'exercise' : 'exercises'}${o ? `, ${o} optional` : ''}`; };

function home() {
  const r = G.routine(), now = W.live(), wk = week();
  const top = head('Gym Tracker', undefined, el('div', { class: 'headline' }, el('span', { id: 'status', class: 'small', role: 'status' }), link('settings', 'iconlink edge', icon('sliders', undefined, 24, 1.6))));
  top.querySelector('a').setAttribute('aria-label', 'Settings');
  if (!r.workouts.length) return [top, card('stack', el('h2', {}, 'Add your workouts'), el('p', { class: 'soft tight' }, 'Load a routine file, or build your first workout here.'), button('main', 'Load a file', pickFile), button('quiet', 'Make a workout', newWorkout))];
  const next = now ? G.workout(now.wid) : nextUp();
  const marks = { up: 0, same: 0, down: 0, stuck: 0 };
  for (const id of new Set(r.workouts.flatMap(w => w.items.map(i => i.ex)))) { const h = G.history(id, W.liveId()).pop(); if (h && marks[h.way] !== undefined) marks[h.way]++; }
  const from = G.monday(S.today()), classes = state.tabs.Classes.filter(c => c.date >= from).length;
  const kg = state.tabs.Body.slice().sort((a, b) => a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.created < b.created ? -1 : 1), chart = el('div', { class: 'chart' });
  later(() => { if (kg.length) Chart.line(chart, kg.slice(-6).map(b => ({ label: b.date === S.today() ? 'Today' : G.short(b.date), value: b.kg })), 'Body weight'); });
  return [top, el('div', { class: 'cols' },
    el('div', { class: 'col' },
      card('stack', el('div', {}, el('p', { class: 'soft tight' }, now ? 'Happening now' : 'Next up'), now || r.workouts.length < 2 ? el('p', { class: 'huge' }, next.name) : el('button', { class: 'huge pick', type: 'button', 'aria-label': `${next.name}. Tap to pick a different workout`, onclick: () => pickWorkout(next.id) }, el('span', { class: 'pick-name' }, next.name), icon('drop', '#B9A8FF', 26, 2.2)), el('p', { class: 'soft tight' }, countText(next))),
        button('main', now ? 'Carry on' : 'Start workout', () => { if (!now) { W.start(next.id); chosen = ''; } go('workout'); }, { disabled: !next.items.length }),
        now && W.empty() && button('quiet', 'Cancel workout', cancelWork)),
      card('', between(el('h2', {}, 'This week'), el('span', { class: 'count' }, String(wk.done.length), el('span', {}, ` of ${r.goal} done`))),
        el('div', {}, r.workouts.map(w => {
          const s = wk.of(w.id), m = s && G.more(s), skip = m && m.skip || [];
          return el('div', { class: 'row line-top' }, el('span', { class: 'tick ' + (s ? 'on' : '') }, s && icon('tick', '#fff', 18, 2.6)),
            el('span', { class: 'grow' }, el('b', { class: 'name' }, w.name), el('small', {}, !s ? (now && now.wid === w.id ? 'Doing it now' : 'Not done yet') : m.of ? `${m.did} of ${m.of}` : 'Done', skip.length > 0 && el('span', { class: 'ish' }, '. Skipped ' + skip.map(id => G.exercise(id).name).join(', ')))));
        }))),
      card('between', el('div', {}, el('h2', {}, 'Muay Thai'), el('p', { class: 'small' }, classes ? `${classes} ${classes === 1 ? 'class' : 'classes'} this week` : 'None yet this week')),
        el('button', { class: 'quiet', type: 'button', onclick: () => { const c = S.newRow({ name: 'Muay Thai', extra: '' }); S.save('Classes', c); draw(); toast('Class added', () => { S.remove('Classes', c.id); draw(); }); } }, icon('tick', undefined, 18, 2), 'Went to class'))),
    el('div', { class: 'col' },
      link('progress', 'card', between(el('h2', {}, 'Progress'), icon('next', '#A5A3B3')), el('div', { class: 'four' }, Object.entries(marks).map(([k, n]) => el('div', {}, el('b', {}, mark(k), String(n)), el('span', { class: 'small' }, k))))),
      card('', between(el('h2', {}, 'Body weight'), el('button', { class: 'quiet', type: 'button', onclick: weigh }, 'Add')), kg.length ? el('p', { class: 'huge' }, G.num(kg[kg.length - 1].kg), el('span', {}, ' kg')) : el('p', { class: 'soft tight' }, 'Nothing here yet.'), chart, kg.length > 0 && button('link small', 'See all', weighIns)),
      link('workouts', 'card row-link', el('span', {}, el('b', {}, 'My workouts'), el('small', {}, 'Add, change or delete')), icon('next', '#A5A3B3'))))];
}
/** Picking only changes the name on the card. Nothing starts until you press Start workout. */
function pickWorkout(current) {
  const wk = week();
  open('Which workout?', el('div', {}, G.routine().workouts.map(w => el('button', { class: 'row line-top', type: 'button', 'aria-pressed': String(w.id === current), onclick: () => { chosen = w.id; shut(); draw(); } }, el('span', { class: 'grow' }, el('b', { class: 'name' }, w.name), el('small', {}, countText(w) + (wk.of(w.id) ? ', done this week' : ''))), w.id === current && icon('tick', '#A48DFF', 22, 2.4)))));
}
function cancelWork() {
  const old = W.cancel(); if (T.current()) T.stop();
  chosen = old.wid; go(''); toast('Workout cancelled', () => { W.restore(old); chosen = ''; go('workout'); });
}
const readKg = v => { const n = parseFloat(String(v).replace(',', '.')); return n >= 0 && n <= 1000 ? Math.round(n * 1000) / 1000 : null; };
function weigh() {
  const kg = field('Weight (kg)', { inputmode: 'decimal' }), day = field('Day', { type: 'date', value: S.today(), max: S.today() });
  open('Add body weight', form(() => {
    const n = readKg(kg.querySelector('input').value), d = day.querySelector('input').value;
    if (!(n > 20)) return 'Type your weight in kg.';
    if (!d || d > S.today()) return 'Pick a day up to today.';
    S.save('Body', S.newRow({ date: d, kg: n, extra: '' })); draw(); toast('Saved');
  }, 'Save', kg, day));
  kg.querySelector('input').focus();
}
function weighIns() {
  const list = state.tabs.Body.slice().sort((a, b) => a.date < b.date ? 1 : -1);
  open('Body weight', el('div', {}, list.map(b => el('div', { class: 'line' }, el('span', {}, G.toDate(b.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })), el('span', { class: 'headline' }, el('b', {}, G.num(b.kg) + ' kg'), el('button', { class: 'iconlink', type: 'button', 'aria-label': 'Delete', onclick: () => { shut(); S.remove('Body', b.id); draw(); toast('Deleted', () => { S.save('Body', b); draw(); }); } }, icon('bin', undefined, 18, 1.8)))))));
}

/* ---------- the workout ---------- */

function workClock() {
  const s = W.minutes(), lim = G.routine().limit;
  return el('span', { class: 'clock' + (s > lim * 60 ? ' late' : ''), id: 'clock' }, icon('clock', '#A5A3B3', 18, 2), el('b', {}, longClock(s)), el('span', {}, 'of ' + lim));
}
const longClock = s => s >= 6000 ? Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) : G.clock(s);

function work() {
  if (!W.live()) { location.replace('#'); return null; }
  const w = G.workout(W.live().wid);
  return [head(w.name, '', workClock()),
    card('rows', W.items().map(x => {
      const ex = G.exercise(x.exId), m = x.full && x.done.length ? G.liveMark(x.exId, W.liveId(), x.done) : null, per = x.two ? 2 : 1;
      const sub = x.skipped ? el('span', { class: 'ish' }, 'Skipped today') : m ? [...summary(ex, x.done), m.way === 'stuck' && el('span', { class: 'stuck' }, ` same for ${m.run} workouts`), m.way === 'reset' && el('span', { class: 'lilac' }, ' lighter, more reps')]
        : x.done.length ? el('span', { class: 'lilac' }, x.done.length % per ? `Set ${W.setNumber(x, x.done.length)} started` : `${x.done.length / per} of ${x.sets} sets done`)
        : x.last ? ['Last ', ...summary(ex, x.last.sets)] : `${x.sets} × ${x.low}–${x.high}`;
      return link('do-' + x.id, 'row', mark(m ? m.way : x.done.length ? 'part' : 'todo'), el('span', { class: 'grow' }, el('b', { class: 'name' }, x.name + (x.optional ? ' (optional)' : '')), el('small', {}, sub), x.was && el('small', {}, 'Instead of ' + G.exercise(x.was).name)), icon('next', '#A5A3B3', 18));
    })),
    el('div', { class: 'two' }, link('add-' + w.id, 'quiet', icon('plus', '#A5A3B3', 18, 2), 'Add exercise'), W.empty() ? button('quiet', 'Cancel workout', cancelWork) : button('quiet strong', 'Finish workout', askFinish))];
}
function askFinish() {
  const out = W.leftOut();
  const done = () => { const n = G.workout(W.live().wid).name; W.finish(); if (T.current()) T.stop(); shut(); go(''); toast(n + ' saved'); };
  const bin = button('quiet danger', 'Throw this workout away', () => { W.throwAway(); if (T.current()) T.stop(); shut(); go(''); toast('Workout deleted'); });
  open('Finish workout?', out.length > 0 && el('p', {}, 'These will count as skipped: ', el('span', { class: 'ish' }, out.map(x => x.name).join(', ')), '.'), button('main', 'Finish', done), button('quiet', 'Keep going', shut), bin);
}

/* ---------- logging one exercise ---------- */

let draft = {};
function restPlan(x) {
  const st = W.step(x), at = W.live().lift[x.id] || 0, f = Math.max(at, x.done.length ? Math.floor((x.done.length - 1) / st) * st : 0), n = f + st, more = n < x.total;
  const mid = x.two && x.between > 0 && f % 2 === 0, s = more ? W.side(x, n).toLowerCase() : '';
  const next = !more ? 'the next exercise' : mid ? `your ${s} side` : `set ${W.setNumber(x, n)}${s ? `, ${s} side` : ''}`;
  return { seconds: !more ? G.routine().gap : mid ? x.between : x.rest, next, item: x.id, lift: more ? n : f, hint: x.two && !x.between ? 'Tap after both sides' : 'Then ' + next };
}
function restButton(x) {
  const r = T.current(), over = T.over(), plan = restPlan(x), m = r && r.more || {};
  const b = el('button', { class: 'rest' + (over ? ' go' : r ? ' on' : ''), type: 'button', id: 'rest' },
    el('span', {}, el('b', {}, over ? 'Go' : r ? 'Resting' : 'Rest'), el('small', {}, over ? `Tap when you start ${m.next}` : r ? 'Then ' + m.next : plan.hint)),
    el('span', { class: 'time', role: 'timer' }, G.clock(r ? T.left() : plan.seconds)));
  b.onclick = async () => {
    if (r) { const a = W.live(); if (a && m.item) { a.lift[m.item] = m.lift; W.keep(); } T.stop(); draw(); return; }
    if (T.permission() === 'default') await T.askPermission();
    if (plan.seconds) T.start(plan.seconds, `Time for ${plan.next}`, plan); else { W.live().lift[x.id] = plan.lift; W.keep(); draw(); }
  };
  return b;
}
function doing(id) {
  if (!W.live()) { location.replace('#'); return null; }
  const x = W.item(id), a = W.live();
  if (!x) { location.replace('#workout'); return null; }
  const ex = G.exercise(x.exId), n = x.done.length;
  if (draft.id !== id || draft.ex !== x.exId || draft.n !== n || draft.first !== x.first) { const g = W.guess(x, n); draft = { id, ex: x.exId, n, first: x.first, kg: g.kg === null ? '' : G.num(g.kg), reps: String(g.reps), edit: -1 }; }
  const fixing = draft.edit >= 0, at = fixing ? draft.edit : n, going = at < x.total, per = x.two ? 2 : 1;
  const name = i => `Set ${W.setNumber(x, i)}${x.two ? `, ${W.side(x, i).toLowerCase()} side` : ''}`;

  const kg = el('input', { id: 'kg', class: 'field numbers', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: draft.kg, onfocus: e => e.target.select(), oninput: e => { draft.kg = e.target.value; e.target.classList.remove('wrong'); } });
  const rp = el('input', { id: 'reps', type: 'text', inputmode: 'numeric', autocomplete: 'off', value: draft.reps, onfocus: e => e.target.select(), oninput: e => { draft.reps = e.target.value; e.target.parentNode.classList.remove('wrong'); } });
  const bump = d => () => { rp.value = draft.reps = String(Math.max(0, (parseInt(draft.reps, 10) || 0) + d)); rp.parentNode.classList.remove('wrong'); };
  const save = feel => () => {
    const w = readKg(draft.kg), r = parseInt(draft.reps, 10);
    if (w === null) kg.classList.add('wrong');
    if (!(r > 0 && r <= 500)) rp.parentNode.classList.add('wrong');
    if (w === null || !(r > 0 && r <= 500)) return;
    if (document.activeElement) document.activeElement.blur();
    if (fixing) { S.save('Sets', Object.assign({}, x.done[draft.edit], { weight: w, reps: r, feel })); draft = {}; }
    else W.log(x, w, r, feel);
    draw();
  };
  const boxes = el('div', { class: 'boxes' }, Array.from({ length: x.sets }, (_, i) => {
    const here = going && Math.floor(at / per) === i, f = x.done[i * per];
    const parts = (x.two ? ['Left', 'Right'] : ['']).map(sd => {
      const q = x.two ? x.done.findIndex((r, k) => Math.floor(k / 2) === i && r.side === sd) : x.done[i] ? i : -1, r = x.done[q], now = here && (fixing ? q === draft.edit : !r && W.side(x, n) === sd);
      return el('button', { type: 'button', class: (x.two ? 'half ' : '') + (r ? 'in ' : '') + (now ? 'now' : ''), 'aria-label': `Set ${i + 1} ${sd} ${r ? r.reps + ' reps, tap to fix' : ''}`, onclick: () => {
        if (r) draft = Object.assign(draft, { edit: q, kg: G.num(r.weight || 0), reps: String(r.reps) });
        else if (x.two && here && !fixing && n % 2 === 0) { a.first[id] = sd; W.keep(); }
        else if (fixing) draft = {};
        else return;
        draw();
      } }, sd && el('i', {}, sd[0] + ' '), r ? String(r.reps) : '–', r && r.feel === 'Ish' && el('span', { class: 'ish' }, ' ish'));
    });
    return el('div', { class: 'box' + (f ? ' some' : '') + (here ? ' here' : '') }, `Set ${i + 1}`, f && !(x.bw && !f.weight) ? ` · ${G.num(f.weight || 0)}` : '', parts);
  }));
  boxes.style.gridTemplateColumns = `repeat(${x.sets < 5 ? x.sets : Math.ceil(x.sets / 2)}, minmax(0, 1fr))`;

  const last = x.last && (sideOf(x.last.sets, 'Left').length ? [el('div', {}, 'Left ', ...words(ex, sideOf(x.last.sets, 'Left'))), el('div', {}, 'Right ', ...words(ex, sideOf(x.last.sets, 'Right')))] : words(ex, x.last.sets));
  const m = !going && G.liveMark(x.exId, W.liveId(), x.done);
  return [head(G.workout(a.wid).name, 'workout', workClock()),
    card('stack',
      el('div', {}, el('h2', { class: 'title' }, x.name), el('p', { class: 'soft tight' }, `${x.sets} ${x.sets === 1 ? 'set' : 'sets'} of ${x.low}–${x.high}${x.two ? ` each side, ${x.first.toLowerCase()} first` : ''}`),
        x.was && between(el('span', { class: 'small' }, 'Instead of ' + G.exercise(x.was).name), button('link', 'Undo', () => { delete a.swap[id]; delete a.lift[id]; W.keep(); draw(); }))),
      el('div', { class: 'noted' }, icon('pin', undefined, 18, 2), el('input', { class: 'field', type: 'text', maxlength: 300, 'aria-label': 'Notes', placeholder: 'Notes: seat height, form, anything', value: x.note, onchange: e => { const v = e.target.value.trim(); G.change((r, e2) => { if (e2[x.exId]) e2[x.exId].note = v; }); } })),
      el('div', { class: 'last' }, el('span', { class: 'soft tight' }, 'Last time'), el('b', {}, last || 'First time')),
      boxes,
      going ? [el('b', {}, fixing ? 'Fixing ' + name(at).toLowerCase() : name(at)),
        el('div', { class: 'inputs' }, el('div', {}, el('label', { for: 'kg' }, x.bw ? 'Extra (kg)' : 'Weight (kg)'), kg), el('div', {}, el('label', { for: 'reps' }, 'Reps'), el('div', { class: 'stepper' }, el('button', { type: 'button', 'aria-label': 'One less rep', onclick: bump(-1) }, icon('minus', undefined, 20, 2)), rp, el('button', { type: 'button', 'aria-label': 'One more rep', onclick: bump(1) }, icon('plus', undefined, 20, 2))))),
        el('div', { class: 'two feel' }, el('button', { type: 'button', onclick: save('Normal') }, 'Normal', el('small', {}, 'got it, good form')), el('button', { type: 'button', class: 'is-ish', onclick: save('Ish') }, 'Ish', el('small', {}, 'barely, or bad form'))),
        fixing && el('div', { class: 'two' }, button('quiet', 'Leave it', () => { draft = {}; draw(); }), button('quiet danger', 'Delete this set', () => { const r = x.done[draft.edit]; S.remove('Sets', r.id); draft = {}; draw(); toast('Set deleted', () => { S.save('Sets', r); draw(); }); }))]
      : [el('div', { class: 'verdict' }, mark(m.way), wayText(m)), link('workout', 'main', 'Back to the list'), button('link', 'Do one more set', () => { a.more[id] = (a.more[id] || 0) + 1; W.keep(); draw(); })]),
    (going || T.current() || G.routine().gap > 0) && restButton(x),
    el('div', { class: 'two' }, el('button', { class: 'quiet', type: 'button', onclick: () => swap(x) }, icon('swap', '#A5A3B3', 18, 2), 'Swap'), el('button', { class: 'quiet', type: 'button', disabled: n > 0, onclick: () => { a.skip[id] = true; W.keep(); go('workout'); } }, icon('skip', '#A5A3B3', 18, 2), 'Skip today'))];
}

/* ---------- choosing an exercise by typing or tapping ---------- */

/** A name box with your old exercises underneath. */
function chooser(leaveOut, pick, typed, top = []) {
  const list = el('div', { class: 'rows-in' }), f = field('Name', { placeholder: 'Type any exercise', maxlength: 80, oninput: e => { show(e.target.value); if (typed) typed(e.target.value); } }), box = f.querySelector('input');
  const show = q => {
    const t = q.trim().toLowerCase(), hits = Object.values(G.exercises()).filter(e => !leaveOut.includes(e.id) && (!t || e.name.toLowerCase().includes(t))).map(e => ({ e, h: G.history(e.id, W.liveId()).pop(), usual: top.includes(e.id) })).sort((a, b) => { if (a.usual !== b.usual) return a.usual ? -1 : 1; const x = a.h ? a.h.at : '', y = b.h ? b.h.at : ''; return x === y ? a.e.name.localeCompare(b.e.name) : x < y ? 1 : -1; }).slice(0, 6);
    list.replaceChildren(...(hits.length ? [el('p', { class: 'label' }, 'Or pick one you have'), ...hits.map(({ e, h, usual }) => el('button', { class: 'row line-top', type: 'button', onclick: () => pick(e) }, el('span', { class: 'grow' }, el('b', { class: 'name' }, e.name), el('small', {}, usual && el('span', { class: 'lilac' }, 'Your backup. '), h ? ['Last ', ...summary(e, h.sets)] : 'Not done yet')), icon('next', '#A5A3B3', 18)))] : []));
  };
  show('');
  return { field: f, list, name: () => box.value.trim(), box };
}
/** Finds an exercise with that name, or makes a new one. */
function useExercise(name, more) {
  const old = G.byName(name); if (old) return old.id;
  const id = G.uid('e');
  G.change((r, e) => { e[id] = Object.assign({ id, name, two: false, first: 'alt', bw: false, note: '' }, more); });
  return id;
}
function swap(x) {
  let how = x.two ? 'one' : 'both';
  const use = id => { const a = W.live(); if (id === (x.was || x.ex)) delete a.swap[x.id]; else a.swap[x.id] = id; delete a.lift[x.id]; delete a.first[x.id]; delete a.skip[x.id]; W.keep(); shut(); draw(); };
  // Backups come first: ones set for this spot, and ones you have done here before.
  const usual = [x.was, ...(x.alt || []), ...state.tabs.Sets.filter(r => G.more(r).item === x.id).map(r => r.exercise_id)];
  const c = chooser([x.exId], e => use(e.id), undefined, usual);
  open('What are you doing instead?', el('p', { class: 'soft tight' }, 'Just for today. Your routine stays the same.'), c.field,
    el('div', {}, el('p', { class: 'label' }, 'If it’s new, how do you do it?'), choice([['both', 'Both together'], ['one', 'One side at a time']], how, k => { how = k; }, 'How do you do it?')),
    button('main', 'Use this', () => { if (c.name()) use(useExercise(c.name(), { two: how === 'one' })); else c.box.focus(); }), c.list);
}

/* ---------- my workouts ---------- */

function workouts() {
  const r = G.routine();
  const box = card('rows', r.workouts.map(w => el('div', { class: 'row', 'data-id': w.id }, el('button', { class: 'grip', type: 'button', 'aria-label': 'Move ' + w.name }, icon('grip')), link('edit-' + w.id, 'row inner', el('span', { class: 'grow' }, el('b', { class: 'name' }, w.name), el('small', {}, countText(w))), icon('next', '#A5A3B3', 18)))));
  sortable(box, ids => G.change(x => { x.workouts.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); }));
  return [head('My workouts', ''), r.workouts.length > 0 && box,
    card('stack', smallField('Workouts a week', { inputmode: 'numeric', value: String(r.goal), onchange: e => { const n = parseInt(e.target.value, 10); if (n > 0 && n < 15) G.change(x => { x.goal = n; }); else e.target.value = r.goal; } }),
      smallField('Time limit (minutes)', { inputmode: 'numeric', value: String(r.limit), onchange: e => { const n = parseInt(e.target.value, 10); if (n > 0 && n < 600) G.change(x => { x.limit = n; }); else e.target.value = r.limit; } }),
      smallField('Rest before the next exercise', { value: r.gap ? G.clock(r.gap) : 'Off', onfocus: e => e.target.select(), onchange: e => { const s = G.readRest(e.target.value); if (s !== null) G.change(x => { x.gap = s; }); draw(); } })),
    el('button', { class: 'main', type: 'button', onclick: newWorkout }, icon('plus', '#fff', 20, 2), 'Add workout')];
}
function newWorkout() {
  const f = field('Name', { placeholder: 'Push, Legs, anything', maxlength: 60 });
  open('Add a workout', form(() => {
    const name = f.querySelector('input').value.trim(); if (!name) return 'Give it a name.';
    const id = G.uid('w'); G.change(r => { r.workouts.push({ id, name, since: S.today(), items: [] }); }); go('edit-' + id);
  }, 'Add workout', f));
  f.querySelector('input').focus();
}
const itemText = i => `${i.sets} × ${i.low}–${i.high}, rest ${i.rest ? G.clock(i.rest) : 'off'}${i.optional ? ', optional' : ''}`;
const whole = (e, lo, hi, set) => { const n = parseInt(e.target.value, 10); if (n >= lo && n <= hi) set(n); draw(); };

/** The questions about how you do an exercise. Used when adding and when editing. */
function howFields(v, set) {
  const extra = el('div', { class: 'stack' });
  const show = () => extra.replaceChildren(...(v.two ? [el('div', {}, el('p', { class: 'label' }, 'Which side starts?'), choice([['alt', 'Alternate'], ['left', 'Left'], ['right', 'Right']], v.first || 'alt', k => { v.first = k; set('first', k); }, 'Which side starts?')),
    smallField('Rest between sides', { value: v.between ? G.clock(v.between) : 'Off', onfocus: e => e.target.select(), onchange: e => { const s = G.readRest(e.target.value); if (s !== null) { v.between = s; set('between', s); } e.target.value = v.between ? G.clock(v.between) : 'Off'; } })] : []));
  show();
  return [el('div', {}, el('p', { class: 'label' }, 'How do you do it?'), choice([['both', 'Both together'], ['one', 'One side at a time']], v.two ? 'one' : 'both', k => { v.two = k === 'one'; set('two', v.two); show(); }, 'How do you do it?')), extra,
    el('div', {}, el('p', { class: 'label' }, 'What do you lift?'), choice([['kg', 'A weight'], ['bw', 'My body']], v.bw ? 'bw' : 'kg', k => { v.bw = k === 'bw'; set('bw', v.bw); }, 'What do you lift?'), el('p', { class: 'small help' }, 'Pick My body for things like pull-ups. You only type extra weight.'))];
}

let opened = '';
function edit(wid) {
  const w = G.workout(wid);
  if (!w) { location.replace('#workouts'); return null; }
  const item = (id, fn) => G.change((r, e) => { const it = r.workouts.find(x => x.id === wid).items.find(x => x.id === id); fn(it, e[it.ex]); });
  const box = el('div', { class: 'stack' }, w.items.map(it => {
    const ex = G.exercise(it.ex), on = opened === it.id;
    const top = el('div', { class: 'row', 'aria-expanded': String(on) }, el('button', { class: 'grip', type: 'button', 'aria-label': 'Move ' + ex.name }, icon('grip')), el('button', { class: 'row inner', type: 'button', onclick: () => { opened = on ? '' : it.id; draw(); } }, el('span', { class: 'grow' }, el('b', { class: 'name' }, ex.name), !on && el('small', {}, itemText(it))), icon(on ? 'close' : 'next', '#A5A3B3', 18)));
    if (!on) return el('section', { class: 'card slimcard', 'data-id': it.id }, top);
    const others = G.routine().workouts.filter(x => x.id !== wid && x.items.some(i => i.ex === it.ex)).map(x => x.name);
    const v = { two: ex.two, first: ex.first, bw: ex.bw, between: it.between };
    return el('section', { class: 'card slimcard open', 'data-id': it.id }, top, el('div', { class: 'stack inside' },
      field('Name', { value: ex.name, maxlength: 80, onchange: e => { const n = e.target.value.trim(); if (n) item(it.id, (i, x) => { x.name = n; }); draw(); } }, 'Renaming keeps all its history.' + (others.length ? ` It also changes in ${others.join(' and ')}.` : '')),
      ...howFields(v, (k, val) => item(it.id, (i, x) => { if (k === 'between') i.between = val; else x[k] = val; })),
      smallField('Sets', { inputmode: 'numeric', value: String(it.sets), onfocus: e => e.target.select(), onchange: e => whole(e, 1, 12, n => item(it.id, i => { i.sets = n; })) }),
      smallField('Lowest reps', { inputmode: 'numeric', value: String(it.low), onfocus: e => e.target.select(), onchange: e => whole(e, 1, 200, n => item(it.id, i => { i.low = n; i.high = Math.max(n, i.high); })) }),
      smallField('Highest reps', { inputmode: 'numeric', value: String(it.high), onfocus: e => e.target.select(), onchange: e => whole(e, 1, 200, n => item(it.id, i => { i.high = n; i.low = Math.min(n, i.low); })) }),
      smallField('Rest between sets', { value: it.rest ? G.clock(it.rest) : 'Off', onfocus: e => e.target.select(), onchange: e => { const s = G.readRest(e.target.value); if (s !== null) item(it.id, i => { i.rest = s; }); draw(); } }),
      choice([['no', 'Always do it'], ['yes', 'Optional']], it.optional ? 'yes' : 'no', k => item(it.id, i => { i.optional = k === 'yes'; }), 'Optional'),
      field('Notes', { value: ex.note || '', maxlength: 300, placeholder: 'Seat height, form, anything', onchange: e => item(it.id, (i, x) => { x.note = e.target.value.trim(); }) }),
      el('button', { class: 'quiet', type: 'button', onclick: () => { const c = chooser([it.ex], x => put(x.id)), put = id => { item(it.id, i => { i.alt = [i.ex, ...(i.alt || [])].filter((a, k, l) => a !== id && l.indexOf(a) === k).slice(0, 3); i.ex = id; }); shut(); draw(); toast('Replaced'); }; open('Replace ' + ex.name, el('p', { class: 'soft tight' }, 'The old one becomes your backup, first in the Swap list.'), c.field, button('main', 'Use this', () => { if (c.name()) put(useExercise(c.name(), { two: ex.two })); else c.box.focus(); }), c.list); } }, icon('swap', '#A5A3B3', 18, 2), 'Replace with another exercise'),
      el('button', { class: 'quiet danger', type: 'button', onclick: () => { const old = structuredClone(state.settings.routine); G.change(r => { const x = r.workouts.find(y => y.id === wid); x.items = x.items.filter(i => i.id !== it.id); }); opened = ''; draw(); toast(ex.name + ' deleted', () => { S.setSettings({ routine: old }); draw(); }); } }, icon('bin', undefined, 18, 2), 'Delete from ' + w.name),
      el('p', { class: 'small' }, 'Either way, the old history stays in Progress.')));
  }));
  sortable(box, ids => G.change(r => { r.workouts.find(x => x.id === wid).items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); }));
  return [head('Edit ' + w.name, 'workouts'),
    field('Workout name', { value: w.name, maxlength: 60, onchange: e => { const n = e.target.value.trim(); if (n) G.change(r => { r.workouts.find(x => x.id === wid).name = n; }); draw(); } }), box,
    link('add-' + wid, 'main', icon('plus', '#fff', 20, 2), 'Add exercise'),
    button('quiet danger', 'Delete this workout', () => open(`Delete ${w.name}?`, el('p', {}, 'Your logged sets stay in Progress and in your sheet.'), button('main', 'Keep it', shut), button('quiet danger', 'Delete ' + w.name, () => {
      if (W.live() && W.live().wid === wid) { shut(); toast('Finish this workout first'); return; }
      const old = structuredClone(state.settings.routine); G.change(r => { r.workouts = r.workouts.filter(x => x.id !== wid); }); shut(); go('workouts'); toast(w.name + ' deleted', () => { S.setSettings({ routine: old }); draw(); });
    })))];
}

function add(wid) {
  const w = G.workout(wid);
  if (!w) { location.replace('#workouts'); return null; }
  const v = { two: false, first: 'alt', bw: false, between: 0 }, back = W.live() && W.live().wid === wid ? 'workout' : 'edit-' + wid;
  const err = el('p', { class: 'error', role: 'alert' }), how = el('div', { class: 'stack' }, ...howFields(v, () => {}));
  const c = chooser(w.items.map(i => i.ex), e => { c.box.value = e.name; known(); });
  // An exercise you already have keeps its own answers.
  const known = () => { const e = G.byName(c.name()); how.hidden = Boolean(e); c.list.hidden = Boolean(e); };
  c.box.addEventListener('input', known);
  const sets = smallField('Sets', { inputmode: 'numeric', value: '2' }), low = smallField('Lowest reps', { inputmode: 'numeric', value: '8' }), high = smallField('Highest reps', { inputmode: 'numeric', value: '12' }), rest = smallField('Rest between sets', { value: '1:30' }), note = field('Notes', { maxlength: 300, placeholder: 'Seat height, form, anything' });
  const val = f => f.querySelector('input').value, int = f => parseInt(val(f), 10);
  return [head('Add to ' + w.name, back), card('stack', c.field, how, sets, low, high, rest, note), err,
    button('main', 'Add exercise', () => {
      const s = int(sets), a = int(low), b = int(high), r = G.readRest(val(rest)), name = c.name();
      if (!name) { err.textContent = 'Type a name first.'; c.box.focus(); return; }
      if (!(s > 0 && s < 13) || !(a > 0) || !(b >= a) || r === null) { err.textContent = 'Check the sets, reps and rest.'; return; }
      const ex = useExercise(name, { two: v.two, first: v.first, bw: v.bw, note: val(note).trim() });
      G.change(x => { x.workouts.find(y => y.id === wid).items.push({ id: G.uid('i'), ex, sets: s, low: a, high: b, rest: r, between: v.between, optional: false }); });
      go(back); toast(name + ' added');
    }), c.list];
}

/* ---------- progress ---------- */

const view = { by: 'w', rows: 10 };
const switcher = () => choice([['w', 'Weeks'], ['m', 'Months'], ['y', 'Years']], view.by, k => { view.by = k; view.rows = 10; draw(); }, 'Show by');
const axis = (by, k) => by === 'w' && k === G.monday(S.today()) ? 'Now' : by === 'm' ? G.toDate(k + '-01').toLocaleDateString('en-AU', { month: 'short' }) : by === 'w' ? G.short(k) : k;

function progress() {
  const by = view.by, live = W.liveId(), all = G.sessions(live), chart = el('div', { class: 'chart' });
  const span = by === 'y' ? Math.max(1, new Date().getFullYear() - Number(all.reduce((a, w) => w.date < a ? w.date : a, S.today()).slice(0, 4)) + 1) : 6;
  const pts = G.lastPeriods(by, span).map(k => ({ label: axis(by, k), value: all.filter(w => G.period(by, w.date) === k).length }));
  later(() => Chart.bars(chart, pts, by === 'w' ? G.routine().goal : 0, 'Workouts'));
  const ids = [...new Set(state.tabs.Sets.filter(x => x.exercise_id && x.session_id !== live).map(x => x.exercise_id))];
  const list = ids.map(id => {
    const ex = G.exercise(id);
    if (by === 'w') { const h = G.history(id, live), t = h.pop(), p = h.pop(); return { id, ex, at: t.at, way: t.way, run: t.run, from: p && G.bestSet(ex, p.sets), to: G.bestSet(ex, t.sets) }; }
    const g = G.groupBest(id, by, live), t = g.pop(), p = g.pop(); return { id, ex, at: t.key, way: t.way, from: p && p.best, to: t.best };
  }).sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : a.ex.name.localeCompare(b.ex.name));
  const w = (ex, x) => ex.bw ? (x.weight ? '+' + G.num(x.weight) : 'Body') + ' × ' + x.reps : G.num(x.weight || 0) + ' × ' + x.reps;
  const skip = G.skipped(by, live);
  return [head('Progress', ''), switcher(),
    card('', between(el('h2', {}, 'Workouts'), el('span', { class: 'small' }, by === 'w' ? `Goal ${G.routine().goal} a week` : by === 'm' ? 'Each month' : 'Each year')), chart),
    el('div', { class: 'legend' }, [['up', 'up'], ['same', 'same'], ['down', 'down'], ['stuck', 'same 3+ times']].map(([k, t]) => el('span', {}, mark(k), t))),
    card('rows', el('div', { class: 'line' }, el('h2', {}, 'Your exercises'), el('span', { class: 'small' }, by === 'w' ? 'Latest vs last time' : by === 'm' ? 'Best each month' : 'Best each year')),
      list.length ? list.map(x => link('ex-' + x.id, 'row', mark(x.way), el('span', { class: 'grow' }, el('b', { class: 'name' }, x.ex.name), el('small', {}, x.from ? w(x.ex, x.from) + ' → ' : '', w(x.ex, x.to), !x.from && ', first time', x.way === 'stuck' && el('span', { class: 'stuck' }, ` same for ${x.run} workouts`), x.way === 'reset' && el('span', { class: 'lilac' }, ' lighter, more reps'))), icon('next', '#A5A3B3', 18))) : el('p', { class: 'empty' }, 'Finish a workout and your exercises show up here.')),
    skip.length > 0 && card('rows', el('div', { class: 'line' }, el('h2', {}, 'Skipped most'), el('span', { class: 'small' }, G.periodName(by, G.period(by, S.today())))), skip.map(([n, c]) => el('div', { class: 'line' }, el('span', {}, n), el('span', { class: 'ish' }, c === 1 ? '1 time' : c + ' times'))))];
}

function oneExercise(id) {
  const ex = G.exercise(id), by = view.by, live = W.liveId(), h = G.history(id, live), latest = h[h.length - 1], chart = el('div', { class: 'chart' });
  const top = head(ex.name, 'progress', G.exercises()[id] && el('button', { class: 'iconlink edge', type: 'button', 'aria-label': 'Rename or change', onclick: () => changeExercise(id) }, icon('more', undefined, 24)));
  if (!latest) return [top, el('p', { class: 'empty' }, 'Nothing logged for this yet.')];
  const best = G.bestSet(ex, h.flatMap(t => t.sets)), f = G.scorer(ex), g = G.groupBest(id, by, live), shown = g.slice(by === 'w' ? -8 : -12);
  later(() => Chart.line(chart, shown.map(x => ({ label: axis(by, x.key), value: Math.round(f(x.best) * 10) / 10, ish: x.ish })), 'Strength', 4));
  const word = { up: 'Going up', same: 'Same as last time', down: 'Went down', stuck: `Same for ${latest.run} workouts`, new: 'First time', reset: 'Lighter, more reps' }[latest.way];
  const rows = by === 'w' ? h.slice().reverse() : g.slice().reverse();
  return [top, card('between', el('div', {}, el('p', { class: 'soft tight' }, 'Best so far'), el('p', { class: 'count' }, kgText(ex, best.weight) + ' × ' + best.reps)), el('span', { class: 'headline small' }, mark(latest.way), word)),
    switcher(),
    card('', between(el('h2', {}, 'Strength'), shown.some(x => x.ish) && el('span', { class: 'key' }, el('i', { class: 'dot' }), 'had an ish set')), chart, el('p', { class: 'small help' }, `Your best set each ${{ w: 'week', m: 'month', y: 'year' }[by]}. Weight and reps rolled into one number.`)),
    card('rows', rows.slice(0, view.rows).map(t => by === 'w'
      ? el('button', { class: 'row', type: 'button', onclick: () => fix(ex, t) }, el('span', { class: 'when' }, t.date === S.today() ? 'Today' : G.short(t.date)), el('span', { class: 'grow big' }, summary(ex, t.sets)), mark(t.way))
      : el('div', { class: 'row' }, el('span', { class: 'when' }, G.periodName(by, t.key)), el('span', { class: 'grow big' }, words(ex, [t.best])), mark(t.way)))),
    rows.length > view.rows && button('quiet', 'Show older', () => { view.rows += 20; draw(); }), by === 'w' && el('p', { class: 'small' }, 'Tap a workout to fix a mistake.')];
}
/** Fix the numbers of an old workout. */
function fix(ex, t) {
  const rows = t.sets.map(x => {
    const r = { x, kg: el('input', { class: 'field', type: 'text', inputmode: 'decimal', 'aria-label': 'Weight', value: G.num(x.weight || 0) }), reps: el('input', { class: 'field', type: 'text', inputmode: 'numeric', 'aria-label': 'Reps', value: String(x.reps) }), feel: x.feel, gone: false };
    const b = el('button', { class: 'quiet', type: 'button', onclick: () => { r.feel = r.feel === 'Ish' ? 'Normal' : 'Ish'; paint(); } }), paint = () => { b.textContent = r.feel === 'Ish' ? 'Ish' : 'OK'; b.classList.toggle('ish', r.feel === 'Ish'); }; paint();
    r.el = el('div', { class: 'fix' }, `Set ${x.set}${x.side ? ' ' + x.side[0] : ''}`, r.kg, r.reps, b, el('button', { class: 'iconlink', type: 'button', 'aria-label': 'Delete this set', onclick: () => { r.gone = true; r.el.remove(); } }, icon('bin', undefined, 18, 1.8)));
    return r;
  });
  open(`${ex.name}, ${G.short(t.date)}`, form(() => {
    const save = [];
    for (const r of rows.filter(q => !q.gone)) { const w = readKg(r.kg.value), n = parseInt(r.reps.value, 10); if (w === null || !(n > 0 && n <= 500)) return `Check set ${r.x.set}.`; save.push(Object.assign({}, r.x, { weight: w, reps: n, feel: r.feel })); }
    const gone = rows.filter(r => r.gone).map(r => r.x.id);
    if (gone.length) S.remove('Sets', ...gone);
    if (save.length) S.save('Sets', ...save);
    draw(); toast('Changed');
  }, 'Save', el('div', { class: 'fix small heads' }, el('span'), el('span', {}, 'kg'), el('span', {}, 'reps')), ...rows.map(r => r.el)));
}
function changeExercise(id) {
  const ex = G.exercise(id), v = { two: ex.two, first: ex.first, bw: ex.bw, between: 0 }, name = field('Name', { value: ex.name, maxlength: 80 }, 'Renaming keeps all its history.'), note = field('Notes', { value: ex.note || '', maxlength: 300 });
  const how = howFields(v, () => {});
  open('Change exercise', form(() => {
    const n = name.querySelector('input').value.trim(), clash = G.byName(n); if (!n) return 'It needs a name.'; if (clash && clash.id !== id) return 'You already have an exercise with that name.';
    G.change((r, e) => { Object.assign(e[id], { name: n, two: v.two, first: v.first || 'alt', bw: v.bw, note: note.querySelector('input').value.trim() }); if (v.between) for (const w of r.workouts) for (const i of w.items) if (i.ex === id) i.between = v.between; });
    draw(); toast('Changed');
  }, 'Save', name, ...how, note));
}

/* ---------- settings ---------- */

function settings() {
  const row = (name, side, fn, cls) => el('button', { class: 'line wide', type: 'button', onclick: fn }, el('span', { class: cls }, name), el('span', { class: 'small' }, side));
  const p = T.permission(), n = S.waiting();
  return [head('Settings', ''),
    card('rows', row('Google Sheet', S.info.text || 'Connected', () => S.sync()), row('Rest alerts', p === 'granted' ? 'On' : p === 'denied' ? 'Blocked in phone settings' : p === 'none' ? 'Not on this browser' : 'Tap to allow', () => { if (p === 'default') T.askPermission().then(draw); })),
    card('rows', row('Connect another device', '', share), row('Save a backup', 'To your downloads', backup), row('Load a file', 'Backup or routine', pickFile), row('Disconnect this device', '', () => open('Disconnect this device?', el('p', {}, n ? `${n} changes have not reached your sheet yet and would be lost. Connect to the internet first.` : 'Your sheet keeps everything. You’ll need the link and key, or the code from another device, to connect again.'), button('main', 'Stay connected', shut), button('quiet danger', 'Disconnect', () => { if (T.current()) T.stop(); shut(); S.disconnect(); go(''); })), 'danger'))];
}
function share() {
  const q = window.qrcode(0, 'L');
  q.addData(location.origin + location.pathname + '#connect=' + S.deploymentId(state.link) + '.' + state.key); q.make();
  open('Connect another device', el('p', { class: 'soft tight' }, 'Scan this with the other device’s camera. It holds your secret key, so don’t screenshot it or share it.'), el('img', { class: 'qr', alt: 'Code to scan', src: q.createDataURL(6, 12) }));
}
function backup() {
  const a = el('a', { download: `Gym Tracker backup ${S.today()}.json`, href: URL.createObjectURL(new Blob([JSON.stringify({ app: 'gym-tracker', saved: new Date().toISOString(), settings: state.settings, tabs: state.tabs })], { type: 'application/json' })) });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Saved to your downloads');
}
function pickFile() {
  const i = el('input', { type: 'file', accept: '.json,application/json' });
  i.onchange = async () => {
    let f; try { f = G.readFile(await i.files[0].text()); } catch (e) { open('That file doesn’t work', el('p', {}, 'Pick a Gym Tracker routine or backup file.')); return; }
    const w = f.settings ? f.settings.routine.workouts : [], had = G.routine().workouts.length;
    if (!w.length && !f.count) { open('Nothing new', el('p', {}, 'Everything in that file is already here.')); return; }
    if (W.live() && w.length) { toast('Finish your workout first'); return; }
    open('Load this file?', w.length > 0 && el('div', {}, w.map(x => el('div', { class: 'line' }, el('span', {}, x.name), el('span', { class: 'small' }, countText(x))))), f.count > 0 && el('p', {}, `${f.count} new logs will be added.`), w.length > 0 && had > 0 && el('p', { class: 'ish' }, 'This replaces your current workouts. Your logged sets stay.'),
      button('main', 'Load it', () => { if (f.settings) S.setSettings(f.settings); for (const t in f.rows) if (f.rows[t].length) S.save(t, ...f.rows[t]); shut(); go(''); draw(); toast('Loaded'); }));
  };
  i.click();
}

/* ---------- drawing ---------- */

const SCREENS = [[/^$/, home], [/^workout$/, work], [/^do-(.+)$/, doing], [/^progress$/, progress], [/^ex-(.+)$/, oneExercise], [/^workouts$/, workouts], [/^edit-(.+)$/, edit], [/^add-(.+)$/, add], [/^settings$/, settings]];
let after = [], shown = null, waitingToDraw = false;
const later = fn => after.push(fn);
const spots = {};
function draw() {
  const on = S.connected(); waitingToDraw = false;
  $('connect').hidden = on; $('app').hidden = !on;
  if (!on) { shown = null; if (S.info.bad) $('connect-error').textContent = S.info.text + '. Connect again to carry on. Nothing you saved is lost.'; return; }
  const hash = location.hash.slice(1); let hit = null, fn = home;
  for (const [re, f] of SCREENS) if ((hit = hash.match(re))) { fn = f; break; }
  after = [];
  const kids = fn(hit && hit[1]);
  if (!kids) return;
  const same = shown === hash, y = scrollY; if (!same && shown !== null) spots[shown] = y;
  $('app').className = 'page' + (fn === home && G.routine().workouts.length ? ' wide' : '');
  $('app').replaceChildren(...kids.flat().filter(Boolean));
  for (const f of after) f();
  shown = hash; scrollTo(0, same ? y : fn === home || fn === work || fn === progress ? spots[hash] || 0 : 0);
  drawStatus();
}
function drawStatus() {
  const s = $('status'); if (!s) return;
  s.textContent = S.info.full ? 'This device is full' : S.info.text; s.classList.toggle('down', S.info.bad);
}
const typing = () => { const a = document.activeElement; return Boolean(a && a.tagName === 'INPUT' && $('app').contains(a)) || Boolean($('app').querySelector('.held')) || /^add-/.test(location.hash.slice(1)); };
S.onChange(what => {
  if (what === 'status') { drawStatus(); return; }
  if (S.connected()) W.tidy();
  if (state.lastSync) clearTests();
  if (S.connected() && !$('app').hidden && typing()) { waitingToDraw = true; return; }
  draw();
});
/** Removes the made-up sets left by the first test version. */
function clearTests() {
  const old = state.tabs.Sets.filter(x => x.workout === 'Test' && x.exercise === 'Test exercise' && !x.exercise_id).map(x => x.id);
  if (old.length) S.remove('Sets', ...old);
}
document.addEventListener('focusout', () => setTimeout(() => { if (waitingToDraw && !typing()) draw(); }, 50));
addEventListener('hashchange', () => { shut(); if (!/^edit-/.test(location.hash.slice(1))) opened = ''; if (!/^ex-/.test(location.hash.slice(1))) view.rows = 10; draw(); });
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (!typing()) draw(); } });

/** Moves the clocks without redrawing the screen. */
function tick() {
  if (document.hidden) return;
  const c = $('clock'), r = $('rest');
  if (c && W.live()) { const s = W.minutes(); c.querySelector('b').textContent = longClock(s); c.classList.toggle('late', s > G.routine().limit * 60); }
  if (r && T.current()) { if (T.over() !== r.classList.contains('go')) redrawRest(); else r.querySelector('.time').textContent = G.clock(T.left()); }
}
function redrawRest() {
  const r = $('rest'), id = (location.hash.match(/^#do-(.+)$/) || [])[1], x = r && id && W.live() && W.item(id);
  if (x) r.replaceWith(restButton(x));
}
setInterval(tick, 250);
T.onRest(redrawRest);

/* ---------- connecting ---------- */

async function connect(who) {
  const err = $('connect-error'), btn = $('connect-form').querySelector('.main');
  err.textContent = ''; btn.disabled = true; btn.textContent = 'Connecting…';
  try { await S.connect(who); $('link').value = $('key').value = ''; } catch (e) {
    err.textContent = e.code === 'wrong_key' ? 'That key is not right. Copy it again from the script.'
      : e.code === 'wrong_sheet' ? 'That link belongs to a different sheet. Use the link from Gym Tracker Data.'
      : 'Could not reach your sheet. Check the link, and that access is set to “Anyone”.';
  }
  btn.disabled = false; btn.textContent = 'Connect';
}
$('connect-form').addEventListener('submit', e => {
  e.preventDefault();
  const url = $('link').value.trim(), key = $('key').value.trim();
  if (!S.deploymentId(url)) { $('connect-error').textContent = 'That link should start with https://script.google.com and end with /exec.'; return; }
  if (!key) { $('connect-error').textContent = 'Paste your secret key too.'; return; }
  connect({ link: url, key });
});

// A scanned code opens the app with the link and key after the #. That part never leaves the device.
const scan = location.hash.match(/^#connect=([A-Za-z0-9_-]+)\.([A-Za-z0-9]+)$/);
if (scan) history.replaceState(null, '', location.pathname);
W.tidy();
draw();
if (scan) connect({ link: 'https://script.google.com/macros/s/' + scan[1] + '/exec', key: scan[2] }); else S.sync();
addEventListener('online', () => S.sync());
let day = S.today();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; W.tidy(); if (day !== S.today() || !typing()) { day = S.today(); draw(); } S.sync(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
