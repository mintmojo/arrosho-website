// Orbit demo: the plan page inside the app. Details, status, guests RSVPing, Share, and the plan's group chat.
import { GUESTS, nameOf, guestCap } from '../../shared/cast.js';
import { avatar, shareLink, announce } from '../../shared/dom.js';
import { planUrl, fmtWhen, fmtClock, planStatus } from '../../shared/link.js';
import { store } from './store.js';
import { h, icon, toast, bar, go, replace, notInDemo, maybePushExplainer, everyAndOnWake } from './ui.js';
import { findPlan, chatFor, pullColor, RSVP_STEP, SAMPLE_PLANS } from './data.js';
import { inviteSheet } from './newplan.js';

export function linkFor(plan) {
  const base = new URL('../plan/', location.href).href.split('#')[0];
  // Who's going, so the link page shows the same people as the app: a sample plan's own list, or the
  // guests who will have RSVP'd (minus anyone blocked). Left out of the link when it's the usual four.
  const usual = GUESTS.slice(0, guestCap(plan.max));
  const guests = plan.sample ? plan.going : usual.filter(k => store.s.blocked.indexOf(k) < 0);
  return planUrl({ title: plan.title, pull: plan.pull, start: plan.start, end: plan.end, where: plan.where, hostName: nameOf(plan.host, store.s.names), max: plan.max, open: plan.open,
    guests: guests.join(',') === usual.join(',') ? null : guests }, store.s.names, base);
}

export function sharePlan(plan) {
  return shareLink(linkFor(plan), plan.title, 'Link copied. Paste it in a text to yourself!');
}

// What was typed in a plan's chat box and not sent yet, kept while you look at someone's profile and come back.
// Keyed by the state object, so Reset (which swaps in a fresh one) drops them: the next person starts empty.
const draftsByState = new WeakMap();
function chatDrafts() { let d = draftsByState.get(store.s); if (!d) { d = {}; draftsByState.set(store.s, d); } return d; }

