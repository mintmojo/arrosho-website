// Orbit demo: John Smith's profile, Settings (with the hidden menu), and the paid tiers screen.
import { MY_GROUPS, CATEGORIES, CATEGORY_COLORS, COLOR_CHOICES, nameOf } from '../../shared/cast.js';
import { avatar, trackOverlay } from '../../shared/dom.js';
import { store } from './store.js';
import { h, icon, toast, bar, go, replace, notInDemo, toggleRow, openSheet } from './ui.js';
import { friendKeys, freeNow, allPlans } from './data.js';
import { linkFor } from './planpage.js';
import { VERSION } from './version.js';
import { groupLookSheet, groupChip, groupLabel, membersOf } from './looks.js';

const HOBBIES = ['cooking', 'hiking', 'board games', 'trying new places'];

export function meScreen() {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Profile', h('button', { class: 'iconbtn', 'aria-label': 'Settings', onclick: () => go('/settings') }, icon('gear'))), body);
  function draw() {
    const s = store.s, N = s.names, fk = friendKeys(s);
    const row = (ic, label, sub, fn) => h('button', { class: 'li', onclick: fn }, h('span', { class: 'rowic' }, icon(ic, 22)), h('span', { class: 'grow' }, h('span', null, label), sub ? h('small', null, sub) : null), h('span', { class: 'chev' }, icon('chev')));
    body.replaceChildren(
      h('div', { class: 'phead' },
        avatar('john', 76, N),
        h('h1', { class: 'h1', style: 'font-size:40px' }, 'John Smith'),
        h('div', { class: 'muted', style: 'font-size:14px' }, '@johnsmith · ' + s.city)),
      h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Hobbies'),
        h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:10px' }, 'Hobbies are who you are, and they stay quiet on your profile. A Pull is what you’re feeling right now.'),
        h('div', { class: 'chips' }, HOBBIES.map(x => h('span', { class: 'chipx' }, x)), h('button', { class: 'chipx', style: 'background:transparent;color:var(--mut)', onclick: notInDemo }, '+ Add'))),
      h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Friend groups'),
        h('p', { class: 'muted', style: 'font-size:13px;margin-bottom:4px' }, 'Tap one to change its shape and color.'),
        h('div', { class: 'list' }, ['close'].concat(MY_GROUPS).map(g => {
          const members = membersOf(s, g);
          return h('button', { class: 'li', onclick: () => groupLookSheet(g) },
            h('span', { class: 'chipcell' }, groupChip(g, 34)),
            h('span', { class: 'grow' }, h('span', null, groupLabel(g)), h('small', null, members.map(k => nameOf(k, N)).join(', ') || 'Nobody yet')),
            h('span', { class: 'chev' }, icon('chev')));
        }), h('button', { class: 'li', onclick: () => toast('New groups don’t work in the beta yet.') },
          h('span', { class: 'chipcell' }, h('span', { class: 'pluschip' }, icon('plus', 18))),
          h('span', { class: 'grow' }, h('span', null, 'New group'))))),
      h('div', { class: 'sec list' },
        row('calendar', 'Availability', freeNow(s) ? 'Free right now' : 'Your week and who can see it', () => go('/availability')),
        row('addperson', 'Add friends', 'QR code, contacts, search, link', () => go('/add')),
        row('memories', 'Past plans', 'Who came, and photos', () => go('/past')),
        row('gear', 'Settings', null, () => go('/settings'))));
  }
  draw();
  const unsub = store.subscribe(draw);
  return { el, destroy: unsub };
}

