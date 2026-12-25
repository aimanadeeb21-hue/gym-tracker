// The workout you are doing right now. It is kept on this device until you finish.
// Every set still goes straight to your sheet as you log it.
import * as S from './store.js';
import * as G from './gym.js';

const STORE = 'gym-tracker-active';
let now = null;
try { now = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { /* none running */ }
export const live = () => now;
export const liveId = () => now ? now.id : '';
export function keep() { try { now ? localStorage.setItem(STORE, JSON.stringify(now)) : localStorage.removeItem(STORE); } catch (e) { /* carries on */ } }

export function start(wid) {
  now = { id: crypto.randomUUID(), wid, date: S.today(), started: new Date().toISOString(), skip: {}, swap: {}, first: {}, more: {}, lift: {} };
  keep();
}
/** Stops a workout that has nothing in it yet, and hands it back in case that was a mistake. */
export function cancel() { const old = now; now = null; keep(); return old; }
export function restore(old) { now = old; keep(); }
export const empty = () => !allSets().length;
export const minutes = () => Math.max(0, Math.floor((Date.now() - new Date(now.started)) / 1000));

export function items() {
  const w = now && G.workout(now.wid);
  return w ? w.items.map(view) : [];
}
function view(it) {
  const exId = now.swap[it.id] || it.ex, ex = G.exercise(exId), sets = it.sets + (now.more[it.id] || 0);
  const x = Object.assign({}, it, { exId, name: ex.name, two: Boolean(ex.two), bw: Boolean(ex.bw), note: ex.note || '', was: now.swap[it.id] ? it.ex : '', skipped: Boolean(now.skip[it.id]), sets, between: ex.two ? it.between || 0 : 0 });
  x.done = S.state.tabs.Sets.filter(r => r.session_id === now.id && r.exercise_id === exId && G.more(r).item === it.id).sort((a, b) => a.set - b.set || (a.created < b.created ? -1 : 1));
  x.last = G.history(exId, now.id).pop();
  x.first = now.first[it.id] || startSide(ex, x.last);
  x.total = x.two ? sets * 2 : sets;
  x.full = x.done.length >= x.total;
  return x;
}
export const item = id => items().find(x => x.id === id);

/** With Alternate, the side that starts swaps each workout. */
function startSide(ex, last) {
  if (!ex.two) return '';
  if (ex.first === 'left') return 'Left';
  if (ex.first === 'right') return 'Right';
  const went = last && last.sets.slice().sort((a, b) => a.created < b.created ? -1 : 1).find(x => x.side);
  return went && went.side === 'Left' ? 'Right' : 'Left';
}
/** Which side comes at this point. The order stays the same all workout, so both sides rest equally. */
export function side(x, i) {
  if (!x.two) return '';
  if (x.done[i]) return x.done[i].side;
  return i % 2 === 0 ? x.first : side(x, i - 1) === 'Left' ? 'Right' : 'Left';
}
export const step = x => x.two && !x.between ? 2 : 1;
export const setNumber = (x, i) => Math.floor(i / (x.two ? 2 : 1)) + 1;

/** The numbers to start from: the same set last time, or the last set you just did. */
export function guess(x, i) {
  const s = side(x, i), n = setNumber(x, i), before = x.done[x.done.length - 1];
  const old = x.last ? x.last.sets.filter(r => !x.two || r.side === s || !r.side) : [];
  const same = old.find(r => r.set === n) || old[old.length - 1];
  return { kg: before ? before.weight : same ? same.weight : x.bw ? 0 : null, reps: same ? same.reps : before ? before.reps : x.low };
}

export function log(x, kg, reps, feel) {
  const i = x.done.length, first = !S.state.tabs.Sets.some(r => r.session_id === now.id);
  S.save('Sets', S.newRow({ date: now.date, workout: G.workout(now.wid).name, exercise: x.name, set: setNumber(x, i), side: side(x, i), weight: kg, reps, feel, exercise_id: x.exId, session_id: now.id, extra: JSON.stringify({ item: x.id }) }));
  if (now.skip[x.id]) { delete now.skip[x.id]; keep(); }
  if (first) row('');
}
const allSets = () => S.state.tabs.Sets.filter(r => r.session_id === now.id);

export function leftOut() { return items().filter(x => !x.done.length && !x.optional && !(x.was && allSets().some(r => G.more(r).item === x.id))); }
function row(finished) {
  const w = G.workout(now.wid), list = items(), out = leftOut(), did = list.filter(x => allSets().some(r => G.more(r).item === x.id)).length;
  S.save('Workouts', S.newRow({ id: now.id, date: now.date, workout: w ? w.name : 'Workout', started: now.started, finished, skipped: finished ? out.map(x => x.name).join(', ') : '', extra: JSON.stringify(finished ? { w: now.wid, did, of: did + out.length, skip: out.map(x => x.exId) } : { w: now.wid }) }));
}
export function finish(at) {
  if (allSets().length) row(at || new Date().toISOString());
  now = null; keep();
}
export function throwAway() {
  S.remove('Sets', ...allSets().map(r => r.id));
  if (S.state.tabs.Workouts.some(r => r.id === now.id)) S.remove('Workouts', now.id);
  now = null; keep();
}
/** Closes a workout that was forgotten, using the time of its last set. */
export function tidy() {
  if (!now) return;
  const sets = allSets(), last = sets.reduce((a, r) => r.created > a ? r.created : a, now.started);
  if (!G.workout(now.wid) || Date.now() - new Date(last) > 4 * 3600000) finish(last);
}
