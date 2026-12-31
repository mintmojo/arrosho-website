// "Report a bug", for phones and the TV. Sends the note plus what this screen
// was doing to the relay. The Mini PC collects reports into a folder.
//
// If it can't be sent (that's often the bug), it waits on this device and
// goes out the next time Jest Fest has a connection.

import { el } from './el.js';
import { RELAY_URL } from './config.js';

const URL_ = RELAY_URL.replace(/^ws/, 'http').replace(/\/$/, '') + '/report';
const WAITING = 'jestfest:reports';
const MAX = 50000; // characters; the relay takes 60,000 bytes

// ---- the last things that happened on this screen ----
const log = [];
export function logEvent(what, more = '') {
  log.push(`${new Date().toISOString().slice(11, 23)} ${what}${more ? ' ' + String(more).slice(0, 300) : ''}`);
  if (log.length > 60) log.shift();
}
const oops = (e) => (e && e.stack) || (e && e.message) || String(e);
window.addEventListener('error', (e) => logEvent('ERROR', oops(e.error || e.message)));
window.addEventListener('unhandledrejection', (e) => logEvent('ERROR', oops(e.reason)));
for (const kind of ['error', 'warn']) {
  const real = console[kind].bind(console);
  console[kind] = (...a) => { logEvent('console.' + kind, a.map(oops).join(' ')); real(...a); };
}
document.addEventListener('visibilitychange', () => logEvent('screen', document.visibilityState));
window.addEventListener('online', () => logEvent('internet back'));
window.addEventListener('offline', () => logEvent('internet lost'));

/** Follow a RoomSocket. */
export function logSocket(socket) {
  socket.addEventListener('status', (e) => logEvent('connection', e.detail));
  for (const t of ['display', 'controller']) socket.addEventListener(t, (e) => logEvent('view', e.detail.view));
  for (const t of ['toast', 'error']) socket.addEventListener(t, (e) => logEvent(t, e.detail.text || e.detail.code));
  socket.addEventListener('ended', (e) => logEvent('room ended', e.detail.reason));
}

async function version() {
  try { return (await caches.keys()).filter((k) => k.startsWith('arrosho-jestfest-v')).join(', ').replace(/arrosho-jestfest-|-shell/g, ''); } catch { return ''; }
}

// ---- sending ----
function waiting() { try { return JSON.parse(localStorage.getItem(WAITING) || '[]'); } catch { return []; } }
function keep(list) { try { localStorage.setItem(WAITING, JSON.stringify(list.slice(-3))); return true; } catch { return false; } }

/** true: saved. 'never': the relay won't take it, so don't try again. false: try later. */
async function post(body) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000);
  try {
    // Plain text, so the browser sends it straight away without asking first.
    const r = await fetch(URL_, { method: 'POST', body, signal: stop.signal });
    return r.ok ? true : r.status === 400 || r.status === 413 ? 'never' : false;
  } catch { return false; } finally { clearTimeout(t); }
}

let flushing = false;
export async function sendWaiting() {
  if (flushing) return;
  flushing = true;
  for (const body of waiting()) {
    if (await post(body)) keep(waiting().filter((b) => b !== body)); else break;
  }
  flushing = false;
}
window.addEventListener('online', sendWaiting);
setTimeout(sendWaiting, 4000);

/** @returns {Promise<'sent'|'waiting'|'failed'>} */
export async function sendReport({ from, note, name = '', code = '', game = '', details = {} }) {
  const full = {
    ...details, happenedAt: new Date().toISOString(), version: await version(), page: location.pathname,
    browser: navigator.userAgent, screen: `${innerWidth}x${innerHeight}`, online: navigator.onLine, log: [...log],
  };
  const pack = (d) => JSON.stringify({ from, note, name, code, game: game || '', details: d });
  let body = pack(full);
  if (body.length > MAX) body = pack({ ...full, lastFrame: '(too big to include)' });
  const r = await post(body);
  if (r === true) return 'sent';
  return r === false && keep([...waiting(), body]) ? 'waiting' : 'failed';
}

export const REPORT_RESULT = {
  sent: { level: 'info', text: 'Sent. Thank you!' },
  waiting: { level: 'warn', text: "It can't send right now. It'll send itself later." },
  failed: { level: 'error', text: "Couldn't send that. Tell the host instead." },
};

/** The phone's sheet. getReport() is asked when Send is pressed. */
export function openReport({ getReport, say, onClose }) {
  const before = document.activeElement;
  const box = el('textarea', { class: 'jf-field rp-note', rows: 4, maxlength: '1000', placeholder: 'What went wrong?', 'aria-label': 'What went wrong?' });
  const send = el('button', { class: 'jf-btn jf-btn-primary jf-btn-block', type: 'button', onClick: go }, 'Send');
  const root = el('div', { class: 'pk', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Report a bug' },
    el('div', { class: 'pk-card pp-card' },
      el('div', { class: 'pk-top' },
        el('h1', { class: 'pp-title' }, 'Report a bug'),
        el('button', { class: 'jf-btn', type: 'button', onClick: close }, 'Close')),
      el('div', { class: 'rp-body' }, box, send,
        el('p', {}, 'This also sends your name, your phone type and what the game was doing.'))));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  let open = true;
  async function go() {
    if (send.disabled) return;
    if (!box.value.trim()) { say({ level: 'warn', text: 'Write a few words about it first.' }); box.focus(); return; }
    send.disabled = true; send.textContent = 'Sending…';
    const r = await sendReport({ ...getReport(), note: box.value.trim() });
    say(REPORT_RESULT[r]);
    if (r === 'failed') { send.disabled = false; send.textContent = 'Send'; } else close();
  }
  function close() {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    root.remove();
    onClose();
    if (before && before.isConnected) before.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', onKey);
  document.body.appendChild(root);
  box.focus({ preventScroll: true });
}
