// Jest Fest: the Propeller Party pieces shared by the lobby, the phones and
// any game that wants them. Drawing only, no game state.
// Everything goes through el()/svgEl(), so names stay plain text.

import { el, svgEl } from './el.js';

const K = '#141414', W = '#FFFFFF';
const R = '#FF3B30', Y = '#FFD02E', B = '#1F4FE0', G = '#00A651';

const path = (d, fill, stroke, width) => svgEl('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
});
const circle = (cx, cy, r, fill, stroke, width) => svgEl('circle', { cx, cy, r, fill, stroke, 'stroke-width': width });

// ---------------------------------------------------------------------
// player characters
// ---------------------------------------------------------------------

const HATS = [R, Y, '#1F4FE0', '#FF8FCB', '#2FC46B', '#A45CF0', '#FF8A2A', '#4DB8FF'];
// Four colors per seat, left to right. Seat 1 is the logo's hat. No two seats
// share the same four, and colors that look alike never touch.
const SEATS = ('2014 6732 4156 3241 1407 7023 0215 5640 3704 1370 5421 3102 1264 1045 4502 0134 '
  + '2176 4673 0462 7641 3217 6542 4513 7150 6207 1765 4320 2346 5026 4371 7021 2651').split(' ');

/** Everyone in the lobby is a propeller hat. 32 seats all come out different. */
export function propHat(i) {
  const [c1, c2, c3, c4] = [...SEATS[i % SEATS.length]].map((n) => HATS[n]);
  const dome = 'M14 122 V104 C14 66 42 42 80 42 C118 42 146 66 146 104 V122 Z', stem = 'M74 42 V20 H86 V42 Z';
  const left = 'M78 16 C52 4 24 4 16 14 C24 26 52 26 78 19 Z', right = 'M82 16 C108 4 136 4 144 14 C136 26 108 26 82 19 Z';
  return svgEl('svg', { viewBox: '-2 -6 164 138', class: 'pp-hat', 'aria-hidden': 'true' },
    // White edge like a sticker, so a red hat still shows on a red stripe.
    path(dome, W, W, 19), path(stem, W, W, 15),
    path(dome, c1, K, 7),
    path('M80 42 C58 52 50 84 49 122 H80 Z', c2, K, 5),
    path('M80 42 C102 52 110 84 111 122 H80 Z', c3, K, 5),
    path('M80 42 C118 42 146 66 146 104 V122 H111 C110 84 102 52 80 42 Z', c4, K, 5),
    path(dome, 'none', K, 7),
    path(stem, K, K, 4),
    svgEl('g', { class: 'pp-prop' },
      path(`${left} ${right}`, W, W, 17),
      path(left, c4, K, 6), path(right, c1, K, 6), circle(80, 17, 7, K)));
}

/** Seat number of a player, so their hat is the same on every screen. */
export function seatOf(players, id) {
  return Math.max(0, players.findIndex((p) => p.id === id));
}

const met = new Set(); // who has already popped in, so re-renders don't replay it

/**
 * Everyone in the room, lined up along the bottom of the TV.
 * @param {any[]} players  in seat order
 * @param {{chip?: (p:any)=>(string|number|null), best?: (p:any)=>boolean, note?: (p:any)=>(string|null), name?: (p:any)=>string, body?: (seat:number, p:any)=>Node, chipClass?: string}} [opts]
 */
export function crowd(players, { chip, best, note, name, body: draw = propHat, chipClass = '' } = {}) {
  const n = players.length;
  const rows = n > 10 ? 2 : 1;
  const node = el('div', { class: 'pp-crowd', dataset: { rows: String(rows), tight: String(n > 8) } },
    players.map((p, i) => {
      const fresh = !met.has(p.id);
      met.add(p.id);
      const value = chip ? chip(p) : null;
      const said = note ? note(p) : null;
      const body = el('div', { class: 'pp-body' }, draw(i, p));
      // Carry on mid-bob after a re-render instead of jumping back to the start.
      body.style.animationDelay = `-${((performance.now() / 1000 + i * 0.41) % 2.6).toFixed(2)}s`;
      return el('div', { class: 'pp-person', dataset: { connected: String(p.connected !== false), fresh: String(fresh) } },
        said ? el('span', { class: 'pp-say' }, said) : null,
        body,
        el('div', { class: 'pp-name' },
          el('b', {}, name ? name(p) : p.name),
          value == null ? null : el('span', { class: `pp-chip ${chipClass}`, dataset: { best: String(!!(best && best(p))) } }, String(value))
        ));
    }));
  node.style.setProperty('--cols', String(Math.max(1, Math.ceil(n / rows))));
  return node;
}

