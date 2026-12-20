// Orbit demo: past plans and photos (first thing to cut if time runs short).
// Free users see photos; adding photos is paid, so "Add photo" says "Not in the demo."
import { PEOPLE, nameOf } from '../../shared/cast.js';
import { avatar } from '../../shared/dom.js';
import { fmtDate } from '../../shared/link.js';
import { store } from './store.js';
import { h, icon, toast, bar, go, notInDemo } from './ui.js';
import { PAST_PLANS, relation, pullColor, fill } from './data.js';

function dateOf(p) { const d = new Date(); d.setDate(d.getDate() - p.daysAgo); d.setHours(p.hour, 0, 0, 0); return d; }

// Cartoon placeholder photos. Fixed drawings (no user text), original shapes only.
const ART = {
  tacos: '<rect width="160" height="120" fill="#3a2a22"/><rect y="78" width="160" height="42" fill="#5a3d2c"/><path d="M30 86 a26 20 0 0 1 52 0z" fill="#F2B38A"/><path d="M36 84 q10-12 20-2 q10-10 20 2" stroke="#9FD3C0" stroke-width="5" fill="none"/><path d="M84 92 a26 20 0 0 1 52 0z" fill="#F2B38A"/><path d="M90 90 q10-12 20-2 q10-10 20 2" stroke="#E9A3B8" stroke-width="5" fill="none"/><circle cx="130" cy="30" r="10" fill="#D7D27E" opacity=".8"/>',
  lights: '<rect width="160" height="120" fill="#141428"/><path d="M0 22 Q40 44 80 24 T160 26" stroke="#555" fill="none"/><g fill="#D7D27E"><circle cx="16" cy="29" r="3"/><circle cx="40" cy="36" r="3"/><circle cx="64" cy="30" r="3"/><circle cx="96" cy="25" r="3"/><circle cx="124" cy="29" r="3"/><circle cx="148" cy="27" r="3"/></g><g fill="#AEB8F0"><circle cx="40" cy="84" r="12"/><rect x="28" y="94" width="24" height="26" rx="10"/></g><g fill="#F2B38A"><circle cx="80" cy="80" r="12"/><rect x="68" y="90" width="24" height="30" rx="10"/></g><g fill="#9FD3C0"><circle cx="120" cy="86" r="12"/><rect x="108" y="96" width="24" height="24" rx="10"/></g>',
  court: '<rect width="160" height="120" fill="#2b4a3f"/><rect x="18" y="16" width="124" height="88" fill="none" stroke="#F2F0EB" stroke-width="2" opacity=".7"/><path d="M80 16v88M18 60h124" stroke="#F2F0EB" stroke-width="2" opacity=".7"/><circle cx="104" cy="44" r="7" fill="#D7D27E"/><circle cx="101" cy="42" r="1.4" fill="#2b4a3f"/><circle cx="107" cy="46" r="1.4" fill="#2b4a3f"/>',
  sunset: '<rect width="160" height="120" fill="#3b2140"/><rect width="160" height="60" fill="#6b3050"/><circle cx="80" cy="70" r="26" fill="#F2B38A"/><path d="M0 82 Q40 66 80 84 T160 78 V120 H0z" fill="#1d1a2a"/><g fill="#0B0B0C"><circle cx="50" cy="86" r="6"/><rect x="45" y="91" width="10" height="16" rx="4"/><circle cx="66" cy="88" r="6"/><rect x="61" y="93" width="10" height="16" rx="4"/></g>',
  fire: '<rect width="160" height="120" fill="#0f1426"/><g fill="#F2F0EB" opacity=".7"><circle cx="20" cy="18" r="1"/><circle cx="52" cy="10" r="1.2"/><circle cx="120" cy="16" r="1"/><circle cx="142" cy="34" r="1.3"/><circle cx="90" cy="26" r="1"/></g><rect y="96" width="160" height="24" fill="#1c2030"/><path d="M62 100 L98 92 M62 92 L98 100" stroke="#5a3d2c" stroke-width="6" stroke-linecap="round"/><path d="M80 94 C64 80 74 66 80 52 C84 64 96 70 80 94z" fill="#FF9C6B"/><path d="M80 94 C72 84 78 76 80 68 C83 76 88 82 80 94z" fill="#D7D27E"/>'
};
function photo(kind, label) {
  const d = h('div', { class: 'photo', role: 'img', 'aria-label': label });
  d.innerHTML = '<svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">' + (ART[kind] || ART.sunset) + '</svg>';
  return d;
}

