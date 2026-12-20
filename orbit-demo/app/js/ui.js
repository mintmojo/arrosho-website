// Orbit demo: app-level UI helpers (navigation, top bars, toggles, popovers, push explainer).
import { h, icon, toast, openSheet, trackOverlay, onOverlayEntry, takeOverlayEntry, leaveOverlayEntries, leavingOverlays, settleTaps, returnFocus, trapTab } from '../../shared/dom.js';

export { trackOverlay };
import { store } from './store.js';

export { h, icon, toast, openSheet };

// ---------- navigation (hash routes) ----------
// depth counts screens pushed with go(), so back() can fall back to home when there's no history
// (an installed iPhone app has no back button of its own).
let depth = 0, expect = null;
export function go(path) {
  if (leavingOverlays()) { leaveOverlayEntries(() => go(path)); return; }
  if (location.hash === '#' + path) return;
  depth++; expect = 'push';
  // From a sheet or menu, the new screen takes over its history entry, so Back doesn't stop on a closed sheet.
  if (onOverlayEntry()) { takeOverlayEntry(); location.replace('#' + path); } else location.hash = '#' + path;
}
export function replace(path) {
  // From a sheet, step off its history entry first, so the new screen replaces the screen under the sheet.
  if (onOverlayEntry()) { leaveOverlayEntries(() => replace(path)); return; }
  if (location.hash === '#' + path) return;
  expect = 'replace'; location.replace('#' + path);
}
export function back(fallback) {
  if (onOverlayEntry()) { leaveOverlayEntries(() => back(fallback)); return; }
  if (depth > 0) { depth--; expect = 'back'; history.back(); }
  else replace(fallback || '/');
}
// Called on every hashchange. Changes we didn't start (browser or Android back) step depth down.
export function noteNav() {
  if (expect) { expect = null; return; }
  if (depth > 0) depth--;
}

export function notInDemo() { toast('Not in the demo.'); }

// Top bar for inner screens: back button, small italic title, optional right button.
export function bar(title, right, onBack) {
  return h('div', { class: 'bar' },
    h('button', { class: 'iconbtn', 'aria-label': 'Back', onclick: () => (onBack ? onBack() : back()) }, icon('back')),
    h('div', { class: 'ttl' }, title || ''),
    right || h('span', { class: 'sp' }));
}

// A row with a switch. get() reads the current value, set(v) saves it.
export function toggleRow(label, sub, get, set) {
  const sw = h('span', { class: 'sw' + (get() ? ' on' : ''), 'aria-hidden': 'true' });
  // data-repeat: a quick second tap flips it back (the row redraws in place, which the double-tap guard would otherwise drop).
  const btn = h('button', { class: 'toggle', role: 'switch', 'aria-checked': String(!!get()), 'data-repeat': '' },
    h('span', { class: 't' }, h('span', null, label), sub ? h('small', null, sub) : null), sw);
  btn.addEventListener('click', () => {
    const v = !get(); set(v);
    sw.classList.toggle('on', v); btn.setAttribute('aria-checked', String(v));
  });
  return btn;
}

// A setInterval that also runs as soon as the app is back in front: a hidden tab's timers sleep, so Free or a
// plan's status could otherwise look stale for up to one interval. Returns stop().
export function everyAndOnWake(fn, ms) {
  const t = setInterval(fn, ms);
  const wake = () => { if (document.visibilityState === 'visible') fn(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake); window.removeEventListener('pageshow', wake); };
}

// Small floating panel next to an element (free menu, sort menu).
export function popover(anchor, build, opts) {
  const o = opts || {};
  const r = anchor.getBoundingClientRect();
  const pop = h('div', { class: 'pop' });
  settleTaps(pop);
  const panel = h('div', { class: 'panel', role: 'dialog' });
  let closed = false, untrack = null;
  function close(why) {
    if (closed) return; closed = true;
    const a = document.activeElement;
    if (a && pop.contains(a) && a.blur) a.blur(); // see openSheet: Safari fires no blur for a removed text box
    pop.remove(); document.removeEventListener('keydown', onKey);
    if (untrack) untrack(why === 'back' || why === 'route');
    if (o.onClose) o.onClose();
    if (why !== 'route') returnFocus(anchor);
  }
  function onKey(e) { if (e.key === 'Escape') close(); else trapTab(e, pop, panel); }
  pop.append(h('button', { class: 'scrim', 'aria-label': 'Close', onclick: () => close() }), panel);
  const kids = build(close, panel);
  (Array.isArray(kids) ? kids : [kids]).forEach(k => { if (k) panel.appendChild(k); });
  document.body.appendChild(pop);
  const pw = panel.offsetWidth, vw = window.innerWidth, vh = window.innerHeight;
  let left = o.align === 'left' ? r.left : r.right - pw;
  left = Math.max(12, Math.min(vw - pw - 12, left));
  let top = r.bottom + 8;
  if (top + panel.offsetHeight > vh - 12) top = Math.max(12, r.top - panel.offsetHeight - 8);
  panel.style.left = left + 'px'; panel.style.top = top + 'px';
  document.addEventListener('keydown', onKey);
  untrack = trackOverlay(close);
  // Keyboard and screen readers start in the menu, not behind it (on the panel, so no ring shows for taps).
  panel.setAttribute('tabindex', '-1');
  try { panel.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  return close;
}

// Push explainer, shown once after the first plan or Pull. The demo never sends push.
// It waits a moment, so it only shows if they're still on the screen that asked and not in a sheet, a menu or
// typing; otherwise the next plan or Pull asks again. It counts as shown only once it's on screen.
let pushPending = false;
export function maybePushExplainer(delay, screen) { // screen: the address it belongs to, if not the current one
  if (store.s.pushAsked || pushPending) return;
  pushPending = true;
  const from = (screen || location.hash).split('?')[0];
  setTimeout(() => {
    pushPending = false;
    if (store.s.pushAsked) return;
    const a = document.activeElement;
    if (location.hash.split('?')[0] !== from || document.querySelector('.layer,.pop,.frame,.tut,.tip') ||
        (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    store.update(s => { s.pushAsked = true; });
    openSheet(close => [
      h('div', { class: 'cap' }, 'Notifications'),
      h('h2', null, 'Want a heads-up?'),
      h('p', null, 'Want a heads-up when friends invite you or someone nearby shares your Pull? Orbit only notifies you about those.'),
      h('button', { class: 'btn accent block', onclick: () => { close(); toast('Not in the demo.'); } }, 'Turn on'),
      h('button', { class: 'btn ghost block', onclick: () => close() }, 'Not now')
    ]);
  }, delay == null ? 1200 : delay);
}
