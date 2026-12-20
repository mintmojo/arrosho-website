// Orbit demo: Add friends (QR, contacts, search, share my link) and profiles (block, report, mute).
import { PEOPLE, GROUPS, nameOf, closeness } from '../../shared/cast.js';
import { avatar, shareLink } from '../../shared/dom.js';
import { store } from './store.js';
import { h, icon, toast, bar, go, back, replace, openSheet } from './ui.js';
import { relation, friendKeys, isFriend } from './data.js';

const QR_FRIEND = 'chris';
const NOT_ON_ORBIT = ['Casey', 'Morgan'];

function demoPageUrl() { return new URL('../', location.href).href.split('#')[0]; }

function request(k) {
  store.update(s => { if (s.requests.indexOf(k) < 0) s.requests.push(k); });
  toast('Friend request sent to ' + nameOf(k, store.s.names) + '.');
}
function requestBtn(k) {
  const rel = relation(store.s, k);
  if (rel === 'friend') return h('button', { class: 'pill done', disabled: true }, 'Friends');
  if (rel === 'requested') return h('button', { class: 'pill done', disabled: true }, 'Requested');
  if (rel === 'blocked') return h('button', { class: 'pill done', disabled: true }, 'Blocked');
  const b = h('button', { class: 'pill on' }, 'Add');
  b.addEventListener('click', e => { e.stopPropagation(); request(k); b.className = 'pill done'; b.textContent = 'Requested'; b.disabled = true; });
  return b;
}

