// Keeps your data on this device first, then sends it to your Google Sheet.
const STORE = 'gym-tracker';
const NAMES = ['Sets', 'Workouts', 'Body', 'Classes'];
const blank = () => ({ link: '', key: '', tabs: Object.fromEntries(NAMES.map(n => [n, []])), settings: {}, dirty: {}, gone: [], dirtySettings: {}, lastSync: '' });
export const state = blank();

let listener = () => {};
export const onChange = fn => { listener = fn; };
export const info = { text: '', bad: false, full: false };

export function today() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function read() {
  let old = {};
  try { old = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { /* start fresh */ }
  const b = blank();
  Object.assign(state, b, old, { tabs: Object.assign(b.tabs, old.tabs) });
}
function keep() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); info.full = false; } catch (e) { info.full = true; }
}
const mark = (tab, id) => tab + '/' + id;
const split = m => [m.slice(0, m.indexOf('/')), m.slice(m.indexOf('/') + 1)];

export const waiting = () => Object.keys(state.dirty).length + state.gone.length + Object.keys(state.dirtySettings).length;
export const connected = () => Boolean(state.link && state.key);

export const newRow = (more) => Object.assign({ id: crypto.randomUUID(), date: today(), created: new Date().toISOString() }, more);

export function save(tab, ...list) {
  for (const x of list) {
    const rows = state.tabs[tab], i = rows.findIndex(o => o.id === x.id), m = mark(tab, x.id);
    if (i < 0) rows.push(x); else rows[i] = x;
    state.gone = state.gone.filter(g => g !== m);
    state.dirty[m] = Math.random();
  }
  keep(); listener(); sync();
}
export function remove(tab, ...ids) {
  state.tabs[tab] = state.tabs[tab].filter(x => !ids.includes(x.id));
  for (const id of ids) { const m = mark(tab, id); delete state.dirty[m]; if (!state.gone.includes(m)) state.gone.push(m); }
  keep(); listener(); sync();
}
export function setSettings(changes) {
  for (const k in changes) { state.settings[k] = changes[k]; state.dirtySettings[k] = Math.random(); }
  keep(); listener(); sync();
}

export function deploymentId(link) {
  const m = String(link).trim().match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/);
  return m && m[1];
}

async function ask(action, extra, who) {
  const { link, key } = who || state;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 45000);
  try {
    // Plain text keeps this a simple request, which is what Google Apps Script accepts.
    const res = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key, action }, extra)), signal: stop.signal, credentials: 'omit' });
    const data = await res.json();
    if (!data.ok) throw Object.assign(new Error(data.message || data.error), { code: data.error });
    return data;
  } finally { clearTimeout(timer); }
}

/** Mixes the sheet's rows with changes on this device that have not been sent yet. */
function take(data) {
  if (!data.tabs) throw Object.assign(new Error('Not a gym sheet'), { code: 'wrong_sheet' });
  const gone = new Set(state.gone);
  for (const tab of NAMES) {
    const mine = new Map(state.tabs[tab].filter(x => state.dirty[mark(tab, x.id)]).map(x => [x.id, x]));
    const list = (data.tabs[tab] || []).filter(x => !gone.has(mark(tab, x.id))).map(x => { const m = mine.get(x.id); mine.delete(x.id); return m || x; });
    state.tabs[tab] = list.concat([...mine.values()]);
  }
  const settings = Object.assign({}, data.settings);
  for (const k in state.dirtySettings) settings[k] = state.settings[k];
  state.settings = settings;
  state.lastSync = new Date().toISOString();
}

let busy = false, again = false, retry = 0;
export async function sync() {
  if (!connected()) return;
  if (busy) { again = true; return; }
  busy = true; clearTimeout(retry);
  const say = (text, bad) => { info.text = text; info.bad = Boolean(bad); listener('status'); };
  try {
    say(waiting() ? 'Saving…' : 'Checking…');
    for (const tab of NAMES) {
      for (let marks; (marks = Object.keys(state.dirty).filter(m => split(m)[0] === tab).slice(0, 500)).length;) {
        const stamps = marks.map(m => [m, state.dirty[m]]);
        const rows = marks.map(m => state.tabs[tab].find(x => x.id === split(m)[1])).filter(Boolean);
        if (rows.length) await ask('save', { tab, rows });
        for (const [m, stamp] of stamps) if (state.dirty[m] === stamp) delete state.dirty[m];
        keep();
      }
      const gone = state.gone.filter(m => split(m)[0] === tab);
      if (gone.length) { await ask('remove', { tab, ids: gone.map(m => split(m)[1]) }); state.gone = state.gone.filter(m => !gone.includes(m)); keep(); }
    }
    const names = Object.entries(state.dirtySettings);
    if (names.length) {
      await ask('settings', { settings: Object.fromEntries(names.map(([k]) => [k, state.settings[k]])) });
      for (const [k, stamp] of names) if (state.dirtySettings[k] === stamp) delete state.dirtySettings[k];
      keep();
    }
    take(await ask('load')); keep();
    busy = false; say(waiting() ? 'Saving…' : 'Saved'); listener();
  } catch (e) {
    busy = false;
    if (e.code === 'wrong_key') { state.key = ''; keep(); say('Your key has changed', true); listener(); return; }
    const n = waiting();
    say(e.code === 'failed' ? 'Your sheet had a problem' : n ? n + ' waiting to send' : navigator.onLine === false ? 'Offline' : 'Can’t reach your sheet', true);
    listener();
    if (n) retry = setTimeout(sync, 30000);
    again = false;
  }
  if (again) { again = false; sync(); }
}

export async function connect(who) {
  const data = await ask('load', {}, who);
  if (!data.tabs) throw Object.assign(new Error('Not a gym sheet'), { code: 'wrong_sheet' });
  Object.assign(state, who); take(data); keep();
  info.text = 'Saved'; info.bad = false; listener();
  if (waiting()) sync();
}
export function disconnect() {
  Object.assign(state, blank());
  try { localStorage.removeItem(STORE); } catch (e) { /* nothing stored */ }
  listener();
}

read();
addEventListener('storage', e => { if (e.key === STORE && !busy) { read(); listener(); } });
