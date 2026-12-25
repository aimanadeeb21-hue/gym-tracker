/**
 * Gym Tracker: the part that lives inside your Google Sheet.
 *
 * The app sends each set here, and this script writes it into the sheet.
 * Every request must carry your secret key. The key is made by setup() and kept
 * in this script's private settings. It is never written in the sheet or on GitHub.
 *
 * The next line limits this script to this one sheet, so it can't open your other files.
 * @OnlyCurrentDoc
 */

// Each tab in the sheet and its columns, left to right. "extra" is spare room, so new
// features can store something without changing this script.
const TABS = {
  Sets: { id: 'id', date: 'date', workout: 'text', exercise: 'text', set: 'number', side: 'text', weight: 'number', reps: 'number', feel: 'text', exercise_id: 'text', session_id: 'text', extra: 'text', created: 'text', updated: 'text' },
  Workouts: { id: 'id', date: 'date', workout: 'text', started: 'text', finished: 'text', skipped: 'text', extra: 'text', created: 'text', updated: 'text' },
  Body: { id: 'id', date: 'date', kg: 'number', extra: 'text', created: 'text', updated: 'text' },
  Classes: { id: 'id', date: 'date', name: 'text', extra: 'text', created: 'text', updated: 'text' }
};
const SETTING_COLUMNS = ['setting', 'value'];

/** Run this once by hand. It makes the tabs and shows your secret key in the log. */
function setup() {
  Object.keys(TABS).forEach(name => tab_(name, Object.keys(TABS[name])));
  tab_('Settings', SETTING_COLUMNS);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) props.setProperty('KEY', newKey_());
  console.log('Your secret key (do not share it or screenshot it):\n\n' + props.getProperty('KEY') + '\n');
}

/** Run this if anyone else ever sees your key. The old key stops working straight away. */
function makeNewKey() {
  PropertiesService.getScriptProperties().setProperty('KEY', newKey_());
  setup();
}

/** Opening the link in a browser shows nothing private. */
function doGet() {
  return json_({ ok: true, message: 'Gym Tracker is running. Open it from the app.' });
}

/** Every request from the app arrives here. */
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || !body || typeof body.key !== 'string' || !same_(body.key, key)) return json_({ ok: false, error: 'wrong_key' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
  try {
    switch (body.action) {
      case 'load': return json_({ ok: true, tabs: readAll_(), settings: readSettings_() });
      case 'save': return json_({ ok: true, saved: saveRows_(body.tab, body.rows) });
      case 'remove': return json_({ ok: true, removed: removeRows_(body.tab, body.ids) });
      case 'settings': saveSettings_(body.settings); return json_({ ok: true });
      default: return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return json_({ ok: false, error: 'failed', message: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- rows ---------- */

function columns_(name) {
  if (!Object.prototype.hasOwnProperty.call(TABS, name)) throw new Error('Unknown tab');
  return Object.keys(TABS[name]);
}

function readAll_() {
  const out = {};
  Object.keys(TABS).forEach(name => {
    const cols = columns_(name);
    out[name] = rows_(name, cols).filter(r => r[0] !== '').map(r => {
      const x = {};
      cols.forEach((c, i) => {
        const kind = TABS[name][c];
        x[c] = kind === 'number' ? (r[i] === '' ? null : Number(r[i])) : kind === 'date' ? day_(r[i]) : String(r[i]);
      });
      return x;
    });
  });
  return out;
}

/** Adds new rows and updates ones that already exist, so sending twice never makes a double. */
function saveRows_(name, list) {
  const cols = columns_(name);
  if (!Array.isArray(list) || list.length > 2000) throw new Error('Expected a list of rows');
  const now = new Date().toISOString();
  const clean = list.map(x => row_(name, cols, x, now));
  const sheet = tab_(name, cols);
  const rowOf = {};
  rows_(name, cols).forEach((r, i) => { rowOf[String(r[0])] = i + 2; });
  const fresh = [], place = {};
  clean.forEach(row => {
    const id = row[0];
    if (rowOf[id]) write_(sheet, rowOf[id], [row]);
    else if (id in place) fresh[place[id]] = row;
    else { place[id] = fresh.length; fresh.push(row); }
  });
  if (fresh.length) write_(sheet, sheet.getLastRow() + 1, fresh);
  return clean.length;
}

/** Checks one row and puts its values in column order. */
function row_(name, cols, x, now) {
  if (!x || typeof x !== 'object') throw new Error('Not a row');
  return cols.map(c => {
    const v = x[c], kind = TABS[name][c];
    if (c === 'updated') return now;
    if (c === 'created') return String(v || now).slice(0, 40);
    if (kind === 'id') { if (!/^[A-Za-z0-9_-]{6,60}$/.test(String(v))) throw new Error('Row has no valid id'); return String(v); }
    if (kind === 'date') { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new Error('Row has no valid date'); return String(v); }
    if (kind === 'number') {
      if (v === '' || v === null || v === undefined) return '';
      const n = Math.round(Number(v) * 1000) / 1000;
      if (!isFinite(n) || n < 0 || n > 100000) throw new Error('Not a valid number in ' + c);
      return n;
    }
    return text_(String(v === undefined || v === null ? '' : v).slice(0, 2000));
  });
}

function removeRows_(name, ids) {
  const cols = columns_(name);
  if (!Array.isArray(ids)) throw new Error('Expected a list of ids');
  const sheet = tab_(name, cols), rows = rows_(name, cols);
  let removed = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (ids.indexOf(String(rows[i][0])) >= 0) { sheet.deleteRow(i + 2); removed++; }
  }
  return removed;
}

/* ---------- settings (your routine lives here) ---------- */

function readSettings_() {
  const out = {};
  rows_('Settings', SETTING_COLUMNS).forEach(r => {
    if (r[0] === '') return;
    try { out[String(r[0])] = JSON.parse(r[1]); } catch (err) { out[String(r[0])] = r[1]; }
  });
  return out;
}

function saveSettings_(changes) {
  if (!changes || typeof changes !== 'object') throw new Error('Expected settings');
  const sheet = tab_('Settings', SETTING_COLUMNS);
  Object.keys(changes).forEach(name => {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) throw new Error('Bad setting name');
    const value = JSON.stringify(changes[name]);
    if (value.length > 45000) throw new Error('That setting is too big');
    const at = rows_('Settings', SETTING_COLUMNS).findIndex(r => String(r[0]) === name);
    write_(sheet, at < 0 ? sheet.getLastRow() + 1 : at + 2, [[name, value]]);
  });
}

/* ---------- small helpers ---------- */

function tab_(name, columns) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    sheet.getRange(1, 1, 1, columns.length).setValues([columns]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rows_(name, columns) {
  const sheet = tab_(name, columns);
  const count = sheet.getLastRow() - 1;
  return count > 0 ? sheet.getRange(2, 1, count, columns.length).getValues() : [];
}

/** Everything except numbers is stored as plain text, so Sheets never rewrites a date or note. */
function write_(sheet, row, values) {
  const range = sheet.getRange(row, 1, values.length, values[0].length);
  range.setNumberFormats(values.map(r => r.map(v => typeof v === 'number' ? 'General' : '@'))).setValues(values);
}

/** Stops a note that starts with = or + from being run as a formula. */
function text_(s) { return /^[=+\-@']/.test(s) ? "'" + s : s; }

function day_(v) {
  return v instanceof Date ? Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(v);
}

function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function same_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