export function addFriendsScreen(ctx) {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  let tab = ctx.query.get('tab') || 'qr';
  let contactsOk = false;
  const tabs = h('div', { class: 'seg', style: 'margin:0 22px 14px' });
  el.append(bar('Add friends'), tabs, body);

  function drawTabs() {
    tabs.replaceChildren(...[['qr', 'My QR'], ['contacts', 'Contacts'], ['search', 'Search'], ['link', 'Link']].map(([k, l]) =>
      h('button', { class: tab === k ? 'on' : '', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, l)));
  }

  function personRow(k) {
    const N = store.s.names;
    return h('div', { class: 'li', onclick: () => go('/p/' + k), style: 'cursor:pointer' },
      avatar(k, 40, N), h('span', { class: 'grow' }, h('span', null, nameOf(k, N)), h('small', null, 'On Orbit')), requestBtn(k));
  }
  function candidates() {
    const s = store.s;
    return Object.keys(PEOPLE).filter(k => (PEOPLE[k].kind === 'suggested' || PEOPLE[k].kind === 'guest') && s.blocked.indexOf(k) < 0);
  }

  function draw() {
    drawTabs();
    const s = store.s, N = s.names;
    if (tab === 'qr') {
      const added = isFriend(s, QR_FRIEND);
      const img = h('img', { src: 'qr.svg', alt: 'Your Orbit QR code', width: '240', height: '240' });
      const qr = h('button', { class: 'qrbox', 'aria-label': 'Your QR code. Tap to act as if someone scanned it.' }, img);
      qr.addEventListener('click', () => {
        if (store.s.blocked.indexOf(QR_FRIEND) >= 0) { toast('You blocked ' + nameOf(QR_FRIEND, store.s.names) + '.'); return; }
        if (isFriend(store.s, QR_FRIEND)) { toast(nameOf(QR_FRIEND, store.s.names) + ' is already your friend.'); return; }
        // QR = instant mutual friendship.
        store.update(x => { if (x.added.indexOf(QR_FRIEND) < 0) x.added.push(QR_FRIEND); x.exFriends = (x.exFriends || []).filter(r => r !== QR_FRIEND); x.requests = x.requests.filter(r => r !== QR_FRIEND); });
        toast(nameOf(QR_FRIEND, store.s.names) + ' scanned your code. You\'re friends now.', 2600);
      });
      body.replaceChildren(h('div', { style: 'display:flex;flex-direction:column;gap:14px;align-items:stretch;text-align:center;padding-top:6px' },
        qr,
        h('p', { class: 'lead' }, 'Tap the code to act as if someone scanned it.'),
        h('p', { class: 'muted', style: 'font-size:13px' }, 'In person, a QR scan makes you friends right away. People scan it with their normal camera.'),
        added ? h('button', { class: 'li', style: 'text-align:left', onclick: () => { store.update(x => { x.view = 'friends'; x.sortF = 0; }); replace('/?new=' + QR_FRIEND); } },
          avatar(QR_FRIEND, 40, N), h('span', { class: 'grow' }, h('span', null, nameOf(QR_FRIEND, N)), h('small', null, 'New friend · see them on your home screen')), icon('chev')) : null));
    } else if (tab === 'contacts') {
      if (!contactsOk) {
        body.replaceChildren(h('div', { style: 'display:flex;flex-direction:column;gap:14px;padding-top:6px' },
          h('div', { class: 'h2' }, 'Find friends from your contacts'),
          h('p', { class: 'lead' }, 'Orbit checks your contacts for people already on Orbit. Numbers are scrambled before they leave your phone, and you can turn this off anytime.'),
          h('p', { class: 'muted', style: 'font-size:13px' }, 'Demo: these are fake contacts. Nothing on this phone is read.'),
          h('button', { class: 'btn block', onclick: () => { contactsOk = true; draw(); } }, 'Continue')));
        return;
      }
      body.replaceChildren(
        h('span', { class: 'cap' }, 'On Orbit'),
        h('div', { class: 'list' }, candidates().map(personRow)),
        h('div', { class: 'sec' }, h('span', { class: 'cap' }, 'Not on Orbit yet'),
          h('div', { class: 'list' }, NOT_ON_ORBIT.map(n => h('div', { class: 'li' },
            h('span', { class: 'av', style: 'width:40px;height:40px;border-radius:50%;border:1px solid var(--line);font-size:13px' }, n[0]),
            h('span', { class: 'grow' }, h('span', null, n), h('small', null, 'Not on Orbit')),
            h('button', { class: 'pill', onclick: () => shareLink(demoPageUrl(), 'Orbit', 'Link copied.') }, 'Invite'))))));
    } else if (tab === 'search') {
      const input = h('input', { id: 'q', class: 'inp', placeholder: 'Username or phone number', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', inputmode: 'search', enterkeyhint: 'search' });
      const results = h('div', { class: 'list' });
      const run = () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { results.replaceChildren(h('p', { class: 'muted', style: 'font-size:14px;padding:12px 0' }, 'Try a name, like ' + nameOf('jordan', store.s.names) + '.')); return; }
        const digits = q.replace(/[^0-9]/g, '');
        // Everyone not blocked: friends show up marked Friends, ex-friends and the QR friend with Add.
        const pool = candidates().concat(Object.keys(PEOPLE).filter(k => store.s.blocked.indexOf(k) < 0 && candidates().indexOf(k) < 0));
        let hits = pool.filter(k => nameOf(k, store.s.names).toLowerCase().includes(q) || ('@' + k).includes(q.replace(/^@/, '@')));
        if (!hits.length && digits.length >= 3 && candidates().indexOf('riley') >= 0) hits = ['riley'];
        results.replaceChildren(...(hits.length ? hits.map(personRow) : [h('p', { class: 'muted', style: 'font-size:14px;padding:12px 0' }, 'No one found. Try another name.')]));
      };
      input.addEventListener('input', run);
      body.replaceChildren(h('label', { class: 'sr', for: 'q' }, 'Search by username or phone number'), input, results);
      run();
    } else {
      body.replaceChildren(h('div', { style: 'display:flex;flex-direction:column;gap:14px;padding-top:6px' },
        h('div', { class: 'h2' }, 'Share my link'),
        h('p', { class: 'lead' }, 'Send your link in a text or group chat. Anyone who taps it can add you.'),
        h('button', { class: 'btn block', onclick: () => shareLink(demoPageUrl(), 'Add me on Orbit', 'Link copied.') }, icon('share', 16), 'Share my link')));
    }
  }
  draw();
  const unsub = store.subscribe(() => { if (tab !== 'search') draw(); });
  return { el, destroy: unsub };
}

export function personScreen(ctx, key) {
  if (key === 'john') { replace('/me'); return { el: h('div') }; }
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Profile'), body);
  function draw() {
    const s = store.s, N = s.names, p = Object.prototype.hasOwnProperty.call(PEOPLE, key) ? PEOPLE[key] : null;
    if (!p) { body.replaceChildren(h('p', { class: 'lead', style: 'padding-top:30px' }, 'Nobody here.')); return; }
    const rel = relation(s, key);
    const g = GROUPS[p.group];
    const shared = p.pulls.filter(w => s.pulls.some(m => { const c = closeness(m, w); return c === 1 || c === 2; }));
    const others = p.pulls.filter(w => shared.indexOf(w) < 0);
    const relText = { friend: p.close ? 'Close friend' : 'Friend', requested: 'Friend request sent', suggested: 'Suggested friend', stranger: 'Not friends yet', blocked: 'Blocked' }[rel];
    const availText = { now: 'Free now', soon: 'Free soon', busy: 'Busy' }[p.avail];
    const muted = s.muted.indexOf(key) >= 0;
    const actions = [];
    if (rel === 'friend') actions.push(h('button', { class: 'btn soft block', onclick: () => go('/new?with=' + key) }, 'Invite to a plan'));
    else if (rel === 'suggested' || rel === 'stranger') actions.push(h('button', { class: 'btn soft block', onclick: () => request(key) }, 'Add friend'));
    else if (rel === 'blocked') actions.push(h('button', { class: 'btn ghost soft block', onclick: () => { store.update(x => { x.blocked = x.blocked.filter(b => b !== key); }); toast('Unblocked.'); } }, 'Unblock'));
    body.replaceChildren(
      h('div', { class: 'phead' },
        avatar(key, 76, N, { glow: true }),
        h('h1', { class: 'h1 wrap', style: 'font-size:40px' }, nameOf(key, N)),
        h('div', { class: 'muted', style: 'font-size:14px' }, relText, ' · ', g.label),
        rel === 'friend' ? h('div', { style: 'display:flex;align-items:center;gap:6px;font-size:14px' }, h('span', { class: 'dot', style: 'background:' + (p.avail === 'busy' ? 'var(--mut)' : 'var(--free)') }), availText) : null),
      rel === 'blocked' ? null : h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Shared Pulls'),
        shared.length ? h('div', { class: 'chips' }, shared.map(w => h('span', { class: 'chipx pull', style: 'border-color:var(--accentText)' }, w))) : h('p', { class: 'muted', style: 'font-size:14px' }, 'None of your Pulls match yet.'),
        others.length ? h('div', { style: 'margin-top:14px' }, h('span', { class: 'cap', style: 'display:block;margin-bottom:8px' }, 'Their other Pulls'), h('div', { class: 'chips' }, others.map(w => h('span', { class: 'chipx pull' }, w)))) : null),
      h('div', { class: 'sec', style: 'display:flex;flex-direction:column;gap:10px' }, actions),
      rel === 'blocked' ? null : h('div', { class: 'sec list' },
        h('button', { class: 'li', onclick: () => { store.update(x => { if (muted) x.muted = x.muted.filter(m => m !== key); else x.muted.push(key); }); toast(muted ? 'Unmuted.' : 'Muted. You won’t see their chat messages.'); } },
          h('span', { class: 'grow' }, h('span', null, muted ? 'Unmute' : 'Mute'), h('small', null, 'Hide their messages in plan chats'))),
        h('button', { class: 'li', onclick: block },
          h('span', { class: 'grow' }, h('span', { style: 'color:var(--warn)' }, 'Block'), h('small', null, 'Hides them and ends the friendship both ways'))),
        h('button', { class: 'li', onclick: report },
          h('span', { class: 'grow' }, h('span', { style: 'color:var(--warn)' }, 'Report'), h('small', null, 'Tell us what happened')))));
  }
  // One tap, no confirmation from them.
  function block() {
    store.update(x => {
      if (isFriend(x, key)) x.exFriends = (x.exFriends || []).concat([key]);
      if (x.blocked.indexOf(key) < 0) x.blocked.push(key);
      x.requests = x.requests.filter(r => r !== key);
      x.picked = x.picked.filter(r => r !== key);
    });
    toast('Blocked ' + nameOf(key, store.s.names) + '.');
    back('/');
  }
  function report() {
    const reasons = ['Harassment', 'Spam', 'Inappropriate content', 'Fake profile'];
    let pick = null;
    openSheet((close, sheet) => {
      const list = h('div', { class: 'list' });
      const text = h('textarea', { id: 'rep', class: 'inp', rows: '3', placeholder: 'Anything else? (optional)', maxlength: '500', style: 'height:auto;padding:10px 2px;font-size:16px;resize:none' });
      const sendBtn = h('button', { class: 'btn accent block', disabled: true }, 'Send report');
      const blockToo = { v: true };
      function drawList() {
        list.replaceChildren(...reasons.map(r => h('button', { class: 'li', role: 'radio', 'aria-checked': String(pick === r), onclick: () => { pick = r; drawList(); sendBtn.disabled = false; } },
          h('span', { class: 'grow' }, r), h('span', { class: 'check' + (pick === r ? ' on' : '') }, pick === r ? icon('check', 14) : null))));
      }
      drawList();
      const bt = h('button', { class: 'toggle', role: 'switch', 'aria-checked': 'true' }, h('span', { class: 't' }, 'Also block them'), h('span', { class: 'sw on' }));
      bt.addEventListener('click', () => { blockToo.v = !blockToo.v; bt.lastChild.classList.toggle('on', blockToo.v); bt.setAttribute('aria-checked', String(blockToo.v)); });
      sendBtn.addEventListener('click', () => {
        if (!pick) return;
        sheet.replaceChildren(h('h2', null, 'Thanks for telling us.'), h('p', null, 'We review every report. Demo: nothing was sent.'), h('button', { class: 'btn block', onclick: () => { close(); if (blockToo.v) block(); } }, 'Done'));
      });
      return [h('h2', null, 'Report ' + nameOf(key, store.s.names)), h('p', null, 'What’s going on?'), list, h('label', { class: 'sr', for: 'rep' }, 'Anything else'), text, bt, sendBtn,
        h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Cancel')];
    });
  }
  draw();
  const unsub = store.subscribe(draw);
  return { el, destroy: unsub };
}
