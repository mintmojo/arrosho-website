// Phones: pick which cat you are in Fish and Slips, or which mouth in Smart
// Mouth. An overlay outside #app, so the screen underneath can rebuild
// without closing it. The relay decides: it says no if someone was faster.

import { el } from './el.js';
import { pickedBy } from './looks.js';
import { CATS, cat, catOf } from './cats.js';
import { MOUTHS, LIPS, LIP_NAMES, mouth, mouthOf } from './mouths.js';

export const LOOKS = {
  cat: { title: 'Pick your cat', label: 'Your cat', all: CATS, draw: (n) => cat({ n, seat: 0 }), mine: (room, id) => catOf(room.code, room.players, id).n },
  mouth: { title: 'Pick your mouth', label: 'Your mouth', all: MOUTHS, draw: (n) => mouth(n), mine: (room, id) => mouthOf(room.players, id) },
};

/**
 * @param {'cat'|'mouth'} kind
 * @param {{getRoom: () => any, myId: string, choose: (id: string) => boolean, say: (text: string) => void, onClose: () => void}} opts
 *   choose() sends the pick and returns false when there is no connection.
 * @returns {{update: () => void, close: () => void}}
 */
export function openPicker(kind, { getRoom, myId, choose, say, onClose }) {
  const look = LOOKS[kind];
  const before = document.activeElement;
  let shown = '';
  let lip = kind === 'mouth' ? look.mine(getRoom(), myId) % LIPS.length : null; // mouths show one lip color at a time

  const lips = kind === 'mouth' ? el('div', { class: 'pk-lips', role: 'group', 'aria-label': 'Lip color' }, LIPS.map((color, i) =>
    el('button', { type: 'button', 'aria-label': LIP_NAMES[i], style: { background: color }, onClick: () => { lip = i; update(); } }))) : null;
  const grid = el('div', { class: 'pk-grid', dataset: { kind } });
  const root = el('div', { class: 'pk', role: 'dialog', 'aria-modal': 'true', 'aria-label': look.title, tabindex: '-1', onClick: (e) => { if (e.target === root) close(); } },
    el('div', { class: 'pk-card pp-card' },
      el('div', { class: 'pk-top' },
        el('h1', { class: 'pp-title' }, look.title),
        el('button', { class: 'jf-btn', type: 'button', onClick: close }, 'Close')),
      lips,
      grid));

  function update() {
    const room = getRoom();
    const owners = pickedBy(room.players, kind);
    const mine = look.mine(room, myId);
    const taken = look.all.map((c) => { const p = owners.get(c.id); return p && p.id !== myId ? p.name : null; });
    const key = JSON.stringify([mine, taken, lip]);
    if (key === shown) return; // rebuilding would swallow a tap in progress
    shown = key;
    if (lips) [...lips.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === lip)));
    grid.replaceChildren(...look.all.map((c, n) => {
      if (lips && n % LIPS.length !== lip) return null;
      const owner = taken[n];
      return el('button', {
        class: 'pk-one', type: 'button', 'aria-pressed': String(n === mine), 'aria-disabled': String(!!owner),
        'aria-label': owner ? `${c.name}, taken by ${owner}` : c.name, dataset: { id: c.id },
        onClick: () => {
          if (owner) { say(`${owner} already has that one.`); return; }
          if (choose(c.id)) close();
        },
      }, look.draw(n), kind === 'cat' || owner ? el('span', {}, owner || c.name.replace(/^The /, '')) : null);
    }).filter(Boolean));
  }

  function onKey(e) { if (e.key === 'Escape') close(); }

  let open = true;
  function close() {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    root.remove();
    onClose();
    if (before && before.isConnected) before.focus({ preventScroll: true });
  }

  update();
  document.addEventListener('keydown', onKey);
  document.body.appendChild(root);
  root.focus({ preventScroll: true });
  return { update, close };
}
