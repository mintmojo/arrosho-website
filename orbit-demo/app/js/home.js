// Orbit demo: home. Three views (Pulls / Friends / Plans), each a set of solar systems.
// Gestures (Round 2, no tap delay): tap a sun zooms to it, tap again opens details,
// long-press starts a plan, a quick second tap undoes the first and zooms out,
// pinch zooms freely, drag moves around when zoomed in.
import { PEOPLE, GROUPS, MY_GROUPS, lookOf, nameOf, matchPull, categoryOf, norm, canon } from '../../shared/cast.js';
import { avatar, reducedMotion } from '../../shared/dom.js';
import { fmtShortWhen, fmtClock, planStatus } from '../../shared/link.js';
import { store } from './store.js';
import { h, icon, toast, openSheet, go, popover, notInDemo, maybePushExplainer, everyAndOnWake } from './ui.js';
import { friendKeys, upcomingPlans, planRings, groupRings, availRings, relevanceRings, pullColor, freeNow } from './data.js';
import { sharePlan } from './planpage.js';
import { groupLookSheet } from './looks.js';

export const MAX_PULLS = 3;
const R = [70, 116, 160];
const AV = [36, 32, 28];
const SPIN = [150, 190, 240];
const PLENS = ['Relevance', 'Close friends', "Who's free"];
const FLENS = ['Groups', "Who's free", 'Relevance'];
const DOUBLE_MS = 330;
const LONG_MS = 500;
const HINTS = { pulls: "Tap a Pull to see who's gravitating.", friends: 'Tap a group to see who is in it.', plans: "Tap a plan to see who's going." };

function hash(t) { let x = 7; for (let i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) % 100003; return x; }

