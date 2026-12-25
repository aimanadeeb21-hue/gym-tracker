// The rest timer. It saves the time your rest ENDS instead of counting down,
// so it is still right after the phone pauses the app.
const STORE = 'gym-tracker-rest';
const RINGS = 'gym-tracker-rings';
let rest = null, alarm = 0, screenLock = null, listener = () => {};
try { rest = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { /* no rest running */ }

export const onRest = fn => { listener = fn; };
export const current = () => rest;
export const left = () => rest ? Math.max(0, Math.ceil((rest.end - Date.now()) / 1000)) : 0;
export const over = () => Boolean(rest) && Date.now() >= rest.end;
export const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;
export const permission = () => canNotify() ? Notification.permission : 'none';
export const askPermission = () => canNotify() ? Notification.requestPermission() : Promise.resolve('none');

const keep = () => { try { rest ? localStorage.setItem(STORE, JSON.stringify(rest)) : localStorage.removeItem(STORE); } catch (e) { /* still works while open */ } };
async function tellHelper(message) {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  if (reg.active) reg.active.postMessage(message);
}

/** Stops the screen turning off while you rest. */
async function stayAwake(on) {
  try {
    if (!on) { const s = screenLock; screenLock = null; if (s) await s.release(); return; }
    if (!('wakeLock' in navigator) || document.hidden || (screenLock && !screenLock.released)) return;
    const s = await navigator.wakeLock.request('screen');
    if (rest && !over()) screenLock = s; else s.release();
  } catch (e) { /* the phone said no, for example on low battery */ }
}

export function start(seconds, body) {
  rest = { id: crypto.randomUUID(), seconds, end: Date.now() + seconds * 1000, body: body || 'Time for your next set', rang: 0 };
  keep(); set(); stayAwake(true);
  tellHelper({ type: 'rest', id: rest.id, end: rest.end, body: rest.body });
  listener();
}
export function stop() {
  rest = null; keep(); clearTimeout(alarm); stayAwake(false);
  tellHelper({ type: 'stop' });
  listener();
}
function set() {
  clearTimeout(alarm);
  if (rest && !rest.rang) alarm = setTimeout(ring, Math.max(0, rest.end - Date.now()));
}

async function ring() {
  if (!rest || rest.rang) return;
  if (Date.now() < rest.end) { set(); return; }
  const mine = rest, hidden = document.hidden;
  mine.rang = Date.now(); mine.hidden = hidden; keep(); stayAwake(false);
  listener();
  if (!hidden) {
    if (mine.rang - mine.end < 3000 && navigator.vibrate) navigator.vibrate([300, 150, 300]);
  } else if (permission() === 'granted') {
    const reg = await navigator.serviceWorker.ready;
    if (rest === mine) reg.showNotification('Rest over', { body: mine.body, tag: 'rest', icon: 'icons/icon-192.png', badge: 'icons/badge.png' });
  }
  finished(mine);
}

/** Works out how the alert went. Only the test version uses this. */
let onFinished = () => {};
export const onResult = fn => { onFinished = fn; };
async function finished(r) {
  await new Promise(ok => setTimeout(ok, 1200));
  let helper = null;
  try { const hit = await (await caches.open(RINGS)).match('ring-' + r.id); helper = hit ? Number(await hit.text()) : null; } catch (e) { /* no record */ }
  onFinished({ seconds: r.seconds, end: r.end, page: r.rang, hidden: r.hidden, helper });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !rest) return;
  if (over()) ring(); else { set(); stayAwake(true); }
  listener();
});
set();
