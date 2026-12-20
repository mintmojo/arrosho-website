// Orbit demo: the plan link page. What a friend sees after the plan link is texted to them.
// The real app needs this exact page: view the plan and who's going, create an account, RSVP.
// Chat, Pulls, availability and photos live in the app ("Get the app").
import { GUESTS, guestCap, nameOf, categoryOf, CATEGORY_COLORS } from '../shared/cast.js';
import { decodePlan, fmtWhen, fmtClock, planStatus } from '../shared/link.js';
import { h, avatar, openSheet, guardDoubleTaps } from '../shared/dom.js';
guardDoubleTaps();

const APP_URL = '../app/';
const page = document.getElementById('page');
let state = { step: 'view', showApp: false };
let plan = null;

// Chrome on Android: no install banner on this page.
window.addEventListener('beforeinstallprompt', e => e.preventDefault());

function top() {
  return h('div', { class: 'top' }, h('div', { class: 'wordmark' }, 'Orbit'), h('div', { class: 'tag' }, 'Demo plan, names are examples.'));
}

function broken() {
  document.title = 'Orbit';
  page.replaceChildren(top(), h('div', { class: 'broken', role: 'alert' },
    h('h1', null, 'Hmm.'),
    h('p', null, 'This plan link looks broken. Ask the host to send it again.')));
}

