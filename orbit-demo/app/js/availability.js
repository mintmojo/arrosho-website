// Orbit demo: Availability. Three layers (Orbit - decisions, 10-20):
// the live Free toggle on top (always wins), specific dates, then the recurring weekly schedule.
// The week view explains what "free" means, so the interviewer doesn't have to.
import { PEOPLE, nameOf } from '../../shared/cast.js';
import { avatar } from '../../shared/dom.js';
import { fmtClock, fmtDate } from '../../shared/link.js';
import { store } from './store.js';
import { h, icon, toast, bar, openSheet, everyAndOnWake } from './ui.js';
import { friendKeys, freeNow } from './data.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PARTS = [['am', 'Morning'], ['pm', 'Afternoon'], ['eve', 'Evening']];
const WHO = [['all', 'All friends'], ['close', 'Close friends'], ['pick', 'Only people I pick']];
function pad(n) { return (n < 10 ? '0' : '') + n; }
// People picked for "Only people I pick", minus anyone blocked since.
function pickedNow(s) { const f = friendKeys(s); return s.picked.filter(k => f.indexOf(k) >= 0); }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

export function availabilityScreen() {
  const el = h('div', { class: 'screen' });
  const body = h('div', { class: 'scroll' });
  el.append(bar('Availability'), body);

  function draw() {
    const s = store.s;
    const now = new Date();
    // ----- Free-floating (live toggle) -----
    const on = freeNow(s);
    const freeCard = h('div', { class: 'freecard' + (on ? ' on' : '') });
    if (on) {
      freeCard.append(
        h('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:10px' },
          h('div', null, h('div', { class: 'cap', style: 'color:var(--accentText)' }, 'Free'), h('div', { class: 'h2' }, 'Free-floating until ' + fmtClock(s.free.until))),
          h('button', { class: 'btn ghost sm', onclick: () => { store.update(x => { x.free = null; }); toast('Stopped free-floating.'); } }, 'Stop free-floating')),
        h('div', { class: 'muted', style: 'font-size:14px;line-height:1.4' }, "You're free-floating. Friends see you closer in, with a Free badge, until " + fmtClock(s.free.until) + '.'),
        h('div', { class: 'cap', style: 'margin-top:4px' }, 'Change the time'), lengths());
    } else {
      freeCard.append(
        h('div', null, h('div', { class: 'cap' }, 'Free right now?'), h('div', { class: 'h2' }, 'Free-floating for')),
        lengths());
    }

    // ----- week -----
    const todayDow = now.getDay();
    const order = [1, 2, 3, 4, 5, 6, 0];
    const grid = h('div', { class: 'week', role: 'group', 'aria-label': 'Your week' }, h('span', { 'aria-hidden': 'true' }));
    order.forEach(d => grid.appendChild(h('div', { class: 'wh' + (d === todayDow ? ' today' : ''), 'aria-hidden': 'true' }, DAYS[d].toUpperCase())));
    PARTS.forEach(([pk, plabel]) => {
      grid.appendChild(h('div', { class: 'rl', 'aria-hidden': 'true' }, plabel.slice(0, 3).toUpperCase() === 'AFT' ? 'AFTN' : plabel.slice(0, 3).toUpperCase()));
      order.forEach(d => {
        const key = d + '-' + pk;
        const v = s.week[key] || '';
        const cell = h('button', { class: 'cell ' + v, 'data-repeat': '', 'aria-label': DAYS[d] + ' ' + plabel.toLowerCase() + ': ' + (v || 'not set') + '. Tap to change.' }, v === 'free' ? 'FREE' : v === 'busy' ? 'BUSY' : '');
        cell.addEventListener('click', () => store.update(x => {
          const cur = x.week[key] || '';
          const next = cur === 'free' ? 'busy' : cur === 'busy' ? '' : 'free';
          if (next) x.week[key] = next; else delete x.week[key];
        }));
        grid.appendChild(cell);
      });
    });

    // ----- specific dates -----
    const today = ymd(new Date());
    const dates = s.dates.filter(d => d.date >= today).sort((a, b) => a.date.localeCompare(b.date)); // passed dates drop off
    const dateList = h('div', { class: 'list' }, dates.map(d => {
      const [y, m, dd] = d.date.split('-').map(Number);
      return h('div', { class: 'li' },
        h('span', { class: 'grow' }, h('span', null, fmtDate(new Date(y, m - 1, dd))), h('small', null, d.state === 'free' ? 'Free all day' : 'Busy all day')),
        h('button', { class: 'pill', 'data-repeat': '', onclick: () => store.update(x => { const it = x.dates.find(z => z.date === d.date); if (it) it.state = it.state === 'free' ? 'busy' : 'free'; }) }, d.state === 'free' ? 'Free' : 'Busy'),
        h('button', { class: 'iconbtn', 'aria-label': 'Remove ' + fmtDate(new Date(y, m - 1, dd)), onclick: () => store.update(x => { x.dates = x.dates.filter(z => z.date !== d.date); }) }, icon('close', 16)));
    }));

    // ----- who can see this -----
    const who = h('div', { class: 'list' }, WHO.map(([k, label]) => {
      const sel = s.who === k;
      return h('button', { class: 'li', role: 'radio', 'aria-checked': String(sel), onclick: () => { if (k === 'pick') pickSheet(); else store.update(x => { x.who = k; }); } }, // "pick" is set by Done, so cancelling changes nothing
        h('span', { class: 'grow' }, h('span', null, label),
          k === 'pick' && pickedNow(s).length ? h('small', null, pickedNow(s).map(p => nameOf(p, s.names)).join(', ')) : null,
          k === 'close' ? h('small', null, friendKeys(s).filter(p => PEOPLE[p].close).map(p => nameOf(p, s.names)).join(', ')) : null),
        h('span', { class: 'check' + (sel ? ' on' : '') }, sel ? icon('check', 14) : null));
    }));
    if (s.who === 'pick') who.appendChild(h('button', { class: 'more-opts', style: 'margin-top:8px', onclick: pickSheet }, 'Choose people ›'));

    body.replaceChildren(
      h('div', { style: 'display:flex;flex-direction:column;gap:6px;padding-top:4px' },
        h('h1', { class: 'h1' }, 'When you’re free'),
        h('p', { class: 'lead' }, 'Free-floating always wins. Then specific dates, then your week.')),
      h('div', { class: 'sec' }, freeCard),
      h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Your week'),
        h('p', { class: 'lead', style: 'margin-bottom:12px' }, "Free means you're up for plans, not just that your calendar is empty. Friends see free or busy, never why."),
        grid,
        h('div', { class: 'legend' },
          h('span', null, h('i', { style: 'background:rgba(159,211,192,.35);border:1px solid rgba(159,211,192,.6)' }), 'Free: up for plans'),
          h('span', null, h('i', { style: 'background:rgba(242,240,235,.08);border:1px solid var(--line2)' }), 'Busy'),
          h('span', null, h('i', { style: 'border:1px solid var(--line3)' }), 'Not set')),
        h('div', { class: 'muted', style: 'font-size:13px;margin-top:8px' }, 'Tap a block to switch it.'),
        // Fake in the demo: the real app reads busy times from your calendar.
        h('button', { class: 'btn ghost soft block', style: 'margin-top:14px;gap:8px', onclick: () => toast('Calendar sync comes with the real app.') }, icon('calendar', 18), 'Add external calendar')),
      h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Specific dates'),
        dates.length ? dateList : h('p', { class: 'muted', style: 'font-size:14px' }, 'None yet. A date here beats your usual week.'),
        h('button', { class: 'btn ghost sm', style: 'margin-top:10px', onclick: addDate }, '+ Add a date')),
      h('div', { class: 'sec' },
        h('span', { class: 'cap' }, 'Who can see this?'),
        who),
      h('div', { style: 'height:20px' }));
  }

  function lengths() {
    const now = Date.now();
    const grid = h('div', { class: 'optgrid' });
    // The time is read when tapped (the labels refresh every 30 seconds).
    [1, 2, 4].forEach(n => grid.appendChild(h('button', { onclick: () => { const until = Date.now() + n * 3600000; store.update(x => { x.free = { until }; }); toast('Free-floating until ' + fmtClock(until) + '.'); } },
      h('span', null, n + (n === 1 ? ' hour' : ' hours')), h('small', null, 'until ' + fmtClock(now + n * 3600000)))));
    grid.appendChild(h('button', { onclick: customFree }, h('span', null, 'Custom'), h('small', null, 'pick a time…')));
    return grid;
  }

  function customFree() {
    const d = new Date(Date.now() + 3 * 3600000);
    const input = h('input', { id: 'cf', class: 'inp', type: 'time', value: pad(d.getHours()) + ':' + (d.getMinutes() < 30 ? '00' : '30'), style: 'color-scheme:dark' });
    openSheet(close => [
      h('h2', null, 'Free-floating until'),
      h('label', { class: 'sr', for: 'cf' }, 'Free-floating until'),
      input,
      h('button', { class: 'btn accent block', onclick: () => {
        const [hh, mm] = (input.value || '21:00').split(':').map(Number);
        const t = new Date(); t.setHours(hh, mm || 0, 0, 0);
        if (t.getTime() <= Date.now()) t.setDate(t.getDate() + 1);
        store.update(x => { x.free = { until: t.getTime() }; });
        close(); toast('Free-floating until ' + fmtClock(t) + '.');
      } }, 'Set'),
      h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Cancel')
    ]);
  }

  function addDate() {
    const t = new Date(); t.setDate(t.getDate() + 1);
    const input = h('input', { id: 'sd', class: 'inp', type: 'date', min: ymd(new Date()), value: ymd(t), style: 'color-scheme:dark' });
    let state = 'busy';
    const seg = h('div', { class: 'seg' });
    function drawSeg() { seg.replaceChildren(...['free', 'busy'].map(k => h('button', { class: state === k ? 'on' : '', onclick: () => { state = k; drawSeg(); } }, k === 'free' ? 'Free' : 'Busy'))); }
    drawSeg();
    openSheet(close => [
      h('h2', null, 'Add a date'),
      h('label', { class: 'cap', for: 'sd' }, 'Date'), input,
      h('div', { class: 'cap' }, 'That day I’m'), seg,
      h('button', { class: 'btn block', onclick: () => {
        if (!input.value) { input.focus(); return; }
        const today = ymd(new Date());
        if (input.value < today) { toast('That day already passed. Pick a later one.'); input.focus(); return; } // iPhones ignore min on date pickers
        store.update(x => { x.dates = x.dates.filter(z => z.date !== input.value && z.date >= today); x.dates.push({ date: input.value, state }); });
        close();
      } }, 'Add'),
      h('button', { class: 'btn ghost soft block', onclick: () => close() }, 'Cancel')
    ]);
  }

  function pickSheet() {
    const s = store.s, N = s.names;
    const picked = new Set(pickedNow(s));
    openSheet(close => [
      h('h2', null, 'Only people I pick'),
      h('div', { class: 'list' }, friendKeys(s).map(k => {
        const chk = h('span', { class: 'check' + (picked.has(k) ? ' on' : '') }, picked.has(k) ? icon('check', 14) : null);
        const row = h('button', { class: 'li', role: 'checkbox', 'aria-checked': String(picked.has(k)) }, avatar(k, 34, N, { glow: true }), h('span', { class: 'grow' }, nameOf(k, N)), chk);
        row.addEventListener('click', () => { if (picked.has(k)) picked.delete(k); else picked.add(k); const on = picked.has(k); chk.className = 'check' + (on ? ' on' : ''); chk.replaceChildren(on ? icon('check', 14) : ''); row.setAttribute('aria-checked', String(on)); });
        return row;
      })),
      h('button', { class: 'btn block', onclick: () => { store.update(x => { x.picked = [...picked]; x.who = 'pick'; }); close(); } }, 'Done')
    ]);
  }

  draw();
  const unsub = store.subscribe(draw);
  // Keep the "until" times current, and notice Free running out while this screen is open.
  const tick = everyAndOnWake(() => { if (store.s.free && store.s.free.until <= Date.now()) store.update(x => { x.free = null; }); else if (!body.contains(document.activeElement)) draw(); }, 30000); // not while a button here has keyboard focus
  return { el, destroy() { tick(); unsub(); } };
}
