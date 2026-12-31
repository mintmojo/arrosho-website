// Fish and Slips — client renderer (display + controller).
//
// Pure render functions of `data`, per PROTOCOL.md §7: no game state held
// here, no outcome ever decided here, no timer other than api.countdown's
// render loop (which only ever counts down to a SERVER-issued `endsAt` --
// PROTOCOL.md §6.1: only the server decides time is up). Every number here
// comes straight off the frame the relay sent; nothing is computed or
// guessed client-side. Player names and bid numbers are attacker/user
// controlled text -- everything goes through api.el/textContent, never
// innerHTML (see jestfest/js/el.js).
//
// View keys below (`bidding`, `revealed`, `duel-race`, `duel-vote`,
// `poach`) match the `view` strings src/games/fish-and-slips.js's
// displayView()/controllerView() send, 1:1.
//
// The look lives in css/fish-and-slips.css; the fish, the characters and the
// timer come from js/party.js. This file only decides what goes where.

import { el, svgEl } from '../js/el.js';
import { bribeFor } from '../js/slips.js';
import { boat, cat, catName, catOf } from '../js/cats.js';
import { crowd, fish, clock } from '../js/party.js';

// ---------------------------------------------------------------------
// pieces
// ---------------------------------------------------------------------

/** Which cat somebody is. */
const who = (api, id) => catOf(api.code, api.players, id);

const GOLD = '#FFD02E', GREY = '#C9D3DA';
const CATCH = ['#FF9E7A', '#7BE08E', '#D9B3FF', '#FFFFFF', '#FF9FC6', '#5FE0D0'];

function roundLabel(data, finished = false) {
  // roundsPlayed already includes the round whose results are on screen.
  const base = `Round ${Math.min(data.roundsPlayed + (finished ? 0 : 1), data.roundLimit)} of ${data.roundLimit}`;
  return data.overtimeExtensions > 0 ? `${base}, overtime` : base;
}

/** One TV screen: a headline card, something in the middle, everyone below. */
function screen(data, api, { kicker, title, text, middle, actions }) {
  const long = String(title).length > 34;
  return el('div', { class: 'pp-tv fs-tv' },
    el('div', { class: 'fs-top pp-card', dataset: { len: long ? 'long' : 'normal' } },
      el('div', { class: 'pp-kicker' }, kicker),
      el('h1', { class: 'pp-title' }, title),
      text ? el('p', {}, text) : null),
    el('div', { class: actions ? 'fs-stack' : 'fs-mid' },
      middle,
      actions ? el('div', { class: 'fs-actions' }, actions) : null),
    haulCrowd(data, api));
}

/** Everyone, in their usual spots, holding their Haul. */
function haulCrowd(data, api) {
  const rows = new Map((data.standings || []).map((p) => [p.id, p]));
  const top = Math.max(0, ...[...rows.values()].map((p) => p.stash));
  const sunk = new Set(capsized(data.resolution));
  const waiting = data.waitingFor && new Set(data.waitingFor.map((p) => p.id));
  const haul = (p) => (rows.has(p.id) ? rows.get(p.id).stash : 0);
  return crowd(api.players, {
    body: (_, p) => boat(who(api, p.id), { haul: haul(p), sunk: sunk.has(p.id) }),
    chip: haul,
    best: (p) => top > 0 && haul(p) === top,
    note: waiting ? (p) => (rows.has(p.id) && !waiting.has(p.id) && data.submittedCount > 0 ? 'In!' : null) : null,
    name: (p) => p.name + (rows.has(p.id) && rows.get(p.id).hope ? ' :)' : ''),
  });
}

