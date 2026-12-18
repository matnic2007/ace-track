'use strict';

/* =========================================================================
   Ace Track — offline AML payout log for the casino cage (AGLC rules).

   - Everything lives only on this iPad. The page's security policy blocks
     every network request, so nothing can be sent anywhere.
   - A "gaming day" runs from 9:00 AM to 5:00 AM the next morning.
     At 5:00 AM every patron name and payout is erased.
   ========================================================================= */

const CONFIG = {
  dayStartHour: 9,     // casino opens (gaming day starts)
  dayEndHour: 5,       // gaming day ends next morning; patron records are erased
  ptrAt: 5000,         // dollars in one gaming day: PTR, needs G sign-off
  ptrWarnAt: 4000,     // dollars: tile turns yellow ("close to PTR")
  reportAt: 10000,     // dollars: nobody can be paid over this in one gaming day unless all 3 G's are signed off
  minLog: 500,         // dollars: payouts under this get a "not normally logged" note
                       // (still to be confirmed: $500 or $1,000)
  // The three G's a manager can sign off (one, two or all three).
  // TODO: replace with what each G actually stands for.
  gggChecks: ['First G', 'Second G', 'Third G'],
};

// Every payout needs its exact time typed in. Jackpot and TITO also need a machine #.
const TYPES = {
  jackpot:  { label: 'Jackpot',   machine: true,  timeLabel: 'Time won' },
  tito:     { label: 'TITO',      machine: true,  timeLabel: 'Time scanned' },
  cashcall: { label: 'Cash call', machine: false, timeLabel: 'Time of cash call' },
};

// Patron colour levels (colours live in app.css as .st-<key>).
const LEVELS = {
  ptr:  'Needs G sign-off',
  g1:   '1G',
  g2:   '2G',
  g3:   '3G',
  warn: 'Close to PTR',
  ok:   'Under PTR',
};
const LEGEND = ['ptr', 'g1', 'g2', 'g3', 'warn'];

// The practice app (…/ace-track/practice/) runs the same code with 50 made-up patrons, kept apart from real data.
const PRACTICE = /\/practice(\/(index\.html)?)?$/.test(location.pathname);
const STORE_KEY = PRACTICE ? 'acetrack-practice.v1' : 'acetrack.v1';   // patron data: erased at end of gaming day
const PREFS_KEY = 'aceprefs.v1';   // screen preferences only (sort, tile size)
const P = CONFIG.ptrAt * 100;      // cents
const PW = CONFIG.ptrWarnAt * 100;
const R = CONFIG.reportAt * 100;
const FUTURE_SLACK = 2 * 60000;    // allow a typed time up to 2 min ahead of the iPad clock

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = cents => '$' + (cents / 100).toLocaleString('en-US', {
  minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2,
});
const fmtTime = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const cleanName = s => s.trim().replace(/\s+/g, ' ');
const typeLabel = t => (TYPES[t] || TYPES.jackpot).label;

const gCount = p => (p.ggg ? p.ggg.checks.filter(Boolean).length : 0);

function statusOf(p, total) {
  const g = gCount(p);
  if (g) return 'g' + g;
  if (total >= P) return 'ptr';
  if (total >= PW) return 'warn';
  return 'ok';
}
const gName = st => st.slice(1) + 'G';                     // 'g2' → '2G'
const levelName = st => (st[0] === 'g' ? gName(st) : LEVELS[st]);

/* ---------- gaming day ---------- */
function gamingDayKey(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < CONFIG.dayEndHour) d.setDate(d.getDate() - 1);
  return ymd(d);
}
function gamingDayBounds(key) {
  const [y, m, d] = key.split('-').map(Number);
  return {
    start: new Date(y, m - 1, d, CONFIG.dayStartHour),
    end: new Date(y, m - 1, d + 1, CONFIG.dayEndHour),
  };
}

/* ---------- storage ---------- */
const emptyState = () => ({ day: gamingDayKey(), patrons: [], entries: [] });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && s.day === gamingDayKey() && Array.isArray(s.patrons) && Array.isArray(s.entries)) return s;
  } catch { /* corrupt data is discarded below */ }
  eraseStorage();
  return emptyState();
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
function eraseStorage() {
  // Each app wipes only its own records: the real app every real Ace Track key, practice only its own.
  if (PRACTICE) return localStorage.removeItem(STORE_KEY);
  Object.keys(localStorage).filter(k => k.startsWith('acetrack') && !k.startsWith('acetrack-practice'))
    .forEach(k => localStorage.removeItem(k));
}
localStorage.removeItem('acestaff.v1'); // staff names are no longer collected

let prefs = { sort: 'recent', view: 'tiles' };
try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY)) }; } catch { /* defaults */ }
const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));

let state = load();
if (PRACTICE && !state.patrons.length) { state = buildDemo(); save(); }   // practice app always has patrons
let levelFilter = '';

function checkRollover() {
  if (state.day === gamingDayKey()) return false;
  eraseStorage();
  state = PRACTICE ? buildDemo() : emptyState();
  save();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#search').value = '';
  levelFilter = '';
  render();
  toast(PRACTICE ? 'New practice day — 50 fresh practice patrons loaded.' : 'The gaming day ended — all patron records were erased.');
  return true;
}

/* ---------- derived data ---------- */
const patron = pid => state.patrons.find(p => p.id === pid);
const entriesFor = pid => state.entries.filter(e => e.patronId === pid).sort((a, b) => b.time - a.time);
const totalFor = pid => state.entries.reduce((a, e) => (e.patronId === pid ? a + e.cents : a), 0);

