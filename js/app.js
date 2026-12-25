// The test version: proves that saving, the home screen icon and the rest alert work on this phone.
import * as S from './store.js';
import * as T from './timer.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const { state } = S;

function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }

/* ---------- test 1: saving ---------- */

const testSets = () => state.tabs.Sets.filter(x => x.workout === 'Test');
$('save').onclick = () => S.save('Sets', S.newRow({ workout: 'Test', exercise: 'Test exercise', set: testSets().length + 1, side: '', weight: 10, reps: 8, feel: 'Normal' }));
$('clear').onclick = () => S.remove('Sets', ...testSets().map(x => x.id));

/* ---------- test 2: rest timer ---------- */

for (const b of document.querySelectorAll('[data-rest]')) b.onclick = async () => {
  if (T.permission() === 'default') await T.askPermission();
  T.start(Number(b.dataset.rest), 'Tap to go back to your workout');
};
$('allow').onclick = () => T.askPermission().then(draw);
$('rest').onclick = () => T.stop();

const RESULTS = 'gym-tracker-results';
let results = [];
try { results = JSON.parse(localStorage.getItem(RESULTS) || '[]'); } catch (e) { /* none yet */ }
T.onResult(r => {
  const name = r.seconds < 60 ? r.seconds + ' second rest' : r.seconds / 60 + ' minute rest';
  const rang = Math.min(...[r.helper, r.hidden ? r.page : null].filter(Boolean));
  const late = Math.round(((r.hidden || r.helper ? rang : r.page) - r.end) / 1000);
  const how = !r.hidden && !r.helper ? (late > 2 ? 'No alert while you were away. It only noticed when you came back.' : 'App was open. The phone should have buzzed.')
    : T.permission() !== 'granted' ? 'App was closed or behind, but notifications are not allowed.'
    : late > 2 ? `Notification was ${late} seconds late.` : 'Notification sent on time while you were away.';
  results = [{ name, how, at: new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) }, ...results].slice(0, 8);
  try { localStorage.setItem(RESULTS, JSON.stringify(results)); } catch (e) { /* shown anyway */ }
  drawResults();
});
function drawResults() { $('results').replaceChildren(...results.map(r => el('p', 'result', el('b', '', `${r.name}, ${r.at}`), r.how))); }

const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
let ticking = 0;
function drawRest() {
  const on = Boolean(T.current()), over = T.over();
  $('picks').hidden = on; $('rest').hidden = !on;
  if (on) {
    $('rest').className = over ? 'go' : '';
    $('rest-title').textContent = over ? 'Go' : 'Resting';
    $('rest-sub').textContent = over ? 'Tap when you start your set' : 'Tap to stop';
    $('rest-time').textContent = clock(T.left());
  }
  if (on && !over && !ticking) ticking = setInterval(drawRest, 250);
  if ((!on || over) && ticking) { clearInterval(ticking); ticking = 0; }
}
T.onRest(drawRest);

/* ---------- screens ---------- */

function draw() {
  const on = S.connected();
  $('connect').hidden = on; $('home').hidden = !on;
  $('status').textContent = S.info.full ? 'This device is full' : S.info.text;
  $('status').classList.toggle('down', S.info.bad);
  const n = testSets().length;
  $('saved').hidden = !n; $('count').textContent = n === 1 ? '1 test set saved' : n + ' test sets saved';
  const p = T.permission();
  $('allow').hidden = p !== 'default';
  $('allow-note').textContent = p === 'granted' ? 'Notifications are allowed. Start a rest, then try leaving the app.'
    : p === 'denied' ? 'Notifications are blocked. Turn them on for this app in your phone’s settings, then come back.'
    : p === 'none' ? 'This browser can’t show notifications.' : 'Allow notifications first, so the app can tell you when rest is over.';
  drawRest(); drawResults();
  if (!on && S.info.bad) $('connect-error').textContent = S.info.text + '. Connect again to carry on. Nothing you saved is lost.';
}
S.onChange(draw);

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
  const link = $('link').value.trim(), key = $('key').value.trim();
  if (!S.deploymentId(link)) { $('connect-error').textContent = 'That link should start with https://script.google.com and end with /exec.'; return; }
  if (!key) { $('connect-error').textContent = 'Paste your secret key too.'; return; }
  connect({ link, key });
});
$('sheet-close').append(icon('close'));
$('sheet-close').onclick = () => $('sheet').close();
$('sheet').addEventListener('close', () => $('sheet-body').replaceChildren());
$('share').onclick = () => {
  const q = window.qrcode(0, 'L');
  q.addData(location.origin + location.pathname + '#connect=' + S.deploymentId(state.link) + '.' + state.key); q.make();
  const img = el('img', 'qr'); img.alt = 'Code to scan'; img.src = q.createDataURL(6, 12);
  $('sheet-title').textContent = 'Connect another device';
  $('sheet-body').replaceChildren(el('div', 'stack', el('p', 'soft tight', 'Scan this with the other device’s camera. It holds your secret key, so don’t screenshot it or share it.'), img));
  $('sheet').showModal();
};

// A scanned code opens the app with the link and key after the #. That part never leaves the device.
const scan = location.hash.match(/^#connect=([A-Za-z0-9_-]+)\.([A-Za-z0-9]+)$/);
if (scan) history.replaceState(null, '', location.pathname);
draw();
if (scan) connect({ link: 'https://script.google.com/macros/s/' + scan[1] + '/exec', key: scan[2] }); else S.sync();
addEventListener('online', () => S.sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { draw(); S.sync(); } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
