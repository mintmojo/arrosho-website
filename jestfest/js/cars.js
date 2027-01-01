// Potholes: every player is a car, and a traffic cone in a propeller hat
// runs the show. Only the cone gets a hat. Drawing only, no game state.

import { svgEl } from './el.js';
import { wornHat } from './party.js';

const K = '#141414', W = '#FFFFFF', GLASS = '#CFEFFF';
const path = (d, fill, width = 6, stroke = K) => svgEl('path', { d, fill, stroke: width ? stroke : null, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
const circle = (cx, cy, r, fill, width = 6) => svgEl('circle', { cx, cy, r, fill, stroke: width ? K : null, 'stroke-width': width });

const PAINT = ['#FF3B30', '#1F9BF0', '#FFD02E', '#FF8FCB', '#A45CF0', '#FF8A2A', '#FFFFFF', '#17C3B2'];
const BODIES = [
  (c) => [ // sedan
    path('M8 94 C6 76 18 70 38 67 L54 46 C57 42 61 40 67 40 H102 C108 40 112 42 116 46 L134 67 C154 69 163 76 162 94 V102 H8 Z', c),
    path('M51 66 L62 51 H81 V66 Z M90 51 H106 L119 66 H90 Z', GLASS, 5)],
  (c) => [ // van
    path('M8 100 V36 C8 28 13 24 21 24 H118 C126 24 131 28 135 35 L148 62 C158 65 163 70 163 80 V102 H8 Z', c),
    path('M22 38 H52 V60 H22 Z M62 38 H92 V60 H62 Z M102 38 H122 L134 60 H102 Z', GLASS, 5)],
  (c) => [ // pickup
    path('M8 66 H76 V42 C76 35 81 32 88 32 H120 C127 32 131 35 134 41 L145 64 C157 66 163 72 163 82 V102 H8 Z', c),
    path('M88 44 H118 L128 63 H88 Z', GLASS, 5), path('M20 78 H64', 'none', 5)],
  (c) => [ // bug
    path('M8 98 C6 80 14 72 30 70 C36 44 56 30 84 30 C112 30 132 44 138 70 C156 72 164 80 162 98 V102 H8 Z', c),
    path('M47 66 C51 51 62 44 79 43 V66 Z M89 43 C106 44 117 51 121 66 H89 Z', GLASS, 5)],
];

const wheel = (x) => [circle(x, 102, 16, K, 0), circle(x, 102, 7, W, 0)];

function parts(seat) {
  // Neighbors differ in both body and paint, and 32 seats all come out different.
  const paint = PAINT[(seat + Math.floor(seat / 8) * 3) % 8];
  return [...BODIES[seat % 4](paint), circle(155, 84, 6, '#FFF3B0', 4), ...wheel(42), ...wheel(128)];
}

export function car(seat) {
  return svgEl('svg', { viewBox: '0 16 170 104', class: 'ph-car', 'aria-hidden': 'true' }, ...parts(seat));
}

/** Your car in your rut: it sinks a little deeper with every loss. */
export function rutCar(seat, n, x) {
  const deep = Math.min(1, n / Math.max(1, x));
  return svgEl('svg', { viewBox: '0 -2 240 142', class: 'ph-rutcar', 'aria-hidden': 'true' },
    svgEl('ellipse', { cx: 120, cy: 106, rx: n ? 104 : 0, ry: 17, fill: K }),
    svgEl('g', { transform: `translate(35 ${-10 + deep * 50}) rotate(${n ? 6 : 0} 85 100)` }, ...parts(seat)),
    // the near edge of the hole, in front of the car
    path(n ? 'M-6 108 H16 C34 126 206 126 224 108 H246 V150 H-6 Z' : 'M-6 108 H246 V150 H-6 Z', '#4A4D57'),
    path('M12 131 H50 M96 131 H142 M188 131 H226', 'none', 6, '#FFD02E'));
}

/** The traffic cone. It hosts the lesson, and its mouth flaps while it talks. */
export function cone() {
  const O = '#FF6A1F';
  return svgEl('svg', { viewBox: '-4 -46 188 190', 'aria-hidden': 'true' },
    path('M8 116 H172 C176 116 178 119 178 123 V132 C178 136 175 139 171 139 H9 C5 139 2 136 2 132 V123 C2 119 4 116 8 116 Z', O),
    path('M72 20 C74 13 106 13 108 20 L146 118 H34 Z', O),
    path('M63 43 H117 L127 69 H53 Z', W, 5),
    path('M42 97 H138 L146 118 H34 Z', W, 5),
    path('M72 20 C74 13 106 13 108 20 L146 118 H34 Z', 'none'),
    circle(74, 56, 12, W, 5), circle(106, 56, 12, W, 5), circle(77, 57, 5.5, K, 0), circle(109, 57, 5.5, K, 0),
    svgEl('g', { class: 'fh-shut' }, path('M72 82 C82 91 98 91 108 82', 'none')),
    svgEl('g', { class: 'fh-open' }, path('M68 78 C80 83 100 83 112 78 C111 98 102 106 90 106 C78 106 69 98 68 78 Z', '#3A0620', 5), path('M78 101 C82 93 98 93 102 101 C97 106 83 106 78 101 Z', '#FF6F9F', 0)),
    wornHat(90, 22, 0.5, 2));
}
