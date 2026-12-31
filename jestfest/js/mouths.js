// Smart Mouth: every player is a mouth. 6 shapes in 6 lip colors.

import { svgEl } from './el.js';
import { deal } from './looks.js';
import { seatOf } from './party.js';

export const LIPS = ['#E0123F', '#8A1BD1', '#0B7A6B', '#1D3FD1', '#F0509E', '#7A1030'];
export const LIP_NAMES = ['red', 'purple', 'green', 'blue', 'pink', 'dark red'];
const INK = '#3A0620', TOOTH = '#FFFBF0', TONGUE = '#FF6F9F';
const path = (d, fill, stroke, width) => svgEl('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
});
const line = (d, width = 3) => path(d, 'none', INK, width);
// Lips are a ring laid over the teeth, so teeth always tuck in behind them.
const lips = (outer, inner, c) => svgEl('path', {
  d: `${outer} ${inner}`, fill: c, 'fill-rule': 'evenodd', stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round',
});
const SHAPES = [
  (c) => { // Big laugh
    const inn = 'M25 33 C46 25 94 25 115 33 C112 58 94 71 70 71 C46 71 28 58 25 33 Z';
    return [path(inn, INK), path('M18 20 H122 V38 C100 47 40 47 18 38 Z', TOOTH, INK, 3), line('M41 22 V42 M55 22 V44 M70 22 V45 M85 22 V44 M99 22 V42', 2.5),
      path('M36 76 C38 48 102 48 104 76 Z', TONGUE, INK, 3), line('M70 60 V71', 2.5),
      lips('M9 31 C20 13 46 5 60 9 C65 10.5 67 13 70 13 C73 13 75 10.5 80 9 C94 5 120 13 131 31 C131 64 105 86 70 86 C35 86 9 64 9 31 Z', inn, c)];
  },
  (c) => { // Gritted teeth
    const inn = 'M22 45 C24 33 44 29 70 29 C96 29 116 33 118 45 C116 59 96 64 70 64 C44 64 24 59 22 45 Z';
    return [path('M16 24 H124 V70 H16 Z', TOOTH), line('M16 46.5 H124 M38 26 V68 M54 26 V68 M70 26 V68 M86 26 V68 M102 26 V68'),
      lips('M7 45 C9 24 40 12 60 15 C65 16 67 18 70 18 C73 18 75 16 80 15 C100 12 131 24 133 45 C131 68 102 79 70 79 C38 79 9 68 7 45 Z', inn, c)];
  },
  (c) => { // Gasp
    const inn = 'M47 47 C47 31 56 23 70 23 C84 23 93 31 93 47 C93 64 84 73 70 73 C56 73 47 64 47 47 Z';
    return [path(inn, INK), path('M42 16 H98 V32 C86 38 54 38 42 32 Z', TOOTH, INK, 3), line('M70 18 V36 M57 18 V35 M83 18 V35', 2.5), path('M46 78 C48 50 92 50 94 78 Z', TONGUE, INK, 3),
      lips('M31 47 C31 23 46 5 61 7 C66 7.5 67 10 70 10 C73 10 74 7.5 79 7 C94 5 109 23 109 47 C109 72 93 87 70 87 C47 87 31 72 31 47 Z', inn, c)];
  },
  (c) => { // Buck teeth
    const inn = 'M26 34 C48 41 92 41 114 34 C109 56 92 65 70 65 C48 65 31 56 26 34 Z';
    return [path(inn, INK),
      lips('M7 25 C9 13 25 18 34 20 C46 22.5 54 18 62 19.5 C66 20.3 67 22 70 22 C73 22 74 20.3 78 19.5 C86 18 94 22.5 106 20 C115 18 131 13 133 25 C134 58 106 80 70 80 C34 80 6 58 7 25 Z', inn, c),
      path('M48 38.5 C55 39.3 62 39.5 70 39.5 V64 C70 72 49 72 48.5 64 Z', TOOTH, INK, 4), path('M92 38.5 C85 39.3 78 39.5 70 39.5 V64 C70 72 91 72 91.5 64 Z', TOOTH, INK, 4)];
  },
  (c) => { // Tongue out
    const inn = 'M25 32 C46 25 94 25 115 32 C108 49 92 54 70 54 C48 54 32 49 25 32 Z';
    return [path(inn, INK), path('M27 22 H113 V33 C96 39 44 39 27 33 Z', TOOTH, INK, 3), line('M41 24 V35 M55 24 V37 M70 24 V38 M85 24 V37 M99 24 V35', 2.5),
      lips('M9 30 C20 13 46 5 60 9 C65 10.5 67 13 70 13 C73 13 75 10.5 80 9 C94 5 120 13 131 30 C127 56 102 69 70 69 C38 69 13 56 9 30 Z', inn, c),
      path('M48 52 C52 43 88 43 92 52 C95 64 94 71 91 77 C86 90 54 90 49 77 C46 71 45 64 48 52 Z', TONGUE, INK, 4), line('M70 53 V72', 3)];
  },
  (c) => [ // Smile
    path('M8 31 C10 19 25 24 34 27 C46 31 54 25 62 26.5 C66 27.3 67 29 70 29 C73 29 74 27.3 78 26.5 C86 25 94 31 106 27 C115 24 130 19 132 31 C128 60 104 75 70 75 C36 75 12 60 8 31 Z', c, INK, 4.5),
    line('M20 34 C40 54 100 54 120 34', 5)],
];
const SHAPE_NAMES = ['Big laugh', 'Gritted teeth', 'Gasp', 'Buck teeth', 'Tongue out', 'Smile'];
const SHUT = (c) => [
  path('M14 47 C28 34 50 30 61 34 C65 35.5 67 37 70 37 C73 37 75 35.5 79 34 C90 30 112 34 126 47 C110 63 92 67 70 67 C48 67 30 63 14 47 Z', c, INK, 4.5),
  line('M22 48 C46 52 58 47 70 49 C82 47 94 52 118 48', 4)];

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