function patronStats() {
  const map = new Map(state.patrons.map(p => [p.id, { p, total: 0, entries: [], last: p.createdAt }]));
  for (const e of state.entries) {
    const s = map.get(e.patronId);
    if (!s) continue;
    s.total += e.cents; s.entries.push(e);
    const at = e.loggedAt || e.time;
    if (at > s.last) s.last = at;
  }
  for (const s of map.values()) {
    s.entries.sort((a, b) => b.time - a.time);
    s.status = statusOf(s.p, s.total);
  }
  return [...map.values()];
}

/* ---------- header ---------- */
function renderHeader() {
  const { start, end } = gamingDayBounds(state.day);
  const now = new Date();
  $('#dayLabel').textContent = 'Gaming day · ' + start.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  const mins = Math.max(0, Math.round((end - now) / 60000));
  const left = mins >= 60 ? `${Math.floor(mins / 60)}h ${pad(mins % 60)}m` : `${mins}m`;
  $('#wipeLabel').textContent = `Patron names erase at ${fmtTime(end)} · in ${left}`;

  const closed = now < start;
  $('#closedBanner').hidden = !closed;
  if (closed) $('#closedBanner').textContent = `Casino closed — the next gaming day starts at ${fmtTime(start)}.`;

  // While online (only during install/updates) show whether the app is saved for offline use yet.
  const net = $('#netStatus');
  net.textContent = !navigator.onLine ? 'Offline ✓' : offlineReady ? 'Ready for offline ✓' : 'Saving for offline…';
  net.classList.toggle('online', navigator.onLine && !offlineReady);
  net.title = !navigator.onLine ? 'No network connection.'
    : offlineReady ? 'The app is saved on this iPad. It is safe to turn on airplane mode.'
    : 'Still saving the app on this iPad. Keep the internet on until this says Ready for offline.';
}

let offlineReady = false;
async function checkOfflineReady() {
  if (!('serviceWorker' in navigator) || !window.caches) return;
  try {
    const files = ['./', 'index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'icons/icon-180.png', ...(PRACTICE ? ['practice/'] : [])];
    const hits = await Promise.all(files.map(f => caches.match(new URL(f, document.baseURI).href, { ignoreSearch: true })));
    offlineReady = !!navigator.serviceWorker.controller && hits.every(Boolean);
    if (!offlineReady) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active) reg.active.postMessage('prepare');
    }
  } catch { offlineReady = false; }
  renderHeader();
  if (!offlineReady) setTimeout(checkOfflineReady, 2000);
}

/* ---------- main screen ---------- */
function render() {
  renderHeader();
  const stats = patronStats();
  const raw = $('#search').value.trim();
  const q = raw.toLowerCase();
  $('#clearSearch').hidden = !raw;

  document.querySelectorAll('#sortSeg button').forEach(b => b.classList.toggle('on', b.dataset.sort === prefs.sort));
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.view === prefs.view));
  $('#patronList').className = 'grid ' + prefs.view;

  // Colour key, which doubles as a filter.
  const counts = {};
  stats.forEach(s => { counts[s.status] = (counts[s.status] || 0) + 1; });
  if (levelFilter && !counts[levelFilter]) levelFilter = '';
  $('#legend').innerHTML =
    `<button type="button" class="chip${levelFilter ? '' : ' on'}" data-level="">All <b>${stats.length}</b></button>`
    + LEGEND.map(k => `<button type="button" class="chip st-${k}${levelFilter === k ? ' on' : ''}${counts[k] ? '' : ' zero'}" data-level="${k}">
        <i class="dot"></i>${levelName(k)} <b>${counts[k] || 0}</b></button>`).join('');
  $('#dayTotals').textContent = `${state.entries.length} payout${state.entries.length === 1 ? '' : 's'} · ${money(state.entries.reduce((a, e) => a + e.cents, 0))}`;

  const rows = stats.filter(s =>
    (!levelFilter || s.status === levelFilter) &&
    (!q || s.p.name.toLowerCase().includes(q) || (s.p.note || '').toLowerCase().includes(q)));
  rows.sort(prefs.sort === 'az'
    ? (a, b) => a.p.name.localeCompare(b.p.name)
    : (a, b) => (b.status === 'ptr') - (a.status === 'ptr') || b.last - a.last);

  // Matching patrons first; the "add new" card leads only when nobody matches.
  const draw = prefs.view === 'cards' ? cardHtml : tileHtml;
  let html = rows.map(draw).join('');
  if (q && !stats.some(s => s.p.name.toLowerCase() === q)) {
    const add = `<button type="button" class="add-new${rows.length ? ' second' : ''}" data-add="1">+ Add “${esc(cleanName(raw))}”<small>${rows.length ? 'only if this is a different person' : 'as a new patron'}</small></button>`;
    html = rows.length ? html + add : add;
  }
  $('#patronList').innerHTML = html;
  $('#emptyState').hidden = stats.length > 0 || !!q;
}

function badge(st) {
  if (st === 'ptr') return '<span class="badge">PTR</span>';
  if (st[0] === 'g') return `<span class="badge">${gName(st)}</span>`;
  return '';
}

function tileHtml({ p, total, status }) {
  return `<button type="button" class="tile st-${status}" data-detail="${p.id}">
    <span class="tname">${esc(p.name)}</span>
    <span class="tbot"><span class="tt">${money(total)}</span>${badge(status)}</span>
  </button>`;
}

function entryWhat(e) {
  return esc(typeLabel(e.type)) + (e.machine ? ' #' + esc(e.machine) : '');
}