// ---------- Settings ----------
export function settingsScreen() {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Settings'), body);
  let latest = null; // version on the network
  // Built once, so a redraw in the middle of the 2-second hold doesn't drop it.
  const verNote = h('small', null, 'Checking for updates…');
  const ver = h('button', { class: 'verline', 'aria-label': 'Orbit demo version ' + VERSION }, 'Orbit demo v' + VERSION.replace(/\.0$/, ''), verNote);
  holdToOpen(ver, hiddenMenu);

  function section(title, ...kids) { return h('div', { class: 'sec' }, h('span', { class: 'cap' }, title), h('div', { class: 'list' }, kids)); }
  function navRow(label, value, fn) {
    return h('button', { class: 'li', onclick: fn }, h('span', { class: 'grow' }, h('span', null, label)), value ? h('span', { class: 'muted', style: 'font-size:14px' }, value) : null, h('span', { class: 'chev' }, icon('chev')));
  }
  function draw() {
    const s = store.s, N = s.names;
    const blocked = s.blocked.concat(s.muted.filter(m => s.blocked.indexOf(m) < 0));
    const linkLabel = { pulls: 'Pulls only', none: 'Nothing until we’re friends', full: 'Same as friends' }[s.privacy.linkJoiners];
    body.replaceChildren(
      section('Demo',
        h('button', { class: 'li', onclick: restartSheet }, h('span', { class: 'grow' }, h('span', null, 'Restart the demo'), h('small', null, 'Clears everything and plays the tutorial again')), h('span', { class: 'chev' }, icon('chev')))),
      section('Notifications',
        toggleRow('Invites', 'A friend invites you to a plan', () => s.notif.invites, v => store.update(x => { x.notif.invites = v; })),
        toggleRow('Nearby Pull matches', 'A plan nearby matches your Pulls', () => s.notif.nearby, v => store.update(x => { x.notif.nearby = v; })),
        toggleRow('RSVPs on your plans', null, () => s.notif.rsvps, v => store.update(x => { x.notif.rsvps = v; })),
        toggleRow('Ending soon', 'Only when you host: “still going?”', () => s.notif.ending, v => store.update(x => { x.notif.ending = v; })),
        toggleRow('Friend requests', null, () => s.notif.requests, v => store.update(x => { x.notif.requests = v; }))),
      section('Privacy',
        toggleRow('Show my Pulls', 'Pulls are visible to everyone by default', () => s.privacy.pulls, v => store.update(x => { x.privacy.pulls = v; })),
        navRow('What link-joiners see', linkLabel, linkSheet),
        toggleRow('Share my current city', 'Used for open plans near you. Never live location.', () => s.privacy.city, v => store.update(x => { x.privacy.city = v; })),
        navRow('Current city', s.city, citySheet),
        navRow('Availability', s.who === 'all' ? 'All friends' : s.who === 'close' ? 'Close friends' : 'People I pick', () => go('/availability'))),
      section('Pull colors',
        ...Object.keys(CATEGORIES).map(c => {
          const color = s.colors[c] || CATEGORY_COLORS[c];
          return h('button', { class: 'li', onclick: () => colorSheet(c) },
            h('span', { style: { width: '22px', height: '22px', borderRadius: '50%', background: color, flex: 'none' } }),
            h('span', { class: 'grow' }, CATEGORIES[c]), h('span', { class: 'chev' }, icon('chev')));
        })),
      section('Blocked and muted',
        ...(blocked.length ? blocked.map(k => h('button', { class: 'li', onclick: () => go('/p/' + k) }, avatar(k, 34, N),
          h('span', { class: 'grow' }, h('span', null, nameOf(k, N)), h('small', null, s.blocked.indexOf(k) >= 0 ? 'Blocked' : 'Muted')), h('span', { class: 'chev' }, icon('chev'))))
          : [h('div', { class: 'li muted', style: 'font-size:14px' }, 'Nobody blocked or muted.')])),
      section('Account',
        h('div', { class: 'li' }, h('span', { class: 'grow' }, h('span', null, 'John Smith'), h('small', null, 'Signed in with Apple'))),
        h('div', { class: 'li' }, h('span', { class: 'grow' }, h('span', null, 'Your plan')), h('span', { class: 'muted', style: 'font-size:14px' }, 'Spark')),
        navRow('Download my data', null, notInDemo),
        navRow('Sign out', null, notInDemo),
        h('button', { class: 'li', onclick: notInDemo }, h('span', { class: 'grow', style: 'color:var(--warn)' }, 'Delete account'))),
      section('About',
        navRow('Privacy policy', null, notInDemo),
        navRow('Terms of use', null, notInDemo),
        navRow('Help and support', null, notInDemo)),
      ver);
  }

  function linkSheet() {
    const opts = [['pulls', 'Pulls only', 'People who joined from an open plan see your Pulls, not when you’re free.'], ['none', 'Nothing until we’re friends', 'They see your name only.'], ['full', 'Same as friends', 'Pulls and free or busy.']];
    openSheet(close => [h('h2', null, 'What link-joiners see'),
      h('p', null, 'Someone who RSVPs through one of your open plan links, before you’re friends.'),
      h('div', { class: 'list' }, opts.map(([k, l, sub]) => h('button', { class: 'li', onclick: () => { store.update(x => { x.privacy.linkJoiners = k; }); close(); } },
        h('span', { class: 'grow' }, h('span', null, l), h('small', null, sub)), h('span', { class: 'check' + (store.s.privacy.linkJoiners === k ? ' on' : '') }, store.s.privacy.linkJoiners === k ? icon('check', 14) : null))))]);
  }
  function citySheet() {
    const input = h('input', { id: 'city', class: 'inp', value: store.s.city, maxlength: '40', autocomplete: 'off' });
    openSheet(close => [h('h2', null, 'Current city'), h('p', null, 'Open plans show by your current city, not live GPS.'), h('label', { class: 'sr', for: 'city' }, 'Current city'), input,
      h('button', { class: 'btn block', onclick: () => { const v = input.value.trim(); if (v) store.update(x => { x.city = v; }); close(); } }, 'Save')]);
  }
  function colorSheet(c) {
    openSheet(close => [h('h2', null, CATEGORIES[c]), h('p', null, 'The color for Pulls like these. Stored on your phone.'),
      h('div', { style: 'display:flex;flex-wrap:wrap;gap:12px' }, COLOR_CHOICES.map(col => h('button', { 'aria-label': 'Color ' + col, style: { width: '48px', height: '48px', borderRadius: '50%', border: (store.s.colors[c] || CATEGORY_COLORS[c]) === col ? '3px solid var(--fg)' : '0', background: col }, onclick: () => { store.update(x => { x.colors[c] = col; }); close(); } }))),
      h('button', { class: 'btn ghost soft block', onclick: () => { store.update(x => { delete x.colors[c]; }); close(); } }, 'Use the default')]);
  }

  async function checkVersion() {
    try {
      const r = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' });
      const t = await r.text();
      const m = /VERSION = '([^']+)'/.exec(t);
      latest = m ? m[1] : 'offline';
    } catch (e) { latest = 'offline'; }
    verNote.textContent = latest === 'offline' ? 'Offline. Can’t check for updates.' : latest === VERSION ? 'Up to date' : 'Update ready (v' + latest + '). Close the app fully and open it again.';
  }

  draw();
  checkVersion();
  const unsub = store.subscribe(draw);
  return { el, destroy: unsub };
}

