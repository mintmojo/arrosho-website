// Orbit demo: New plan. Empty fields with grey hint text, no autofill.
// Title, Pull, when and where are required. Then "Want to invite anyone?", then "Launch plan".
import { PEOPLE, GROUPS, nameOf, norm, matchPull } from '../../shared/cast.js';
import { avatar, reducedMotion, openSheet } from '../../shared/dom.js';
import { store } from './store.js';
import { h, icon, toast, back, replace, trackOverlay, maybePushExplainer } from './ui.js';
import { friendKeys, findPlan } from './data.js';

function pad(n) { return (n < 10 ? '0' : '') + n; }
function dateVal(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

// Friends to invite: close friends first, then people pulled toward the same thing, then everyone else.
function inviteOrder(pull) {
  const s = store.s, fk = friendKeys(s);
  const rings = pull ? matchPull(pull, fk) : [[], [], []];
  const why = {};
  rings[0].forEach(([k]) => { why[k] = 'also into ' + norm(pull); });
  rings[1].forEach(([k, w]) => { why[k] = why[k] || 'into ' + w; });
  const score = k => (PEOPLE[k].close ? 0 : 10) + (why[k] ? 0 : 5);
  return fk.slice().sort((a, b) => score(a) - score(b) || nameOf(a, s.names).localeCompare(nameOf(b, s.names)))
    .map(k => ({ key: k, why: [PEOPLE[k].close ? 'close friend' : '', why[k] || GROUPS[PEOPLE[k].group].label].filter(Boolean).join(' · ') }));
}

function inviteList(pull, picked, skip) {
  const N = store.s.names;
  const list = h('div', { class: 'list' });
  inviteOrder(pull).filter(x => !(skip && skip.indexOf(x.key) >= 0)).forEach(x => {
    const chk = h('span', { class: 'check' + (picked.has(x.key) ? ' on' : '') }, picked.has(x.key) ? icon('check', 14) : null);
    const row = h('button', { class: 'li', role: 'checkbox', 'aria-checked': String(picked.has(x.key)) },
      avatar(x.key, 36, N, { glow: true }),
      h('span', { class: 'grow' }, h('span', null, nameOf(x.key, N)), h('small', null, x.why)), chk);
    row.addEventListener('click', () => {
      if (picked.has(x.key)) picked.delete(x.key); else picked.add(x.key);
      const on = picked.has(x.key);
      chk.className = 'check' + (on ? ' on' : ''); chk.replaceChildren(on ? icon('check', 14) : '');
      row.setAttribute('aria-checked', String(on));
    });
    list.appendChild(row);
  });
  return list;
}

// "Invite more" on a plan page.
export function inviteSheet(planId) {
  const plan = findPlan(store.s, planId); if (!plan) return;
  const picked = new Set();
  openSheet(close => [
    h('h2', null, 'Want to invite anyone?'),
    inviteList(plan.pull, picked, plan.invited.concat(plan.going)),
    h('button', { class: 'btn accent block', onclick: () => {
      if (!picked.size) { close(); return; }
      store.update(s => {
        const p = s.plans.find(x => x.id === planId);
        if (p) p.invited = p.invited.concat([...picked]);
        else s.moreInvited[planId] = (s.moreInvited[planId] || []).concat([...picked]); // a sample plan
      });
      close(); toast(picked.size === 1 ? 'Invite sent.' : picked.size + ' invites sent.');
    } }, 'Send invites'),
    h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Skip')
  ]);
}

export function newPlanScreen(ctx) {
  const q = ctx.query;
  const el = h('div', { class: 'screen' });
  const picked = new Set();
  const group = q.get('group');
  if (group && GROUPS[group]) friendKeys(store.s).filter(k => PEOPLE[k].group === group).forEach(k => picked.add(k));
  const withKey = q.get('with');
  if (withKey && friendKeys(store.s).indexOf(withKey) >= 0) picked.add(withKey);

  // fields
  const fTitle = h('input', { id: 'f-title', class: 'inp big', placeholder: 'Sushi after work', maxlength: '120', autocomplete: 'off', enterkeyhint: 'next' });
  const fPull = h('input', { id: 'f-pull', class: 'inp pullin', placeholder: 'sushi', maxlength: '60', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'next', value: q.get('pull') || '' });
  const fDate = h('input', { id: 'f-date', class: 'inp', type: 'date', min: dateVal(new Date()) });
  const fTime = h('input', { id: 'f-time', class: 'inp', type: 'time' });
  const fEnd = h('input', { id: 'f-end', class: 'inp', type: 'time' });
  const fWhere = h('input', { id: 'f-where', class: 'inp', placeholder: 'the park pavilion', maxlength: '120', autocomplete: 'off', enterkeyhint: 'done' });
  const fMax = h('input', { id: 'f-max', class: 'inp', type: 'number', inputmode: 'numeric', min: '2', max: '500', placeholder: 'No limit' });
  let open = false;
  const nudge = h('div', { class: 'nudge', 'aria-live': 'polite' });
  const err = h('div', { class: 'err', role: 'alert' });

  function dt(input, ph) {
    const wrap = h('div', { class: 'dt' }, input, h('span', { class: 'ph', 'aria-hidden': 'true' }, ph));
    const sync = () => wrap.classList.toggle('has', !!input.value);
    input.addEventListener('input', sync); input.addEventListener('change', sync); sync();
    return wrap;
  }
  fPull.addEventListener('input', () => {
    nudge.textContent = norm(fPull.value).split(' ').length > 2 ? "Short works best, like 'sushi' or 'movie night'. Long ones won't match with anyone." : '';
  });
  [fTitle, fPull, fWhere].forEach((inp, i, arr) => inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (arr[i + 1]) arr[i + 1].focus(); else inp.blur(); }
  }));
  // Any change clears the error. Both events: iPhone date and time wheels may send only change.
  [fTitle, fPull, fDate, fTime, fEnd, fWhere, fMax].forEach(f => ['input', 'change'].forEach(ev => f.addEventListener(ev, () => { err.textContent = ''; })));

  const openRow = h('button', { class: 'toggle', role: 'switch', 'aria-checked': 'false' },
    h('span', { class: 't' }, h('span', null, 'Open to everyone'), h('small', null, 'Friends of friends can join and anyone can forward the invite.')),
    h('span', { class: 'sw' }));
  openRow.addEventListener('click', () => { open = !open; openRow.lastChild.classList.toggle('on', open); openRow.setAttribute('aria-checked', String(open)); });

  const moreBox = h('div', { style: 'display:none;flex-direction:column;gap:8px' },
    h('div', { class: 'field' }, h('label', { for: 'f-max' }, 'Max people (optional)'), fMax),
    openRow);
  const moreBtn = h('button', { class: 'more-opts', 'aria-expanded': 'false' }, 'More options ›');
  moreBtn.addEventListener('click', () => { const show = moreBox.style.display === 'none'; moreBox.style.display = show ? 'flex' : 'none'; moreBtn.textContent = show ? 'Fewer options' : 'More options ›'; moreBtn.setAttribute('aria-expanded', String(show)); });

  const form = h('div', { class: 'form' },
    h('div', { class: 'field' }, h('label', { for: 'f-title' }, "What's the plan?"), fTitle),
    h('div', { class: 'field' }, h('label', { for: 'f-pull' }, 'Pull'), fPull, nudge),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Starts'),
      h('div', { class: 'pair' }, h('div', null, h('label', { class: 'sr', for: 'f-date' }, 'Start date'), dt(fDate, 'Pick a day')), h('div', null, h('label', { class: 'sr', for: 'f-time' }, 'Start time'), dt(fTime, 'Pick a time')))),
    h('div', { class: 'field' }, h('label', { for: 'f-end' }, 'Ends around (optional)'), dt(fEnd, 'Pick a time')),
    h('div', { class: 'field' }, h('label', { for: 'f-where' }, 'Where?'), fWhere),
    moreBtn, moreBox, err);

  const stepTitle = h('div', { class: 'ttl' }, 'New plan');
  let step = 'form', footReadyAt = 0;
  // Android's back button on the Invite step goes back to the form, like the arrow, instead of dropping the plan.
  let leaveInvites = null;
  function dropStep(quiet) { const u = leaveInvites; leaveInvites = null; if (u) u(quiet); }
  const closeBtn = h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => (step === 'invite' ? toForm() : back()) }, icon('close'));
  const scroll = h('div', { class: 'scroll' }, form);
  const nextBtn = h('button', { class: 'btn block', onclick: toInvites }, 'Next');
  const foot = h('div', { class: 'stickyfoot' }, nextBtn);
  el.append(h('div', { class: 'bar' }, closeBtn, stepTitle, h('span', { class: 'sp' })), scroll, foot);

  let draft = null;
  function validate() {
    err.textContent = '';
    const title = fTitle.value.trim(), pull = norm(fPull.value), where = fWhere.value.trim();
    if (!fDate.value || !fTime.value || !where) {
      err.textContent = "Add a when and where so nobody's lost.";
      (!fDate.value ? fDate : !fTime.value ? fTime : fWhere).focus();
      return null;
    }
    if (!title || !pull) {
      err.textContent = 'Add a title and a Pull so friends know what it is.';
      (!title ? fTitle : fPull).focus();
      return null;
    }
    const [y, mo, d] = fDate.value.split('-').map(Number);
    const [hh, mm] = fTime.value.split(':').map(Number);
    const start = new Date(y, mo - 1, d, hh, mm || 0);
    if (isNaN(start.getTime())) { err.textContent = "Add a when and where so nobody's lost."; return null; }
    if (start.getTime() < Date.now() - 15 * 60000) { err.textContent = "That time already passed. Pick a later one."; fTime.focus(); return null; }
    let end = null;
    if (fEnd.value) {
      const [eh, em] = fEnd.value.split(':').map(Number);
      end = new Date(y, mo - 1, d, eh, em || 0);
      const rolled = end <= start;
      if (rolled) end = new Date(y, mo - 1, d + 1, eh, em || 0); // ends after midnight (calendar day, so DST nights stay right)
      // Past midnight is fine (7 PM to 1 AM). Rolling past midnight by more than 12 hours on the clock is almost
      // always an AM/PM slip on the time wheel (7 PM to 10 AM). A long plan on one day (10 AM to 11 PM) is fine.
      if (rolled && (eh * 60 + (em || 0)) + 1440 - (hh * 60 + (mm || 0)) > 720) { err.textContent = 'That end time is before the start. Pick a later one.'; fEnd.focus(); return null; }
    }
    let max = null;
    if (fMax.validity.badInput || fMax.value.trim()) { // badInput: typed something that isn't a number (the box then reads empty)
      max = Number(fMax.value);
      if (!Number.isInteger(max) || max < 2 || max > 500) {
        err.textContent = 'Max people can be 2 to 500, or leave it empty for no limit.';
        if (moreBox.style.display === 'none') moreBtn.click();
        fMax.focus(); return null;
      }
    }
    return { title, pull, where, start: start.getTime(), end: end ? end.getTime() : null, max, open };
  }

  function toInvites() {
    draft = validate(); if (!draft) return;
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    stepTitle.textContent = 'Invite';
    closeBtn.setAttribute('aria-label', 'Back');
    closeBtn.replaceChildren(icon('back'));
    step = 'invite';
    if (!leaveInvites) leaveInvites = trackOverlay(why => { dropStep(true); if (why === 'back') toForm(); });
    const ask = h('div', { class: 'h2', tabindex: '-1' }, 'Want to invite anyone?');
    scroll.replaceChildren(h('div', { style: 'padding-top:6px;display:flex;flex-direction:column;gap:6px' },
      ask,
      h('div', { class: 'muted', style: 'font-size:14px;margin-bottom:6px' }, 'Close friends first, then people pulled toward ' + draft.pull + '.'),
      inviteList(draft.pull, picked)));
    scroll.scrollTop = 0;
    footReadyAt = Date.now() + 350; // Skip sits where Next was: the second tap of a double tap on Next isn't a Skip
    foot.replaceChildren(
      h('button', { class: 'btn accent block', onclick: () => launch(false) }, icon('rocket', 16), 'Launch plan'),
      h('button', { class: 'btn ghost soft block', onclick: () => launch(true) }, 'Skip'));
    try { ask.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function toForm() {
    dropStep(false);
    stepTitle.textContent = 'New plan';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.replaceChildren(icon('close'));
    step = 'form';
    scroll.replaceChildren(form);
    foot.replaceChildren(nextBtn);
  }

  let launching = false;
  function launch(skip) {
    if (launching || !draft || Date.now() < footReadyAt) return;
    launching = true;
    const id = 'u' + Date.now().toString(36);
    const delay = reducedMotion() ? 0 : 900;
    store.update(s => {
      s.plans.push({ id, title: draft.title, pull: draft.pull, start: draft.start, end: draft.end, where: draft.where, max: draft.max, open: draft.open,
        invited: skip ? [] : [...picked], created: Date.now(), rsvpAt: Date.now() + delay + 700 });
    });
    replace('/plan/' + id + (delay ? '?launched=1' : ''));
    // The plan page offers notifications after the rocket; with Reduce Motion there's no rocket, so offer it here.
    if (!delay) maybePushExplainer(1600, '#/plan/' + id); // replace() may still be stepping off the Invite step's entry
  }

  return { el };
}
