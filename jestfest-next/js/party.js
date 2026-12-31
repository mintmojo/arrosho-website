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

const SKINS = [Y, '#8FD3FF', '#7BE08E', '#FF9E7A', '#D9B3FF', W, '#FF9FC6', '#5FE0D0'];
const HATS = [R, Y, B, G];
const EYES = [[53, 89], [47, 83], [50, 86], [53, 83], [47, 86]];
const MOUTHS = [
  () => path('M52 116 C58 128 78 128 84 116 Z', K, K, 5),
  () => path('M54 120 H82', 'none', K, 5),
  () => path('M62 120 C62 110 74 110 74 120 C74 130 62 130 62 120 Z', K, K, 5),
  () => path('M52 118 C60 126 76 126 84 114', 'none', K, 5),
];

/** The character for seat `i`. 32 seats all come out different. */
export function blob(i) {
  const lap = Math.floor(i / SKINS.length);
  const skin = SKINS[i % SKINS.length];
  let hat = HATS[(i + lap) % HATS.length];
  if (hat === skin) hat = HATS[(i + lap + 2) % HATS.length];
  const [l, r] = EYES[(i + lap) % EYES.length];
  return svgEl('svg', { viewBox: '0 0 136 146', class: 'pp-blob', 'aria-hidden': 'true' },
    path('M14 150 V92 C14 62 38 44 68 44 C98 44 122 62 122 92 V150 Z', skin, K, 7),
    path('M22 74 C24 42 44 30 68 30 C92 30 112 42 114 74 C84 64 52 64 22 74 Z', hat, K, 7),
    path('M64 30 V14 H72 V30', K),
    svgEl('g', { class: 'pp-prop' },
      path('M66 14 C44 4 28 6 22 14 C30 22 48 22 66 16 Z M70 14 C92 4 108 6 114 14 C106 22 88 22 70 16 Z', K)),
    circle(50, 92, 11, W, K, 5), circle(86, 92, 11, W, K, 5),
    circle(l, 93, 4.5, K), circle(r, 93, 4.5, K),
    MOUTHS[(i + lap) % MOUTHS.length]()
  );
}

/** Seat number of a player, so their character is the same on every screen. */
export function seatOf(players, id) {
  return Math.max(0, players.findIndex((p) => p.id === id));
}

const met = new Set(); // who has already popped in, so re-renders don't replay it

/**
 * Everyone in the room, standing along the bottom of the TV.
 * @param {any[]} players  in seat order
 * @param {{chip?: (p:any)=>(string|number|null), best?: (p:any)=>boolean, note?: (p:any)=>(string|null), name?: (p:any)=>string, chipClass?: string}} [opts]
 */
export function crowd(players, { chip, best, note, name, chipClass = '' } = {}) {
  const n = players.length;
  const rows = n > 10 ? 2 : 1;
  const node = el('div', { class: 'pp-crowd', dataset: { rows: String(rows), tight: String(n > 8) } },
    players.map((p, i) => {
      const fresh = !met.has(p.id);
      met.add(p.id);
      const value = chip ? chip(p) : null;
      const said = note ? note(p) : null;
      const body = el('div', { class: 'pp-body' }, blob(i));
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
 *  `sunk` turns it belly up, with the number still the right way round. */
export function fish(value, fill = Y, { hat = false, sunk = false } = {}) {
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
    svgEl('g', sunk ? { transform: 'translate(0 126) scale(1 -1)' } : null, ...body.flat()),
    t);
}

/** Smart Mouth's picture for the game picker. */
export function bigMouth() {
  const teeth = [38, 60, 82, 104, 126, 148].map((x, i) => path(
    `M${x} 30 H${x + 20} V${i % 2 ? 48 : 54} C${x + 20} ${i % 2 ? 60 : 66} ${x} ${i % 2 ? 60 : 66} ${x} ${i % 2 ? 48 : 54} Z`,
    i === 3 ? '#FFC42E' : '#FFFBF0', '#3A0620', 3));
  return svgEl('svg', { viewBox: '0 0 206 126', 'aria-hidden': 'true' },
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