// ---------------------------------------------------------------------
// props
// ---------------------------------------------------------------------

/** A fish with a number on its side. `hat` swaps the fin for a propeller hat;
 *  `sunk` turns it belly up, with the number still the right way round.
 *  `right` makes it face right instead of left. */
export function fish(value, fill = Y, { hat = false, sunk = false, right = false } = {}) {
  const text = value == null ? '' : String(value);
  const t = svgEl('text', {
    x: '102', y: '66', 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: K,
    'font-size': String(Math.min(62, Math.round(138 / Math.max(1, text.length)))), class: 'pp-fish-num',
  }, text);
  const body = [
    hat ? [
      path('M64 26 C66 -8 128 -8 130 26 Z', R, K, 7), path('M97 2 V-20', 'none', K, 8),
      svgEl('g', { class: 'pp-prop' }, path('M95 -20 C73 -30 57 -28 51 -20 C59 -12 77 -12 95 -18 Z M99 -20 C121 -30 137 -28 143 -20 C135 -12 117 -12 99 -18 Z', K, K, 3)),
    ] : path('M84 22 C96 2 124 4 134 22 Z', fill, K, 7),
    path('M160 62 C176 44 196 30 212 26 C204 48 204 78 212 100 C196 96 176 82 160 66 Z', fill, K, 7),
    path('M8 64 C22 32 58 18 96 18 C136 18 164 42 174 64 C164 86 136 110 96 110 C58 110 22 96 8 64 Z', fill, K, 7),
    sunk ? path('M33 47 L47 61 M47 47 L33 61', 'none', K, 5) : [circle(40, 54, 9, W, K, 4), circle(38, 55, 3.6, K)],
    path('M20 78 C28 80 34 78 38 74', 'none', K, 5),
  ];
  return svgEl('svg', { viewBox: hat ? '0 -34 220 160' : '0 0 220 126', class: 'pp-fish', 'aria-hidden': 'true' },
    svgEl('g', sunk ? { transform: 'translate(0 126) scale(1 -1)' } : right ? { transform: 'translate(220 0) scale(-1 1)' } : null, ...body.flat()),
    t);
}

/** Smart Mouth's picture for the game picker. With `hat`, it hosts the lesson. */
export function bigMouth({ hat = false } = {}) {
  const teeth = [38, 60, 82, 104, 126, 148].map((x, i) => path(
    `M${x} 30 H${x + 20} V${i % 2 ? 48 : 54} C${x + 20} ${i % 2 ? 60 : 66} ${x} ${i % 2 ? 60 : 66} ${x} ${i % 2 ? 48 : 54} Z`,
    i === 3 ? '#FFC42E' : '#FFFBF0', '#3A0620', 3));
  return svgEl('svg', { viewBox: hat ? '-8 -52 222 178' : '0 0 206 126', 'aria-hidden': 'true' },
    hat ? [
      path('M66 12 C68 -26 138 -26 140 12 Z', Y, K, 7), path('M103 -18 V-38', 'none', K, 8),
      svgEl('g', { class: 'pp-prop' }, path('M101 -38 C79 -48 63 -46 57 -38 C65 -30 83 -30 101 -36 Z M105 -38 C127 -48 143 -46 149 -38 C141 -30 123 -30 105 -36 Z', K, K, 3)),
    ] : null,
    path('M14 52 C26 6 180 6 192 52 C190 134 16 134 14 52 Z', '#3A0620', K, 26),
    path('M14 52 C26 6 180 6 192 52 C190 134 16 134 14 52 Z', '#3A0620', '#E0123F', 14),
    ...teeth,
    path('M50 102 C64 78 142 78 156 102 C136 116 70 116 50 102 Z', '#FF6F9F'));
}

/** The hat, used small in headers. */
export function logoChip() {
  return el('span', { class: 'pp-logo' },
    el('img', { src: 'icons/logo.svg', alt: 'Jest Fest', width: '200', height: '142' }));
}

/** Round black timer. */
export function clock(api, endsAt) {
  const num = el('span', { role: 'timer' }, '');
  const node = el('div', { class: 'pp-clock', dataset: { countdown: '1' } }, num);
  api.countdown(num, endsAt);
  return node;
}
