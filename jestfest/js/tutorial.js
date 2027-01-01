// Jest Fest: how-to-play lessons on the TV, shown before a game starts.
//
// Runs entirely on the Display, before `start` is sent, so no game timer is
// ticking and people can still join while it plays. It is an overlay outside
// #app, so the lobby rebuilding underneath never restarts it.
//
// Every number shown here follows the real rules (jestfest-relay/src/games/*).
// If a rule or a score changes there, change it here too.

import { el } from './el.js';
import { fish, bigMouth, hostFish, seatOf } from './party.js';
import { car, cone, rutCar } from './cars.js';
import { boat, catOf } from './cats.js';
import { picture } from './slips.js';
import { mouth, mouthOf } from './mouths.js';

const GOLD = '#FFD02E', GREY = '#C9D3DA', GREEN = '#7BE08E', PINK = '#FF9FC6';

// ---------------------------------------------------------------------
// pieces. `d` is always "seconds into the step". Everything is written in its
// finished position and animated in, so reduced motion just shows the end.
// ---------------------------------------------------------------------

const at = (d, node) => { node.style.setProperty('--d', `${d}s`); return node; };
const pop = (d, ...kids) => at(d, el('div', { class: 'tt-pop' }, ...kids));

function person(p, d, ...extra) {
  return at(d, el('div', { class: 'tt-person tt-pop' }, ...extra, el('div', { class: 'tt-face' }, p.art({ haul: p.haul })), el('b', {}, p.name)));
}

function phone(prompt, typed, button, { big = false } = {}) {
  return el('div', { class: 'tt-phone tt-pop' },
    el('div', { class: 'tt-q' }, prompt),
    el('div', { class: big ? 'tt-box tt-num' : 'tt-box' }, at(1.3, el('span', { class: 'tt-type' }, typed))),
    at(2.9, el('div', { class: 'tt-lock' }, button)));
}

function answer(p, text, side, d) {
  return at(d, el('div', { class: 'tt-answer tt-pop', dataset: { side } },
    el('div', { class: 'tt-face' }, p.art()), el('span', {}, text)));
}

/** A cast: the fish, whose it is, and what becomes of it. */
function cast(p, value, d, { won, out, slip, was } = {}) {
  const end = out != null ? 'out' : won != null ? 'won' : 'none';
  const node = at(d, el('div', { class: 'tt-cast tt-pop', dataset: { end } },
    el('div', { class: 'tt-fishes' }, fish(value, was || GREEN), end === 'none' ? null : fish(value, end === 'won' ? GOLD : GREY, { sunk: end === 'out' }), slip ? picture('cone') : null),
    el('span', { class: 'pp-pill' }, el('span', {}, p.name), slip ? el('em', {}, 'Slip') : null)));
  node.style.setProperty('--then', `${out ?? won ?? 0}s`);
  return node;
}

/** A Haul that changes from one number to another. */
function haul(p, from, to, d, note) {
  const node = el('div', { class: 'tt-haul' },
    el('div', { class: 'tt-face' }, p.art({ haul: to })),
    el('div', {}, el('b', {}, p.name),
      el('div', { class: 'tt-count' }, at(d, el('span', { class: 'tt-old' }, String(from))), at(d, el('span', { class: 'tt-new' }, String(to))), el('small', {}, 'fish')),
      note ? at(d, el('div', { class: 'tt-note tt-pop' }, note)) : null));
  return node;
}

/** A boat going over at `then` seconds. */
function capsize(p, d, then) {
  const node = at(d, el('div', { class: 'tt-flip tt-pop' }, p.art({ haul: 10 }), p.art({ sunk: true })));
  node.style.setProperty('--then', `${then}s`);
  return node;
}

const row = (...kids) => el('div', { class: 'tt-row' }, ...kids);
const stack = (...kids) => el('div', { class: 'tt-stack' }, ...kids);
/** Potholes: the prompt, with its hole or with an answer in it. */
const hole = (text) => el('div', { class: 'ph-sign' }, el('h2', {}, 'Grandma’s secret to a long life: ', text ? el('mark', {}, text) : el('span', { class: 'ph-blank' }), '.'));
const white = (text) => el('div', { class: 'ph-card tt-pop' }, text);
const winner = (p) => row(person({ ...p, haul: 45 }, 0.2, at(0.9, el('div', { class: 'tt-prize tt-pop' }, '+1 Bragging Right'))));

