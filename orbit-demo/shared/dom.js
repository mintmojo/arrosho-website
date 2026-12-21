// Orbit demo: tiny DOM helpers shared by the app and the plan link page.
// All text goes in with createTextNode / textContent, never as HTML,
// so a hand-edited plan link can't inject anything.
import { PEOPLE, nameOf, initialsOf, lookOf, closeColor } from './cast.js';

// replaceChildren / append / prepend turn null into the text "null". Screens here pass
// "cond ? node : null" a lot, so skip null, undefined and false everywhere.
(function () {
  const clean = args => args.filter(a => a != null && a !== false && a !== true);
  ['replaceChildren', 'append', 'prepend'].forEach(m => {
    const orig = Element.prototype[m];
    if (!orig || orig.__orbit) return;
    const patched = function (...args) { return orig.apply(this, clean(args)); };
    patched.__orbit = true;
    Element.prototype[m] = patched;
  });
})();

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const c of kids) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) add(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

// Icons are fixed strings in this file (never user text).
const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 3v13"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  send: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17h2M11 17h2"/>',
  addperson: '<circle cx="10" cy="9" r="3.6"/><path d="M3.5 20.5c.8-3.7 3.4-5.6 6.5-5.6s5.7 1.9 6.5 5.6"/><path d="M18 3.5v5M15.5 6h5"/>',
  memories: '<rect x="7.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M4.5 7.5v11a2 2 0 0 0 2 2h11"/><circle cx="11.5" cy="8" r="1.3"/><path d="M7.5 14l3.5-3.5 2.5 2.5 2-2 5 5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  rocket: '<path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2"/><path d="M9 12l3 3"/><path d="M14.5 4.5C17 3 20 3 21 3c0 1 0 4-1.5 6.5L13 16l-5-5z"/>'
};
export function icon(name, size) {
  const s = size || 18;
  const wrap = document.createElement('span');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.display = 'inline-flex';
  wrap.innerHTML = '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
  return wrap.firstChild;
}

// Avatar: initials inside the friend-group shape. Close friends get a glow.
export function avatar(key, size, names, opts) {
  const o = opts || {};
  const p = PEOPLE[key];
  const g = lookOf((p && p.group) || o.group || 'roommates');
  const ini = initialsOf(key, names);
  const isMe = key === 'john' || key === 'jimmy';
  // A cut-out shape (diamond, hexagon...) is drawn behind the initials (.av.clip::before), so it doesn't clip off a close friend's glow.
  const cut = !isMe && g.pointy;
  const el = h('span', {
    class: 'av' + (cut ? ' clip' : ''), title: nameOf(key, names),
    style: {
      width: size + 'px', height: size + 'px',
      background: isMe ? 'var(--accent)' : cut ? 'none' : g.bg,
      color: isMe ? 'var(--onAccent)' : 'var(--fg)',
      borderRadius: isMe ? '50%' : g.radius,
      fontSize: Math.round(size * (ini.length > 1 ? 0.32 : 0.4) * (cut ? 0.85 : 1)) + 'px'
    }
  }, ini);
  if (cut) { el.style.setProperty('--avbg', g.bg); el.style.setProperty('--avclip', g.clip); }
  if (o.glow && p && p.close) el.style.filter = 'drop-shadow(0 0 6px ' + (closeColor() || 'var(--accentText)') + ')';
  return el;
}