function someNames(names) {
  if (names.length > 3) return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function skipButton(api, label) {
  return el('button', { class: 'jf-btn', onClick: () => api.advance() }, label);
}

/** Everyone who ended the round upside down. */
function capsized(r) {
  if (!r) return [];
  return [...(r.collided || []), ...(r.bustChain || []), ...(r.kind === 'duelUnclaimed' ? r.candidateIds || [] : [])];
}

/** Every cast as a fish, biggest first. Gold won, grey is out of the running. */
function castFish(bids, resolution, bribe) {
  const r = resolution || {};
  const out = new Set(capsized(r));
  const sorted = [...(bids || [])].sort((a, b) => b.value - a.value);
  const n = sorted.length;
  const perRow = n <= 5 ? n : n <= 12 ? Math.ceil(n / 2) : n <= 21 ? Math.ceil(n / 3) : 8;
  const width = Math.min(n <= 4 ? 22 : 17, 92 / Math.max(1, perRow) - 2, n <= 5 ? 99 : n <= 12 ? 14.5 : n <= 21 ? 8.6 : 6);
  const node = el('div', { class: 'fs-casts' }, sorted.map((b, i) => el('div', {
    class: 'fs-cast', dataset: { out: String(out.has(b.id)) },
  },
    fish(b.value, b.id === r.winnerId ? GOLD : out.has(b.id) ? GREY : CATCH[i % CATCH.length], { sunk: out.has(b.id) }),
    b.slip ? bribe(b.id).icon() : null,
    el('span', { class: 'pp-pill' }, el('span', {}, b.name), b.slip ? el('em', {}, 'Slip') : null))));
  node.style.setProperty('--fw', `calc(var(--u) * ${width.toFixed(2)})`);
  return node;
}

/** Small enough that the longest word in a name stays on one line. */
function nameSize(name, max) {
  const longest = Math.max(1, ...String(name).split(/\s+/).map((w) => w.length));
  return Math.max(1.7, Math.min(max, 26 / longest)).toFixed(2);
}

/** The people fighting over the Market, with the timer (or "vs") between them. */
function fighters(candidates, api, middle) {
  const cards = candidates.map((c) => el('div', { class: 'fs-fighter pp-card' }, boat(who(api, c.id)), el('b', { style: { fontSize: `calc(var(--u) * ${nameSize(c.name, candidates.length > 2 ? 2.4 : 3.8)})` } }, c.name)));
  if (cards.length === 2) return el('div', { class: 'fs-duel', dataset: { n: '2' } }, cards[0], middle, cards[1]);
  return el('div', { class: 'fs-duel', dataset: { n: cards.length > 2 ? 'many' : '1' } }, cards, middle);
}

const versus = () => el('div', { class: 'fs-vs', 'aria-hidden': 'true' }, 'vs');

function resolutionHeadline(resolution) {
  if (!resolution) return 'Round resolved';
  switch (resolution.kind) {
    case 'schooling':
      return `Schooling Together at ${resolution.value}!`;
    case 'noWinner':
      return 'No survivors this round';
    case 'duelUnclaimed':
      return 'DUEL! went unclaimed';
    case 'win':
      return `${resolution.winnerName} wins the round`;
    default:
      return 'Round resolved';
  }
}

/** "A curly fry and a donut in one round?" */
function caught(ids, bribe) {
  const names = ids.map((id) => bribe(id).name);
  const list = names.length > 3 ? `${names.length} bribes` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${list[0].toUpperCase()}${list.slice(1)} in one round? The Market noticed.`;
}

function resolutionDetail(resolution, bribe) {
  if (!resolution) return '';
  switch (resolution.kind) {
    case 'schooling':
      return 'Everyone wrote the same number. Everyone earns 1 Bragging Right and the game ends now.';
    case 'noWinner':
      return (resolution.collided || []).length
        ? `${caught(resolution.collided, bribe)} Everyone who Slipped is back to 10 fish.`
        : 'Every cast capsized. No Toll, and nobody gets the Market.';
    case 'duelUnclaimed':
      return `${(resolution.candidateNames || []).join(' and ')} both reset to 10 fish. Nobody claimed the DUEL! in time.`;
    case 'win': {
      const parts = [resolution.soleSlip
        ? `The Market took ${bribe(resolution.winnerId).name}: all ${resolution.bank} fish, no Toll.`
        : resolution.tariff ? `Toll ${resolution.tariff}, Market ${resolution.bank}.` : `All ${resolution.bank} fish in the Market, no Toll.`];
      const hit = (resolution.collided || []).length;
      const sunk = (resolution.bustChain || []).length;
      if (hit) parts.push(`${caught(resolution.collided, bribe)} ${hit === 2 ? 'Both' : 'All'} capsized to 10.`);
      if (sunk) parts.push(`${sunk} capsized.`);
      return parts.join(' ');
    }
    default:
      return '';
  }
}

function personalOutcome(playerId, resolution) {
  if (!resolution) return '';
  switch (resolution.kind) {
    case 'schooling':
      return 'Schooling Together! You earned 1 Bragging Right';
    case 'noWinner':
      return 'No one won this round.';
    case 'duelUnclaimed':
      return (resolution.candidateIds || []).includes(playerId)
        ? 'Nobody claimed the DUEL! in time. Your Haul reset to 10.'
        : 'The DUEL! went unclaimed. That round is void.';
    case 'win':
      if (resolution.winnerId === playerId) return 'You won the round!';
      if (resolution.bustChain && resolution.bustChain.includes(playerId)) return "You capsized. Your Haul reset to 10.";
      if (resolution.collided && resolution.collided.includes(playerId)) return 'Your bribe got noticed. Your Haul is back to 10.';
      return "You're safe this round.";
    default:
      return '';
  }
}

// ---------------------------------------------------------------------
// bidding form (controller only) — keeps an in-progress, not-yet-submitted
// draft in a module-level variable, NOT as component state (this is a pure
// render function per PROTOCOL.md §7). The shell re-renders this view on
// every server push (e.g. whenever another player submits their own bid),
// so without this the player's half-typed number would vanish mid-round;
// the draft is reset once this player's bid is actually submitted. This is
// a UI convenience only — it never feeds back into game logic, and it is
// explicitly acceptable per PROTOCOL.md §7 ("a renderer must never hold
// game state") because the draft isn't game state, it's unsent input.
// ---------------------------------------------------------------------

let draftValue = '';
let draftSlip = false;

/** Called from every other screen: a number typed for one round must not be
 *  waiting (with the Slip still ticked) in the next one. */
function clearDraft() {
  draftValue = '';
  draftSlip = false;
}

// phone pieces
/** The Market's eye, for anyone who Slipped last round. */
function eye() {
  return svgEl('svg', { viewBox: '0 0 48 32', class: 'fs-eye', 'aria-hidden': 'true' },
    svgEl('path', { d: 'M3 16 C12 1 36 1 45 16 C36 31 12 31 3 16 Z', fill: '#fff', stroke: '#141414', 'stroke-width': '4', 'stroke-linejoin': 'round' }),
    svgEl('circle', { cx: '24', cy: '16', r: '7.5', fill: '#141414' }));
}

function phone(api, ...kids) {
  return el('div', { class: 'fs-ph' }, ...kids,
    // Same place Smart Mouth shows which mouth is yours.
    api.me ? el(api.pickLook ? 'button' : 'div', { class: 'fs-me', type: api.pickLook ? 'button' : null, onClick: api.pickLook ? () => api.pickLook('cat') : null },
      cat(who(api, api.me.id)), el('span', {}, el('b', {}, api.me.name), catName(who(api, api.me.id))),
      api.pickLook ? el('i', { class: 'pk-change' }, 'Change') : null) : null);
}

function card(kicker, title, text, ...kids) {
  return el('div', { class: 'pp-card' },
    el('div', { class: 'pp-kicker' }, kicker),
    el('h1', { class: 'pp-title' }, title),
    text ? el('p', {}, text) : null,
    ...kids);
}

function stat(label, value) {
  const digits = String(value).length;
  return el('div', {}, label, el('strong', { style: digits > 4 ? { fontSize: `${Math.max(13, Math.floor(150 / digits))}px` } : null }, String(value)));
}

function stats(data) {
  return el('div', { class: 'fs-stats' },
    stat('Market', data.bank),
    stat('Your Haul', data.myStash));
}

function biddingController(data, api) {
  const bribe = bribeFor(api, api.me && api.me.id, data.roundsPlayed);
  if (data.hasSubmitted) {
    clearDraft();
    const bid = data.myBid;
    return phone(api,
      el('div', { class: 'fs-bigfish' }, fish(bid ? bid.value : '?')),
      card(roundLabel(data), 'Cast locked in',
        `You wrote ${bid ? bid.value : '?'}${bid && bid.slip ? ` and slipped the Market ${bribe.name}` : ''}. Waiting on ${data.waitingOn} more.`,
        stats(data)));
  }

  const numInput = el('input', {
    class: 'jf-field', type: 'number', inputmode: 'numeric', min: '0', step: '1',
    placeholder: 'How many fish?', 'aria-label': 'How many fish?', value: draftValue,
    // Lets controller.js's captureFocus() restore cursor + caret if the
    // tree is rebuilt while this field is focused.
    dataset: { jfFocus: 'fas-bid' },
    onInput: (e) => { draftValue = e.target.value; },
  });

  const submit = () => {
    // Only a genuinely empty field is stopped here. Everything else goes to
    // the server, which checks it and answers with a toast (PROTOCOL.md §5/§6).
    draftValue = numInput.value;
    if (draftValue === '') { numInput.focus(); return; }
    api.send('bid', { value: Math.trunc(Number(draftValue)), slip: draftSlip });
  };

  // `canSlip` is missing on an older relay, which has no such rule.
  const watched = data.canSlip === false;
  if (watched) draftSlip = false;

  return phone(api, card(roundLabel(data), 'Write your cast', null,
    stats(data),
    el('div', { class: 'fs-form' },
      numInput,
      watched
        ? el('div', { class: 'fs-watched' }, eye(), el('span', {}, 'No Slip this round', el('small', {}, 'The Market is watching you.')))
        : el('label', { class: 'jf-tap-option' },
        el('input', { type: 'checkbox', checked: draftSlip, onChange: (e) => { draftSlip = e.target.checked; } }),
        el('span', {}, `Slip the Market ${bribe.name}`, el('small', {}, 'Wins, unless someone else Slips too.')),
        bribe.icon()),
      el('button', { class: 'jf-btn jf-btn-primary jf-btn-block', onClick: submit }, 'Lock in cast'))));
}

// ---------------------------------------------------------------------
// DISPLAY
// ---------------------------------------------------------------------

const display = {
  bidding(data, api) {
    const missing = data.participantCount - data.submittedCount;
    const waiting = data.waitingFor || [];
    return screen(data, api, {
      kicker: `Fish and Slips, ${roundLabel(data).toLowerCase()}`,
      title: 'Write your cast on your phone',
      middle: [
        el('div', { class: 'fs-market' }, fish(data.bank), el('span', { class: 'pp-pill' }, 'fish in the Market')),
        el('div', { class: 'fs-side pp-card' },
          el('div', { class: 'fs-count' }, `${data.submittedCount} / ${data.participantCount} `, el('small', {}, 'casts in')),
          waiting.length
            ? el('p', { dataset: { role: 'who' } }, `Waiting on ${waiting.map((p) => p.name + (p.connected ? '' : ' (phone asleep)')).join(', ')}`)
            : null,
          // Bidding has no timer, so without this one idle phone freezes the game.
          data.submittedCount > 0 && missing > 0
            ? skipButton(api, `Go without the last ${missing === 1 ? 'player' : `${missing} players`}`)
            : null,
          el('p', { dataset: { role: 'log' } },
            (data.watched || []).length ? `The Market is watching ${someNames(data.watched)}: no Slip this round.`
              : data.log && data.log.length ? data.log[0] : 'The number by each player is their Haul.')),
      ],
    });
  },

  revealed(data, api) {
    // roundsPlayed already counts the round on screen.
    const bribe = (id) => bribeFor(api, id, data.roundsPlayed - 1);
    return screen(data, api, {
      kicker: roundLabel(data, true),
      title: resolutionHeadline(data.resolution),
      text: resolutionDetail(data.resolution, bribe),
      middle: castFish(data.bids, data.resolution, bribe),
      actions: el('button', { class: 'jf-btn jf-btn-primary', onClick: () => api.advance() },
        data.gameEnding ? 'See final standings' : 'Next round'),
    });
  },

  'duel-race'(data, api) {
    const { candidates, value, endsAt } = data.duel;
    return screen(data, api, {
      kicker: value == null ? 'New players want the Market' : `Tied at ${value}`,
      title: 'DUEL! First to claim it wins',
      middle: fighters(candidates, api, clock(api, endsAt)),
      actions: data.canPoach === false ? el('span', { class: 'pp-pill' }, 'If nobody claims it, both drop to 10 fish.') : el('span', { class: 'pp-pill' }, `Not playing yet? Join with ${api.code} right now to steal it.`),
    });
  },

  'duel-vote'(data, api) {
    const { candidates, value, reason, votesIn, votesNeeded, voteRound } = data.duel;
    const newcomer = reason === 'newcomer';
    return screen(data, api, {
      kicker: (newcomer ? 'New players want the Market' : `DUEL! Tied at ${value}`) + (voteRound > 0 ? `, vote ${voteRound + 1}` : ''),
      title: 'Vote on your phone',
      middle: fighters(candidates, api, candidates.length === 2 ? versus() : null),
      actions: [
        el('span', { class: 'pp-pill' }, `Votes: ${votesIn} / ${votesNeeded}`),
        skipButton(api, votesIn > 0 ? 'Count the votes now' : 'Pick a winner at random'),
      ],
    });
  },

  poach(data, api) {
    const names = data.candidates.map((c) => c.name).join(' and ');
    return screen(data, api, {
      kicker: 'Fresh Catch!',
      title: data.candidates.length > 1 ? `${names} will DUEL for the Market` : `${names} is poaching the Market`,
      text: `All ${data.bank} fish are on the line. The round in progress is void.`,
      middle: fighters(data.candidates, api, clock(api, data.endsAt)),
    });
  },
};

// ---------------------------------------------------------------------
// CONTROLLER
// ---------------------------------------------------------------------

const controller = {
  bidding: biddingController,

  revealed(data, api) {
    const me = api.me && api.me.id;
    return phone(api,
      el('div', { class: 'fs-mine' }, boat(who(api, me), { haul: data.myStash, sunk: capsized(data.resolution).includes(me) })),
      card(roundLabel(data, true), personalOutcome(api.me && api.me.id, data.resolution),
      data.canSlip === false && !data.gameEnding ? 'The Market is watching you now: no Slip next round.' : 'Full results are on the TV.', stats(data)));
  },

  'duel-race'(data, api) {
    if (data.isCandidate) {
      return phone(api,
        card('DUEL!', 'First tap wins', data.duel.value == null ? null : `You tied at ${data.duel.value}.`, clock(api, data.duel.endsAt)),
        el('button', { class: 'fs-claim', disabled: !!data.alreadyClaimed, onClick: () => api.send('duelRace', {}) }, 'CLAIM IT'));
    }
    return phone(api, card('DUEL!', 'Watch the TV', `${data.duel.candidates.map((c) => c.name).join(' and ')} are racing to claim it.`,
      clock(api, data.duel.endsAt)));
  },

  'duel-vote'(data, api) {
    if (data.isCandidate) {
      return phone(api, card('DUEL!', "You're sitting this one out",
        data.duel.reason === 'newcomer' ? 'Everyone else is voting on who poaches the Market.' : `You tied at ${data.duel.value}. Everyone else is voting.`));
    }
    if (!data.isVoter) return phone(api, card('DUEL!', 'Watch the TV', 'A DUEL! is underway.'));
    return phone(api,
      card('DUEL!', 'Who should win it?', data.myVote ? 'Vote in. You can change it until everyone has voted.' : null),
      el('div', { class: 'fs-votes' },
        data.duel.candidates.map((c) => el('button', {
          class: 'jf-tap-option', 'aria-pressed': String(data.myVote === c.id),
          onClick: () => api.send('duelVote', { candidateId: c.id }),
        }, cat(who(api, c.id)), c.name))));
  },

  poach(data, api) {
    if (data.isCandidate) {
      return phone(api, card('Fresh Catch!', data.multiway ? "You're DUEL-ing for the Market!" : "You're poaching the Market!",
        data.multiway ? 'Someone else joined at the same moment, so you fight for it.' : `All ${data.bank} fish are about to be yours.`,
        clock(api, data.endsAt)));
    }
    return phone(api, card('Fresh Catch!', 'A new player is joining', 'This round is void for everyone already playing.'));
  },
};

for (const view of Object.keys(controller)) {
  if (view === 'bidding') continue;
  const draw = controller[view];
  controller[view] = (data, api) => { clearDraft(); return draw(data, api); };
}

export default {
  id: 'fish-and-slips',
  title: 'Fish and Slips',
  blurb: 'Secret bids. Steal the Market.',
  display,
  controller,
};
