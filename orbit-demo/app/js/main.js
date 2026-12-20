// Orbit demo: boot, routes, offline worker.
import { store } from './store.js';
import { noteNav, replace } from './ui.js';
import { closeOverlays, settleTaps, guardDoubleTaps } from '../../shared/dom.js';
import { homeScreen } from './home.js';
import { newPlanScreen } from './newplan.js';
import { planScreen } from './planpage.js';
import { availabilityScreen } from './availability.js';
import { addFriendsScreen, personScreen } from './people.js';
import { meScreen, settingsScreen, tiersScreen } from './me.js';
import { pastListScreen, pastScreen } from './past.js';
import { runTutorial } from './tutorial.js';

const root = document.getElementById('app');
let current = null;

// #/plan/abc?launched=1 -> { parts: ['plan','abc'], query }
function parse() {
  const raw = (location.hash || '#/').slice(1);
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
  return { parts, query: new URLSearchParams(qs || '') };
}

const ROUTES = {
  '': ctx => homeScreen(ctx),
  new: ctx => newPlanScreen(ctx),
  plan: (ctx, id) => planScreen(ctx, id),
  availability: () => availabilityScreen(),
  add: ctx => addFriendsScreen(ctx),
  p: (ctx, key) => personScreen(ctx, key),
  me: () => meScreen(),
  settings: () => settingsScreen(),
  tiers: () => tiersScreen(),
  past: (ctx, id) => (id ? pastScreen(ctx, id) : pastListScreen())
};

function render() {
  const { parts, query } = parse();
  const name = parts[0] || '';
  const make = Object.prototype.hasOwnProperty.call(ROUTES, name) ? ROUTES[name] : null;
  if (!make) { replace('/'); return; }
  // close any open sheets, popovers or tutorial overlays from the last screen (home brings the tutorial back if it isn't done)
  closeOverlays();
  document.querySelectorAll('.layer,.pop,.frame,.tut,.tip').forEach(n => n.remove());
  if (current && current.destroy) { try { current.destroy(); } catch (e) { console.error(e); } }
  current = make({ query }, parts[1]);
  settleTaps(current.el);
  root.replaceChildren(current.el);
  // Keyboard and screen readers start on the new screen's title, not lost on the page. (Home has no title.)
  const a = document.activeElement;
  if (!a || a === document.body || !a.isConnected) {
    const t = current.el.querySelector('.bar .ttl');
    if (t) { t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  if (name === '' && store.s.tutorial !== 'done') runTutorial(current);
  const sc = current.el.querySelector('.scroll'); if (sc) sc.scrollTop = 0;
}

window.addEventListener('hashchange', () => { noteNav(); render(); });
guardDoubleTaps();

// After a reset the tutorial shows again, on the home screen.
let lastTut = store.s.tutorial;
store.subscribe(s => {
  if (s.tutorial === 'slides' && lastTut !== 'slides') {
    if (parse().parts[0] || '') replace('/');
    else setTimeout(() => current && runTutorial(current), 0);
  }
  lastTut = s.tutorial;
});

// Keep the page itself from zooming or scrolling on pinch (the solar system handles its own pinch).
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); }, { passive: false });
// iPhone: after the keyboard closes, an installed app can stay shifted up. Put it back (does nothing otherwise).
document.addEventListener('focusout', () => setTimeout(() => {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) window.scrollTo(0, 0);
}, 120));
// Chrome on Android: no "install this app" banner mid-interview.
window.addEventListener('beforeinstallprompt', e => e.preventDefault());

render();

// Offline: save the app's files on the phone. The plan link page gets its own worker too,
// so it also opens with no signal on this phone (the fallback at the share step).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // Registering again never checks for a new version, and the plan page is rarely opened here, so ask.
    navigator.serviceWorker.register('../plan/sw.js', { scope: '../plan/' }).then(r => r.update()).catch(() => {});
  });
  // A new version that finishes installing right after the app opens takes over at once,
  // so one close and reopen is enough. Later than that, Settings says "Update ready" instead.
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker || reloading || performance.now() > 8000) return;
    reloading = true;
    store.flush();
    location.reload();
  });
}