function cardHtml({ p, total, entries, status }) {
  const shown = entries.slice(0, 3);
  const more = entries.length - shown.length;
  return `
  <div class="card st-${status}">
    <div class="card-head"><div class="name">${esc(p.name)}</div>${badge(status)}</div>
    ${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}
    <div class="total-row"><span class="total">${money(total)}</span><span class="muted">today · ${entries.length} payout${entries.length === 1 ? '' : 's'}</span></div>
    ${shown.length ? `<ul class="mini">${shown.map(e => `<li><span class="t">${fmtTime(e.time)}</span><span class="what">${entryWhat(e)}</span><b>${money(e.cents)}</b></li>`).join('')}</ul>` : ''}
    ${more > 0 ? `<div class="more">+ ${more} earlier</div>` : ''}
    <div class="card-actions">
      ${status === 'ptr' ? `<button type="button" class="btn sign" data-ggg="${p.id}">Sign off G's</button>` : ''}
      <button type="button" class="btn primary" data-log="${p.id}">+ Add payout</button>
      <button type="button" class="btn ghost" data-detail="${p.id}">Open</button>
    </div>
  </div>`;
}

/* ---------- time entry ---------- */
// Turn typed digits ("945", "1230") into a time inside today's gaming day.
// AM/PM is picked automatically (the most recent one that has already happened) unless set.
function resolveTime(digits, mer) {
  if (!digits) return null;
  if (digits.length < 3) return { error: 'Type the hour and the minutes — e.g. 9 4 5 for 9:45.' };
  const h = Number(digits.slice(0, -2));
  const m = Number(digits.slice(-2));
  if (m > 59 || h > 23) return { error: 'That isn’t a real time — check the numbers.' };

  let hours;
  if (h === 0 || h > 12) hours = [h];                       // 24-hour clock typed, e.g. 1430
  else hours = mer === 'AM' ? [h % 12] : mer === 'PM' ? [h % 12 + 12] : [h % 12, h % 12 + 12];

  const { start, end } = gamingDayBounds(state.day);
  const now = Date.now();
  const cands = hours.map(H => {
    const d = new Date(start);
    if (H < CONFIG.dayStartHour) d.setDate(d.getDate() + 1); // after midnight
    d.setHours(H, m, 0, 0);
    return d.getTime();
  });
  const happened = cands.filter(t => t <= now + FUTURE_SLACK);
  const ts = happened.length ? Math.max(...happened) : Math.min(...cands);
  const r = { ts, mer: new Date(ts).getHours() >= 12 ? 'PM' : 'AM' };
  if (ts < start.getTime() || ts >= end.getTime()) r.error = 'That time is outside today’s gaming day (9 AM – 5 AM).';
  else if (ts > now + FUTURE_SLACK) r.error = 'That time hasn’t happened yet — check AM / PM.';
  return r;
}

/* ---------- add a payout ---------- */
let logCtx = null; // { pid, type, machine, time, mer, amt, field, tried }

const needsMachine = () => TYPES[logCtx.type].machine;
const fieldsFor = () => (needsMachine() ? ['machine', 'time', 'amount'] : ['time', 'amount']);

function missingField() {
  if (needsMachine() && !logCtx.machine) return 'machine';
  const t = resolveTime(logCtx.time, logCtx.mer);
  if (!t || t.error) return 'time';
  if (amtCents(logCtx.amt) <= 0) return 'amount';
  return null;
}

function openLog(pid) {
  if (checkRollover()) return;
  logCtx = { pid, type: 'jackpot', machine: '', time: '', mer: null, amt: '', field: 'machine', tried: false };
  updateLog();
  $('#logDialog').showModal();
  $('#logSubmit').blur();
}

function setType(type) {
  logCtx.type = type;
  logCtx.field = missingField() || 'amount';
  updateLog();
}

function setField(field) { logCtx.field = field; updateLog(); }

function amtCents(a) {
  if (!a || a === '.') return 0;
  const [d, c = ''] = a.split('.');
  return Number(d || 0) * 100 + Number((c + '00').slice(0, 2));
}

function keypad(key) {
  if (!logCtx) return;
  const f = logCtx.field;
  if (f === 'machine' || f === 'time') {
    const max = f === 'machine' ? 8 : 4;
    let v = logCtx[f];
    if (key === 'back') v = v.slice(0, -1);
    else if (/^\d$/.test(key) && v.length < max) v += key;
    logCtx[f] = v;
    if (f === 'time' && key === 'back' && !v) logCtx.mer = null;
    return updateLog();
  }
  let a = logCtx.amt;
  if (key === 'back') a = a.slice(0, -1);
  else if (key === '.') { if (!a.includes('.')) a = (a || '0') + '.'; }
  else if (/^\d$/.test(key)) {
    if (a.includes('.')) { if (a.split('.')[1].length >= 2) return; }
    else if (a.replace(/^0+/, '').length >= 7) return;
    a = (a === '0' ? '' : a) + key;
  }
  logCtx.amt = a;
  updateLog();
}

function updateLog() {
  const p = patron(logCtx.pid);
  const before = totalFor(logCtx.pid);
  const cents = amtCents(logCtx.amt);
  const after = before + cents;
  const st = statusOf(p, before);
  const withMachine = needsMachine();
  const miss = missingField();
  const showMissing = f => logCtx.tried && miss === f;

  $('#logName').textContent = p.name;
  $('#logNote').textContent = p.note || '';
  $('#logLevel').innerHTML = st !== 'ok' && st !== 'warn'
    ? `<div class="level-banner st-${st}">${st === 'ptr' ? 'PTR — needs G sign-off' : gName(st) + ' patron'}</div>` : '';
  document.querySelectorAll('#typeSeg button').forEach(b => b.classList.toggle('on', b.dataset.type === logCtx.type));

  // Machine # (jackpot, TITO only)
  $('#machineField').hidden = !withMachine;
  $('#logMachine').textContent = logCtx.machine || '—';
  $('#machineField').classList.toggle('active', logCtx.field === 'machine');
  $('#machineField').classList.toggle('missing', showMissing('machine'));

  // Time (always typed in)
  $('#timeNum').textContent = withMachine ? '3.' : '2.';
  $('#amountNum').textContent = withMachine ? '4.' : '3.';
  {
    $('#timeLabel').textContent = TYPES[logCtx.type].timeLabel;
    const t = resolveTime(logCtx.time, logCtx.mer);
    const d = logCtx.time;
    $('#logTime').textContent = !d ? '—'
      : t && !t.error ? fmtTime(t.ts)
      : d.length > 2 ? d.slice(0, -2) + ':' + d.slice(-2) : d;
    $('#timeField').classList.toggle('active', logCtx.field === 'time');
    $('#timeField').classList.toggle('missing', showMissing('time') || !!(t && t.error && d.length >= 3));
    const mer = logCtx.mer || (t && !t.error ? t.mer : null);
    document.querySelectorAll('#ampmSeg button').forEach(b => b.classList.toggle('on', b.dataset.mer === mer));
  }

  // Amount
  $('#amountField').classList.toggle('active', logCtx.field === 'amount');
  $('#amountField').classList.toggle('missing', showMissing('amount'));
  $('#keypad [data-key="."]').disabled = logCtx.field !== 'amount';
  const a = logCtx.amt;
  $('#logAmount').textContent = a ? '$' + (a.includes('.')
    ? Number(a.split('.')[0] || 0).toLocaleString('en-US') + '.' + a.split('.')[1]
    : Number(a).toLocaleString('en-US')) : '$0';
  $('#logBefore').textContent = money(before);
  $('#logAfter').textContent = money(after);
  $('#logAfter').className = gCount(p) ? '' : after >= P ? 'ptr' : after >= PW ? 'warn' : '';

  // One message, most important first.
  const warn = $('#logWarn');
  const show = (cls, text) => { warn.hidden = false; warn.className = 'log-warn ' + cls; warn.textContent = text; };
  const t = resolveTime(logCtx.time, logCtx.mer);
  const g = gCount(p);
  const blocked = overLimit(p, cents);
  if (blocked) show('over', `${g ? p.name + ' is only ' + g + 'G' : p.name + ' has no G\'s signed off'} — can't be paid over ${money(R)} today without all 3 G's. `
    + (before < R ? `The most that can be paid now is ${money(R - before)}.` : `Already at ${money(before)}.`));
  else if (t && t.error && (logCtx.time.length >= 3 || logCtx.tried)) show('over', t.error);
  else if (logCtx.tried && miss === 'machine') show('over', 'Enter the machine #.');
  else if (logCtx.tried && miss === 'time') show('over', `Enter the ${TYPES[logCtx.type].timeLabel.toLowerCase()} — hour and minutes, e.g. 9 4 5.`);
  else if (!g && before >= P) show('over', `${p.name} is a PTR — still waiting for G sign-off.`);
  else if (!g && before < P && after >= P) show('over', `This makes ${p.name} a PTR (${money(P)}+ today). A manager will need to sign off G's.`);
  else if (R && before <= R && after > R) show('', `This puts ${p.name} (3G) over ${money(R)} today.`);
  else if (!g && after >= PW && after < P) show('', `${money(P - after)} away from a PTR.`);
  else if (cents > 0 && cents < CONFIG.minLog * 100) show('', `Under ${money(CONFIG.minLog * 100)} — not normally written down. You can still save it.`);
  else warn.hidden = true;

  // The big button: "Next" through the steps, then "Save".
  const sub = $('#logSubmit');
  const fields = fieldsFor();
  const i = fields.indexOf(logCtx.field);
  if (i < fields.length - 1) {
    sub.textContent = `Next: ${fields[i + 1]} ›`;
    sub.disabled = false;
  } else if (blocked) {
    sub.textContent = `Needs 3G — sign off G's`;   // opens the G sign-off on top of this screen
    sub.disabled = false;
  } else {
    sub.textContent = 'Save payout';
    sub.disabled = cents <= 0;
  }
  sub.classList.toggle('blocked', !!blocked && i === fields.length - 1);
}

