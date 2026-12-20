// Orbit demo: the plan link format and date formatting.
// The plan rides after the # in the address, so no server is needed and GitHub never receives it.
// Format (version 1), as URL search params after the #:
//   v=1        format version
//   t=title    p=Pull    w=where    h=host
//   s=start    e=ends around (optional)   both ISO 8601 with the host's UTC offset, e.g. 2026-12-26T18:00-07:00
//   m=max people (optional)   o=1 open to everyone (optional)
//   n=f        fun names (omit for normal names)
//   g=a,b      who's going, as cast keys (demo only, optional): left out when it's the usual four guests
// Times show in the viewer's own time zone.

export const LINK_VERSION = '1';
const LIMITS = { t: 120, p: 60, w: 120, h: 60 };

function pad(n) { return (n < 10 ? '0' : '') + n; }

// Local time with its UTC offset, so the link carries the exact moment.
export function toOffsetISO(date) {
  const d = new Date(date);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) +
    sign + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
}

export function encodePlan(plan, names) {
  const q = new URLSearchParams();
  q.set('v', LINK_VERSION);
  q.set('t', plan.title);
  q.set('p', plan.pull);
  q.set('s', toOffsetISO(plan.start));
  if (plan.end) q.set('e', toOffsetISO(plan.end));
  q.set('w', plan.where);
  q.set('h', plan.hostName || 'John Pork');
  if (plan.max) q.set('m', String(plan.max));
  if (plan.open) q.set('o', '1');
  if (names === 'fun') q.set('n', 'f');
  if (plan.guests) q.set('g', plan.guests.join(','));
  return q.toString();
}

export function planUrl(plan, names, base) {
  return base + '#' + encodePlan(plan, names);
}

function validDate(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(s)) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// Returns { ok: true, plan } or { ok: false }. Never throws on a hand-edited link.
export function decodePlan(hash) {
  try {
    const raw = String(hash || '').replace(/^#/, '');
    if (!raw) return { ok: false };
    const q = new URLSearchParams(raw);
    if (q.get('v') !== LINK_VERSION) return { ok: false };
    const get = k => { const v = (q.get(k) || '').trim(); return LIMITS[k] && v.length > LIMITS[k] ? v.slice(0, LIMITS[k]) + '…' : v; };
    const title = get('t'), pull = get('p'), where = get('w');
    const start = validDate(q.get('s'));
    if (!title || !pull || !where || !start) return { ok: false };
    let end = q.get('e') ? validDate(q.get('e')) : null;
    if (end && end <= start) end = new Date(end.getTime() + 86400000); // ends after midnight
    const max = parseInt(q.get('m'), 10);
    return {
      ok: true,
      plan: {
        title, pull, where, start, end,
        hostName: get('h') || 'John Pork',
        max: max > 0 && max < 10000 ? max : null,
        open: q.get('o') === '1',
        names: q.get('n') === 'f' ? 'fun' : 'normal',
        guests: q.has('g') ? q.get('g').split(',').filter(k => /^[a-z]{2,16}$/.test(k)).slice(0, 12) : null
      }
    };
  } catch (e) {
    return { ok: false };
  }
}

// ---------- formatting ----------
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtClock(date) {
  const d = new Date(date);
  let h = d.getHours(); const m = d.getMinutes(); const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + pad(m) + ' ' + ap;
}
// "6 PM" or "6:30 PM"
export function fmtClockShort(date) {
  const d = new Date(date);
  let h = d.getHours(); const m = d.getMinutes(); const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + (m ? ':' + pad(m) : '') + ' ' + ap;
}
// "Sat, Dec 26 · 6:00 PM" (adds the year when it isn't this year)
export function fmtWhen(date) {
  const d = new Date(date), now = new Date();
  const yr = d.getFullYear() !== now.getFullYear() ? ', ' + d.getFullYear() : '';
  return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + yr + ' · ' + fmtClock(d);
}
// "SAT 6 PM", "TODAY 6 PM", "TMRW 6 PM"
export function fmtShortWhen(date) {
  const d = new Date(date), now = new Date();
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((dd - day0) / 86400000);
  let label = DAYS[d.getDay()].toUpperCase();
  if (diff === 0) label = 'TODAY'; else if (diff === 1) label = 'TMRW';
  else if (diff > 6 || diff < 0) label = MONTHS[d.getMonth()].toUpperCase() + ' ' + d.getDate();
  return label + ' ' + fmtClockShort(d);
}
export function fmtDate(date) {
  const d = new Date(date), now = new Date();
  const yr = d.getFullYear() !== now.getFullYear() ? ', ' + d.getFullYear() : '';
  return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + yr;
}

// Plan status: planned -> live (at start) -> ending soon (at the estimated end) -> over (6 hours after it).
// With no end time, the estimate is 2 hours after the start.
export function planStatus(start, end, now) {
  const t = now == null ? Date.now() : now;
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : s + 2 * 3600000;
  if (t < s) return { key: 'planned', label: 'Planned' };
  if (t < e) return { key: 'live', label: 'Live' };
  if (t < e + 6 * 3600000) return { key: 'ending', label: 'Ending soon' };
  return { key: 'over', label: 'Over' };
}