function guestsFor(p) {
  // The link's own list when it has one (a sample plan), else the four guests, leaving a spot when the host set a max.
  if (p.guests) return p.guests.filter(k => nameOf(k, 'normal') !== k);
  return GUESTS.slice(0, guestCap(p.max));
}
// "Maya, Daniel and Priya"
function listNames(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

function getAppCard(onNotNow) {
  return h('div', { class: 'card' },
    h('p', null, "Get Orbit to chat with the group and see who's free."),
    h('div', { class: 'btns' },
      h('a', { class: 'btn soft', href: APP_URL, target: '_top' }, 'Get the app'),
      h('button', { class: 'btn ghost soft', onclick: onNotNow }, 'Not now')));
}

function appSheet() {
  openSheet(close => [
    h('h2', null, 'Get the app'),
    h('p', null, "Get Orbit to chat with the group and see who's free."),
    h('a', { class: 'btn soft block', href: APP_URL, target: '_top' }, 'Get the app'),
    h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Not now')
  ]);
}

function accountSheet() {
  let step = 'method';
  openSheet((close, sheet) => {
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
    function draw() {
      if (step === 'method') {
        // Buttons only: no email or password field, no copies of Apple's or Google's screens or logos.
        body.replaceChildren(
          h('h2', null, 'Make an account to RSVP'),
          h('button', { class: 'btn soft block', onclick: next, autofocus: true }, 'Continue with Apple'),
          h('button', { class: 'btn ghost soft block', onclick: next }, 'Continue with Google'),
          h('button', { class: 'btn ghost soft block', onclick: next }, 'Continue with phone'),
          h('div', { class: 'note' }, 'Demo: any button signs you in as Mike Davis.'));
      } else {
        // Same steps as the real sign-up: name, birthday (age check), terms. Prefilled and locked in the demo.
        body.replaceChildren(
          h('h2', null, 'Almost there'),
          h('div', { class: 'field' }, h('label', { for: 'nm' }, 'Your name'), h('input', { id: 'nm', value: 'Mike Davis', readonly: true, 'aria-readonly': 'true', tabindex: '-1' })),
          h('div', { class: 'field' }, h('label', { for: 'bd' }, 'Birthday'), h('input', { id: 'bd', value: 'Jan 1, 1990', readonly: true, 'aria-readonly': 'true', tabindex: '-1' })),
          h('label', { class: 'agree' }, h('input', { type: 'checkbox', checked: true, disabled: true }), 'I agree to the Terms and Privacy Policy'),
          h('button', { class: 'btn soft block', onclick: create, autofocus: true }, 'Create account'),
          h('div', { class: 'note' }, 'Demo account. Nothing is saved or sent.'));
      }
      const f = body.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
    }
    function next() { step = 'details'; draw(); sheet.scrollTop = 0; }
    function create() {
      close('done');
      state.step = 'done';
      render();
      focusDone(); // screen readers hear "You're going!" and carry on from there
      setTimeout(() => { if (state.step === 'done' && !state.dismissed) { state.showApp = true; render(); } }, 1400);
    }
    draw();
    return body;
  });
}

function render() {
  const p = plan;
  const st = planStatus(p.start, p.end);
  const names = p.names;
  const guests = guestsFor(p);
  const going = guests.slice();
  const me = state.step === 'done';
  const count = going.length + (me ? 1 : 0);
  document.title = p.title + ' · Orbit';

  const avs = h('div', { class: 'avs', 'aria-hidden': 'true' }, going.map(k => avatar(k, 34, names)), me ? avatar('jimmy', 34, names) : null);
  const goingNames = going.map(k => nameOf(k, names)).concat(me ? ['Mike Davis (you)'] : []);

  const rows = [
    h('div', { class: 'kv' }, h('span', null, 'When'), h('span', null, fmtWhen(p.start))),
    p.end ? h('div', { class: 'kv' }, h('span', null, 'Ends around'), h('span', null, fmtClock(p.end))) : null,
    h('div', { class: 'kv' }, h('span', null, 'Where'), h('span', { class: 'wrap' }, p.where)),
    h('div', { class: 'kv' }, h('span', null, 'Host'), h('span', { class: 'wrap' }, p.hostName)),
    p.max ? h('div', { class: 'kv' }, h('span', null, 'Max people'), h('span', null, String(p.max))) : null,
    p.open ? h('div', { class: 'kv' }, h('span', null, 'Open to everyone'), h('span', null, 'Friends of friends can join')) : null
  ];

  const main = h('div', { class: 'main' },
    h('div', { class: 'inv wrap' }, p.hostName + ' invited you'),
    h('h1', { class: 'title wrap' }, p.title),
    h('div', { class: 'meta' },
      h('span', { class: 'st st-' + st.key }, h('span', { class: 'dot' }), st.label),
      h('span', { class: 'muted' }, '·'),
      h('span', { class: 'pullname wrap', style: { color: CATEGORY_COLORS[categoryOf(p.pull)] } }, p.pull)),
    h('div', null, rows),
    h('div', { class: 'going' }, avs, h('span', null, count + ' going')),
    goingNames.length ? h('div', { class: 'gnames wrap' }, listNames(goingNames)) : null,
    h('button', { class: 'row-btn', onclick: appSheet }, h('span', null, 'Group chat'), h('span', { class: 'muted' }, 'In the app ›')));

  const foot = h('div', { class: 'foot' });
  if (!me) {
    if (st.key === 'over') foot.append(h('div', { class: 'note' }, 'This plan is over.'));
    foot.append(h('button', { class: 'btn soft block', style: 'height:56px;font-size:17px', onclick: accountSheet, disabled: st.key === 'over' }, "I'm going"));
  } else {
    foot.append(h('div', { class: 'done', role: 'status', tabindex: '-1' }, h('span', { class: 'dot' }), "You're going! Signed in as Mike Davis (demo account)."));
    if (state.showApp) foot.append(getAppCard(() => { state.showApp = false; state.dismissed = true; render(); focusDone(); }));
  }
  const keepDone = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('done');
  page.replaceChildren(top(), main, foot);
  if (keepDone) focusDone(); // the "Get the app" card arriving redraws the page: keep focus where it was
}
function focusDone() { const d = page.querySelector('.done'); if (d) { try { d.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }

function load() {
  const r = decodePlan(location.hash);
  if (!r.ok) { plan = null; broken(); return; }
  plan = r.plan;
  render();
}

window.addEventListener('hashchange', () => { state = { step: 'view', showApp: false }; load(); });
load();

// Save this page's files on the phone so it opens with no signal next time.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