// Over the daily limit without all 3 G's?
function overLimit(p, cents) {
  return !!R && cents > 0 && gCount(p) < 3 && totalFor(p.id) + cents > R;
}

function submitLog() {
  if (!logCtx) return;
  const fields = fieldsFor();
  const i = fields.indexOf(logCtx.field);
  if (i < fields.length - 1) return setField(fields[i + 1]);
  const miss = missingField();
  if (miss) { logCtx.tried = true; return setField(miss); }
  if (overLimit(patron(logCtx.pid), amtCents(logCtx.amt))) return openGgg(logCtx.pid);
  commitLog();
}

function commitLog() {
  if (!logCtx || checkRollover()) return;
  if (missingField()) return;
  const pid = logCtx.pid;
  const p = patron(pid);
  if (overLimit(p, amtCents(logCtx.amt))) return;   // never save over the limit without 3G
  const before = totalFor(pid);
  const cents = amtCents(logCtx.amt);
  const now = Date.now();
  const withMachine = needsMachine();
  const entry = {
    id: uid(), patronId: pid, type: logCtx.type, cents,
    machine: withMachine ? logCtx.machine : '',
    time: resolveTime(logCtx.time, logCtx.mer).ts,
    loggedAt: now,
  };
  state.entries.push(entry);
  save();
  $('#logDialog').close();
  logCtx = null;
  $('#search').value = '';
  render();

  const after = before + cents;
  const g = gCount(p);
  const crossedPtr = !g && before < P && after >= P;
  const crossedReport = R && before <= R && after > R;
  const who = `<b>${esc(p.name)}</b>${p.note ? ' (' + esc(p.note) + ')' : ''}`;

  if (crossedPtr) {
    alertBox({
      title: 'PTR — G sign-off needed',
      html: `${who} is now at <b>${money(after)}</b> today.<br>A manager needs to come over and sign off the G's.`,
      primary: "Sign off G's now", onPrimary: () => openGgg(pid),
      secondary: 'Later',
    });
  } else if (crossedReport) {
    alertBox({ title: `Over ${money(R)} today`, html: `${who}${g ? ` (${g}G)` : ''} is now at <b>${money(after)}</b> today.`, primary: 'OK' });
  } else {
    const st = statusOf(p, after);
    const tag = g ? ` (${g}G)` : '';
    const waiting = st === 'ptr' ? ' — still needs G sign-off' : '';
    toast(`Saved ${money(cents)} for ${p.name}${tag}. Total today: ${money(after)}${waiting}`, {
      undo: () => removeEntry(entry.id),
      kind: st === 'ok' ? '' : 'st-' + st,
    });
  }
}