// One hidden live region that's always on the page: screen readers often skip a region added with its text already in it.
let liveEl = null;
export function announce(msg) {
  if (!liveEl) { liveEl = h('div', { class: 'sr', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(liveEl); }
  liveEl.textContent = '';
  setTimeout(() => { liveEl.textContent = msg; }, 60);
}

let toastTimer = 0, toastEl = null;
export function toast(msg, ms) {
  clearTimeout(toastTimer);
  if (toastEl) toastEl.remove();
  toastEl = h('div', { class: 'toast', 'aria-hidden': 'true' }, msg); // read out through announce()
  document.body.appendChild(toastEl);
  announce(msg);
  toastTimer = setTimeout(() => { if (toastEl) { toastEl.remove(); toastEl = null; } }, ms || 1800);
}

// ---------- the back button and open sheets ----------
// Android's back button (and a browser's) should close the sheet or menu on top, not leave the screen or the app.
// Each open sheet or menu gets its own history entry at the same address; going back off that entry closes it.
const overlays = [];
let overlayId = 0, leaving = null;
const pendingBacks = new Set();
function entryId() { const s = history.state; return (s && s.orbitSheet) || 0; }
// Register an open overlay. Returns untrack(quiet): call it when the overlay closes.
export function trackOverlay(close) {
  const id = overlayId = Math.max(overlayId + 1, Date.now()); // always above ids left in history by an earlier page load
  try {
    const cur = entryId();
    // The entry of a sheet that closed a moment ago is still there: take it over instead of stacking on it.
    if (cur && !overlays.some(x => x.id === cur)) history.replaceState({ orbitSheet: id }, '');
    else history.pushState({ orbitSheet: id }, '');
  } catch (e) { /* no history here: Back just won't close it */ }
  overlays.push({ id, close });
  return function untrack(quiet) {
    const i = overlays.findIndex(x => x.id === id);
    if (i < 0) return;
    overlays.splice(i, 1);
    // Closed by a tap: take its entry back off, unless something already took it over (a new screen or sheet).
    if (!quiet) {
      const t = setTimeout(() => { pendingBacks.delete(t); if (!leaving && entryId() === id) history.back(); }, 0);
      pendingBacks.add(t);
    }
  };
}
// True while the current history entry belongs to a sheet or menu (open, or closing right now).
export function onOverlayEntry() { return !!entryId(); }
// A new screen is taking over the sheet's entry: cancel the step back and clear the marker
// (Safari keeps it through location.replace, which would send the new screen straight back).
export function takeOverlayEntry() {
  pendingBacks.forEach(clearTimeout); pendingBacks.clear();
  try { history.replaceState(null, ''); } catch (e) { /* ignore */ }
}
// The screen changed: close everything that was open on the old one, leaving history alone.
export function closeOverlays() { overlays.slice().reverse().forEach(x => x.close('route')); }
// Close what's open and step back off its history entries, then run then() (used to swap screens from a sheet).
export function leaveOverlayEntries(then) {
  if (leaving) { leaving = then; return; } // already on the way: the latest request wins
  if (!entryId()) { then(); return; }
  leaving = then;
  closeOverlays();
  history.back();
}
// True while stepping off sheet entries (a screen change is waiting for it).
export function leavingOverlays() { return !!leaving; }
window.addEventListener('popstate', () => {
  const cur = entryId();
  if (leaving) {
    if (cur) { history.back(); return; } // one more sheet entry under this one
    const f = leaving; leaving = null; f(); return;
  }
  for (let i = overlays.length - 1; i >= 0 && overlays[i].id > cur; i--) overlays[i].close('back');
});
// Opened on a sheet's entry (a reload with a sheet up, or a restored tab): nothing is open now, so step off it.
try { if (entryId()) leaveOverlayEntries(() => {}); } catch (e) { /* ignore */ }

// The second tap of a double tap shouldn't land on whatever the first tap just opened (Block once sat right
// where a guest's name had been). For a moment after a screen, sheet or menu appears, real taps on it are ignored.
// Keyboard and screen readers: give focus back to a control after a menu closes, or to the control that took
// its place when it redrew itself (a switch, a tab, "I'm going"): same kind and name, or the same spot, on the
// same screen or sheet. Never a text box (that would raise an iPhone's keyboard).
const FOCUSABLE = 'button,a[href],[tabindex]:not([tabindex="-1"])';
const focusKey = el => el.tagName + '|' + (el.getAttribute('role') || '') + '|' + (el.getAttribute('aria-label') || el.textContent.trim());
function twinIn(scope, key, idx) {
  const list = [...scope.querySelectorAll(FOCUSABLE)].filter(x => !x.disabled && x.getClientRects().length && !x.closest('[inert],[aria-hidden="true"]'));
  return list.find(x => focusKey(x) === key) || (idx >= 0 ? list[Math.min(idx, list.length - 1)] : null);
}
function nothingFocused() { const a = document.activeElement; return !a || a === document.body || !a.isConnected; }
export function returnFocus(el) {
  if (!nothingFocused()) return;
  let t = el && el.isConnected ? el : null;
  if (!t && el) { const sc = document.querySelector('#app .screen'); if (sc) t = twinIn(sc, focusKey(el), -1); }
  if (t) { try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
let lastF = null, lastScope = null, lastKey = '', lastIdx = -1, lastClick = { el: null, t: 0 };
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button,a,[role=button]'); if (b) lastClick = { el: b, t: performance.now() }; }, true);
document.addEventListener('focusin', e => {
  const t = e.target; if (!(t instanceof Element)) return;
  lastF = t; lastScope = t.closest('.screen,.layer,.pop,#page');
  lastKey = focusKey(t); lastIdx = lastScope ? [...lastScope.querySelectorAll(FOCUSABLE)].indexOf(t) : -1;
});
new MutationObserver(() => {
  if (!lastF || lastF.isConnected) return;
  const sc = lastScope; lastF = null;
  if (!nothingFocused() || !sc || !sc.isConnected || lastIdx < 0) return;
  const twin = twinIn(sc, lastKey, lastIdx);
  if (twin) { try { twin.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}).observe(document.body, { childList: true, subtree: true });
// The tutorial covers the whole app: while it (or one of its tips) is up, the app behind can't be reached by Tab
// or a screen reader. Worked out from the page itself, so it can't get stuck however the tutorial ends.
const appRoot = document.getElementById('app');
if (appRoot) new MutationObserver(() => { const on = !!document.querySelector('body > .tut, body > .tip'); if (appRoot.inert !== on) appRoot.inert = on; })
  .observe(document.body, { childList: true });

// Keyboard: Tab and Shift+Tab go round inside the sheet or menu on top instead of wandering to the page behind it.
export function trapTab(e, overlay, box) {
  if (e.key !== 'Tab') return;
  for (let n = overlay.nextElementSibling; n; n = n.nextElementSibling) if (n.matches('.layer,.pop,.frame,.tut,.tip')) return; // not the top one
  const list = [...box.querySelectorAll('button,a[href],input,textarea,select,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.getClientRects().length);
  if (!list.length) return;
  const i = list.indexOf(document.activeElement);
  if (e.shiftKey ? i <= 0 : (i < 0 || i === list.length - 1)) { e.preventDefault(); (e.shiftKey ? list[list.length - 1] : list[0]).focus(); }
}

export const SETTLE_MS = 350;
export function settleTaps(el) {
  const t0 = performance.now();
  // Taps only: a keyboard click (detail 0) is never an accidental second tap.
  el.addEventListener('click', e => { if (e.isTrusted && e.detail && performance.now() - t0 < SETTLE_MS) { e.preventDefault(); e.stopPropagation(); } }, true);
}

// Same idea inside a screen: a button swapped for another in the same spot ("I'm going" becomes "Can't go",
// Next becomes Skip, "4 hours" becomes "1 hour"). A second tap there within SETTLE_MS, on a different button,
// is ignored. Controls meant for quick repeat taps carry data-repeat (tapping from one to another of those is fine).
export function guardDoubleTaps() {
  let last = null;
  document.addEventListener('click', e => {
    if (!e.isTrusted || !e.detail) return; // keyboard and script clicks pass
    const t = performance.now();
    const b = e.target.closest ? e.target.closest('button,a,[role=button],[role=switch],[role=radio],[role=tab]') : null;
    if (last && t - last.t < SETTLE_MS && Math.abs(e.clientX - last.x) < 24 && Math.abs(e.clientY - last.y) < 24 &&
        b !== last.b && !(b && b.closest('[data-repeat]') && last.b && last.b.closest('[data-repeat]'))) { e.preventDefault(); e.stopPropagation(); return; }
    last = { t, x: e.clientX, y: e.clientY, b };
  }, true);
}

// Bottom sheet. build(close) returns the sheet's children. Returns close().
export function openSheet(build, opts) {
  const o = opts || {};
  let closed = false;
  // Where focus goes back to: the button just tapped to open it (Safari doesn't focus a tapped button), else what had focus.
  const prev = lastClick.el && lastClick.el.isConnected && performance.now() - lastClick.t < 1000 ? lastClick.el : document.activeElement;
  const layer = h('div', { class: 'layer', role: 'dialog', 'aria-modal': 'true' });
  settleTaps(layer);
  function close(why) {
    if (closed) return; closed = true;
    // Blur first: Safari fires no blur for a removed text box, so an iPhone could stay shifted up for the keyboard.
    const a = document.activeElement;
    if (a && layer.contains(a) && a.blur) a.blur();
    layer.remove();
    document.removeEventListener('keydown', onKey);
    untrack(why === 'back' || why === 'route');
    if (o.onClose) o.onClose(why);
    // Screen readers: back to the button that opened the sheet. Never a text box: that would raise the keyboard.
    const now = document.activeElement;
    if (why !== 'route' && prev && prev !== document.body && prev.isConnected && prev.focus && !/^(INPUT|TEXTAREA|SELECT)$/.test(prev.tagName) && (!now || now === document.body)) {
      try { prev.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }
  function onKey(e) { if (e.key === 'Escape') close('esc'); else trapTab(e, layer, sheet); }
  const scrim = h('button', { class: 'scrim', 'aria-label': 'Close', onclick: () => { if (o.onScrim) o.onScrim(close); else close('scrim'); } });
  const sheet = h('div', { class: 'sheet' + (o.className ? ' ' + o.className : ''), tabindex: '-1' });
  layer.append(scrim, sheet);
  const kids = build(close, sheet);
  add(sheet, [kids]);
  document.body.appendChild(layer);
  document.addEventListener('keydown', onKey);
  const untrack = trackOverlay(close);
  const f = sheet.querySelector('[autofocus]');
  // Focus right away: iPhones only raise the keyboard for a focus inside the tap itself.
  // The late retry covers a tap whose follow-up mouse events move focus away again.
  if (f) {
    try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    setTimeout(() => { if (!closed && document.activeElement !== f) f.focus({ preventScroll: true }); }, 60);
  } else {
    // Screen readers start reading at the sheet, not at whatever is behind it.
    try { sheet.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  return close;
}

export function reducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Share sheet, or copy the link when there isn't one.
export async function shareLink(url, title, copiedMsg) {
  if (navigator.share) {
    try { await navigator.share({ title: title, url: url }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  const ok = await copyText(url);
  if (ok) { toast(copiedMsg || 'Link copied.', 2200); return 'copied'; }
  // No share sheet and no clipboard: show the link where it can be pressed and copied by hand.
  openSheet(close => [
    h('h2', null, 'Copy this link'),
    h('p', null, "Copying didn't work here. Press and hold the link, then copy it."),
    h('input', { readonly: true, value: url, 'aria-label': 'Link', onfocus: e => e.target.select(),
      style: 'width:100%;height:46px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--fg);padding:0 12px;font-size:16px' }),
    h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Done')
  ]);
  return 'failed';
}
export async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* fall through */ }
  try {
    const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0', readonly: true });
    ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