// ---------------------------------------------------------------------
// the lessons
// ---------------------------------------------------------------------

const LESSONS = {
  kwiplash: {
    title: 'Smart Mouth',
    host: () => bigMouth({ hat: true }),
    who: (code, people, id) => { const n = mouthOf(people, id); return () => mouth(n); }, // the same characters the game uses
    steps: [
      { say: "Your phone gives you a prompt. Write something funny.", ms: 6500,
        scene: () => row(phone('A rejected crayon color', 'Dentist beige', 'Lock it in')) },
      { say: 'Somebody else got the same prompt. So it’s a fight.', ms: 6000,
        scene: ([a, b]) => stack(
          pop(0.1, el('div', { class: 'tt-prompt pp-card' }, 'A rejected crayon color')),
          row(answer(a, 'Dentist beige', 'left', 0.7), at(1.2, el('div', { class: 'fs-vs tt-pop' }, 'vs')), answer(b, 'Regret', 'right', 1.6))) },
      { say: 'Everyone else votes. Each vote is worth 100 points.', sub: 'Get every single vote for a bonus. Round 2 pays double.', ms: 8000,
        scene: ([a, b, c, d, e, f]) => row(
          stack(answer(a, 'Dentist beige', 'left', 0),
            row(...[c, d, e].map((p, i) => person(p, 0.9 + i * 0.5)), pop(2.8, el('div', { class: 'tt-points' }, '+300')))),
          stack(answer(b, 'Regret', 'right', 0),
            row(person(f, 2.1), pop(2.8, el('div', { class: 'tt-points' }, '+100'))))) },
      { say: 'Last round, everyone gets the same prompt. Give your favorites a medal.', ms: 7500,
        scene: () => row(...[['Gold', 300, '#FFC42E'], ['Silver', 150, '#D5DEE5'], ['Bronze', 50, '#E0915A']].map(([name, pts, color], i) =>
          at(0.5 + i * 0.7, el('div', { class: 'tt-medal tt-pop', style: { background: color } }, el('b', {}, String(pts)), name)))) },
      { say: 'Most points at the end wins. No pressure.', ms: 5000, scene: ([a]) => winner(a) },
    ],
  },

  'fish-and-slips': {
    title: 'Fish and Slips',
    who: (code, people, id) => { const me = catOf(code, people, id); return (opts) => boat(me, opts); },
    host: hostFish,
    steps: [
      { say: 'Everyone starts with 10 fish. That’s your Haul.', ms: 5500,
        scene: (cast) => row(...cast.slice(0, 4).map((p, i) => person({ ...p, haul: 10 }, 0.3 + i * 0.35, el('div', { class: 'tt-ten' }, '10')))) },
      { say: 'Each round you bid for the Market. Write your cast in secret.', sub: 'Any number you like, even more fish than you have.', ms: 8000,
        scene: () => row(pop(0.1, el('div', { class: 'tt-market' }, fish(10), el('span', { class: 'pp-pill' }, 'fish in the Market'))), phone('How many fish?', '10', 'Lock in cast', { big: true })) },
      { say: 'The biggest cast wins the Market.', ms: 5500,
        scene: ([a, b, c]) => row(cast(a, 10, 0.3, { won: 1.9 }), cast(b, 9, 0.7), cast(c, 4, 1.1)) },
      { say: 'But the winner pays a Toll to second place: the gap between their casts.', ms: 9000,
        scene: ([a, b]) => stack(
          pop(0.2, el('div', { class: 'tt-prompt pp-card' }, '10 − 9 = a Toll of 1')),
          row(haul(a, 10, 19, 2.4, '+10 Market, −1 Toll'), haul(b, 10, 11, 2.4, '+1 Toll'))) },
      { say: 'Can’t afford the Toll? You capsize: back to 10 fish, and the next cast wins.', ms: 9500,
        scene: ([a, b, c]) => row(capsize(a, 0.1, 2.6), stack(
          row(cast(a, 50, 0.2, { out: 2.6 }), cast(b, 9, 0.5, { won: 3.8 }), cast(c, 4, 0.8)),
          pop(1.4, el('div', { class: 'tt-prompt pp-card' }, `50 − 9 = a Toll of 41. ${a.name} has 10.`)))) },
      { say: 'Or play a Slip: a little bribe, like a French fry.', sub: 'The Market lets you win, even with a 1, and you pay no Toll.', ms: 7500,
        scene: ([a, b, c]) => row(cast(a, 10, 0.3), cast(b, 9, 0.6), cast(c, 1, 1.1, { won: 2.4, slip: true })) },
      { say: 'But too much corruption gets noticed.', sub: 'If two or more people Slip, they all capsize back to 10 fish. Whoever is left fights over the Market.', ms: 8500,
        scene: ([a, b, c]) => row(cast(a, 10, 0.3, { won: 3.4 }), cast(b, 9, 0.6, { out: 2.2, slip: true, was: PINK }), cast(c, 1, 0.9, { out: 2.2, slip: true, was: PINK })) },
      { say: 'And after a Slip, the Market keeps an eye on you.', sub: 'You can’t Slip again the next round.', ms: 7000,
        scene: ([, , c]) => row(person({ ...c, haul: 20 }, 0.2), ...[['Round 1', 'Slip!', GOLD], ['Round 2', 'No Slip', GREY], ['Round 3', 'Slip?', GOLD]].map(([when, what, color], i) =>
          at(0.8 + i * 0.8, el('div', { class: 'tt-turn tt-pop', style: { background: color } }, when, el('b', {}, what))))) },
      { say: 'Five rounds. Most fish wins. Trust nobody.', ms: 5000, scene: ([a]) => winner(a) },
    ],
  },

  potholes: {
    title: 'Potholes',
    host: cone,
    who: (code, people, id) => { const seat = seatOf(people, id); return () => car(seat); },
    steps: [
      { say: 'This sentence has a hole in it.', sub: 'You have a hand full of cards. Play the funniest one that fits.', ms: 7500,
        scene: () => stack(pop(0.1, hole()), row(...['A very confused Roomba.', 'Three raccoons in a trench coat.', 'An extremely stubborn goat.'].map((t, i) => at(0.9 + i * 0.4, white(t))))) },
      { say: 'One person is the judge. Only the judge picks the winner.', sub: 'Next round it’s somebody else’s turn.', ms: 8000,
        scene: ([a, b]) => row(person(a, 0.2, el('div', { class: 'tt-ten' }, 'Judge')), stack(pop(1.2, hole('three raccoons in a trench coat')), at(2.2, el('div', { class: 'tt-prize tt-pop' }, `${b.name} wins the round`)))) },
      { say: 'Lose a few in a row and you’re in a rut. A rut earns you a token.', sub: 'Winning gets you out. Tokens you already have are yours to keep.', ms: 8500,
        scene: ([, , c]) => row(...[0, 1, 2, 3].map((n) => at(0.2 + n * 0.8, el('div', { class: 'tt-rut tt-pop' }, rutCar(c.seat, n, 3), n < 3 ? null : el('b', { class: 'tt-ten' }, '+1 token'))))) },
      { say: 'While the judge is picking, spend a token to fix your hand for next round.', sub: 'Still writing when the judge picks? You keep your token.', ms: 9500,
        scene: () => row(...[['Repave', 'Swap out any cards'], ['Patch', 'Reword a card'], ['Pave', 'Write your own']].map(([name, what], i) =>
          at(0.4 + i * 0.8, el('div', { class: 'tt-tool tt-pop pp-card' }, el('b', {}, name), what)))) },
      { say: 'At the end, everyone votes on the cards you made. Keepers stay in the deck for good.', ms: 7500,
        scene: () => row(at(0.2, white('My uncle’s boat, but on fire.')), stack(...['Keep it', 'Fill it in'].map((t, i) => at(1 + i * 0.6, el('div', { class: 'tt-tool tt-pop pp-card' }, el('b', {}, t)))))) },
      { say: 'Win the most rounds to win the game. Drive safe.', ms: 5000, scene: ([a]) => winner(a) },
    ],
  },
};