function removeEntry(id) {
  state.entries = state.entries.filter(e => e.id !== id);
  save();
  render();
}

function alertBox({ title, html, primary = 'OK', onPrimary = null, secondary = null }) {
  $('#toast').hidden = true;
  $('#alertTitle').textContent = title;
  $('#alertText').innerHTML = html;
  $('#alertPrimary').textContent = primary;
  $('#alertPrimary').onclick = () => { $('#alertDialog').close(); if (onPrimary) onPrimary(); };
  $('#alertSecondary').hidden = !secondary;
  $('#alertSecondary').textContent = secondary || '';
  $('#alertSecondary').onclick = () => $('#alertDialog').close();
  $('#alertDialog').showModal();
}

/* ---------- G sign-off (1G, 2G or 3G) ---------- */
let gggCtx = null; // { pid, checks: [bool, bool, bool] }

function openGgg(pid) {
  if (checkRollover()) return;
  const p = patron(pid);
  gggCtx = { pid, checks: p.ggg ? [...p.ggg.checks] : CONFIG.gggChecks.map(() => false) };
  $('#gggName').textContent = p.name;
  $('#gggSub').textContent = `${money(totalFor(pid))} today${p.note ? ' · ' + p.note : ''}`;
  updateGgg();
  $('#gggDialog').showModal();
  $('#gggSubmit').blur();
}

function updateGgg() {
  $('#gggChecks').innerHTML = CONFIG.gggChecks.map((label, i) =>
    `<button type="button" class="check${gggCtx.checks[i] ? ' on' : ''}" data-check="${i}" role="checkbox" aria-checked="${gggCtx.checks[i]}">
      <span class="box">✓</span>${esc(label)}</button>`).join('');
  const n = gggCtx.checks.filter(Boolean).length;
  const mustBe3 = R && totalFor(gggCtx.pid) > R;   // already over the limit: must stay 3G
  const sub = $('#gggSubmit');
  sub.disabled = !n || (mustBe3 && n < 3);
  sub.className = 'btn wide' + (n ? ' st-g' + n : '');
  sub.textContent = !n ? 'Tick at least one G'
    : mustBe3 && n < 3 ? `Over ${money(R)} today — all 3 G's needed`
    : `Save — this patron is ${n}G`;
}

function submitGgg(e) {
  e.preventDefault();
  if (!gggCtx || checkRollover()) return;
  const n = gggCtx.checks.filter(Boolean).length;
  if (!n) return;
  const p = patron(gggCtx.pid);
  p.ggg = { checks: [...gggCtx.checks], time: Date.now(), atTotal: totalFor(p.id) };
  if (R && totalFor(p.id) > R && n < 3) return;
  save();
  $('#gggDialog').close();
  render();
  if ($('#detailDialog').open) openDetail(p.id);
  if ($('#logDialog').open && logCtx) updateLog();   // back to the payout that needed the G's
  toast(`${p.name} is now ${n}G.`, { kind: 'st-g' + n });
}

/* ---------- patrons ---------- */
let editingPid = null;

function openPatronForm(prefill = '', pid = null) {
  editingPid = pid;
  const p = pid ? patron(pid) : null;
  $('#patronTitle').textContent = p ? 'Fix patron name' : 'New patron';
  $('#patronSubmit').textContent = p ? 'Save' : 'Next: add the payout';
  $('#patronName').value = p ? p.name : cleanName(prefill);
  $('#patronNote').value = p ? p.note : '';
  checkDup();
  $('#patronDialog').showModal();
  if (!$('#patronName').value) setTimeout(() => $('#patronName').focus(), 50);
}

function checkDup() {
  const n = cleanName($('#patronName').value).toLowerCase();
  const dup = n && state.patrons.find(p => p.id !== editingPid && p.name.toLowerCase() === n);
  const box = $('#patronDup');
  box.hidden = !dup;
  if (dup) box.textContent = `“${dup.name}” is already on today's list${dup.note ? ' (' + dup.note + ')' : ''}. Only add them again if this is a different person — otherwise tap Cancel and use their name.`;
}

