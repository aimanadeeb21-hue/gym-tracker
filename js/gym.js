// The thinking part: your routine, your history, and whether you are going up or down.
import * as S from './store.js';
const { state } = S;

export const uid = p => p + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
export const routine = () => Object.assign({ workouts: [], goal: 4, limit: 75, gap: 120 }, state.settings.routine);
export const exercises = () => state.settings.exercises || {};
export const exercise = id => exercises()[id] || { id, name: (state.tabs.Sets.find(x => x.exercise_id === id) || {}).exercise || 'Exercise', first: 'alt' };
export const workout = id => routine().workouts.find(w => w.id === id);
export const byName = name => Object.values(exercises()).find(e => e.name.trim().toLowerCase() === name.trim().toLowerCase());

/** Changes the routine, the exercises, or both, then saves them. */
export function change(fn) {
  const r = structuredClone(routine()), e = structuredClone(exercises());
  fn(r, e);
  const out = {};
  if (JSON.stringify(r) !== JSON.stringify(state.settings.routine)) out.routine = r;
  if (JSON.stringify(e) !== JSON.stringify(state.settings.exercises)) out.exercises = e;
  if (Object.keys(out).length) S.setSettings(out);
}
export const more = x => { try { return JSON.parse(x.extra || '{}') || {}; } catch (e) { return {}; } };

/* ---------- dates ---------- */

