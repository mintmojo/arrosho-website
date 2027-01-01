// Potholes: what the TV and the phones show. Draws what the relay sends and
// decides nothing (PROTOCOL.md §7). The look lives in css/potholes.css.
//
// The few things kept here are taps and typing that haven't been sent yet, so
// a redraw never loses them. They are keyed by round.

import { el } from '../js/el.js';
import { crowd, logoChip, seatOf } from '../js/party.js';
import { car, cone, rutCar } from '../js/cars.js';

const PACKS = {
  lds: { name: 'LDS', blurb: 'Bring funeral potatoes' },
  'family-friendly': { name: 'Family Friendly', blurb: 'Grandma can play' },
  unhinged: { name: 'Unhinged', blurb: 'Grandma should leave' },
};
const NOBODY = {
  slow: 'The judge fell asleep at the wheel',
  gone: 'The judge drove off',
  empty: 'Nobody played a card',
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------------
// putting an answer into a prompt
// ---------------------------------------------------------------------

const SMALL = /^(A|An|The|Being|Getting|Bearing|Wearing|Whispering|Three|Seventeen|Forty-two|Family|Funeral|Green|Sacrament|Seminary)\b/;

/** The prompt with its blanks showing, or with `texts` in them. */
function sentence(prompt, texts) {
  const parts = prompt.split(/_{3,}/);
  if (parts.length === 1) return texts ? [prompt, el('span', { class: 'ph-below' }, el('mark', {}, texts[0]))] : [prompt];
  return parts.flatMap((part, i) => {
    if (i === parts.length - 1) return [part];
    if (!texts) return [part, el('span', { class: 'ph-blank', role: 'img', 'aria-label': 'blank' })];
    let t = texts[i] || '';
    // Mid-sentence, a card loses its capital and its period.
    if (/[a-z,%'‘“"]\s*$/i.test(part)) t = t.replace(SMALL, (w) => w.toLowerCase());
    if (/^\s*\S/.test(parts[i + 1])) t = t.replace(/\.$/, '');
    return [part, el('mark', {}, t)];
  });
}

const sizeOf = (text) => (text.length > 130 ? 'huge' : text.length > 70 ? 'long' : 'normal');

function sign(prompt, texts, kicker) {
  return el('div', { class: 'ph-sign', dataset: { len: sizeOf(prompt + (texts || []).join('')) } },
    kicker ? el('div', { class: 'ph-kicker' }, kicker) : null,
    el('h2', {}, sentence(prompt, texts)));
}

const cardText = (texts) => texts.map((t, i) => el('p', {}, texts.length > 1 ? el('i', {}, String(i + 1)) : null, t));

/** Runs `fits` at smaller and smaller sizes until it says yes, and again
 *  whenever the box changes size. The size lands in the CSS variable `name`. */
function shrink(box, name, smallest, fits) {
  const run = () => {
    if (!box.isConnected) return;
    for (let k = 1; k >= smallest; k -= 0.05) {
      box.style.setProperty(name, k.toFixed(2));
      if (fits()) return;
    }
  };
  requestAnimationFrame(run);
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(run);
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => { if (box.isConnected) run(); else ro.disconnect(); });
    ro.observe(box);
  }
  return box;
}

const spills = (n) => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1;
const fit = (box) => shrink(box, '--fit', 0.35, () => ![...box.querySelectorAll('.ph-card')].some(spills));

/** The middle of the TV: whatever is in it has to end above the road. */
function middle(...kids) {
  const box = el('div', { class: 'ph-mid' }, ...kids);
  return shrink(box, '--k', 0.55, () => {
    const stack = [...box.children].filter((n) => !n.classList.contains('ph-clock'));
    return !stack.length || stack[stack.length - 1].offsetTop + stack[stack.length - 1].offsetHeight - stack[0].offsetTop <= box.clientHeight;
  });
}

// ---------------------------------------------------------------------
// TV
// ---------------------------------------------------------------------

function clock(api, endsAt) {
  const num = el('span', { role: 'timer' }, '');
  api.countdown(num, endsAt);
  return el('div', { class: 'ph-clock', dataset: { countdown: '1' } }, num);
}

function road(api, data, { note, name } = {}) {
  const score = new Map((data.rows || []).map((r) => [r.id, r.score]));
  const top = Math.max(0, ...score.values());
  return el('div', { class: 'ph-road' }, crowd(api.players, {
    body: (seat) => car(seat), note, name,
    chip: top ? (p) => score.get(p.id) ?? 0 : null, best: (p) => top > 0 && score.get(p.id) === top,
  }));
}

function tv(api, data, { pills = [], timed = true, noRoad = false, ...onRoad }, ...kids) {
  return el('section', { class: 'pp-tv ph-tv' },
    el('div', { class: 'pp-bar' }, logoChip(),
      data.round ? el('span', { class: 'pp-pill' }, `Round ${data.round} of ${data.rounds}`) : null,
      pills.map((p) => el('span', { class: 'pp-pill' }, p)),
      timed && data.endsAt ? el('button', { class: 'jf-btn ph-pause', type: 'button', onClick: () => api.host('pause', true) }, 'Pause') : null),
    middle(...kids, timed && data.endsAt ? clock(api, data.endsAt) : null),
    noRoad ? null : road(api, data, onRoad));
}

const go = (api, label) => el('button', { class: 'jf-btn ph-go', type: 'button', onClick: () => api.advance() }, label);

const choices = (label, options, now, pick) => el('div', { class: 'ph-choices', role: 'group', 'aria-label': label }, el('span', {}, label),
  options.map(([value, text]) => el('button', { class: 'jf-btn', type: 'button', 'aria-pressed': String(value === now), onClick: () => pick(value) }, text)));

const tokenChoice = (api, now) => choices('A token after', [['auto', 'Auto'], ...[2, 3, 4, 5].map((n) => [n, `${n} losses`])], now, (v) => api.host('x', v));

const DISPLAY = {
  setup: (data, api) => tv(api, data, { timed: false },
    el('h1', { class: 'ph-head pp-title' }, 'Which decks are in?'),
    el('div', { class: 'ph-packs' }, Object.entries(PACKS).map(([id, p]) => {
      const on = data.packs.includes(id);
      return el('button', { class: 'ph-pack', type: 'button', 'aria-pressed': String(on), dataset: { pack: id }, onClick: () => api.host('pack', id) },
        el('h3', { class: 'pp-title' }, p.name), el('p', {}, p.blurb), el('b', {}, on ? 'In' : 'Out'));
    })),
    el('div', { class: 'ph-settings pp-card', dataset: { deal: '1' } },
      choices('Everyone judges', [[1, 'Once'], [2, 'Twice'], [3, '3 times']], data.turns, (v) => api.host('turns', v)),
      tokenChoice(api, data.x),
      data.made ? choices('Player-made cards', [[true, `${data.made} in`], [false, 'Leave out']], data.madeIn, (v) => api.host('made', v)) : null,
      go(api, `Deal ${data.rounds} rounds`))),

  submit: (data, api) => tv(api, data, {
    pills: [`${data.judge.name} is the judge`],
    note: (p) => (p.id === data.judge.id ? 'Judge' : data.doneIds.includes(p.id) ? 'Played' : null),
  },
    sign(data.promptText, null, data.need > 1 ? 'Play two cards' : null),
    data.canSkip && data.waitingFor ? go(api, `Go without ${data.waitingFor === 1 ? 'the last one' : `the last ${data.waitingFor}`}`) : null),

  judging: (data, api) => {
    const n = data.plays.length;
    const cols = n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : n <= 15 ? 5 : n <= 24 ? 6 : 8;
    return tv(api, data, { pills: [`${data.judge.name} is picking`], note: (p) => (p.id === data.judge.id ? 'Judge' : null), noRoad: n > 8 }, // a big group trades the cars for bigger cards
      sign(data.promptText),
      fit(el('div', { class: 'ph-table', style: { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }, dataset: { many: String(n > 8) } },
        data.plays.map((texts, i) => {
          const c = el('div', { class: 'ph-card' }, cardText(texts));
          c.style.setProperty('--d', `${i * 0.12}s`);
          return c;
        }))));
  },

  result: (data, api) => {
    const w = data.winner;
    return tv(api, data, { timed: false, note: (p) => (w && p.id === w.id ? '+1' : null) },
      w ? el('h1', { class: 'ph-head pp-title' }, `${w.name} wins the round`) : el('h1', { class: 'ph-head pp-title' }, NOBODY[data.why] || 'No winner'),
      w ? sign(data.promptText, w.texts) : sign(data.promptText, null, 'No points this round'),
      go(api, data.last ? 'See how it ended' : 'Next round'));
  },

  'vote-keep': (data, api) => tv(api, data, { pills: [`Card ${data.matchupNumber} of ${data.count}`], note: (p) => (data.votedIds.includes(p.id) ? 'Voted' : null) },
    el('h1', { class: 'ph-head pp-title' }, 'Keep it or fill it in?'),
    el('div', { class: 'ph-card ph-big' }, el('p', {}, data.text)),
    el('span', { class: 'pp-pill' }, `${data.kind === 'patch' ? 'Patched' : 'Paved'} by ${data.by}`)),

  'vote-pack': (data, api) => tv(api, data, { pills: [`Card ${data.matchupNumber} of ${data.count}`], note: (p) => (data.votedIds.includes(p.id) ? 'Voted' : null) },
    el('h1', { class: 'ph-head pp-title' }, "It's a keeper. Which deck?"),
    el('div', { class: 'ph-card ph-big' }, el('p', {}, data.text))),

  'vote-done': (data, api) => tv(api, data, { timed: false },
    el('h1', { class: 'ph-head pp-title' }, data.kept.length ? `${plural(data.kept.length, 'new card')} in the deck` : 'Every card got filled in'),
    data.kept.length ? fit(el('div', { class: 'ph-table', style: { gridTemplateColumns: `repeat(${Math.min(4, data.kept.length)}, minmax(0, 1fr))` }, dataset: { many: String(data.kept.length > 4) } },
      data.kept.slice(0, 8).map((c) => el('div', { class: 'ph-card' }, el('p', {}, c.text), el('b', { dataset: { pack: c.pack } }, PACKS[c.pack].name))))) : cone(),
    data.kept.length > 8 ? el('span', { class: 'pp-pill' }, `And ${data.kept.length - 8} more`) : null,
    go(api, 'See who won')),

  final: (data, api) => {
    const won = api.players.filter((p) => data.winners.includes(p.id));
    return tv(api, data, { timed: false },
      el('h1', { class: 'ph-head pp-title' }, won.length ? `${won.map((p) => p.name).join(' & ')} ${won.length > 1 ? 'win' : 'wins'}!` : 'Nobody wins this one'),
      el('div', { class: 'ph-winners' }, won.length ? won.slice(0, 4).map((p) => car(seatOf(api.players, p.id))) : cone()),
      won.length ? el('span', { class: 'pp-pill ph-prize' }, `+1 Bragging Right${won.length > 1 ? ' each' : ''}`) : null,
      go(api, 'Back to lobby'));
  },

  paused: (data, api) => tv(api, data, { timed: false },
    roadWork('Road work ahead', `Paused with ${data.secondsLeft} seconds on the clock. Go get the pizza.`),
    el('div', { class: 'ph-settings pp-card' }, tokenChoice(api, data.x)),
    el('button', { class: 'jf-btn ph-go', type: 'button', onClick: () => api.host('pause', false) }, 'Keep playing')),
};

function roadWork(title, text) {
  return el('div', { class: 'ph-work' }, cone(), el('div', {}, el('h2', { class: 'pp-title' }, title), el('p', {}, text)));
}

// ---------------------------------------------------------------------
// PHONES
// ---------------------------------------------------------------------

function phone(...kids) { return el('section', { class: 'ph-ph' }, ...kids); }
const say = (title, text) => el('div', { class: 'ph-say pp-card' }, el('h2', { class: 'pp-title' }, title), text ? el('p', {}, text) : null);
const big = (label, onClick, disabled) => el('button', { class: 'jf-btn ph-main', type: 'button', onClick, disabled }, label);

function rut(data, api) {
  const { n, x, tokens } = data.rut;
  return el('div', { class: 'ph-rut' }, rutCar(seatOf(api.players, api.me.id), n, x),
    el('div', {}, el('b', {}, n ? `In a rut: ${n} of ${x}` : 'Smooth road'),
      el('span', {}, tokens ? `${plural(tokens, 'token')} saved` : `Lose ${x} in a row and you get a token`)));
}

// What has been tapped or typed but not sent. Thrown out when the round changes.
let scratch = { key: '' };
// A card still being written outlives the round: room code -> words.
const unfinished = {};
let sentPave = null; // sent, but not yet seen in the hand
function mine(api, data) {
  const key = `${api.code}|${data.round}|${data.promptText}`;
  if (scratch.key !== key) scratch = { key, picks: null, judge: null, tool: null, dump: new Set(), card: null, text: {} };
  return scratch;
}

/** A white card you can tap. */
function tapCard(texts, { on, badge, made, onClick }) {
  return el('button', { class: 'ph-card ph-tap', type: 'button', 'aria-pressed': String(on), onClick },
    el('span', {}, cardText(texts)), badge ? el('b', { class: 'ph-badge' }, badge) : made ? el('b', { class: 'ph-badge', dataset: { made: '1' } }, 'Yours') : null);
}

function controllerSubmit(data, api) {
  if (data.isJudge) return phone(sign(data.promptText), say("You're the judge", 'Everyone else is picking a card. You pick the winner.'));
  if (data.played) return phone(sign(data.promptText, data.played), say('Played', `Watch the TV. ${data.judge.name} picks the winner.`), rut(data, api));
  const my = mine(api, data);
  landed(data, api);
  const held = (id) => data.hand.some((c) => c.id === id);
  if (!my.picks) my.picks = data.picks.slice();
  my.picks = my.picks.filter(held);
  const list = el('div', { class: 'ph-hand' });
  const bar = el('div', { class: 'ph-bar' });
  const draw = () => {
    list.replaceChildren(...data.hand.map((c) => {
      const at = my.picks.indexOf(c.id);
      return tapCard([c.text], { on: at >= 0, badge: at >= 0 && data.need > 1 ? String(at + 1) : null, made: c.made, onClick: () => {
        if (at >= 0) my.picks.splice(at, 1);
        else { if (my.picks.length >= data.need) my.picks.pop(); my.picks.push(c.id); }
        // Sent as you tap, so a picked card still counts if time runs out.
        api.sendQuietly('choose', { cards: my.picks });
        draw();
      } });
    }));
    const left = data.need - my.picks.length;
    bar.replaceChildren(big(left ? (data.need > 1 ? `Pick ${left === 1 ? 'one more' : 'two cards'}` : 'Pick a card') : data.need > 1 ? 'Play these' : 'Play it', () => api.send('play', { cards: my.picks }), left > 0));
  };
  draw();
  return phone(sign(data.promptText), list, rut(data, api), bar);
}

/** A finished card's words go once the relay has taken it. If the judge picked
 *  at that same moment, it didn't, and the words stay for next time. */
function landed(data, api) {
  if (!sentPave) return;
  const words = sentPave.text.replace(/\s+/g, ' ');
  if ((data.hand || []).some((c) => c.made && c.text === words) || (sentPave.round === data.round && data.tool === null)) unfinished[api.code] = '';
  else if (sentPave.round === data.round) return; // no answer yet
  sentPave = null;
}

function controllerJudging(data, api) {
  const my = mine(api, data);
  landed(data, api);
  if (data.isJudge) {
    const list = el('div', { class: 'ph-hand' });
    const bar = el('div', { class: 'ph-bar' });
    const draw = () => {
      list.replaceChildren(...data.plays.map((texts, i) => tapCard(texts, { on: my.judge === i, onClick: () => { my.judge = i; draw(); } })));
      bar.replaceChildren(big(my.judge == null ? 'Pick your favorite' : 'This one wins', () => api.send('judge', { pick: my.judge }), my.judge == null));
    };
    draw();
    return phone(sign(data.promptText), list, bar);
  }
  const { tokens } = data.rut;
  if (data.tool === 'pave') {
    return phone(say('Pave a card', `Write one for a prompt you haven't seen. If ${data.judge.name} picks first, you keep your token and your words.`),
      writer(api, { text: unfinished }, api.code, '', 'Pave it', (text) => { sentPave = { text, round: data.round }; api.send('pave', { text }); },
        el('button', { class: 'jf-btn ph-back', type: 'button', onClick: () => api.send('pave-stop') }, 'Back')));
  }
  if (!tokens) return phone(say(`${data.judge.name} is picking`, 'Look up at the TV.'), rut(data, api));

  const box = el('section', { class: 'ph-ph' });
  const open = (tool) => { my.tool = tool; my.card = null; draw(); window.scrollTo(0, 0); };
  const back = () => el('button', { class: 'jf-btn ph-back', type: 'button', onClick: () => open(null) }, 'Back');
  const draw = () => {
    if (my.card && !data.hand.some((c) => c.id === my.card)) my.card = null;
    my.dump = new Set([...my.dump].filter((id) => data.hand.some((c) => c.id === id)));
    if (my.tool === 'repave') {
      const n = my.dump.size;
      box.replaceChildren(say('Repave', 'Tap every card you want gone. You draw that many new ones.'),
        el('div', { class: 'ph-hand' }, data.hand.map((c) => tapCard([c.text], { on: my.dump.has(c.id), made: c.made, badge: my.dump.has(c.id) ? 'Out' : null,
          onClick: () => { if (!my.dump.delete(c.id)) my.dump.add(c.id); draw(); } }))),
        el('div', { class: 'ph-bar' }, back(), big(n ? `Swap ${plural(n, 'card')}` : 'Tap some cards', () => { if (api.send('repave', { cards: [...my.dump] })) my.tool = null; }, !n)));
    } else if (my.tool === 'patch') {
      const c = data.hand.find((h) => h.id === my.card);
      box.replaceChildren(say('Patch', c ? 'Change the words however you like.' : 'Tap the card you want to reword.'),
        c ? writer(api, my, c.id, c.text, 'Patch it', (text) => { const ok = api.send('patch', { card: c.id, text }); if (ok) { my.tool = null; my.card = null; } return ok; }, back())
          : el('div', { class: 'ph-hand' }, data.hand.map((h) => tapCard([h.text], { on: false, made: h.made, onClick: () => { my.card = h.id; draw(); window.scrollTo(0, 0); } }))),
        c ? '' : el('div', { class: 'ph-bar' }, back()));
    } else {
      const tool = (name, text, onClick) => el('button', { class: 'ph-tool', type: 'button', dataset: { tool: name.toLowerCase() }, onClick }, el('h3', { class: 'pp-title' }, name), el('p', {}, text));
      box.replaceChildren(say(`You have ${plural(tokens, 'token')}`, `Use one on next round's hand while ${data.judge.name} picks, or save it.`),
        tool('Repave', 'Throw out any cards and draw new ones.', () => open('repave')),
        tool('Patch', 'Reword a card in your hand.', () => open('patch')),
        tool('Pave', 'Write your own card. It only costs the token once you finish.', () => api.send('pave-start')));
    }
  };
  draw();
  return box;
}

function writer(api, my, id, start, label, send, extra) {
  if (!(id in my.text)) my.text[id] = start;
  const area = el('textarea', {
    class: 'jf-field ph-write', rows: '3', maxlength: '120', placeholder: 'A raccoon with a law degree.', 'aria-label': 'Your card',
    value: my.text[id], dataset: { jfFocus: `potholes-${id}` }, onInput: (e) => { my.text[id] = e.target.value; },
  });
  return el('div', { class: 'ph-writer' }, area, el('div', { class: 'ph-bar' }, extra, big(label, () => {
    const text = area.value.trim();
    if (!text) return;
    my.text[id] = text;
    send(text);
  })));
}

function controllerResult(data, api) {
  const w = data.winner;
  return phone(
    data.roadwork ? roadWork('Road work ahead', `${data.judge.name} picked before you finished. You still have your token, and your words are saved for next time.`) : null,
    data.won ? say('You win the round') : say(w ? `${w.name} wins the round` : NOBODY[data.why] || 'No winner'),
    w ? sign(data.promptText, w.texts) : null,
    data.earned ? el('div', { class: 'ph-earned pp-card' }, el('h2', { class: 'pp-title' }, 'You earned a token'), el('p', {}, 'Use it while a judge is picking.')) : null,
    data.rut ? rut(data, api) : null);
}

function controllerVote(options, title) {
  return (data, api) => phone(say(title), el('div', { class: 'ph-card ph-big' }, el('p', {}, data.text)),
    options.map(([field, value, text]) => el('button', { class: 'ph-tool', type: 'button', 'aria-pressed': String(data.myVote === value), dataset: { tool: String(value) }, onClick: () => api.send('vote', { n: data.n, [field]: value }) },
      el('h3', { class: 'pp-title' }, text))));
}

const waiting = (draw) => (data, api) => (data.out ? phone(say("You're in", 'You get cards next round.')) : draw(data, api));

const CONTROLLER = {
  setup: () => phone(say('Potholes', 'Picking the cards. Look at the TV.')),
  submit: waiting(controllerSubmit),
  judging: waiting(controllerJudging),
  result: waiting(controllerResult),
  'vote-keep': waiting(controllerVote([['keep', true, 'Keep it'], ['keep', false, 'Fill it in']], 'Is this one a keeper?')),
  'vote-pack': waiting(controllerVote(Object.entries(PACKS).map(([id, p]) => ['pack', id, p.name]), 'Where does it belong?')),
  'vote-done': (data) => phone(say(data.kept.length ? `${plural(data.kept.length, 'new card')} in the deck` : 'Every card got filled in', 'Look at the TV to see who won.')),
  final: (data, api) => phone(say(data.winners.includes(api.me.id) ? 'You win!' : `${api.players.filter((p) => data.winners.includes(p.id)).map((p) => p.name).join(' & ') || 'Nobody'} won`),
    el('div', { class: 'ph-winners' }, car(seatOf(api.players, data.winners[0] || api.me.id)))),
  paused: () => phone(roadWork('Road work ahead', 'The host paused the game.')),
};

export default {
  id: 'potholes',
  title: 'Potholes',
  blurb: 'Fill in the blank. The judge picks.',
  display: DISPLAY,
  controller: CONTROLLER,
};