function submitPatron(e) {
  e.preventDefault();
  if (checkRollover()) return;
  const name = cleanName($('#patronName').value);
  const note = $('#patronNote').value.trim();
  if (!name) { $('#patronName').focus(); return; }
  if (editingPid) {
    const p = patron(editingPid);
    p.name = name; p.note = note;
    save();
    $('#patronDialog').close();
    render();
    if ($('#detailDialog').open) openDetail(editingPid);
    return;
  }
  const p = { id: uid(), name, note, createdAt: Date.now(), ggg: null };
  state.patrons.push(p);
  save();
  $('#patronDialog').close();
  $('#search').value = '';
  render();
  openLog(p.id);
}

/* ---------- patron screen & lists ---------- */
let detailPid = null;

function entryRow(e, showPatron) {
  const p = patron(e.patronId);
  const detail = e.machine ? 'Machine ' + esc(e.machine) : '';
  const main = showPatron
    ? `<span class="who"><b>${esc(p ? p.name : 'Removed patron')}</b><small>${esc(typeLabel(e.type))}${detail ? ' · ' + detail : ''}</small></span>`
    : `<span class="who"><b>${esc(typeLabel(e.type))}</b><small>${detail}</small></span>`;
  return `<li><span class="t">${fmtTime(e.time)}</span>${main}<span class="amt">${money(e.cents)}</span>
    <button type="button" class="del" data-del="${e.id}">Delete</button></li>`;
}

function openDetail(pid) {
  detailPid = pid;
  const p = patron(pid);
  const total = totalFor(pid);
  const st = statusOf(p, total);
  const n = gCount(p);
  $('#detailName').textContent = p.name;
  $('#detailNote').textContent = p.note || '';

  // One summary panel in the patron's colour: total, level, and what to do next.
  const pill = st === 'ok' ? '' : `<span class="level-pill">${st === 'ptr' ? 'PTR' : levelName(st)}</span>`;
  let status;
  if (n) {
    status = `<div class="sum-text">Signed off ${n}G at ${fmtTime(p.ggg.time)}
        <small>${CONFIG.gggChecks.map((l, i) => (p.ggg.checks[i] ? '✓ ' : '— ') + esc(l)).join('&nbsp;&nbsp; ')}</small></div>
      <div class="sum-actions"><button type="button" class="btn ghost small" data-ggg="${p.id}">Change</button>
        <button type="button" class="btn ghost small" id="undoGgg">Undo</button></div>`;
  } else if (st === 'ptr') {
    status = `<div class="sum-text">Reached ${money(P)} — waiting for G sign-off</div>
      <button type="button" class="btn sign small" data-ggg="${p.id}">Sign off G's</button>`;
  } else {
    // Supervisors can sign off G's early, before the patron reaches the PTR.
    status = `<div class="sum-text">${money(P - total)} away from a PTR (${money(P)})
        <small>A supervisor can sign off G's early if needed</small></div>
      <button type="button" class="btn ghost small" data-ggg="${p.id}">Sign off G's</button>`;
  }
  $('#detailSummary').innerHTML = `<div class="summary st-${st}">
      <div class="sum-top"><div><div class="sum-label">Total today</div><div class="sum-total">${money(total)}</div></div>${pill}</div>
      <div class="sum-status">${status}</div>
    </div>`;

  const list = entriesFor(pid);
  $('#detailCount').textContent = list.length ? `${list.length} payout${list.length === 1 ? '' : 's'}` : '';
  $('#detailEntries').innerHTML = list.length
    ? list.map(e => entryRow(e, false)).join('')
    : '<li class="none">No payouts yet</li>';
  if (!$('#detailDialog').open) $('#detailDialog').showModal();
}

function openActivity() {
  const list = [...state.entries].sort((a, b) => b.time - a.time);
  $('#activitySub').textContent = `${list.length} payout${list.length === 1 ? '' : 's'} · ${money(list.reduce((a, e) => a + e.cents, 0))}`;
  $('#activityEntries').innerHTML = list.length
    ? list.map(e => entryRow(e, true)).join('')
    : '<li class="none">Nothing has been written down yet today</li>';
  if (!$('#activityDialog').open) $('#activityDialog').showModal();
}

async function deleteEntry(id) {
  const e = state.entries.find(x => x.id === id);
  if (!e) return;
  const p = patron(e.patronId);
  const ok = await confirmBox('Delete this payout?',
    `${typeLabel(e.type)} ${money(e.cents)} at ${fmtTime(e.time)}${p ? ' for ' + p.name : ''}. This can't be undone.`, 'Delete');
  if (!ok) return;
  removeEntry(id);
  if ($('#detailDialog').open) openDetail(detailPid);
  if ($('#activityDialog').open) openActivity();
}

/* ---------- confirm / toast ---------- */
function confirmBox(title, text, okLabel = 'Confirm') {
  return new Promise(resolve => {
    const d = $('#confirmDialog');
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = text;
    $('#confirmOk').textContent = okLabel;
    const done = v => { d.close(); $('#confirmOk').onclick = $('#confirmCancel').onclick = d.oncancel = null; resolve(v); };
    $('#confirmOk').onclick = () => done(true);
    $('#confirmCancel').onclick = () => done(false);
    d.oncancel = () => done(false);
    d.showModal();
  });
}