export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const toText = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return toText(d); };
export const monday = s => addDays(s, -((toDate(s).getDay() + 6) % 7));
export const short = s => toDate(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
export const period = (by, date) => by === 'w' ? monday(date) : by === 'm' ? date.slice(0, 7) : date.slice(0, 4);
export function periodName(by, key) {
  if (key === period(by, S.today())) return by === 'w' ? 'This week' : by === 'm' ? 'This month' : 'This year';
  return by === 'w' ? short(key) : by === 'm' ? toDate(key + '-01').toLocaleDateString('en-AU', { month: 'short', year: key.slice(0, 4) === S.today().slice(0, 4) ? undefined : '2-digit' }) : key;
}

/* ---------- is a set better than another? ---------- */

const bodyWeight = () => { const b = state.tabs.Body.slice().sort((a, c) => a.date < c.date ? -1 : 1).pop(); return b ? b.kg : 70; };
/** Body weight exercises count your weight plus anything extra. */
export const scorer = ex => { const base = ex.bw ? bodyWeight() : 0; return x => Math.max((x.weight || 0) + base, 1) * (1 + x.reps / 30); };
const volume = (ex, sets) => { const base = ex.bw ? bodyWeight() : 0; return sets.reduce((t, x) => t + Math.max((x.weight || 0) + base, 1) * x.reps, 0); };
export const bestSet = (ex, sets) => { const f = scorer(ex); return sets.reduce((a, x) => !a || f(x) > f(a) + 0.001 ? x : a, null); };

export function compare(ex, before, now) {
  const f = scorer(ex), top = l => Math.max(...l.map(f)), d = top(now) - top(before), v = volume(ex, now) - volume(ex, before);
  return d > 0.05 ? 'up' : d < -0.05 ? 'down' : v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'same';
}

const inOrder = (a, b) => a.set - b.set || (a.created < b.created ? -1 : 1);
/** Every time you did this exercise, oldest first, each marked new, up, same, down or stuck. */
export function history(id, leaveOut) {
  const ex = exercise(id), times = new Map();
  for (const x of state.tabs.Sets) {
    if (x.exercise_id !== id || (leaveOut && x.session_id === leaveOut)) continue;
    const key = x.session_id || x.date;
    if (!times.has(key)) times.set(key, { key, date: x.date, at: x.created, sets: [] });
    const t = times.get(key); t.sets.push(x); if (x.created < t.at) t.at = x.created;
  }
  const list = [...times.values()].sort((a, b) => a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.at < b.at ? -1 : 1);
  list.forEach((t, i) => {
    t.sets.sort(inOrder);
    mark(ex, list[i - 1], t);
  });
  return list;
}
/** Going lighter to reach your target reps is not going down. It counts when last time was under
 *  the lowest target reps, and this time is lighter with more reps. */
function lighter(ex, before, now) {
  const id = more(before[0]).item, it = routine().workouts.flatMap(w => w.items).find(i => i.id === id), a = bestSet(ex, before), b = bestSet(ex, now);
  return Boolean(it) && a.reps < it.low && (b.weight || 0) < (a.weight || 0) && b.reps > a.reps;
}
function mark(ex, before, t) {
  t.way = before ? compare(ex, before.sets, t.sets) : 'new';
  if (t.way === 'down' && lighter(ex, before.sets, t.sets)) t.way = 'reset';
  t.run = t.way === 'same' ? before.run + 1 : 1;
  if (t.way === 'same' && t.run >= 3) t.way = 'stuck';
  return t;
}
/** The mark for the workout you are doing right now. */
export const liveMark = (id, session, sets) => mark(exercise(id), history(id, session).pop(), { sets });

/* ---------- totals ---------- */

/** Finished workouts, plus older ones that were never closed. One still going on another device is left out. */
export const sessions = live => state.tabs.Workouts.filter(w => w.id !== live && (w.finished || w.date < S.today()));
export function groupBest(id, by, leaveOut) {
  const ex = exercise(id), out = new Map();
  for (const t of history(id, leaveOut)) {
    const k = period(by, t.date), g = out.get(k) || { key: k, sets: [] };
    g.sets.push(...t.sets); out.set(k, g);
  }
  const list = [...out.values()];
  const f = scorer(ex);
  list.forEach((g, i) => { g.best = bestSet(ex, g.sets); g.ish = g.sets.some(x => x.feel === 'Ish'); const d = i ? f(g.best) - f(list[i - 1].best) : 0; g.way = !i ? 'new' : d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'same'; });
  return list;
}
/** The last few weeks, months or years, with nothing left out in between. */
export function lastPeriods(by, count) {
  const out = [], now = S.today(), d = toDate(now);
  for (let i = count - 1; i >= 0; i--) out.push(by === 'w' ? addDays(monday(now), -7 * i) : by === 'm' ? toText(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7) : String(d.getFullYear() - i));
  return out;
}

/** What gets skipped in this week, month or year: single exercises, and whole workouts in weeks that are over. */
export function skipped(by, live) {
  const now = period(by, S.today()), count = {}, all = sessions(live);
  const add = n => { count[n] = (count[n] || 0) + 1; };
  for (const w of all) if (period(by, w.date) === now) for (const id of more(w).skip || []) add(exercise(id).name);
  if (by !== 'w' && all.length) {
    const first = monday(all.reduce((a, w) => w.date < a ? w.date : a, S.today()));
    for (let wk = first; wk < monday(S.today()); wk = addDays(wk, 7)) {
      if (period(by, addDays(wk, 6)) !== now) continue;
      const did = new Set(all.filter(w => monday(w.date) === wk).map(w => more(w).w));
      for (const w of routine().workouts) if ((!w.since || w.since <= wk) && !did.has(w.id)) add(w.name);
    }
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6);
}

/* ---------- writing sets down in words ---------- */

export const num = n => String(Math.round(n * 1000) / 1000);
export const clock = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
/** Reads 1:30, 90 or 2 as a rest time. Small numbers mean minutes. */
export function readRest(text) {
  const t = String(text).trim().toLowerCase();
  if (!t || t === 'off' || t === '0') return 0;
  const m = t.match(/^(\d{1,2}):(\d{1,2})$/);
  if (m) return Math.min(3600, Number(m[1]) * 60 + Number(m[2]));
  const n = parseFloat(t.replace(',', '.'));
  return !(n > 0) ? null : Math.min(3600, Math.round(n <= 10 ? n * 60 : n));
}

/** Checks a backup or routine file and works out what is new in it. */
export function readFile(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'gym-tracker') throw new Error('wrong file');
  const out = { rows: {}, count: 0, settings: null };
  for (const tab in d.tabs || {}) {
    if (!state.tabs[tab] || !Array.isArray(d.tabs[tab])) throw new Error('wrong file');
    const have = new Set(state.tabs[tab].map(x => x.id));
    out.rows[tab] = d.tabs[tab].filter(x => /^[A-Za-z0-9_-]{6,60}$/.test(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && !have.has(x.id));
    out.count += out.rows[tab].length;
  }
  const r = d.settings && d.settings.routine, e = d.settings && d.settings.exercises;
  if (r && e) {
    if (!Array.isArray(r.workouts) || !r.workouts.every(w => w.id && w.name && Array.isArray(w.items) && w.items.every(i => i.id && e[i.ex]))) throw new Error('wrong file');
    // A blank note in the file never wipes a note you wrote.
    const all = Object.assign({}, exercises(), e);
    for (const id in e) if (!e[id].note && exercises()[id]) all[id] = Object.assign({}, e[id], { note: exercises()[id].note || '' });
    out.settings = { routine: r, exercises: all };
  }
  return out;
}
