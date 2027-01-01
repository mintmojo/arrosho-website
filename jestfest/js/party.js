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

const DOME = 'M14 122 V104 C14 66 42 42 80 42 C118 42 146 66 146 104 V122 Z', STEM = 'M74 42 V20 H86 V42 Z';
const LEFT = 'M78 16 C52 4 24 4 16 14 C24 26 52 26 78 19 Z', RIGHT = 'M82 16 C108 4 136 4 144 14 C136 26 108 26 82 19 Z';

/** The hat itself. `k` thickens its lines, for when it is drawn small on someone's head. */
function hatParts(i, { sticker = true, k = 1 } = {}) {
  const [c1, c2, c3, c4] = [...SEATS[i % SEATS.length]].map((n) => HATS[n]);
  return [
    // White edge like a sticker, so a red hat still shows on a red stripe.
    sticker ? [path(DOME, W, W, 19), path(STEM, W, W, 15)] : [],
    path(DOME, c1, K, 7 * k),
    path('M80 42 C58 52 50 84 49 122 H80 Z', c2, K, 5 * k),
    path('M80 42 C102 52 110 84 111 122 H80 Z', c3, K, 5 * k),
    path('M80 42 C118 42 146 66 146 104 V122 H111 C110 84 102 52 80 42 Z', c4, K, 5 * k),
    path(DOME, 'none', K, 7 * k),
    path(STEM, K, K, 4),
    svgEl('g', { class: 'pp-prop' },
      sticker ? path(`${LEFT} ${RIGHT}`, W, W, 17) : null,
      path(LEFT, c4, K, 6 * k), path(RIGHT, c1, K, 6 * k), circle(80, 17, 7, K)),
  ].flat();
}

/** Everyone in the lobby is a propeller hat. 32 seats all come out different. */
export function propHat(i) {
  return svgEl('svg', { viewBox: '-2 -6 164 138', class: 'pp-hat', 'aria-hidden': 'true' }, hatParts(i));
}

/** A hat on somebody's head: `x` is its middle, `y` its brim. Hat 0 is the logo's. */
export const wornHat = (x, y, scale, colors = 0) => svgEl('g', { transform: `translate(${x - 80 * scale} ${y - 122 * scale}) scale(${scale})` }, hatParts(colors, { sticker: false, k: 1.35 }));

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

/** A fish with a number on its side. `sunk` turns it belly up, with the number
 *  still the right way round. */
export function fish(value, fill = Y, { sunk = false } = {}) {
  const text = value == null ? '' : String(value);
  const t = svgEl('text', {
    x: '102', y: '66', 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: K,
    'font-size': String(Math.min(62, Math.round(138 / Math.max(1, text.length)))), class: 'pp-fish-num',
  }, text);
  const body = [
    path('M84 22 C96 2 124 4 134 22 Z', fill, K, 7),
    path('M160 62 C176 44 196 30 212 26 C204 48 204 78 212 100 C196 96 176 82 160 66 Z', fill, K, 7),
    path('M8 64 C22 32 58 18 96 18 C136 18 164 42 174 64 C164 86 136 110 96 110 C58 110 22 96 8 64 Z', fill, K, 7),
    sunk ? path('M33 47 L47 61 M47 47 L33 61', 'none', K, 5) : [circle(40, 54, 9, W, K, 4), circle(38, 55, 3.6, K)],
    path('M20 78 C28 80 34 78 38 74', 'none', K, 5),
  ];
  return svgEl('svg', { viewBox: '0 0 220 126', class: 'pp-fish', 'aria-hidden': 'true' },
    svgEl('g', sunk ? { transform: 'translate(0 126) scale(1 -1)' } : null, ...body.flat()),
    t);
}

/** The fish that hosts the Fish and Slips lesson, facing what it says. No blue
 *  in its hat, since it swims on blue. Two mouths are drawn, and
 *  tutorial.css flips between them while it talks. */
export function hostFish() {
  const O = '#FF8A2A', I = '#3A0620';
  return svgEl('svg', { viewBox: '-2 -48 206 176', 'aria-hidden': 'true' },
    path('M44 62 C32 42 18 26 4 20 C-1 42 6 54 14 63 C6 72 0 86 6 108 C20 100 34 84 44 68 Z', O, K, 7),
    path('M14 38 C20 46 26 52 34 57 M16 90 C22 82 28 76 34 71', 'none', K, 4),
    path('M84 108 C88 120 104 124 116 120 C114 114 110 110 106 108 Z', O, K, 6),
    wornHat(112, 23, .54, 15),
    path('M34 65 C48 36 82 15 120 15 C158 15 186 35 194 58 C198 68 196 78 190 85 C176 103 150 114 120 114 C82 114 48 95 34 65 Z', Y, K, 7),
    path('M112 34 C100 50 100 76 112 94', 'none', K, 5),
    path('M84 58 C70 54 58 62 54 72 C62 82 78 84 90 76 C94 70 92 62 84 58 Z', O, K, 5),
    path('M62 72 H76', 'none', K, 4),
    circle(148, 48, 16, W, K, 5), circle(153, 49, 7.5, K), circle(156, 46, 2.6, W),
    svgEl('g', { class: 'fh-shut' }, path('M151 78 C164 91 180 89 190 76', 'none', K, 6)),
    svgEl('g', { class: 'fh-open' },
      path('M148 74 C162 80 180 78 192 69 C194 90 182 104 168 102 C155 100 147 88 148 74 Z', I, K, 6),
      path('M157 95 C161 86 175 85 182 92 C178 98 173 100 168 99 C163 98.5 160 97 157 95 Z', '#FF6F9F')));
}

/** Smart Mouth's picture for the game picker. With `hat`, it hosts the lesson. */
export function bigMouth({ hat = false } = {}) {
  const I = '#3A0620', C = '#FFFBF0', wide = 24.5;
  const inner = 'M27 50 C56 31 150 31 179 50 C176 88 146 106 103 106 C60 106 30 88 27 50 Z';
  // Each tooth hangs from the curve of the lip. The lip goes on top, so they tuck in behind it.
  const teeth = [67, 62, 66, 74, 62, 67].map((y, i) => {
    const a = 29.5 + i * wide, b = a + wide;
    return path(`M${a} 29 H${b} V${y - 9} C${b} ${y + 2} ${a} ${y + 2} ${a} ${y - 9} Z`, i === 3 ? '#FFC42E' : C, I, 3.5);
  });
  return svgEl('svg', { viewBox: hat ? '-8 -52 222 178' : '0 0 206 126', 'aria-hidden': 'true' },
    hat ? wornHat(103, 27, .62) : null,
    path(inner, I),
    ...teeth,
    path('M50 113 C56 75 150 75 156 113 Z', '#FF6F9F', I, 3.5), path('M103 88 V101', 'none', I, 3),
    svgEl('path', {
      d: `M7 50 C22 21 66 5 88 9 C96 10.5 99 15 103 15 C107 15 110 10.5 118 9 C140 5 184 21 199 50 C199 95 158 121 103 121 C48 121 7 95 7 50 Z ${inner}`,
      fill: '#E0123F', 'fill-rule': 'evenodd', stroke: K, 'stroke-width': 6.5, 'stroke-linejoin': 'round',
    }));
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
