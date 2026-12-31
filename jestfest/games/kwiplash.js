// Kwiplash — client renderer (display + controller).
//
// Pure render functions of `data`, per PROTOCOL.md §7: no game state held
// here, no timers started here beyond api.countdown's render loop, no
// outcome ever decided here — every number on screen (scores, vote
// counts, who won) comes straight from the server frame. Player names and
// answers are attacker-controlled text; every place one is shown uses
// api.el/textContent, never innerHTML (see api.el, jestfest/js/el.js).
//
// View keys below (`writing`, `voting`, `reveal`, `standings`,
// `final-voting`, `final-reveal`) match the `view` strings sent by
// src/games/kwiplash.js's displayView()/controllerView() 1:1.
//
// `el` is imported directly rather than read off `api.el` per call: shell.js's
// makeApi() hands out the exact same `el` from js/el.js every time (see
// jestfest/js/shell.js), so this is equivalent to api.el but lets the small
// layout helpers below (panel/eyebrow/etc.) be plain top-level functions
// instead of needing `api` threaded through every one of them.

import { el, svgEl } from '../js/el.js';

// The look lives in css/smart-mouth.css. This file only builds the pieces:
// a mouth, its teeth (the gold one is the timer), and what's in it.

// ---------------------------------------------------------------------
// pieces
// ---------------------------------------------------------------------

function fmtPts(n) { return (n > 0 ? '+' : '') + n; }

function prompt(text) {
  const n = String(text || '').length;
  return el('h2', { class: 'sm-prompt', dataset: { len: n > 88 ? 'huge' : n > 52 ? 'long' : 'normal' } }, text);
}

function eyebrow(text) { return el('div', { class: 'sm-eyebrow' }, text); }

/** A full row of teeth that follows the curve of the lip, so it runs corner to
 *  corner. `rx` is the lip's corner width as a share of the mouth; `drop`
 *  turns "how far the lip has curved down here" into a CSS length. With a
 *  `timer` node, the middle tooth is wider, gold, and holds the number. */
function teeth(count, { rx, drop, long, short, timer, gold = 14 }) {
  const mid = (count - 1) / 2;
  const big = timer ? gold : 100 / count;
  const small = timer ? (100 - big) / (count - 1) : 100 / count;
  let x = 0;
  return Array.from({ length: count }, (_, i) => {
    const isTimer = timer && i === mid;
    const w = isTimer ? big : small;
    const centre = (x + w / 2) / 100;
    const edge = Math.min(centre, 1 - centre);
    const curve = edge < rx ? 1 - Math.sqrt(1 - ((rx - edge) / rx) ** 2) : 0;
    const reach = isTimer ? long * 1.55 : (i % 2 ? short : long) * (1 - 0.35 * curve);
    const node = el('div', {
      class: 'sm-tooth',
      'aria-hidden': isTimer ? null : 'true',
      style: { left: `${x + 0.35}%`, width: `${w - 0.7}%`, height: drop(curve, reach) },
    }, isTimer ? timer : null);
    if (isTimer) node.dataset.countdown = '1';
    x += w;
    return node;
  });
}

const tvTeeth = (timer) => teeth(11, {
  rx: 0.46, long: 21, short: 17, timer, drop: (curve, reach) => `${(curve * 40 + reach).toFixed(1)}%`,
});
const phoneTeeth = (timer) => teeth(7, {
  rx: 0.46, long: 52, short: 44, timer, gold: 23, drop: (curve, reach) => `${Math.round(curve * 70 + reach)}px`,
});

function clock(api, endsAt) {
  const num = el('span', { class: 'sm-num', role: 'timer' }, '');
  api.countdown(num, endsAt);
  return num;
}

