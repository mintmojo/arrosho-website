// Fish and Slips: what a Slip actually is. A bribe, drawn and named, and a
// different one every time.
//
// The pick is worked out from things the TV and every phone already know (room
// code, points so far, round, seat), so they always agree without the server
// being involved. To add a bribe: one line in BRIBES and one drawing in ART.

import { svgEl } from './el.js';

const K = '#141414', W = '#FFFFFF', FRY = '#FFD02E', GOLD = '#FFC42E', RED = '#FF3B30', BLUE = '#2FA8F0', GREEN = '#7BE08E', PAPER = '#F3F1EA';

const p = (d, fill = 'none', width = 5, stroke = K) => svgEl('path', { d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
const c = (cx, cy, r, fill, width = 5) => svgEl('circle', { cx, cy, r, fill, stroke: width ? K : 'none', 'stroke-width': width });
const word = (x, y, size, text, fill = K, turn = 0) => svgEl('text', {
  x, y, fill, 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'pp-fish-num', transform: `rotate(${turn} ${x} ${y})`,
}, text);
/** A thick outlined squiggle. */
const rope = (d, fill, width) => [p(d, 'none', width + 9), p(d, 'none', width, fill)];

const stick = (fill) => [p('M20 62 L50 10 L63 17 L33 70 Z', fill), p('M41 45 L51 27', 'none', 4)];

const ART = {
  regular: () => stick(FRY),
  crinkle: () => [p('M18 60 L24 56 L22 48 L31 45 L29 36 L38 33 L36 24 L45 21 L44 12 L52 9 L64 16 L63 25 L55 28 L56 37 L48 40 L49 49 L41 52 L41 61 L33 64 L31 70 Z', FRY)],
  curly: () => rope('M24 66 C8 50 20 28 40 30 C58 32 56 54 40 52 C28 50 32 38 42 40 M56 44 C70 34 66 16 52 12', FRY, 9),
  waffle: () => [p('M12 42 C10 22 26 10 44 12 C62 14 72 28 68 46 C64 64 48 72 32 68 C20 64 13 54 12 42 Z', FRY),
    ...[[30, 28], [48, 28], [24, 44], [40, 44], [56, 44], [34, 58], [50, 58]].map(([x, y]) => p(`M${x - 4} ${y} L${x} ${y - 5} L${x + 4} ${y} L${x} ${y + 5} Z`, K, 2))],
  tot: () => [p('M16 46 C12 34 22 24 34 22 L52 18 C66 16 72 30 68 42 C66 50 60 52 52 54 L32 58 C24 60 18 54 16 46 Z', '#E8A33D'), ...[[32, 36], [44, 30], [40, 44], [56, 38], [27, 47]].map(([x, y]) => c(x, y, 2.6, K, 0))],
  golden: () => [...stick(GOLD), p('M14 18 V32 M7 25 H21 M66 44 V56 M60 50 H72 M30 10 V16 M27 13 H33', 'none', 4)],

  cone: () => [p('M22 34 L16 10 L26 7 L32 32 M34 32 L36 4 L46 5 L46 32 M48 32 L58 8 L67 12 L58 34', FRY),
    p('M12 28 L68 28 L44 76 L36 76 Z', PAPER), p('M24 38 H56 M28 46 H52 M33 54 H47', 'none', 3)],
  dock: () => [p('M36 42 H44 V70 H36 Z', '#C98B4B'), p('M12 8 H68 V44 H12 Z', BLUE), word(40, 27, 30, 'P', W), p('M4 70 C12 62 20 78 28 70 S44 62 52 70 S68 78 76 70', 'none', 5, '#1F4FE0')],
  order: () => [p('M18 6 H62 V72 L55 66 L48 72 L40 66 L32 72 L25 66 L18 72 Z', W), p('M26 17 H54 M26 26 H46', 'none', 3), word(40, 46, 17, 'PAID', RED, -14)],
  poker: () => [c(40, 40, 31, RED), p('M40 9 V20 M40 60 V71 M9 40 H20 M60 40 H71 M18 18 L26 26 M54 54 L62 62 M62 18 L54 26 M26 54 L18 62', 'none', 7, W), c(40, 40, 17, W, 5), p('M30 40 C34 33 44 33 48 40 C44 47 34 47 30 40 Z M48 40 L53 35 V45 Z', BLUE, 3)],
  permission: () => [p('M16 6 H64 V74 H16 Z', W), p('M24 18 H56 M24 27 H56 M24 36 H44', 'none', 3), p('M24 60 C28 50 32 66 36 56 C40 50 42 64 50 56', 'none', 4, '#1F4FE0'), p('M57 60 C49 53 53 47 57 51 C61 47 65 53 57 60 Z', RED, 3)],
  tartar: () => [p('M20 14 L60 8 L66 66 L26 72 Z', W), p('M21 25 L61 19 M25 62 L65 56', 'none', 4), word(43, 36, 9, 'TARTAR', K, -8), c(44, 48, 4.5, GREEN, 3)],
  pink: () => [p('M16 8 H64 V72 H16 Z', '#FF9FC6'), word(40, 28, 19, 'BYE'), p('M26 46 H54 M26 56 H46', 'none', 3)],
  license: () => [p('M6 18 H74 V64 H6 Z', '#BFE6FF'), p('M13 27 H33 V50 H13 Z', W, 4), p('M18 38 C22 32 28 32 31 38 C28 44 22 44 18 38 Z', FRY, 3), p('M42 30 H66 M42 40 H60', 'none', 4), word(48, 55, 11, 'LEGIT', RED, -5)],
  donut: () => [c(40, 40, 30, '#E8A33D'), p('M14 40 C12 22 26 14 40 14 C56 14 68 24 66 40 C62 48 58 42 54 50 C48 56 44 48 38 54 C30 58 28 48 22 50 C17 50 14 46 14 40 Z', '#FF9FC6', 3), c(40, 38, 9, W, 4), p('M24 28 L28 24 M52 24 L56 28 M24 40 L22 36 M56 38 L60 36', 'none', 4, '#1F4FE0')],
  pearl: () => [p('M14 42 C2 30 12 18 20 20 C20 8 34 4 40 11 C46 4 60 8 60 20 C68 18 78 30 66 42 Z', '#FF9FC6'), p('M26 22 L33 40 M40 14 V40 M54 22 L47 40', 'none', 3), p('M8 44 H72 C70 62 56 72 40 72 C24 72 10 62 8 44 Z', '#D9B3FF'), p('M24 58 L28 66 M40 60 V70 M56 58 L52 66', 'none', 3), c(40, 42, 10, W, 4)],
  coupon: () => [p('M6 22 H74 V34 C67 35 67 46 74 47 V60 H6 V47 C13 46 13 35 6 34 Z', GREEN), word(40, 34, 17, 'FREE'), word(40, 50, 12, 'FRIES')],
  tickets: () => [p('M20 12 L70 24 L63 50 L13 38 Z', '#FF9E7A'), p('M8 34 H62 V62 H8 Z', FRY), p('M22 48 C27 40 37 40 41 48 C37 56 27 56 22 48 Z M41 48 L49 42 V54 Z', BLUE, 3)],
};

const BRIBES = [
  ['a French fry', 'regular'], ['a curly fry', 'curly'], ['a waffle fry', 'waffle'], ['a crinkle-cut fry', 'crinkle'],
  ['a tater tot', 'tot'], ['a golden fry', 'golden'], ['a cone of fries', 'cone'], ['a coupon for free fries', 'coupon'],
  ['the best parking spot at the dock', 'dock'], ['an order slip that says “already paid”', 'order'], ['a poker chip', 'poker'],
  ['a permission slip from its mom', 'permission'], ['extra tartar sauce', 'tartar'], ['a pink slip for everyone else', 'pink'],
  ['a fake fishing license', 'license'], ['a donut', 'donut'], ['a pearl', 'pearl'], ['two tickets to the aquarium', 'tickets'],
];

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * The bribe one player has this round.
 * @param {{code: string, players: any[]}} api
 * @param {string} playerId
 * @param {number} round  index of the round, from 0
 * @returns {{name: string, icon: () => SVGElement}}
 */
export function bribeFor(api, playerId, round) {
  const points = api.players.reduce((sum, q) => sum + (q.brTotal || 0), 0); // changes after each game
  const seat = Math.max(0, api.players.findIndex((q) => q.id === playerId));
  // 5 shares no factor with 18, so the first 18 seats never match in one round.
  // Keep that true if the list changes length.
  const [name, art] = BRIBES[(hash(`${api.code}|${points}|${round}`) + seat * 5) % BRIBES.length];
  return { name, icon: () => picture(art) };
}

export function picture(art) {
  return svgEl('svg', { viewBox: '0 0 80 80', class: 'fs-bribe', 'aria-hidden': 'true' }, ART[art]());
}

/** Every bribe, for checking the drawings side by side. */
export const ALL = BRIBES;