let toastTimer = null;
function toast(text, { undo = null, kind = '' } = {}) {
  const t = $('#toast');
  $('#toastText').textContent = text;
  t.className = 'toast ' + kind;
  const u = $('#toastUndo');
  u.hidden = !undo;
  u.onclick = undo ? () => { undo(); t.hidden = true; toast('Payout removed'); } : null;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 4000);
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-ggg]');
  if (g) openGgg(g.dataset.ggg);
});

$('#patronList').addEventListener('click', e => {
  if (e.target.closest('[data-ggg]')) return;
  const c = e.target.closest('[data-log]');
  if (c) return openLog(c.dataset.log);
  const d = e.target.closest('[data-detail]');
  if (d) return openDetail(d.dataset.detail);
  if (e.target.closest('[data-add]')) openPatronForm($('#search').value);
});

$('#legend').addEventListener('click', e => {
  const b = e.target.closest('[data-level]');
  if (!b) return;
  levelFilter = levelFilter === b.dataset.level ? '' : b.dataset.level;
  render();
});

$('#search').addEventListener('input', render);
// Return / the iPad keyboard's "Go" key: open the one matching patron, or add a new one.
$('#searchForm').addEventListener('submit', e => {
  e.preventDefault();
  $('#search').blur();
  const raw = $('#search').value.trim().toLowerCase();
  if (!raw) return;
  const matches = state.patrons.filter(p => p.name.toLowerCase().includes(raw) || (p.note || '').toLowerCase().includes(raw));
  if (matches.length === 1) openLog(matches[0].id);
  else if (!matches.length) openPatronForm($('#search').value);
});
$('#clearSearch').addEventListener('click', () => { $('#search').value = ''; render(); });

$('#sortSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-sort]');
  if (b) { prefs.sort = b.dataset.sort; savePrefs(); render(); }
});
$('#viewSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-view]');
  if (b) { prefs.view = b.dataset.view; savePrefs(); render(); }
});

$('#newPatronBtn').addEventListener('click', () => openPatronForm($('#search').value));
$('#activityBtn').addEventListener('click', openActivity);
$('#patronForm').addEventListener('submit', submitPatron);
$('#patronName').addEventListener('input', checkDup);

$('#keypad').addEventListener('click', e => {
  const k = e.target.closest('[data-key]');
  if (k) keypad(k.dataset.key);
});
$('#logSubmit').addEventListener('click', submitLog);
$('#typeSeg').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) setType(b.dataset.type); });
$('#machineField').addEventListener('click', () => setField('machine'));
$('#timeField').addEventListener('click', () => setField('time'));
$('#amountField').addEventListener('click', () => setField('amount'));
$('#ampmSeg').addEventListener('click', e => {
  const b = e.target.closest('[data-mer]');
  if (b) { logCtx.mer = b.dataset.mer; updateLog(); }
});
$('#logDialog').addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (/^[\d.]$/.test(e.key)) { e.preventDefault(); keypad(e.key); }
  else if (e.key === 'Backspace') { e.preventDefault(); keypad('back'); }
  else if (e.key === 'Enter') { e.preventDefault(); submitLog(); }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const f = fieldsFor();
    setField(f[(f.indexOf(logCtx.field) + 1) % f.length]);
  }
});
$('#logDialog').addEventListener('close', () => { logCtx = null; });

$('#gggChecks').addEventListener('click', e => {
  const b = e.target.closest('[data-check]');
  if (!b) return;
  const i = Number(b.dataset.check);
  gggCtx.checks[i] = !gggCtx.checks[i];
  updateGgg();
});
$('#gggForm').addEventListener('submit', submitGgg);
$('#gggDialog').addEventListener('close', () => { gggCtx = null; });

$('#detailLog').addEventListener('click', () => { const pid = detailPid; $('#detailDialog').close(); openLog(pid); });
$('#detailEdit').addEventListener('click', () => openPatronForm('', detailPid));
$('#detailRemove').addEventListener('click', async () => {
  const p = patron(detailPid);
  const n = state.entries.filter(e => e.patronId === detailPid).length;
  const ok = await confirmBox(`Remove ${p.name}?`,
    `This removes the patron and ${n} payout${n === 1 ? '' : 's'} from today. This can't be undone.`, 'Remove');
  if (!ok) return;
  state.patrons = state.patrons.filter(x => x.id !== detailPid);
  state.entries = state.entries.filter(e => e.patronId !== detailPid);
  save();
  $('#detailDialog').close();
  render();
});
$('#detailSummary').addEventListener('click', async e => {
  if (!e.target.closest('#undoGgg')) return;
  const p = patron(detailPid);
  if (R && totalFor(p.id) > R) {
    alertBox({ title: "Can't undo", html: `<b>${esc(p.name)}</b> is over ${money(R)} today, so all 3 G's have to stay signed off.`, primary: 'OK' });
    return;
  }
  if (!await confirmBox('Undo G sign-off?', `${p.name} will go back to having no G's signed off.`, 'Undo sign-off')) return;
  p.ggg = null;
  save();
  render();
  openDetail(p.id);
});

$('#detailEntries').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) deleteEntry(b.dataset.del); });
$('#activityEntries').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) deleteEntry(b.dataset.del); });

// Close buttons and tapping the dimmed backdrop close a sheet.
document.querySelectorAll('dialog').forEach(d => {
  d.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || (e.target === d && !['confirmDialog', 'alertDialog'].includes(d.id))) d.close();
  });
});

window.addEventListener('online', renderHeader);
window.addEventListener('offline', renderHeader);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !checkRollover()) render(); });
window.addEventListener('pageshow', () => { if (!checkRollover()) render(); });
window.addEventListener('focus', checkRollover);
setInterval(() => { if (!checkRollover()) renderHeader(); }, 15000);