export const hasLesson = (gameId) => gameId in LESSONS;

const EXTRAS = ['Tater', 'Mo', 'Pickles', 'Gus', 'Queso', 'Zip'];

/** The people in the room star in it; made-up ones fill any empty parts. */
function castList(players, code, who) {
  const real = players.slice();
  const taken = new Set(real.map((p) => p.name.toLowerCase()));
  const spare = EXTRAS.filter((n) => !taken.has(n.toLowerCase()));
  while (real.length < 6) real.push({ id: `extra-${real.length}`, name: spare.shift() });
  return real.slice(0, 6).map((p) => ({ name: p.name, seat: seatOf(real, p.id), art: who(code, real, p.id) }));
}

/**
 * Plays a lesson over the whole TV.
 * @param {string} gameId
 * @param {{getPlayers: () => any[], code: string, last: string, onDone: () => void}} opts
 *   last: label of the final button. onDone runs once, when it ends or is
 *   skipped; the lesson stays up until close(), so the lobby never flashes.
 * @returns {{close: () => void}}
 */
export function playLesson(gameId, { getPlayers, code, last, onDone }) {
  const lesson = LESSONS[gameId];
  const before = document.activeElement;
  let step = -1, timer = null, done = false, shownAt = 0;

  const say = el('div', { class: 'tt-say pp-card', 'aria-live': 'polite' });
  const host = el('div', { class: 'tt-host', 'aria-hidden': 'true' }, lesson.host());
  const scene = el('div', { class: 'tt-scene', 'aria-hidden': 'true' });
  const dots = lesson.steps.map(() => el('i', {}));
  const next = el('button', { class: 'jf-btn tt-go', onClick: press });
  const skip = el('button', { class: 'jf-btn', onClick: finish }, 'Skip tutorial');
  const root = el('div', { class: 'tt', role: 'dialog', 'aria-label': `How to play ${lesson.title}`, tabindex: '-1', dataset: { lesson: gameId } },
    el('div', { class: 'tt-inner' },
      el('div', { class: 'tt-top' }, host, say),
      scene,
      el('div', { class: 'tt-foot' }, el('div', { class: 'tt-dots', 'aria-hidden': 'true' }, dots), next, skip)));

  // Nothing moves on by itself, and only the button (or a key) moves it on: a
  // stray click on the picture must not cost anyone a step. The first moment is
  // ignored, so a double click doesn't eat the next one.
  function press() { if (performance.now() - shownAt > 500) go(step + 1); }

  function go(n) {
    clearTimeout(timer);
    if (done) return;
    if (n >= lesson.steps.length) { finish(); return; }
    step = Math.max(0, n);
    shownAt = performance.now();
    const s = lesson.steps[step];
    say.replaceChildren(el('p', { class: 'pp-title' }, s.say), ...(s.sub ? [el('p', { class: 'tt-sub' }, s.sub)] : []));
    // Asked again each time: people join and pick a character while this plays.
    scene.replaceChildren(s.scene(castList(getPlayers(), code, lesson.who)));
    // Restart the "talking" wiggle for each line.
    host.replaceChildren(lesson.host());
    dots.forEach((dot, i) => { dot.dataset.on = i < step ? 'past' : i === step ? 'now' : ''; dot.style.setProperty('--ms', `${s.ms}ms`); });
    skip.hidden = step === lesson.steps.length - 1;
    next.textContent = step === lesson.steps.length - 1 ? last : 'Press to continue';
    // Once there has been time to read it and watch the picture, ask for it loudly.
    next.dataset.ready = 'false';
    timer = setTimeout(() => { next.dataset.ready = 'true'; }, s.ms);
  }

  function onKey(e) {
    if (e.target === skip && (e.key === 'Enter' || e.key === ' ')) return;
    if (['ArrowRight', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) press(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(step - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(); }
  }

  function finish() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    next.disabled = true; skip.disabled = true;
    onDone();
  }

  function close() {
    done = true;
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
    root.remove();
    if (before && before.isConnected) before.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', onKey);
  document.body.appendChild(root);
  root.focus({ preventScroll: true });
  go(0);
  return { close };
}