// Hold an element for 2 seconds to run fn. Short taps do nothing.
function holdToOpen(el, fn) {
  let t = 0, fired = false;
  const start = e => { if (e.button > 0) return; clearTimeout(t); fired = false; t = setTimeout(() => { t = 0; if (!el.isConnected) return; fired = true; if (navigator.vibrate) { try { navigator.vibrate(20); } catch (x) { /* ignore */ } } fn(); }, 2000); };
  const stop = () => { clearTimeout(t); t = 0; };
  el.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, stop));
  el.addEventListener('contextmenu', e => e.preventDefault());
  // The menu opens under the finger: don't let the finger lifting count as a tap on it.
  el.addEventListener('touchend', e => { if (fired && e.cancelable) e.preventDefault(); fired = false; }, { passive: false });
  el.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } });
  el.style.webkitTouchCallout = 'none';
}

// Settings → Restart the demo: same as the hidden menu's reset, behind a confirm so a stray tap can't wipe a run.
function restartSheet() {
  openSheet(close => [
    h('h2', null, 'Restart the demo?'),
    h('p', { class: 'muted', style: 'font-size:15px' }, 'This clears everything from this run, then plays the tutorial again.'),
    h('button', { class: 'btn block', onclick: () => { close(); store.reset(); replace('/'); toast('Demo restarted.'); } }, 'Restart'),
    h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Cancel')
  ]);
}