/* ---------- offline install ---------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', checkOfflineReady);
  checkOfflineReady();
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

render();

/* ---------- practice data ----------
   Open the app with "?demo" on the end of the address to load 50 made-up
   patrons for training and trying things out. Not for the live iPad. */
function buildDemo() {
  let seed = 20261217;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];

  const names = [
    'Jan Davis', 'Roger Waters', 'Nicole Balson', 'Gary Clark', 'Doris Green', 'Frank Roberts', 'Helen Nguyen',
    'Walter Hall', 'Betty Nelson', 'Harold Lewis', 'Joan Wilson', 'Ray Scott', 'Marlene Mitchell', 'Ed Kowalski',
    'Carol Young', 'Stan Adams', 'Judy Waters', 'Ken Brown', 'Pat Wright', 'Don Campbell', 'Sharon Lee',
    'Lou Martin', 'Arlene Baker', 'Bill Hill', 'Linda Thompson', 'Gord Fraser', 'Shirley Olsen', 'Dale Peterson',
    'Wendy Chan', 'Murray Gill', 'Bev Lindstrom', 'Terry Moreau', 'Gail Sinclair', 'Ron Dubois', 'Elaine Kerr',
    'Barry Hughes', 'Darlene Fox', 'Wayne Gallant', 'Lorraine Bird', 'Clifford Reid', 'Irene Pelletier',
    'Ted Novak', 'Verna Schultz', 'Brian MacLeod', 'Joyce Tremblay', 'Lyle Andersen', 'Rita Boychuk',
    'Neil Sawchuk', 'Faye Bergeron', 'Howard Yee',
  ];
  const notes = { 3: 'red jacket', 8: 'player card ending 4471', 14: 'walker, sits at bank 6', 21: 'Oilers cap',
    27: 'with wife Shirley', 33: 'green sweater', 40: 'player card ending 0912', 46: 'cane' };
  // Target daily total and G's signed off for each patron (most are under the PTR).
  const plan = {
    0: [5400, 0], 1: [5700, 3], 2: [5700, 1],
    3: [5200, 0], 5: [6100, 0], 9: [5000, 0], 12: [7300, 0], 18: [5600, 0], 25: [5100, 0], 37: [8200, 0],
    6: [5300, 1], 15: [6400, 1], 31: [5050, 1],
    14: [9600, 2], 22: [5000, 2], 42: [6900, 2],
    10: [11500, 3], 29: [5800, 3],
    4: [4200, 0], 11: [4500, 0], 20: [4800, 0], 34: [4050, 0], 45: [4600, 0],
  };
  const amounts = [500, 600, 650, 750, 800, 900, 1000, 1200, 1250, 1500, 1800, 2000, 2500, 3000];

  const { start } = gamingDayBounds(state.day);
  const t0 = start.getTime();
  const t1 = Math.max(t0 + 3600000, Date.now() - 60000);
  const out = emptyState();

  names.forEach((name, i) => {
    const id = 'demo' + i;
    const [target, g] = plan[i] || [Math.round((500 + rnd() * 3200) / 50) * 50, 0];
    const p = { id, name, note: notes[i] || '', createdAt: t0, ggg: null };
    out.patrons.push(p);

    // Payouts that add up to the target, at times spread across the day so far.
    const cents = [];
    let left = target;
    while (left > 0) {
      let a = pick(amounts);
      if (a > left || left - a < 500) a = left;
      cents.push(a * 100); left -= a;
    }
    const times = cents.map(() => Math.round(t0 + rnd() * (t1 - t0))).sort((a, b) => a - b);
    times.forEach((time, k) => {
      const r = rnd();
      const type = r < 0.6 ? 'jackpot' : r < 0.9 ? 'tito' : 'cashcall';
      out.entries.push({
        id: id + 'e' + k, patronId: id, type, cents: cents[k],
        machine: type === 'cashcall' ? '' : String(40001 + Math.floor(rnd() * 8999)),
        time, loggedAt: Math.min(time + Math.round(rnd() * 300000), Date.now()),
      });
    });
    p.createdAt = times[0];
    if (g) {
      const checks = [[true, false, false], [true, true, false], [true, true, true]][g - 1];
      p.ggg = { checks, time: Math.min(times[times.length - 1] + 600000, Date.now()), atTotal: target * 100 };
    }
  });
  return out;
}

if (new URLSearchParams(location.search).has('demo') && !PRACTICE) {
  // Practice patrons never go into the real app: the old ?demo link now opens Ace Practice instead.
  location.replace(new URL('practice/', document.baseURI).href);
} else if (new URLSearchParams(location.search).has('demo')) {
  history.replaceState(null, '', location.pathname); // so a reload doesn't load it again
  (async () => {
    if (state.patrons.length && !await confirmBox('Load practice patrons?',
      `This replaces today's ${state.patrons.length} patron${state.patrons.length === 1 ? '' : 's'} with 50 made-up practice patrons.`, 'Load practice data')) return;
    state = buildDemo();
    save();
    render();
    toast('50 practice patrons loaded.');
  })();
}

/* ---------- practice app ---------- */
if (PRACTICE) {
  document.body.classList.add('practice');
  $('.brand-name').textContent = 'Ace Practice';
  $('#practiceBanner').hidden = false;
  $('#practiceReset').addEventListener('click', async () => {
    if (!await confirmBox('Start practice over?', 'Throws away what you practised and loads 50 fresh practice patrons.', 'Start over')) return;
    state = buildDemo(); save(); render();
    toast('50 fresh practice patrons loaded.');
  });
}