export function planScreen(ctx, id) {
  const el = h('div', { class: 'screen' });
  const launched = ctx.query.get('launched') === '1';
  let timer = 0, lastSig = '';
  // The rocket flies once. Later redraws (an RSVP, the chat) keep its lane but not the rocket, so it never replays.
  let rocketDone = !launched;
  // Drop ?launched=1 from this history entry right away (while it's still this screen's entry, before any sheet
  // can open on top), so coming back here doesn't fly the rocket again.
  if (launched && location.hash.indexOf('launched=1') >= 0) { try { history.replaceState(null, '', '#/plan/' + id); } catch (e) { /* ignore */ } }
  if (launched) setTimeout(() => { rocketDone = true; const r = el.querySelector('.rocket'); if (r) r.remove(); }, 1200);
  const draftInput = h('input', { id: 'chat-in', placeholder: 'Message the group', autocomplete: 'off', enterkeyhint: 'send', maxlength: '500' });
  const sendBtn = h('button', { 'aria-label': 'Send', onclick: send }, icon('send'));
  draftInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
  draftInput.value = chatDrafts()[id] || '';
  draftInput.addEventListener('input', () => { chatDrafts()[id] = draftInput.value; });
  const chatBox = h('div', { class: 'chat', 'aria-live': 'polite' });
  let chatSig = '', lastGoing = -1;
  const goingBox = h('div', null);
  const body = h('div', { class: 'scroll' });
  const shareBtn = h('button', { class: 'iconbtn', 'aria-label': 'Share', onclick: () => { const p = findPlan(store.s, id); if (p) sharePlan(p); } }, icon('share'));
  el.append(bar('Plan', shareBtn), body);

  function send() {
    const t = draftInput.value.trim(); if (!t) { draftInput.focus(); return; }
    store.update(s => { (s.chats[id] = s.chats[id] || []).push({ text: t, at: Date.now() }); });
    draftInput.value = ''; delete chatDrafts()[id];
    drawChat(true);
  }

  function goingNode(plan) {
    const N = store.s.names;
    const going = plan.going;
    const label = going.length === 0 ? 'Waiting on RSVPs' : going.length + ' going';
    // Who's going by name too, like "Invited:" below it and the plan link page.
    const names = going.map(k => k === 'john' ? 'You' : nameOf(k, N));
    if (lastGoing >= 0 && going.length > lastGoing) announce(names.slice(lastGoing).join(', ') + (going.length - lastGoing > 1 ? ' are' : ' is') + ' going.');
    lastGoing = going.length;
    return [
      h('div', { class: 'goingrow' },
        h('div', { class: 'l' },
          // Each face opens that person's profile (yours opens your own), like a name in the chat does.
        going.length ? h('div', { class: 'avs' }, going.map(k => h('button', { class: 'avb', 'aria-label': k === 'john' ? 'You' : nameOf(k, N),
          onclick: () => go(k === 'john' ? '/me' : '/p/' + k) }, avatar(k, 32, N)))) : null,
          h('span', { style: 'white-space:nowrap' }, label)),
        h('button', { class: 'btn sm', onclick: () => sharePlan(plan) }, 'Share')),
      names.length ? h('div', { class: 'muted wrap', style: 'font-size:14px;margin-top:6px' }, 'Going: ' + names.join(', ')) : null
    ].filter(Boolean);
  }

  function drawChat(scroll) {
    const plan = findPlan(store.s, id); if (!plan) return;
    const N = store.s.names;
    const lines = chatFor(store.s, plan);
    const sig = N + '|' + lines.map(m => m.who + ':' + m.text).join('\n');
    if (sig === chatSig && chatBox.firstChild) { if (scroll) setTimeout(() => draftInput.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); return; }
    chatSig = sig;
    chatBox.replaceChildren(...(lines.length ? lines.map(m => m.who === 'john'
      ? h('div', { class: 'msg me' }, h('span', { class: 'b' }, m.text))
      : h('div', { class: 'msg' }, h('button', { class: 'who', onclick: () => go('/p/' + m.who) }, nameOf(m.who, N)), h('span', { class: 'b' }, m.text)))
      : [h('div', { class: 'muted', style: 'font-size:14px' }, 'No messages yet.')]));
    if (scroll) setTimeout(() => draftInput.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
  }

  function draw() {
    const s = store.s, N = s.names;
    const plan = findPlan(s, id);
    shareBtn.style.visibility = plan ? '' : 'hidden';
    if (!plan) {
      // A sample plan hides when its host is blocked or no longer a friend: say that, not "reset".
      const sp = SAMPLE_PLANS.find(p => p.id === id), host = sp && sp.host !== 'john' ? sp.host : null;
      const why = !host ? null : s.blocked.indexOf(host) >= 0
        ? ['You blocked ' + nameOf(host, N) + '.', 'Their plans are hidden now.']
        : [nameOf(host, N) + "'s plan is hidden.", "You're not friends right now."];
      body.replaceChildren(h('div', { style: 'padding-top:40px;display:flex;flex-direction:column;gap:14px' },
        h('div', { class: 'h2' }, why ? why[0] : 'This plan is gone.'), h('p', { class: 'lead' }, why ? why[1] : 'It may have been reset.'),
        h('button', { class: 'btn ghost', onclick: () => replace('/') }, 'Home')));
      return;
    }
    const st = planStatus(plan.start, plan.end);
    const hostName = plan.host === 'john' ? 'You' : nameOf(plan.host, N);
    const rows = [
      h('div', { class: 'kv' }, h('span', null, 'When'), h('span', null, fmtWhen(plan.start))),
      plan.end ? h('div', { class: 'kv' }, h('span', null, 'Ends around'), h('span', null, fmtClock(plan.end))) : null,
      h('div', { class: 'kv' }, h('span', null, 'Where'), h('span', { class: 'wrap' }, plan.where)),
      h('div', { class: 'kv' }, h('span', null, 'Host'), h('span', null, hostName)),
      plan.max ? h('div', { class: 'kv' }, h('span', null, 'Max people'), h('span', null, String(plan.max))) : null,
      plan.open ? h('div', { class: 'kv' }, h('span', null, 'Open to everyone'), h('span', null, 'Friends of friends can join')) : null
    ];
    goingBox.replaceChildren(...goingNode(plan));
    const invited = plan.invited.filter(k => plan.going.indexOf(k) < 0);
    const kids = [];
    if (launched) kids.push(h('div', { class: 'rocketlane', 'aria-hidden': 'true' }, rocketDone ? null : rocketSvg()));
    kids.push(h('div', { style: 'display:flex;flex-direction:column;gap:14px;padding-top:' + (launched ? '0' : '18px') },
      h('div', { class: 'stline' },
        h('span', { class: 'st st-' + st.key }, h('span', { class: 'dot' }), st.label),
        h('span', { class: 'muted' }, '·'),
        h('span', { class: 'pullname wrap', style: { color: pullColor(s, plan.pull) } }, plan.pull)),
      h('h1', { class: 'h1 wrap' }, plan.title),
      h('div', null, rows),
      goingBox,
      invited.length ? h('div', { class: 'muted', style: 'font-size:14px' }, 'Invited: ' + invited.map(k => nameOf(k, N)).join(', ')) : null,
      plan.mine ? h('div', { class: 'btnrow' },
        h('button', { class: 'btn ghost soft sm', onclick: notInDemo }, 'Edit plan'),
        h('button', { class: 'btn ghost soft sm', onclick: () => inviteSheet(plan.id) }, 'Invite more'))
        : rsvpBox(plan)));
    kids.push(h('div', { class: 'sec', style: 'border-top:1px solid var(--line2);padding-top:14px' },
      h('div', { class: 'serif-i', style: 'font-size:20px;color:var(--mut)' }, 'Group chat'),
      chatBox,
      h('label', { class: 'sr', for: 'chat-in' }, 'Message the group'),
      h('div', { class: 'chatin' }, draftInput, sendBtn)));
    body.replaceChildren(...kids);
    drawChat(false);
  }

  function rsvpBox(plan) {
    const going = plan.going.indexOf('john') >= 0;
    if (going) {
      return h('div', { class: 'btnrow' },
        h('div', { style: 'display:flex;align-items:center;gap:8px;font-size:15px' }, h('span', { class: 'dot', style: 'width:8px;height:8px' }), "You're going"),
        h('button', { class: 'btn ghost soft sm', onclick: () => { store.update(s => { delete s.joined[plan.id]; }); toast('RSVP removed.'); } }, "Can't go"));
    }
    return h('button', { class: 'btn soft block', onclick: () => { store.update(s => { s.joined[plan.id] = true; }); toast("You're going!"); } }, "I'm going");
  }

  // Guests RSVP over a few seconds on plans made in the demo. Only redraw the parts that change.
  function tickSig() {
    const plan = findPlan(store.s, id); if (!plan) return '';
    return plan.going.join(',') + '|' + chatFor(store.s, plan).length;
  }
  function tick() {
    const sig = tickSig();
    if (sig !== lastSig) {
      const plan = findPlan(store.s, id);
      if (plan) {
        goingBox.replaceChildren(...goingNode(plan));
        const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 120;
        drawChat(false);
        if (atBottom && lastSig) body.scrollTop = body.scrollHeight;
      }
      lastSig = sig;
    }
    const plan = findPlan(store.s, id);
    if (plan && !plan.sample && plan.rsvpAt && Date.now() < plan.rsvpAt + (GUESTS.length + 3) * RSVP_STEP) timer = setTimeout(tick, 200);
  }

  draw();
  lastSig = tickSig();
  timer = setTimeout(tick, 200);
  const unsub = store.subscribe(() => { if (document.activeElement !== draftInput) draw(); else { const p = findPlan(store.s, id); if (p) goingBox.replaceChildren(...goingNode(p)); drawChat(false); } });
  if (launched) maybePushExplainer(2600);
  let lastStatus = (() => { const p = findPlan(store.s, id); return p ? planStatus(p.start, p.end).key : ''; })();
  const statusTick = everyAndOnWake(() => {
    const p = findPlan(store.s, id); const k = p ? planStatus(p.start, p.end).key : '';
    if (k !== lastStatus && document.activeElement !== draftInput) { lastStatus = k; draw(); }
  }, 30000);
  return { el, destroy() { clearTimeout(timer); statusTick(); unsub(); } };
}

function rocketSvg() {
  const wrap = document.createElement('span');
  wrap.className = 'rocket';
  // fixed drawing, no user text
  wrap.innerHTML = '<svg width="34" height="20" viewBox="-8 0 42 20"><path d="M4 10 L-6 7 L-6 13 Z" fill="#B58DC5"/><path d="M4 4 h16 a10 6 0 0 1 0 12 h-16 z" fill="none" stroke="#F2F0EB" stroke-width="1.2"/><circle cx="20" cy="10" r="2" fill="#F2F0EB"/></svg>';
  return wrap;
}