export function pastListScreen() {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Past plans'), body);
  const N = store.s.names;
  body.append(
    h('h1', { class: 'h1', style: 'padding:4px 0 14px' }, 'Past plans'),
    h('div', { class: 'list' }, PAST_PLANS.map(p => {
      const came = p.came.filter(k => store.s.blocked.indexOf(k) < 0);
      return h('button', { class: 'li', style: 'align-items:flex-start;padding:14px 0', onclick: () => go('/past/' + p.id) },
        h('div', { style: 'width:72px;flex:none' }, photo(p.photos[0], fill(p.title, N))),
        h('span', { class: 'grow' },
          h('span', { style: 'font-size:17px' }, fill(p.title, N)),
          h('small', null, fmtDate(dateOf(p))),
          h('div', { class: 'avs', style: 'margin-top:6px' }, came.map(k => avatar(k, 24, N))),
          h('small', null, came.length + ' came')),
        h('span', { class: 'chev', style: 'align-self:center' }, icon('chev')));
    })));
  return { el };
}

export function pastScreen(ctx, id) {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Past plan'), body);
  function draw() {
    const s = store.s, N = s.names;
    const p = PAST_PLANS.find(x => x.id === id);
    if (!p) { body.replaceChildren(h('p', { class: 'lead', style: 'padding-top:30px' }, 'This plan is gone.')); return; }
    const came = p.came.filter(k => s.blocked.indexOf(k) < 0);
    const notFriends = came.filter(k => ['stranger', 'suggested'].indexOf(relation(s, k)) >= 0);
    const requested = came.filter(k => relation(s, k) === 'requested');
    const addCard = (notFriends.length || requested.length) ? h('div', { class: 'addthem sec' },
      h('div', { style: 'font-size:16px;line-height:1.4' }, 'These people came and you aren’t friends yet. Add them?'),
      h('div', { class: 'list' }, notFriends.concat(requested).map(k => h('button', { class: 'li', onclick: () => go('/p/' + k) }, avatar(k, 34, N), h('span', { class: 'grow' }, nameOf(k, N)),
        relation(s, k) === 'requested' ? h('span', { class: 'muted', style: 'font-size:13px' }, 'Requested') : null))),
      notFriends.length ? h('button', { class: 'btn soft block', onclick: () => {
        store.update(x => { notFriends.forEach(k => { if (x.requests.indexOf(k) < 0) x.requests.push(k); }); x.pastAdded[id] = true; });
        toast(notFriends.length === 1 ? 'Friend request sent.' : 'Friend requests sent.');
      } }, notFriends.length === 1 ? 'Add ' + nameOf(notFriends[0], N) : 'Add them') : h('div', { class: 'muted', style: 'font-size:14px' }, 'Requests sent. They’ll show up once they accept.')) : null;
    body.replaceChildren(
      h('div', { style: 'display:flex;flex-direction:column;gap:12px;padding-top:4px' },
        h('div', { class: 'stline' }, h('span', { class: 'st st-over' }, h('span', { class: 'dot' }), 'Over'), h('span', { class: 'muted' }, '·'), h('span', { class: 'pullname', style: { color: pullColor(s, p.pull) } }, p.pull)),
        h('h1', { class: 'h1' }, fill(p.title, N)),
        h('div', null,
          h('div', { class: 'kv' }, h('span', null, 'When'), h('span', null, fmtDate(dateOf(p)))),
          h('div', { class: 'kv' }, h('span', null, 'Where'), h('span', null, fill(p.where, N))),
          h('div', { class: 'kv' }, h('span', null, 'Host'), h('span', null, p.host === 'john' ? 'You' : nameOf(p.host, N))))),
      h('div', { class: 'sec' }, h('span', { class: 'cap' }, 'Who came'),
        h('div', { class: 'list' }, came.map(k => h('button', { class: 'li', onclick: () => go('/p/' + k) }, avatar(k, 34, N), h('span', { class: 'grow' }, nameOf(k, N)), h('span', { class: 'chev' }, icon('chev')))))),
      addCard,
      h('div', { class: 'sec' }, h('span', { class: 'cap' }, 'Photos'),
        h('div', { class: 'photos' }, p.photos.map((k, i) => photo(k, 'Photo ' + (i + 1) + ' from ' + fill(p.title, N))),
          h('button', { class: 'photo add', onclick: notInDemo }, icon('photo', 22), 'Add photo'))));
  }
  draw();
  const unsub = store.subscribe(draw);
  return { el, destroy: unsub };
}
