// Orbit demo: how a friend group looks (its shape, then its color), and close friends' glow color.
// Opened from Profile > Friend groups, and from Edit group on a group's details. Stored on the phone.
import { PEOPLE, GROUPS, SHAPES, COLOR_CHOICES, CLOSE_LOOK, lookOf, closeColor } from '../../shared/cast.js';
import { avatar } from '../../shared/dom.js';
import { store } from './store.js';
import { h, openSheet } from './ui.js';
import { friendKeys } from './data.js';

// A shape filled with a tint of its color and outlined in it.
// A cut-out shape loses its border, so its outline is a second layer underneath.
export function shapeChip(shape, color, size) {
  const S = SHAPES[shape], px = size + 'px';
  if (S.clip !== 'none') {
    return h('span', { class: 'shapechip', style: { width: px, height: px, display: 'flex', padding: '1.5px', boxSizing: 'border-box', background: color, clipPath: S.clip } },
      h('span', { style: { flex: '1', background: 'linear-gradient(' + color + '33,' + color + '33),var(--bg)', clipPath: S.clip } }));
  }
  return h('span', { class: 'shapechip', style: { width: px, height: px, boxSizing: 'border-box', background: color + '33', border: '1.5px solid ' + color, borderRadius: S.radius } });
}
// Close friends: a ring glowing in their color.
function glowChip(color, size) {
  const c = color || 'var(--accentText)';
  return h('span', { class: 'shapechip', style: { width: size + 'px', height: size + 'px', boxSizing: 'border-box', borderRadius: '50%', border: '1.5px solid ' + c, boxShadow: '0 0 9px ' + c } });
}
export function groupChip(g, size) {
  if (g === 'close') return glowChip(closeColor(), size);
  const L = lookOf(g);
  return shapeChip(L.shape, L.color, size);
}
export function groupLabel(g) { return g === 'close' ? CLOSE_LOOK.label : GROUPS[g].label; }
export function membersOf(s, g) {
  const fk = friendKeys(s);
  return fk.filter(k => (g === 'close' ? PEOPLE[k].close : PEOPLE[k].group === g));
}

export function groupLookSheet(g) {
  const isClose = g === 'close';
  let tab = isClose ? 'color' : 'shape'; // close friends keep their group's shape, so they only pick a color
  openSheet(() => {
    const box = h('div', { class: 'lookbox' });
    function set(fn) {
      store.update(x => { x.looks = x.looks || {}; x.looks[g] = Object.assign({}, x.looks[g]); fn(x.looks[g]); });
      draw('.lookopt.on');
    }
    function draw(focusSel) {
      const refocus = focusSel && box.contains(document.activeElement);
      const s = store.s, L = isClose ? null : lookOf(g);
      const cur = isClose ? closeColor() : L.color;
      const kids = [
        h('h2', null, groupLabel(g)),
        h('p', null, isClose ? 'Close friends keep their group’s shape and glow in this color.' : 'Everyone in this group shows in this shape and color.'),
        h('div', { class: 'lookprev', 'aria-hidden': 'true' }, membersOf(s, g).slice(0, 5).map(k => avatar(k, 40, s.names, { glow: isClose })))
      ];
      if (!isClose) {
        kids.push(h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Shape or color' }, [['shape', 'Shape'], ['color', 'Color']].map(([k, label]) =>
          h('button', { class: tab === k ? 'on' : '', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; draw('.seg .on'); } }, label))));
      }
      if (tab === 'shape') {
        kids.push(h('div', { class: 'lookgrid', role: 'group', 'aria-label': 'Shapes' }, Object.keys(SHAPES).map(k =>
          h('button', { class: 'lookopt' + (L.shape === k ? ' on' : ''), 'aria-pressed': String(L.shape === k), onclick: () => set(o => { o.shape = k; }) },
            shapeChip(k, L.color, 40), h('small', null, SHAPES[k].label)))));
      } else {
        kids.push(h('div', { class: 'lookgrid', role: 'group', 'aria-label': 'Colors' }, COLOR_CHOICES.map(c =>
          h('button', { class: 'lookopt' + (cur === c ? ' on' : ''), 'aria-pressed': String(cur === c), 'aria-label': 'Color ' + c, onclick: () => set(o => { o.color = c; }) },
            isClose ? glowChip(c, 40) : shapeChip(L.shape, c, 40)))));
      }
      kids.push(h('button', { class: 'btn ghost soft block', onclick: () => { store.update(x => { if (x.looks) delete x.looks[g]; }); draw('.lookopt.on'); } }, 'Use the default'));
      box.replaceChildren(...kids);
      if (refocus) { const f = box.querySelector(focusSel); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    draw();
    return [box];
  });
}
