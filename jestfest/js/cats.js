// Fish and Slips: every player is a cat in a little boat.
//
// The cats are files in ../cats, one each, so they can be redrawn without
// touching code. They are fetched once and copied into place, because the
// screens rebuild often and images would flicker. The boat, the fish and the
// water are drawn here.

import { svgEl } from './el.js';
import { hash } from './slips.js';
import { deal } from './looks.js';
import { seatOf } from './party.js';

const K = '#141414', SEA = '#2FA8F0';

// [file, name]. 12 cats and 5 boat colors: the first 60 seats all differ.
const FILES = [
  ['fat-cat', 'The Fat Cat'], ['cat-burglar', 'The Cat Burglar'], ['captain', 'The Captain'], ['pirate', 'The Pirate'],
  ['fry-cook', 'The Fry Cook'], ['alley-cat', 'The Alley Cat'], ['cool-cat', 'The Cool Cat'], ['copycat', 'The Copycat'],
  ['scaredy-cat', 'The Scaredy Cat'], ['soaked-cat', 'The Soaked Cat'], ['kitten', 'The Kitten'], ['undercover-cat', 'The Undercover Cat'],
];
/** Every cat there is, for picking one. The file name is what goes over the wire. */
export const CATS = FILES.map(([id, name]) => ({ id, name }));
const IDS = CATS.map((c) => c.id);
const HULLS = ['#FF3B30', '#FFD02E', '#00A651', '#D9B3FF', '#FF9E3D'];
const FISH = ['#FFD02E', '#7BE08E', '#FF9E7A', '#8FD3FF', '#FF9FC6'];

const p = (d, fill = 'none', width = 6, stroke = K) => svgEl('path', { d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });

// ---------------------------------------------------------------------
// loading the drawings
// ---------------------------------------------------------------------

const art = new Map(); // file -> parsed <svg>
const loading = new Map(); // file -> promise

function load(file) {
  if (!loading.has(file)) {
    loading.set(file, fetch(new URL(`../cats/${file}.svg`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error(`cat ${file}: ${r.status}`); return r.text(); })
      .then((text) => { art.set(file, new DOMParser().parseFromString(text, 'image/svg+xml').documentElement); })
      .catch((err) => { console.warn('[cats]', err); loading.delete(file); })); // try again next time it's drawn
  }
  return loading.get(file);
}
for (const file of IDS) load(file);

/** The cat's drawing as a <g>. Fills itself in if it hasn't loaded yet. */
function drawing(file) {
  const g = svgEl('g', {});
  const fill = () => { const svg = art.get(file); if (svg) for (const n of svg.children) g.appendChild(document.importNode(n, true)); };
  if (art.has(file)) fill(); else load(file).then(fill);
  return g;
}

// ---------------------------------------------------------------------
// who is who
// ---------------------------------------------------------------------

/**
 * Which cat a player is: the one they picked, or else one the room code
 * shuffles out, so it changes each night.
 * @returns {{n: number, seat: number}} n: which cat. seat: decides the boat's color.
 */
export function catOf(code, players, id) {
  if (!players.length) return { n: 0, seat: 0 };
  const seat = seatOf(players, id);
  return { n: deal(players, 'cat', IDS, (s) => (hash(`cats|${code}`) + s * 5) % IDS.length)[seat], seat };
}

export function catName(who) { return CATS[who.n].name; }

/** Just the cat, for buttons and labels. */
export function cat(who) {
  return svgEl('svg', { viewBox: '0 -28 200 232', class: 'fs-cat', 'aria-hidden': 'true' }, drawing(IDS[who.n]));
}

// ---------------------------------------------------------------------
// the boat
// ---------------------------------------------------------------------

function littleFish(x, y, turn, fill) {
  return svgEl('g', { transform: `translate(${x} ${y}) rotate(${turn})` },
    p('M-22 0 C-13 -15 11 -15 19 0 C11 15 -13 15 -22 0 Z M17 0 L31 -11 V11 Z', fill, 5),
    svgEl('circle', { cx: '-11', cy: '-3', r: '3', fill: K }));
}

// Where the catch piles up, in order: low on both sides first, then higher.
const PILE = [[32, 166, -24], [178, 166, 204], [66, 172, 8], [142, 172, 188], [104, 174, -6], [26, 144, 18], [184, 144, 166], [50, 150, -30], [158, 150, 212], [34, 122, -12], [178, 122, 196]];

/** How many fish to draw for a Haul: 10 is a few, 40 or more is a full boat. */
const pileFor = (haul) => (haul > 0 ? Math.min(PILE.length, Math.max(1, Math.round(haul / 3.8))) : 0);

const HULL = 'M6 170 H204 C200 208 178 228 105 228 C32 228 10 208 6 170 Z';
const wave = (y) => {
  const node = p(`M-10 ${y} Q8 ${y - 10} 26 ${y} T62 ${y} T98 ${y} T134 ${y} T170 ${y} T206 ${y} T242 ${y} V270 H-10 Z`, SEA, 5);
  node.setAttribute('class', 'fs-wave');
  return node;
};

/**
 * A player's cat in their boat.
 * @param {{n: number, seat: number}} who  from catOf()
 * @param {{haul?: number, sunk?: boolean}} [opts]  haul fills the boat; sunk flips it
 */
export function boat({ n, seat }, { haul = 0, sunk = false } = {}) {
  const color = HULLS[seat % HULLS.length];
  const who = drawing(IDS[n]);
  const svg = svgEl('svg', { viewBox: '-2 -24 214 262', class: sunk ? 'fs-boat fs-sunk' : 'fs-boat', 'aria-hidden': 'true' });
  if (sunk) {
    who.setAttribute('transform', 'translate(-8 72) rotate(-9 100 100) scale(.8)');
    svg.append(
      svgEl('g', { transform: 'translate(212 322) rotate(180)' }, p(HULL, color), p('M60 214 H150', 'none', 5)),
      who,
      svgEl('g', { transform: 'translate(-2 84) rotate(-9 100 60) scale(.8)' },
        p('M70 40 C60 26 74 16 70 4 C84 8 82 22 92 22 C96 8 90 0 98 -10 C110 2 104 16 112 24 C122 18 120 6 132 6 C128 22 140 28 128 42 C110 32 88 32 70 40 Z', '#00A651')),
      wave(208), littleFish(150, 226, 12, FISH[seat % FISH.length]));
  } else {
    who.setAttribute('transform', 'translate(5 -2)');
    svg.append(who,
      ...PILE.slice(0, pileFor(haul)).reverse().map(([x, y, turn], i) => littleFish(x, y, turn, FISH[(i + seat) % FISH.length])),
      p(HULL, color), p('M6 170 H204 L202 186 H8 Z', '#FFFFFF'), wave(218));
  }
  return svg;
}