// One little mouth per player, so people can find themselves at a glance.
const LIPS = ['#E0123F', '#8A1BD1', '#0B7A6B', '#1D3FD1', '#B0245F', '#7A1030'];
const path = (d, fill, stroke, width) => svgEl('path', {
  d, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
});
const INK = '#3A0620', TOOTH = '#FFFBF0', TONGUE = '#FF6F9F';
const MOUTHS = [
  (c) => [path('M20 40 C40 14 100 14 120 40 C116 86 24 86 20 40 Z', INK, c, 11), path('M36 34 H104 V46 H36 Z', TOOTH), path('M44 68 C54 54 86 54 96 68 C84 78 56 78 44 68 Z', TONGUE)],
  (c) => [path('M16 46 C40 30 100 30 124 46 C100 66 40 66 16 46 Z', TOOTH, c, 11), path('M16 47 H124 M46 36 V58 M70 34 V60 M94 36 V58', 'none', INK, 4)],
  (c) => [path('M44 44 C44 14 96 14 96 44 C96 82 44 82 44 44 Z', INK, c, 12), path('M54 62 C60 52 80 52 86 62 C80 74 60 74 54 62 Z', TONGUE)],
  (c) => [path('M18 34 C50 44 90 44 122 34 C116 80 24 80 18 34 Z', INK, c, 11), path('M58 42 H70 V58 H58 Z M71 42 H83 V58 H71 Z', TOOTH)],
  (c) => [path('M22 38 C50 24 90 24 118 38 C104 62 36 62 22 38 Z', INK, c, 11), path('M62 48 C62 40 90 40 90 48 V74 C90 90 62 90 62 74 Z', TONGUE, INK, 4)],
  (c) => [path('M20 44 C46 74 94 74 120 44 C96 54 44 54 20 44 Z', INK, c, 11)],
];
const SHUT = (c) => [path('M24 50 C52 46 88 46 116 50', 'none', c, 13)];

function face(api, playerId, shut = false) {
  const i = Math.max(0, api.players.findIndex((p) => p.id === playerId));
  const lip = LIPS[(i + Math.floor(i / MOUTHS.length)) % LIPS.length];
  return svgEl('svg', { viewBox: '0 0 140 92', 'aria-hidden': 'true' }, ...(shut ? SHUT : MOUTHS[i % MOUTHS.length])(lip));
}

/** Results name people rather than ids; look the id up for their mouth. */
const idOf = (api, name) => (api.players.find((p) => p.name === name) || {}).id;

/** Shrinks the text in `box` until every bubble fits. A 140-character answer
 *  and a two-word one get the same screen. */
function fit(box) {
  const spills = (n, slack) => n.scrollHeight > n.clientHeight + slack || n.scrollWidth > n.clientWidth + 1;
  const run = () => {
    if (!box.isConnected) return;
    const texts = [...box.querySelectorAll('.sm-text')];
    for (const t of texts) { t.style.display = ''; t.style.webkitLineClamp = ''; }
    // Tight line spacing lets letters poke slightly out of their box, so text
    // only counts as spilling once a real piece of a line is hidden.
    const slack = (t) => parseFloat(getComputedStyle(t).fontSize) * 0.35;
    for (let k = 1; k >= 0.4; k -= 0.05) {
      box.style.setProperty('--fit', k.toFixed(2));
      if (![box, ...box.children].some((n) => spills(n, 1)) && !texts.some((t) => spills(t, slack(t)))) return;
    }
    // Still too much: end on a whole line with an ellipsis. Phones show it all.
    const room = texts.map((t) => Math.max(1, Math.floor((t.clientHeight + 2) / parseFloat(getComputedStyle(t).lineHeight))));
    texts.forEach((t, n) => {
      if (!spills(t, slack(t))) return;
      t.style.display = '-webkit-box';
      t.style.webkitBoxOrient = 'vertical';
      t.style.webkitLineClamp = String(room[n]);
    });
  };
  requestAnimationFrame(run); // after mounting, before the first paint
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(run);
  if (typeof ResizeObserver === 'function') {
    let w = 0, h = 0;
    const ro = new ResizeObserver(([e]) => {
      if (!box.isConnected) { ro.disconnect(); return; }
      if (e.contentRect.width === w && e.contentRect.height === h) return;
      w = e.contentRect.width; h = e.contentRect.height;
      run();
    });
    ro.observe(box);
  }
  return box;
}