export function homeScreen(ctx) {
  const ui = { focus: null, peek: null, hints: { pulls: true, friends: true, plans: true }, detailClose: null, newKey: ctx.query.get('new') || null };
  let cam = { x: 0, y: 0, k: 1 }, fitCam = null, systems = [], bounds = null;
  let lastTap = { t: 0, x: 0, y: 0 };
  const el = h('div', { class: 'screen home' });

  // header
  const freeBtn = h('button', { class: 'freebtn', onclick: () => openFreeMenu(freeBtn) });
  const meBtn = h('button', { class: 'mebtn', 'aria-label': 'JS: John Smith, your profile', onclick: () => go('/me') }, 'JS');
  const logo = h('div', { class: 'logo', 'aria-label': 'Orbit' },
    h('div', { class: 'ring', 'aria-hidden': 'true' }), h('span', { class: 'word' }, 'ORBIT'), h('div', { class: 'orb', 'aria-hidden': 'true' }, h('i')));
  const hd = h('header', { class: 'hd' }, logo, h('div', { class: 'hd-r' }, freeBtn, meBtn));

  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Views' });
  const sortrow = h('div', { class: 'sortrow' });
  const world = h('div', { class: 'world' });
  const hintEl = h('div', { class: 'hint', 'aria-live': 'polite' });
  const space = h('div', { class: 'space', role: 'application', 'aria-label': 'Solar system. Tap a sun to zoom in, tap again for details, double tap to zoom out.' }, world, hintEl);
  const plusBtn = h('button', { class: 'plus', onclick: onPlus }, '+');
  const newPlanBtn = h('button', { class: 'newplan', onclick: () => go('/new') }, 'NEW PLAN');
  const bottom = h('div', { class: 'bottom' }, plusBtn, newPlanBtn);
  el.append(hd, tabs, sortrow, space, bottom);

  // ---------- systems for the current view ----------
  function names() { return store.s.names; }
  function view() { return store.s.view; }
  function isSingle() { return view() === 'friends' && FLENS[store.s.sortF] !== 'Groups'; }

  function computeSystems() {
    const s = store.s, v = s.view;
    let list = [];
    if (v === 'pulls') {
      const fk = friendKeys(s);
      list = s.pulls.map(p => ({ kind: 'pull', id: 'pull:' + p, label: p, color: pullColor(s, p), rings: matchPull(p, fk), ringNames: ['Same Pull', 'Close', 'Loose'] }));
      if (s.pulls.length < MAX_PULLS) list.push({ kind: 'slot', id: 'slot' });
    } else if (v === 'friends') {
      const lens = FLENS[s.sortF];
      if (lens === 'Groups') {
        list = MY_GROUPS.map(g => ({ kind: 'group', id: 'group:' + g, group: g, label: GROUPS[g].label, color: lookOf(g).color, rings: groupRings(s, g), ringNames: ['Close', 'Friends', 'Suggested'], sugRing: 2 }));
      } else if (lens === "Who's free") {
        list = [{ kind: 'you', id: 'you:free', label: 'you', rings: availRings(s), ringNames: ['Free now', 'Free soon', 'Busy'] }];
      } else {
        list = [{ kind: 'you', id: 'you:rel', label: 'you', rings: relevanceRings(s), ringNames: ['2+ shared Pulls', '1 shared Pull', 'No shared Pulls'] }];
      }
    } else {
      list = upcomingPlans(s).map(p => ({ kind: 'plan', id: 'plan:' + p.id, plan: p, label: p.pull, color: pullColor(s, p.pull), rings: planRings(s, p), ringNames: ['Going', 'Invited', 'Shares the Pull'] }));
    }
    list.forEach((sys, i) => { sys.x = i % 2 === 0 ? 180 : 520; sys.y = 190 + i * 245; });
    if (list.length === 1) list[0].x = 180;
    return list;
  }

  function computeBounds() {
    if (!systems.length) return { x0: 0, y0: 0, x1: 360, y1: 360 };
    const xs = systems.map(s => s.x), ys = systems.map(s => s.y);
    return { x0: Math.min(...xs) - 182, y0: Math.min(...ys) - 182, x1: Math.max(...xs) + 182, y1: Math.max(...ys) + 182 };
  }

  function vp() { return { w: space.clientWidth || 390, h: space.clientHeight || 500 }; }

  function computeFit() {
    const { w, h: hh } = vp(), b = bounds;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const k = Math.min(1.1, (w - 12) / bw, (hh - 12) / bh);
    return { k, x: (w - bw * k) / 2 - b.x0 * k, y: (hh - bh * k) / 2 - b.y0 * k };
  }
  function focusCam(i) {
    const { w, h: hh } = vp(), sys = systems[i];
    const k = Math.min(1.15, (Math.min(w, hh) - 20) / 364);
    return { k, x: w / 2 - sys.x * k, y: hh / 2 - sys.y * k };
  }
  function applyCam(animate) {
    world.classList.toggle('anim', !!animate && !reducedMotion());
    world.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.k + ')';
  }
  function zoomOut() { ui.focus = null; cam = Object.assign({}, fitCam); applyCam(true); drawLabels(); drawHint(); }
  function zoomTo(i) { ui.focus = i; cam = focusCam(i); applyCam(true); drawLabels(); drawHint(); }

  // ---------- drawing ----------
  let labelLayer = null;
  function drawWorld() {
    const s = store.s, N = names();
    systems = computeSystems();
    bounds = computeBounds();
    fitCam = computeFit();
    if (ui.focus != null && !systems[ui.focus]) ui.focus = null;
    world.replaceChildren();
    const lensP = PLENS[s.sortP];
    const nowSec = Date.now() / 1000;
    systems.forEach((sys, i) => {
      if (sys.kind === 'slot') {
        world.appendChild(h('button', { class: 'slot', 'data-slot': '1', 'aria-label': 'New Pull', style: { left: (sys.x - 60) + 'px', top: (sys.y - 60) + 'px' } }, '+ NEW PULL'));
        return;
      }
      R.forEach((r, k) => {
        world.appendChild(h('div', { class: 'ringc', 'aria-hidden': 'true', style: { left: (sys.x - r) + 'px', top: (sys.y - r) + 'px', width: 2 * r + 'px', height: 2 * r + 'px', border: '1px solid rgba(242,240,235,' + [0.16, 0.10, 0.06][k] + ')' } }));
      });
      // the sun
      let count = 0; sys.rings.forEach(rg => { count += rg.length; });
      const sun = h('button', { class: 'sun', 'data-sun': String(i), style: { left: (sys.x - 60) + 'px', top: (sys.y - 48) + 'px' } });
      if (sys.kind === 'group') {
        const g = lookOf(sys.group);
        sun.setAttribute('aria-label', sys.label + ' group, ' + count + ' people');
        sun.appendChild(h('span', { class: 'shape', style: { background: g.color + '2E', borderRadius: g.radius, clipPath: g.clip } },
          h('span', { class: 'w2', style: { color: g.color } }, sys.label), h('span', { class: 'c' }, count + ' PEOPLE')));
      } else {
        let caption = '';
        if (sys.kind === 'pull') caption = count + ' GRAVITATING';
        else if (sys.kind === 'plan') caption = fmtShortWhen(sys.plan.start);
        else if (sys.kind === 'you') caption = freeNow(s) ? 'FREE UNTIL ' + fmtClock(s.free.until) : '';
        const color = sys.kind === 'you' ? 'var(--fg)' : sys.color;
        // The visible words name the sun. A plan sun also gets its title, after the words it shows.
        if (sys.kind === 'plan') sun.setAttribute('aria-label', sys.label + ' ' + caption + ': ' + sys.plan.title);
        sun.append(h('span', { class: 'w', style: { color, fontSize: sunFont(sys.label) + 'px' } }, sys.label), caption ? h('span', { class: 'c' }, caption) : null);
      }
      world.appendChild(sun);
      // orbiting friends
      sys.rings.forEach((ring, k) => {
        if (!ring.length) return;
        const dur = SPIN[k];
        const delay = -((nowSec + hash(sys.id + k)) % dur);
        const orb = h('div', { class: 'orbit sp' + k, style: { left: sys.x + 'px', top: sys.y + 'px', animationDelay: delay + 's' } });
        const base = (hash(sys.id + ':' + k) % 360) * Math.PI / 180;
        ring.forEach(([key, word], j) => {
          const a = base + j * 2 * Math.PI / ring.length;
          const size = AV[k];
          const sug = sys.sugRing === k;
          let op = sug ? 0.45 : 1;
          if (sys.kind === 'pull' && lensP === 'Close friends') op = PEOPLE[key] && PEOPLE[key].close ? 1 : 0.22;
          if (sys.kind === 'pull' && lensP === "Who's free") op = PEOPLE[key] && PEOPLE[key].avail === 'now' ? 1 : (PEOPLE[key] && PEOPLE[key].avail === 'soon' ? 0.6 : 0.2);
          const id = i + ':' + k + ':' + key;
          const av = avatar(key, size, N, { glow: !sug });
          av.setAttribute('aria-hidden', 'true');
          av.style.opacity = op;
          const wrap = h('div', { class: 'avw us' + k + (ui.newKey === key ? ' new' : ''), 'data-av': id, 'data-key': key, role: 'button', 'aria-label': nameOf(key, N) + (word ? ', ' + word : ''),
            style: { left: (R[k] * Math.cos(a) - size / 2) + 'px', top: (R[k] * Math.sin(a) - size / 2) + 'px', width: size + 'px', height: size + 'px', animationDelay: delay + 's' } }, av);
          if (ui.peek === id) wrap.appendChild(peekEl(key, word, sug));
          orb.appendChild(wrap);
        });
        world.appendChild(orb);
      });
    });
    labelLayer = h('div', { 'aria-hidden': 'true' });
    world.appendChild(labelLayer);
    drawLabels();
    if (ui.focus != null) cam = focusCam(ui.focus);
    else cam = Object.assign({}, fitCam);
    if (isSingle()) { ui.focus = 0; cam = focusCam(0); drawLabels(); }
    applyCam(false);
  }
  function peekEl(key, word, sug) {
    return h('div', { class: 'peek', 'data-peek': key }, nameOf(key, names()), ' ', h('small', null, '· ' + (sug ? 'suggested' : (word || 'friend')) + ' ›'));
  }
  function drawLabels() {
    if (!labelLayer) return;
    labelLayer.replaceChildren();
    if (ui.focus == null || !systems[ui.focus] || systems[ui.focus].kind === 'slot') return;
    const sys = systems[ui.focus];
    R.forEach((r, k) => labelLayer.appendChild(h('div', { class: 'rlabel', style: { left: (sys.x - 80) + 'px', top: (sys.y - r - 18) + 'px' } }, sys.ringNames[k])));
  }
  function drawHint() {
    const v = view();
    hintEl.className = 'hint';
    if (store.s.tutorial !== 'done') { hintEl.style.display = 'none'; return; }
    if (!isSingle() && ui.focus != null && !ui.detailClose) {
      hintEl.className = 'hint ui';
      hintEl.textContent = 'TAP AGAIN: DETAILS · DOUBLE TAP: OUT';
      hintEl.style.display = '';
    } else if (ui.hints[v] && systems.some(s => s.kind !== 'slot')) {
      hintEl.textContent = isSingle() ? 'Tap the center for the list.' : HINTS[v];
      hintEl.style.display = '';
    } else if (v === 'plans' && !systems.length) {
      hintEl.textContent = 'No plans yet. Tap New plan.';
      hintEl.style.display = '';
    } else hintEl.style.display = 'none';
  }

  function drawChrome() {
    const s = store.s, v = s.view;
    // free button
    if (freeNow(s)) { freeBtn.className = 'freebtn on'; freeBtn.textContent = 'Free until ' + fmtClock(s.free.until); freeBtn.setAttribute('aria-label', 'Free until ' + fmtClock(s.free.until) + '. Tap to change'); }
    else { freeBtn.className = 'freebtn'; freeBtn.textContent = 'FREE?'; freeBtn.setAttribute('aria-label', 'Free? Turn on Free-floating'); }
    // tabs
    tabs.replaceChildren(...[['pulls', 'Pulls'], ['friends', 'Friends'], ['plans', 'Plans']].map(([k, label]) =>
      h('button', { class: 'tab' + (v === k ? ' on' : ''), 'aria-pressed': String(v === k), onclick: () => switchView(k) }, label)));
    // sort row
    let left, right;
    if (v === 'plans') {
      left = h('span', null, 'Soonest first');
      right = h('button', { class: 'sortbtn', onclick: () => go('/past') }, 'Past plans ›');
    } else {
      const opts = v === 'pulls' ? PLENS : FLENS;
      const cur = v === 'pulls' ? s.sortP : s.sortF;
      const sb = h('button', { class: 'sortbtn', 'aria-haspopup': 'true' }, 'Sort ', h('b', null, opts[cur]), ' ▾');
      sb.addEventListener('click', () => openSort(sb, opts, cur));
      left = sb;
      right = h('span', null, v === 'pulls' ? s.pulls.length + ' / ' + MAX_PULLS + ' Pulls' : MY_GROUPS.length + ' / 3 groups');
    }
    sortrow.replaceChildren(left, right);
    plusBtn.setAttribute('aria-label', v === 'friends' ? 'Add friends or a group' : (v === 'plans' ? 'New plan' : 'New Pull'));
  }

  function draw() { drawChrome(); drawWorld(); drawHint(); }

  function switchView(k) {
    if (ui.detailClose) ui.detailClose();
    ui.focus = null; ui.peek = null;
    store.update(s => { s.view = k; });
  }

  // ---------- popovers ----------
  function openSort(anchor, opts, cur) {
    popover(anchor, close => [
      h('div', { class: 'ptitle' }, 'Sort by'),
      ...opts.map((o, i) => h('button', { class: 'opt', onclick: () => { close(); if (ui.detailClose) ui.detailClose(); ui.focus = null; ui.peek = null; store.update(s => { if (s.view === 'pulls') s.sortP = i; else { s.sortF = i; } }); } },
        h('span', null, o), i === cur ? icon('check', 16) : null))
    ], { align: 'left' });
  }

  function openFreeMenu(anchor) {
    popover(anchor, (close, panel) => {
      const s = store.s;
      const box = h('div', { style: 'display:flex;flex-direction:column;gap:2px' });
      function options() {
        const now = Date.now();
        box.replaceChildren(
          h('div', { class: 'ptitle' }, 'Free-floating for'),
          ...[1, 2, 4].map(n => h('button', { class: 'opt', onclick: () => { setFree(Date.now() + n * 3600000); close(); } }, // the time when tapped
            h('span', null, n + (n === 1 ? ' hour' : ' hours')), h('span', { class: 'muted' }, 'until ' + fmtClock(now + n * 3600000)))),
          h('button', { class: 'opt', onclick: custom }, h('span', null, 'Custom'), h('span', { class: 'muted' }, 'pick a time…')),
          h('button', { class: 'more', onclick: () => { close(); go('/availability'); } }, 'Your week and who can see it ›'));
      }
      function custom() {
        const d = new Date(Date.now() + 3 * 3600000);
        const val = String(d.getHours()).padStart(2, '0') + ':' + (d.getMinutes() < 30 ? '00' : '30');
        const input = h('input', { id: 'free-until', class: 'inp', type: 'time', value: val, style: 'font-size:18px;height:46px;color-scheme:dark' });
        box.replaceChildren(
          h('div', { class: 'ptitle' }, 'Free-floating until'),
          h('label', { class: 'sr', for: 'free-until' }, 'Free-floating until'),
          input,
          h('div', { class: 'sub' },
            h('button', { class: 'btn accent sm', onclick: () => {
              const [hh, mm] = (input.value || val).split(':').map(Number);
              const t = new Date(); t.setHours(hh, mm || 0, 0, 0);
              if (t.getTime() <= Date.now()) t.setDate(t.getDate() + 1); // a time earlier than now means tomorrow
              setFree(t.getTime()); close();
            } }, 'Set'),
            h('button', { class: 'btn ghost sm', onclick: options }, 'Back')));
        setTimeout(() => input.focus(), 50);
      }
      function on() {
        box.replaceChildren(
          h('div', { class: 'ptitle' }, 'Free-floating until ' + fmtClock(s.free.until)),
          h('button', { class: 'opt', onclick: options }, h('span', null, 'Change the time'), icon('chev', 16)),
          h('button', { class: 'opt', onclick: () => { store.update(x => { x.free = null; }); toast('Stopped free-floating.'); close(); } }, h('span', null, 'Stop free-floating'), null),
          h('button', { class: 'more', onclick: () => { close(); go('/availability'); } }, 'Your week and who can see it ›'));
      }
      if (freeNow(s)) on(); else options();
      return box;
    });
  }
  function setFree(until) {
    store.update(s => { s.free = { until }; });
    toast('Free-floating until ' + fmtClock(until) + '.');
  }

  // ---------- plus button ----------
  function onPlus() {
    const v = view();
    if (v === 'plans') { go('/new'); return; }
    if (v === 'friends') {
      openSheet(close => [
        h('h2', null, 'Add to your orbit'),
        h('button', { class: 'btn soft block', onclick: () => { close(); go('/add'); } }, 'Add friends'),
        h('button', { class: 'btn ghost soft block', onclick: () => { close(); capSheet('groups'); } }, 'New friend group')
      ]);
      return;
    }
    if (store.s.pulls.length >= MAX_PULLS) { capSheet('pulls'); return; }
    pullSheet(null);
  }

  function capSheet(kind) {
    openSheet(close => [
      h('div', { class: 'cap' }, kind === 'groups' ? 'Spark · 3 of 3 friend groups' : 'Spark · 3 of 3 Pulls'),
      h('h2', null, kind === 'groups' ? "You've used all your friend groups!" : "You've used all your available Pulls!"),
      h('p', null, 'Upgrade to add more.'),
      h('button', { class: 'btn accent block', onclick: () => toast('Not available in the demo.') }, 'Upgrade'),
      h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Not now')
    ]);
  }

  // New Pull / Edit Pull
  function pullSheet(editing) {
    openSheet(close => {
      const input = h('input', { id: 'np-input', class: 'inp pullin', placeholder: 'sushi, climbing, soda', maxlength: '60', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', autofocus: true, value: editing || '' });
      const nudge = h('div', { class: 'nudge', 'aria-live': 'polite' });
      const check = () => { nudge.textContent = norm(input.value).split(' ').length > 2 ? "Short works best, like 'sushi' or 'movie night'. Long ones won't match with anyone." : ''; };
      input.addEventListener('input', check);
      const submit = () => {
        const w = norm(input.value);
        if (!w) { nudge.textContent = "Type a Pull first, like 'sushi'."; input.focus(); return; }
        const s = store.s;
        const dup = s.pulls.findIndex(p => canon(p) === canon(w));
        if (dup >= 0 && s.pulls[dup] !== editing) { close(); toast('You already have that Pull.'); ui.focus = dup; draw(); return; }
        if (editing) {
          store.update(x => { const i = x.pulls.indexOf(editing); if (i >= 0) x.pulls[i] = w; });
          close(); toast('Pull updated.');
          return;
        }
        if (s.pulls.length >= MAX_PULLS) { close(); capSheet('pulls'); return; }
        close();
        ui.focus = s.pulls.length; ui.peek = null;
        store.update(x => { x.pulls.push(w); x.view = 'pulls'; });
        maybePushExplainer(1400);
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      check();
      return [
        h('h2', null, editing ? 'Edit Pull' : 'New Pull'),
        h('label', { for: 'np-input', style: 'font-size:15px;color:var(--mut)' }, 'What are you gravitating toward?'),
        input, nudge,
        h('button', { class: 'btn block', onclick: submit }, editing ? 'Save' : 'Add Pull')
      ];
    });
  }

  // ---------- details sheet ----------
  function openDetails(i, after) {
    const sys = systems[i]; if (!sys || sys.kind === 'slot') return;
    const s = store.s, N = names();
    const rows = [];
    sys.rings.forEach((ring, k) => ring.forEach(([key, word]) => rows.push({ key, word, ring: sys.ringNames[k] })));
    let title = sys.label, sub = '', color = sys.color || 'var(--fg)';
    if (sys.kind === 'pull') sub = rows.length + ' GRAVITATING';
    if (sys.kind === 'plan') { title = sys.plan.title; sub = 'HOSTED BY ' + (sys.plan.host === 'john' ? 'YOU' : nameOf(sys.plan.host, N).toUpperCase()) + ' · ' + fmtShortWhen(sys.plan.start); }
    if (sys.kind === 'group') sub = rows.length + ' PEOPLE · SHAPE: YOUR CHOICE';
    if (sys.kind === 'you') { title = FLENS[s.sortF] === "Who's free" ? "Who's free" : 'Most in common'; color = 'var(--fg)'; sub = rows.length + ' PEOPLE'; }
    ui.detailClose = openSheet(close => {
      const list = h('div', { class: 'plist' }, rows.map(r => h('button', { class: 'prow', onclick: () => { close(); go('/p/' + r.key); } },
        avatar(r.key, 30, N),
        h('span', { class: 'nm' }, nameOf(r.key, N), r.word && r.word.toLowerCase() !== r.ring.toLowerCase() ? h('span', { class: 'serif' }, r.word) : null),
        h('span', { class: 'cap' }, r.ring))));
      const kids = [
        h('div', null,
          h('div', { class: 'serif wrap', style: { fontSize: '40px', lineHeight: '1', color } }, title),
          h('div', { class: 'cap', style: 'margin-top:6px' }, sub)),
        rows.length ? list : h('p', null, sys.kind === 'pull' ? "No one's on this Pull yet." : 'Nobody here yet.')
      ];
      if (sys.kind === 'pull') {
        kids.push(h('div', { class: 'btnrow' },
          h('button', { class: 'btn soft grow', onclick: () => { close(); go('/new?pull=' + encodeURIComponent(sys.label)); } }, 'Start a plan'),
          h('button', { class: 'btn ghost soft', onclick: () => { close(); pullSheet(sys.label); } }, 'Edit'),
          h('button', { class: 'btn ghost soft', onclick: () => { close(); clearPull(sys.label); } }, 'Clear Pull')));
      } else if (sys.kind === 'group') {
        kids.push(h('div', { class: 'btnrow' },
          h('button', { class: 'btn soft grow', onclick: () => { close(); go('/new?group=' + sys.group); } }, 'Invite the group'),
          h('button', { class: 'btn ghost soft', onclick: () => { close(); groupLookSheet(sys.group); } }, 'Edit group')));
      } else if (sys.kind === 'plan') {
        kids.push(h('div', { class: 'btnrow' },
          h('button', { class: 'btn soft grow', onclick: () => { close(); go('/plan/' + sys.plan.id); } }, 'Open plan'),
          h('button', { class: 'btn ghost soft', onclick: () => sharePlan(sys.plan) }, 'Share')));
      }
      return kids;
    }, {
      onClose: () => { ui.detailClose = null; drawHint(); if (after) after(); }
    });
    // For the double-tap window, taps go through the new sheet to the solar system underneath, so a quick
    // second tap counts as a double tap (close and zoom out) wherever it lands, even where the sheet covers the sun.
    const lay = [...document.querySelectorAll('.layer')].pop();
    if (lay) { lay.style.pointerEvents = 'none'; setTimeout(() => { lay.style.pointerEvents = ''; }, DOUBLE_MS); }
    drawHint();
  }

  function clearPull(label) {
    ui.focus = null;
    store.update(s => { s.pulls = s.pulls.filter(p => p !== label); });
    toast('Pull cleared.');
  }

  // ---------- gestures ----------
  const pts = new Map();
  let g = null; // current gesture
  function targetOf(e) {
    const t = e.target;
    const peek = t.closest && t.closest('[data-peek]'); if (peek) return { type: 'peek', key: peek.getAttribute('data-peek') };
    const av = t.closest && t.closest('[data-av]'); if (av) return { type: 'av', id: av.getAttribute('data-av'), key: av.getAttribute('data-key') };
    const sun = t.closest && t.closest('[data-sun]'); if (sun) return { type: 'sun', i: +sun.getAttribute('data-sun') };
    const slot = t.closest && t.closest('[data-slot]'); if (slot) return { type: 'slot' };
    return { type: 'bg' };
  }
  space.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { space.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pts.size === 1) {
      g = { x0: e.clientX, y0: e.clientY, t0: Date.now(), target: targetOf(e), moved: false, pinched: false, long: false, cam0: Object.assign({}, cam) };
      clearTimeout(g.lt);
      if (g.target.type === 'sun') g.lt = setTimeout(() => onLong(g), LONG_MS);
    } else if (pts.size === 2 && g) {
      clearTimeout(g.lt);
      const [a, b] = [...pts.values()];
      g.pinched = true;
      g.d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      g.k0 = cam.k; g.camP = Object.assign({}, cam);
      const r = space.getBoundingClientRect();
      g.m0 = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
    }
  });
  space.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2 && g.pinched) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const k = Math.max(fitCam.k * 0.7, Math.min(2.6, g.k0 * d / g.d0));
      const r = space.getBoundingClientRect();
      const m = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
      const wx = (g.m0.x - g.camP.x) / g.k0, wy = (g.m0.y - g.camP.y) / g.k0;
      cam = { k, x: m.x - wx * k, y: m.y - wy * k };
      applyCam(false);
      return;
    }
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.moved && Math.hypot(dx, dy) > 9) { g.moved = true; clearTimeout(g.lt); }
    if (g.moved && !g.pinched && cam.k > fitCam.k * 1.03) {
      cam = { k: cam.k, x: g.cam0.x + dx, y: g.cam0.y + dy };
      applyCam(false);
    }
  });
  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!g) return;
    if (pts.size === 1 && g.pinched) {
      // one finger left after a pinch: let it drag from here
      const [p] = [...pts.values()];
      g.x0 = p.x; g.y0 = p.y; g.cam0 = Object.assign({}, cam); g.moved = true;
      return;
    }
    if (pts.size > 0) return;
    clearTimeout(g.lt);
    const gg = g; g = null;
    if (e.type === 'pointercancel') return;
    if (gg.pinched) { if (cam.k <= fitCam.k * 1.02) { ui.focus = null; cam = Object.assign({}, fitCam); applyCam(true); drawLabels(); drawHint(); } return; }
    if (gg.moved || gg.long) return;
    onTap(gg.target, gg.x0, gg.y0, gg.t0);
  }
  space.addEventListener('pointerup', endPointer);
  space.addEventListener('pointercancel', endPointer);
  space.addEventListener('contextmenu', e => e.preventDefault());
  // Phones send a "click" after every tap, aimed at whatever is under the finger by then.
  // A tap here can open a sheet or a new screen right there, so cancel that follow-up click.
  space.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  // Keyboard: Enter or Space on a sun (a click with detail 0) zooms in, then opens details. Escape zooms out.
  space.addEventListener('click', e => {
    if (e.detail !== 0) return;
    const t = targetOf(e);
    if (t.type === 'slot') { onPlus(); return; }
    if (t.type === 'av' || t.type === 'peek') { go('/p/' + t.key); return; } // screen readers: an orbiting friend opens their profile
    if (t.type === 'sun') {
      if (ui.hints[view()]) { ui.hints[view()] = false; drawHint(); }
      if (isSingle() || ui.focus === t.i) openDetails(isSingle() ? 0 : t.i); else zoomTo(t.i);
    }
  });
  space.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.focus != null && !ui.detailClose) { e.preventDefault(); zoomOut(); }
  });

  function onTap(t, x, y, downAt) {
    const now = Date.now();
    // Timed from the first tap's lift to the second tap's touch-down (like Android), so a slow second press still counts.
    if ((downAt || now) - lastTap.t < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 60) {
      // second tap: undo the first and zoom out
      lastTap.t = 0;
      if (ui.detailClose) ui.detailClose();
      ui.peek = null; clearPeeks();
      if (!isSingle()) zoomOut();
      return;
    }
    lastTap = { t: now, x, y };
    if (ui.hints[view()]) { ui.hints[view()] = false; drawHint(); }
    if (t.type === 'slot') { onPlus(); return; }
    if (t.type === 'peek') { go('/p/' + t.key); return; }
    if (t.type === 'av') {
      const was = ui.peek === t.id;
      clearPeeks();
      ui.peek = was ? null : t.id;
      if (!was) {
        const wrap = world.querySelector('[data-av="' + t.id + '"]');
        if (wrap) {
          const sysI = +t.id.split(':')[0], k = +t.id.split(':')[1];
          const sys = systems[sysI]; const word = (sys.rings[k].find(r => r[0] === t.key) || [])[1];
          wrap.appendChild(peekEl(t.key, word, sys.sugRing === k));
        }
      }
      return;
    }
    if (t.type === 'sun') {
      clearPeeks(); ui.peek = null;
      if (isSingle()) { openDetails(0); return; }
      if (ui.focus !== t.i) zoomTo(t.i); else openDetails(t.i);
      return;
    }
    if (ui.peek) { clearPeeks(); ui.peek = null; }
  }
  function clearPeeks() { world.querySelectorAll('.peek').forEach(p => p.remove()); }

  function onLong(gg) {
    if (!gg || gg.moved || gg.pinched) return;
    gg.long = true;
    const sys = systems[gg.target.i]; if (!sys) return;
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
    if (sys.kind === 'pull') go('/new?pull=' + encodeURIComponent(sys.label));
    else if (sys.kind === 'plan') go('/plan/' + sys.plan.id);
    else if (sys.kind === 'group') go('/new?group=' + sys.group);
  }

  // ---------- lifecycle ----------
  const unsub = store.subscribe(() => draw());
  const ro = new ResizeObserver(() => { if (!bounds) return; fitCam = computeFit(); if (ui.focus != null && systems[ui.focus]) cam = focusCam(ui.focus); else cam = Object.assign({}, fitCam); applyCam(false); });
  ro.observe(space);
  // Free expires on its own; plans change status. Redraw the header once a minute.
  const tick = everyAndOnWake(() => { if (store.s.free && store.s.free.until <= Date.now()) store.update(s => { s.free = null; }); else drawChrome(); }, 30000);
  // Plans view: guests RSVPing and plans starting or ending change the suns, so redraw when they do (never mid-gesture or under a sheet).
  const plansSig = () => upcomingPlans(store.s).map(p => p.id + ':' + planStatus(p.start, p.end).key + ':' + p.going.length).join('|');
  let lastPlansSig = plansSig();
  const planTick = setInterval(() => {
    const sig = plansSig();
    if (sig === lastPlansSig) return;
    const sameIds = sig.split('|').map(x => x.split(':')[0]).join() === lastPlansSig.split('|').map(x => x.split(':')[0]).join();
    if (view() !== 'plans' || g || document.querySelector('.layer')) { if (view() !== 'plans') lastPlansSig = sig; return; }
    lastPlansSig = sig;
    if (!sameIds) { ui.focus = null; ui.peek = null; }
    const keep = sameIds ? Object.assign({}, cam) : null;
    draw();
    if (keep) { cam = keep; applyCam(false); drawLabels(); } // same suns in the same places: don't undo a pinch or drag
  }, 2000);

  // first draw after layout
  requestAnimationFrame(() => {
    draw();
    if (ui.newKey) setTimeout(() => { ui.newKey = null; }, 1500);
    const p = ctx.query.get('focus');
    if (p != null && systems[+p]) zoomTo(+p);
  });

  return {
    el,
    // for the tutorial tooltips
    tipTarget(at) {
      if (at === 'tabs') return tabs;
      if (at.startsWith('tab:')) return tabs.children[['pulls', 'friends', 'plans'].indexOf(at.slice(4))] || tabs;
      if (at === 'sun') return world.querySelector('[data-sun]') || space;
      if (at === 'free') return freeBtn;
      if (at === 'me') return meBtn;
      if (at === 'newplan') return newPlanBtn;
      return plusBtn;
    },
    // The tutorial's tour of the views.
    showView(k) { if (view() !== k) switchView(k); },
    // A tutorial tip's tap on the first sun: zoom in and open its details, as two taps would. Zooms back out when they close.
    tutorialTap(done) {
      const sun = world.querySelector('[data-sun]'); const i = sun ? +sun.getAttribute('data-sun') : -1;
      if (i < 0 || !systems[i]) { done(); return; }
      zoomTo(i);
      setTimeout(() => { if (el.isConnected) openDetails(i, () => { if (el.isConnected) zoomOut(); done(); }); else done(); }, 380);
    },
    destroy() { unsub(); ro.disconnect(); tick(); clearInterval(planTick); if (ui.detailClose) ui.detailClose(); }
  };
}

// Shrink a sun's word so its longest word fits on one line (Instrument Serif is about 0.44em a letter).
function sunFont(label) {
  const longest = String(label).split(/\s+/).reduce((m, w) => Math.max(m, w.length), 0);
  return Math.max(16, Math.min(33, Math.floor(116 / (0.44 * Math.max(1, longest)))));
}
