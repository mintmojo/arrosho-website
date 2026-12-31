// Smart Mouth: every player is a mouth. 6 shapes in 6 lip colors.

import { svgEl } from './el.js';
import { deal } from './looks.js';
import { seatOf } from './party.js';

export const LIPS = ['#E0123F', '#8A1BD1', '#0B7A6B', '#1D3FD1', '#B0245F', '#7A1030'];
export const LIP_NAMES = ['red', 'purple', 'green', 'blue', 'pink', 'dark red'];
const INK = '#3A0620', TOOTH = '#FFFBF0', TONGUE = '#FF6F9F';
const path = (d, fill, stroke, width) => svgEl('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
});
const SHAPES = [
  (c) => [path('M20 40 C40 14 100 14 120 40 C116 86 24 86 20 40 Z', INK, c, 11), path('M36 34 H104 V46 H36 Z', TOOTH), path('M44 68 C54 54 86 54 96 68 C84 78 56 78 44 68 Z', TONGUE)],
  (c) => [path('M16 46 C40 30 100 30 124 46 C100 66 40 66 16 46 Z', TOOTH, c, 11), path('M16 47 H124 M46 36 V58 M70 34 V60 M94 36 V58', 'none', INK, 4)],
  (c) => [path('M44 44 C44 14 96 14 96 44 C96 82 44 82 44 44 Z', INK, c, 12), path('M54 62 C60 52 80 52 86 62 C80 74 60 74 54 62 Z', TONGUE)],
  (c) => [path('M18 34 C50 44 90 44 122 34 C116 80 24 80 18 34 Z', INK, c, 11), path('M58 42 H70 V58 H58 Z M71 42 H83 V58 H71 Z', TOOTH)],
  (c) => [path('M22 38 C50 24 90 24 118 38 C104 62 36 62 22 38 Z', INK, c, 11), path('M62 48 C62 40 90 40 90 48 V74 C90 90 62 90 62 74 Z', TONGUE, INK, 4)],
  (c) => [path('M20 44 C46 74 94 74 120 44 C96 54 44 54 20 44 Z', INK, c, 11)],
];
const SHAPE_NAMES = ['Big laugh', 'Gritted teeth', 'Gasp', 'Buck teeth', 'Tongue out', 'Smile'];
const SHUT = (c) => [path('M24 50 C52 46 88 46 116 50', 'none', c, 13)];

// Mouth n is shape n / 6 in lip color n % 6. The ids go over the wire.
export const MOUTHS = SHAPES.flatMap((_, s) => LIPS.map((__, c) => ({ id: `mouth-${s}-${c}`, name: `${SHAPE_NAMES[s]}, ${LIP_NAMES[c]}` })));
const IDS = MOUTHS.map((m) => m.id);

/** Without picking, neighbors differ in both shape and color. 36 seats all differ. */
const usual = (seat) => (seat % 6) * 6 + (seat + Math.floor(seat / 6)) % 6;

/** Which mouth a player has. */
export function mouthOf(players, id) {
  return players.length ? deal(players, 'mouth', IDS, usual)[seatOf(players, id)] : 0;
}

/** Draws mouth `n`. `shut` is for people who are done writing or voting. */
export function mouth(n, shut = false) {
  return svgEl('svg', { viewBox: '0 0 140 92', 'aria-hidden': 'true' }, ...(shut ? SHUT : SHAPES[Math.floor(n / 6)])(LIPS[n % 6]));
}