function medals(row) {
  return el('div', { class: 'sm-medals' }, ['gold', 'silver', 'bronze'].filter((m) => row[m] > 0).map((m) =>
    el('span', { 'aria-label': `${row[m]} ${m}` }, el('i', { dataset: { medal: m } }), String(row[m]))));
}

// ---------------------------------------------------------------------
// DISPLAY
// ---------------------------------------------------------------------

function tv(top, inside, bottom, timer) {
  return el('section', { class: 'sm-tv' },
    el('header', {}, ...top),
    el('div', { class: 'sm-mouth', dataset: { kind: inside ? inside.dataset.kind : '' } }, el('div', { class: 'sm-tongue' }), tvTeeth(timer), inside),
    bottom);
}

function inside(kind, style, ...kids) {
  return fit(el('div', { class: 'sm-inside', dataset: { kind }, style }, ...kids));
}

function crowd(api, isDone) {
  return el('div', { class: 'sm-crowd' }, api.players.map((p) =>
    el('div', { class: 'sm-face', dataset: { off: String(p.connected === false) } }, face(api, p.id, isDone ? !isDone(p.id) : false), el('span', {}, p.name))));
}

function nextButton(api, label) {
  return el('div', { class: 'sm-actions' }, el('button', { class: 'sm-btn', type: 'button', onClick: () => api.advance() }, label));
}

function displayWriting(data, api) {
  const done = data.doneIds;
  return tv(
    [eyebrow(data.round), prompt('Everyone is writing…')],
    inside('center', null, el('div', { class: 'sm-count' }, `${data.submittedPlayers} of ${data.totalPlayers}`, el('small', {}, 'locked in'))),
    // A shut mouth is still thinking. It opens when that player is done.
    crowd(api, done ? (id) => done.includes(id) : null),
    clock(api, data.endsAt));
}

function answer(letter, text) {
  return el('div', { class: 'sm-bubble' }, el('span', { class: 'sm-letter' }, letter), el('span', { class: 'sm-text' }, text));
}

const matchLabel = (data) => `${data.round}, matchup ${data.matchupNumber} of ${data.matchupCount}`;

function displayVoting(data, api) {
  if (!data.answers) return tv([prompt('Next matchup coming up…')], null, crowd(api));
  return tv(
    [eyebrow(matchLabel(data)), prompt(data.promptText)],
    inside('pair', null, answer('A', data.answers.A), answer('B', data.answers.B)),
    crowd(api),
    clock(api, data.endsAt));
}

function resultBubble(entry, best, api) {
  return el('div', { class: 'sm-bubble', dataset: { on: String(best > 0 && entry.votes === best) } },
    el('div', { class: 'sm-who' }, face(api, idOf(api, entry.authorName)), entry.authorName),
    el('span', { class: 'sm-text' }, entry.text),
    el('div', { class: 'sm-foot' }, `${entry.votes} vote${entry.votes === 1 ? '' : 's'}`, el('strong', {}, fmtPts(entry.points))),
    entry.landslide ? el('span', { class: 'sm-tag' }, 'Landslide!') : null);
}

function displayReveal(data, api) {
  const entries = data.entries || [];
  if (!entries.length) return tv([prompt('Counting votes…')], null, crowd(api));
  const best = Math.max(...entries.map((e) => e.votes));
  return tv(
    [eyebrow(matchLabel(data)), prompt(data.promptText)],
    inside('pair', { inset: '30% 7% 11%' }, entries.map((e) => resultBubble(e, best, api))),
    nextButton(api, 'Continue'));
}