// ---------- hidden menu (interviewer only) ----------
function hiddenMenu() {
  openSheet((close, sheet) => {
    function draw() {
      const s = store.s;
      sheet.replaceChildren(
        h('div', { class: 'cap' }, 'Hidden menu'),
        h('h2', null, 'Demo controls'),
        h('div', { class: 'list', style: 'margin-top:8px' },
          h('button', { class: 'li', onclick: () => { close(); go('/tiers'); } }, h('span', { class: 'grow' }, h('span', null, 'Open paid tiers'), h('small', null, 'For Q10, after step 4'))),
          h('button', { class: 'li', onclick: () => { close(); openLinkPage(); } }, h('span', { class: 'grow' }, h('span', null, 'Open the plan link page here'), h('small', null, 'Fallback when there’s no signal at the share step'))),
          h('button', { class: 'li', onclick: () => { close(); store.reset(); replace('/'); toast('Demo reset.'); } }, h('span', { class: 'grow' }, h('span', { style: 'color:var(--warn)' }, 'Reset demo'), h('small', null, 'Back to the start. Keeps the name set.')))),
        h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Close'));
    }
    draw();
    return [];
  });
}

// Show the plan link page for the newest plan inside the app (works offline once saved).
export function openLinkPage() {
  const s = store.s;
  const plans = allPlans(s).filter(p => p.mine).sort((a, b) => (b.sample ? 0 : 1) - (a.sample ? 0 : 1) || b.start - a.start);
  const mine = s.plans.length ? allPlans(s).find(p => p.id === s.plans[s.plans.length - 1].id) : plans[0];
  const url = linkFor(mine || plans[0]);
  let untrack = null, stepping = false;
  const iframe = h('iframe', { src: url, title: 'Plan link page' });
  const close = why => {
    if (!frame.isConnected || stepping) return;
    // The link page inside may have a sheet open, with its own history entry: step off that one first,
    // or it's left behind as a Back press that does nothing.
    try {
      const w = iframe.contentWindow;
      if (!why && w && w.history.state && w.history.state.orbitSheet) {
        stepping = true;
        const done = () => { clearTimeout(t); w.removeEventListener('popstate', done); stepping = false; close(); };
        const t = setTimeout(() => { w.removeEventListener('popstate', done); stepping = false; close('stuck'); }, 800);
        w.addEventListener('popstate', done);
        w.history.back();
        return;
      }
    } catch (e) { /* ignore */ }
    frame.remove();
    if (untrack) untrack(why === 'back' || why === 'route');
  };
  const frame = h('div', { class: 'frame' },
    h('div', { class: 'bar' }, h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => close() }, icon('close')), h('div', { class: 'ttl' }, 'Plan link page'), h('span', { class: 'sp' })),
    iframe);
  document.body.appendChild(frame);
  untrack = trackOverlay(close);
}

// ---------- Paid tiers (only from the hidden menu) ----------
const TIERS = [
  { key: 'spark', name: 'Spark', mark: 'Free', current: true, blurb: 'Everything you need to get plans going.',
    items: ['Pulls and matching', 'Availability: the Free toggle and a weekly schedule entered by hand', 'Plans, RSVPs, and a group chat for each plan', 'Plan history (title, date, who came), and seeing photos others add', 'Safety tools: block, report, hide from people', 'Up to 3 active Pulls', 'Up to 3 friend groups', 'No ads'] },
  { key: 'nova', name: 'Nova', mark: '$', note: 'one-time', blurb: 'For people who make plans often. Less typing, more remembering.',
    items: ['Calendar sync', 'Photo albums: add photos to your plans (the host’s tier unlocks uploads for the whole plan)', 'Unlimited active Pulls', 'More friend groups', 'Home Screen widget: who’s free now', 'One-tap add a plan to your calendar', 'Recurring plan templates (“climbing every Thursday”)', 'Read receipts on invites (you see who viewed yours only if you share yours)', 'Priority placement for your plans (open plans only, never friend-only plans)', 'Custom Pull icons', 'Custom themes: dotted or solid rings, the accent color, the background grid', 'Priority support'] },
  { key: 'supernova', name: 'Supernova', mark: '$$', note: 'monthly', blurb: 'For people who host a lot: clubs, teams, big groups. Everything in $, plus:',
    items: ['Full-size photos and short videos', 'Longer storage', 'Host tools: recurring public events, waitlists, attendance stats', 'Group analytics', 'Multi-plan scheduling', 'Time-vote polls', 'Vanity invite links', 'Chat extras: photos and video in chat, pinned messages, chat that stays after the plan ends', 'A community space for the whole friend group', 'Year-in-review recap', 'Early access to new features'] }
];
export function tiersScreen() {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Upgrade'), body);
  body.append(
    h('div', { style: 'display:flex;flex-direction:column;gap:6px;padding:4px 0 18px' },
      h('h1', { class: 'h1' }, 'Upgrade Orbit'),
      h('p', { class: 'lead' }, 'Everything you tried today is Spark, the free plan.')),
    h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, TIERS.map(t => {
      const card = h('button', { class: 'tier' + (t.current ? ' cur' : ''), onclick: () => toast('Demo: nothing is purchased.') },
        h('div', { class: 'th' },
          h('span', { class: 'nm' }, t.name),
          t.current ? h('span', { class: 'badge' }, 'Current plan') : h('span', { class: 'price' }, t.mark + (t.note ? ' · ' + t.note : ''))),
        h('div', { style: 'font-size:15px;line-height:1.4' }, t.blurb),
        h('ul', null, t.items.map(i => h('li', null, i))));
      return card;
    })),
    h('p', { class: 'muted', style: 'font-size:13px;text-align:center;margin-top:18px' }, 'Demo: no prices, and nothing unlocks.'));
  return { el };
}