function scoreRow(r, i, api) {
  return el('div', { class: 'sm-row', dataset: { first: String(i === 0) } },
    face(api, r.id), el('b', {}, `${i + 1}. ${r.name}`), el('span', { class: 'sm-score' }, String(r.score)));
}

function displayStandings(data, api) {
  const rows = data.rows || [];
  const cols = rows.length > 12 ? 3 : rows.length > 4 ? 2 : 1;
  return tv(
    [eyebrow(`${data.round} is done`), prompt('Standings')],
    inside('rows', { gridTemplateRows: `repeat(${Math.ceil(rows.length / cols)}, auto)`, gridAutoColumns: 'minmax(0, 1fr)' }, rows.map((r, i) => scoreRow(r, i, api))),
    nextButton(api, 'Continue'));
}

/** Columns that keep a grid of answers as close to square as the mouth allows. */
const gridCols = (n) => ({ gridTemplateColumns: `repeat(${n <= 3 ? Math.max(1, n) : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : n <= 15 ? 5 : 6}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' });

function displayFinalVoting(data, api) {
  const entries = data.entries || [];
  return tv(
    [eyebrow(`${data.round} Everyone picks a gold, a silver and a bronze`), prompt(data.promptText)],
    inside('grid', gridCols(entries.length), entries.map((e) => el('div', { class: 'sm-bubble' },
      el('div', { class: 'sm-who' }, face(api, e.playerId), e.name), el('span', { class: 'sm-text' }, e.text)))),
    // The answers already carry names, so a big group trades the row of faces for room.
    entries.length > 6 ? null : crowd(api),
    clock(api, data.endsAt));
}

const winnerLine = (winners) => (!winners || !winners.length ? 'Nobody wins this one'
  : `${winners.join(' & ')} ${winners.length > 1 ? 'win' : 'wins'}!`);

function displayFinalReveal(data, api) {
  const rows = data.rows || [];
  return tv(
    [eyebrow(data.promptText), prompt(winnerLine(data.winners))],
    inside('grid', { ...gridCols(rows.length), inset: '30% 7% 11%' }, rows.map((r, i) => el('div', { class: 'sm-bubble', dataset: { on: String(i === 0 && r.points > 0) } },
      el('div', { class: 'sm-who' }, face(api, r.playerId), r.name),
      el('span', { class: 'sm-text' }, r.text),
      el('div', { class: 'sm-foot' }, medals(r), el('strong', {}, fmtPts(r.points)))))),
    nextButton(api, 'Back to lobby'));
}

// ---------------------------------------------------------------------
// CONTROLLER
// ---------------------------------------------------------------------

function phone(api, { label, endsAt, title }, ...kids) {
  return el('section', { class: 'sm-ph' },
    label ? el('div', { class: 'sm-top' }, label) : null,
    title ? prompt(title) : null,
    el('div', { class: 'sm-mouth' }, el('div', { class: 'sm-tongue' }), phoneTeeth(endsAt ? clock(api, endsAt) : null), ...kids),
    api.me ? el('div', { class: 'sm-me' }, face(api, api.me.id), api.me.name) : null);
}

const note = (text) => el('p', { class: 'sm-note' }, text);

function controllerWriting(data, api) {
  const prompts = data.prompts || [];
  const top = { label: data.round, endsAt: data.endsAt };
  if (!prompts.length) return phone(api, top, note("You're in from the next round. Watch the TV and get ready."));
  pruneDrafts(prompts);
  armAutoSend(prompts, data.endsAt, api);
  return phone(api, top, prompts.map((p) => writingCard(p, api)));
}

// Drafts live here, not in a per-render closure: the controller rebuilds
// its whole tree on state changes, and a draft held in a closure died with
// the old <textarea>, silently reverting the box to the server's copy
// (empty). Keyed by promptId so a rebuild -- or a reconnect -- restores
// exactly what the player had typed. Cleared on submit and whenever a new
// set of prompts arrives.
const drafts = new Map();
// promptIds repeat from one game to the next, so the prompt text is part of the
// key: a half-typed answer must not turn up under a different prompt.
const draftKey = (p) => `${p.promptId}|${p.text}`;

/** The box on screen is the truth: autocorrect and dictation can change it
 *  without firing an input event, which used to leave the draft empty. */
function typed(key) {
  const box = document.querySelector(`[data-jf-focus="${CSS.escape(`kwiplash-answer-${key}`)}"]`);
  return ((box ? box.value : drafts.get(key)) || '').trim();
}

// Answers that were locked in but not yet confirmed by the server. They are
// sent again until the server shows them as submitted, so a connection that
// drops at the wrong moment can't lose one.
const sending = new Map(); // draft key -> text
const RESEND_MS = 2000;

function sendAnswer(p, text, api) {
  const key = draftKey(p);
  if (sending.get(key) !== text || document.body.dataset.game !== 'kwiplash') return; // confirmed, or the round moved on
  api.sendQuietly('submit', { promptId: p.promptId, text });
  api.checkConnection();
  setTimeout(() => sendAnswer(p, text, api), RESEND_MS);
}

/** When the clock hits zero, send whatever is typed but not locked in. */
let autoSend = null;
function armAutoSend(prompts, endsAt, api) {
  clearTimeout(autoSend);
  const open = prompts.filter((p) => !p.submitted);
  if (!open.length || !endsAt) return;
  autoSend = setTimeout(() => {
    for (const p of open) {
      const text = typed(draftKey(p));
      if (text) api.sendQuietly('submit', { promptId: p.promptId, text });
    }
  }, Math.max(0, endsAt - api.now()));
}

function pruneDrafts(prompts) {
  const live = new Set(prompts.filter((p) => !p.submitted).map(draftKey));
  for (const m of [drafts, sending]) for (const id of m.keys()) if (!live.has(id)) m.delete(id);
}

function writingCard(p, api) {
  if (p.submitted) {
    return el('div', { class: 'sm-bubble', dataset: { on: 'true' } },
      el('p', { class: 'sm-q' }, p.text), el('div', {}, p.myAnswer),
      el('span', { class: 'sm-tag' }, 'Locked in'));
  }
  const key = draftKey(p);
  if (!drafts.has(key)) drafts.set(key, p.myAnswer || '');
  const submit = () => {
    const text = typed(key);
    if (!text || sending.has(key)) return;
    drafts.set(key, text);
    sending.set(key, text);
    box.readOnly = true; button.disabled = true; button.textContent = 'Sending…';
    sendAnswer(p, text, api);
  };
  const busy = sending.has(key);
  const box = el('textarea', {
      class: 'sm-box', rows: '2', maxlength: '140', placeholder: 'Your funniest answer…', 'aria-label': p.text,
      value: drafts.get(key),
      // Lets the controller's captureFocus() put the cursor back in this exact
      // box, at the same caret position, if a rebuild is unavoidable.
      dataset: { jfFocus: `kwiplash-answer-${key}` },
      onInput: (e) => { drafts.set(key, e.target.value); },
      onBlur: (e) => { drafts.set(key, e.target.value); },
      readOnly: busy,
    });
  const button = el('button', { class: 'sm-btn', type: 'button', onClick: submit, disabled: busy }, busy ? 'Sending…' : 'Lock it in');
  return el('div', { class: 'sm-bubble' }, el('p', { class: 'sm-q' }, p.text), box, button);
}

function controllerVoting(data, api) {
  if (!data.answers) return phone(api, { title: 'Next matchup coming up…' });
  const head = { label: `Matchup ${data.matchupNumber} of ${data.matchupCount}`, endsAt: data.endsAt, title: data.promptText };
  const letters = ['A', 'B'];
  if (!data.canVote) {
    return phone(api, { ...head, label: 'One of these is yours, so no voting' }, letters.map((k) => answer(k, data.answers[k])));
  }
  return phone(api, head, letters.map((k) => {
    const mine = data.myVote === k;
    return el('button', {
      class: 'sm-bubble sm-pick', type: 'button', 'aria-pressed': String(mine), 'aria-label': `Vote ${k}: ${data.answers[k]}`,
      dataset: { on: String(mine), vote: k },
      onClick: () => api.send('vote', { matchupId: data.matchupId, choice: k }),
    }, el('span', { class: 'sm-letter' }, mine ? `${k}, your pick` : k), data.answers[k]);
  }));
}

function controllerReveal(data, api) {
  const entries = data.entries || [];
  if (!entries.length) return phone(api, { title: 'Counting votes…' });
  const best = Math.max(...entries.map((e) => e.votes));
  return phone(api, { label: `Matchup ${data.matchupNumber} of ${data.matchupCount}`, title: data.promptText },
    entries.map((e) => resultBubble(e, best, api)));
}

function controllerStandings(data, api) {
  return phone(api, { label: `${data.round} is done`, title: 'Standings' }, (data.rows || []).map((r, i) => scoreRow(r, i, api)));
}

const MEDAL_LABEL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

function controllerFinalVoting(data, api) {
  const mine = data.myBallot || { gold: null, silver: null, bronze: null };
  const setSlot = (slot, playerId) => {
    const next = { gold: mine.gold, silver: mine.silver, bronze: mine.bronze };
    const had = next[slot] === playerId;
    for (const k of Object.keys(MEDAL_LABEL)) if (next[k] === playerId) next[k] = null;
    next[slot] = had ? null : playerId;
    api.send('ballot', next);
  };
  const entries = data.entries || [];
  const slots = Object.keys(MEDAL_LABEL).slice(0, Math.min(3, entries.length));
  const left = slots.filter((k) => !mine[k]).map((k) => MEDAL_LABEL[k].toLowerCase());
  return phone(api, { label: left.length ? `Still to give: ${left.join(', ')}` : 'All your medals are in', endsAt: data.endsAt, title: data.promptText },
    entries.length ? entries.map((e) => el('div', { class: 'sm-bubble' },
      el('div', { class: 'sm-who' }, face(api, e.playerId), e.name),
      el('div', {}, e.text),
      el('div', { class: 'sm-ballot' }, slots.map((m) => el('button', {
        class: 'sm-medal', type: 'button', 'aria-pressed': String(mine[m] === e.playerId), 'aria-label': `${MEDAL_LABEL[m]} for ${e.name}`,
        dataset: { medal: m }, onClick: () => setSlot(m, e.playerId),
      }, MEDAL_LABEL[m]))))) : note('Nobody else answered this one.'));
}

function controllerFinalReveal(data, api) {
  return phone(api, { label: data.round, title: winnerLine(data.winners) }, (data.rows || []).map((r, i) =>
    el('div', { class: 'sm-bubble', dataset: { on: String(i === 0 && r.points > 0) } },
      el('div', { class: 'sm-who' }, face(api, r.playerId), r.name),
      el('div', {}, r.text),
      el('div', { class: 'sm-foot' }, medals(r), el('strong', {}, fmtPts(r.points))))));
}

// Any screen but writing means the writing is over: stop resending.
const past = (draw) => (data, api) => { sending.clear(); return draw(data, api); };

export default {
  id: 'kwiplash',
  title: 'Smart Mouth',
  blurb: 'One prompt, two answers, everyone else votes on the funnier one.',
  display: {
    writing: displayWriting,
    voting: displayVoting,
    reveal: displayReveal,
    standings: displayStandings,
    'final-voting': displayFinalVoting,
    'final-reveal': displayFinalReveal,
  },
  controller: {
    writing: controllerWriting,
    voting: past(controllerVoting),
    reveal: past(controllerReveal),
    standings: past(controllerStandings),
    'final-voting': past(controllerFinalVoting),
    'final-reveal': past(controllerFinalReveal),
  },
};
