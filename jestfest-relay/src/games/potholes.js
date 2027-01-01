// Potholes: server-side state machine.
//
// Rules come from Potholes.md in the vault. One prompt, everybody but the
// judge plays a card from their hand, the judge alone picks the winner, and
// the judge changes every round.
//
// The twist is the Rut. Lose X rounds in a row and you earn a token. While the
// judge is thinking, a token buys one of three things:
//   Repave  throw out any cards and draw new ones
//   Patch   reword a card in your hand
//   Pave    write a card from scratch. Not done when the judge picks? The token
//           isn't spent, and the phone keeps the words for next time.
// Winning clears the streak, never a token you already have. After the last
// round the table votes on every card that was written or reworded.
//
// Wire contract: PROTOCOL.md §5 (server module), §6 (non-negotiables), v1.6.

import { PROMPTS, RESPONSES } from "./potholes-deck.js";
import { REMOVED } from "./potholes-removed.js";
import { SHARED } from "./shared-prompts.js";

const GONE = new Set(REMOVED.map((t) => t.toLowerCase()));

const PACKS = ["lds", "family-friendly", "unhinged"];
const HAND = 10;
const SUBMIT_MS = 60_000;
const SUBMIT_TWO_MS = 80_000; // two blanks, two cards to find
const JUDGE_MS = 90_000;
const VOTE_MS = 20_000;
const LEEWAY_MS = 1_500; // taps already on their way when the clock hits zero still count
const AWAY_HOLD_MS = 20_000; // how long a step waits for a phone that dropped
const MAX_CARD_LEN = 120;
const MAX_MADE = 16; // most cards the end-of-game vote will go through

const X_MIN = 2, X_MAX = 5; // what the host can pick
// The automatic number: 3, or 2 where people need the help sooner.
const X_USUAL = 3, X_HELP = 2;
const SMALL_TABLE = 4; // few rounds, so 3 in a row hardly ever happens
const LONG_STREAKS = 3; // this many streaks of this length mean some people can't catch a break

const BLANK = /_{3,}/g;
const blanksIn = (text) => Math.max(1, (text.match(BLANK) || []).length);
const clean = (text) => String(text == null ? "" : text).replace(/\s+/g, " ").trim().slice(0, MAX_CARD_LEN);

function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default class Potholes {
  static id = "potholes";
  static title = "Potholes";
  static minPlayers = 3; // a judge, and two people to choose between
  static maxPlayers = null;
  static allowsMidGameJoin = true;
  static usesSavedCards = true; // room.js loads them into ctx.memory.kept first

  constructor(ctx) {
    this.ctx = ctx;
    this.s = {
      phase: "setup", // setup | submit | judging | result | vote-keep | vote-pack | vote-done | final
      packs: ["lds", "family-friendly"],
      turns: 2, // how many times everybody judges
      madeIn: true, // player-made cards from earlier games are dealt too
      xSetting: "auto", // 'auto', or a number the host froze it at
      x: X_USUAL,
      round: 0, rounds: 0,
      players: {}, // id -> {hand, score, rut, toward, tokens, judged, tool}
      names: {},
      order: [], // seating for the judge rotation
      streaks: [], // finished losing streaks, for the automatic number
      drawPile: [], discard: [], promptPile: [],
      made: [], // every Paved or Patched card: {id, text, by, kind}
      cur: null, // this round
      vote: null,
      endsAt: null,
      paused: null, // {left} while the host has the room on hold
      awaySince: {},
    };
  }

  // -- cards -----------------------------------------------------------------
  // Ids: r12 is a printed card, m3 was made this game, k0 was made by players in an earlier game.

  /** Voted in by some table, this one or another. Saved for good by ctx.saveCard. */
  get kept() { return (this.ctx.memory && this.ctx.memory.kept) || []; }

  cardText(id) {
    const n = Number(id.slice(1));
    if (id[0] === "m") return (this.s.made.find((c) => c.id === id) || { text: "" }).text;
    if (id[0] === "k") return (this.kept[n] || { text: "" }).text;
    return (RESPONSES[n] || [""])[0];
  }

  /** Cards with kids in them sit out whenever Unhinged is in. */
  live([, pack, kids]) { return this.s.packs.includes(pack) && !(kids && this.s.packs.includes("unhinged")); }

  dealable(c) { return this.s.madeIn && this.s.packs.includes(c.pack) && !GONE.has(c.text.toLowerCase()); }

  buildPiles() {
    const rand = () => this.ctx.random();
    const cards = RESPONSES.map((c, i) => (this.live(c) ? `r${i}` : null)).filter(Boolean)
      .concat(this.kept.map((c, i) => (this.dealable(c) ? `k${i}` : null)).filter(Boolean));
    this.s.drawPile = shuffle(cards, rand);
    this.s.discard = [];
    this.s.promptPile = this.freshPrompts();
    // A small deck and a big room: smaller hands, so there is always a card to draw.
    this.s.handSize = Math.max(3, Math.min(HAND, Math.floor((cards.length * 0.85) / Math.max(1, this.ctx.players.length))));
  }

  /** Prompts this room hasn't seen tonight come first. */
  freshPrompts() {
    const seen = new Set((this.ctx.memory && this.ctx.memory.seen) || []);
    for (const i of (this.ctx.night && this.ctx.night.seenShared) || []) seen.add(`s${i}`); // Smart Mouth may have used it
    // Numbers are this game's own prompts, "s2" is a shared one.
    const all = [...PROMPTS.map((c, i) => (this.live(c) ? i : null)), ...SHARED.map((c, i) => (this.live(c) ? `s${i}` : null))].filter((i) => i !== null);
    const mixed = shuffle(all, () => this.ctx.random());
    return [...mixed.filter((i) => seen.has(i)), ...mixed.filter((i) => !seen.has(i))]; // drawn from the end
  }

  draw() {
    if (!this.s.drawPile.length) {
      this.s.drawPile = shuffle(this.s.discard, () => this.ctx.random());
      this.s.discard = [];
    }
    return this.s.drawPile.pop();
  }

  fill(id, size = this.s.handSize) {
    const p = this.s.players[id];
    while (p.hand.length < size) {
      const c = this.draw();
      if (!c) return;
      p.hand.push(c);
    }
  }

  // -- people ------------------------------------------------------------------

  seat(id) {
    if (this.s.players[id]) return;
    const others = Object.values(this.s.players);
    this.s.players[id] = {
      hand: [], score: 0, rut: 0, toward: 0, tokens: 0, tool: null,
      judged: others.length ? Math.min(...others.map((p) => p.judged)) : 0,
    };
    this.s.order.push(id);
  }

  name(id) {
    const p = this.ctx.players.find((q) => q.id === id);
    if (p) this.s.names[id] = p.name;
    return p ? p.name : this.s.names[id] || "Someone who left";
  }

  here() { return this.ctx.players.filter((p) => p.connected).map((p) => p.id); }

  /** Everyone a step waits for: connected, or gone for less than AWAY_HOLD_MS. */
  waitingIds() {
    const now = this.ctx.now();
    return this.ctx.players
      .filter((p) => p.connected || (p.id in this.s.awaySince && now < this.s.awaySince[p.id] + AWAY_HOLD_MS))
      .map((p) => p.id);
  }

  armAway() {
    const now = this.ctx.now();
    const left = Object.values(this.s.awaySince).map((t) => t + AWAY_HOLD_MS - now).filter((ms) => ms > 0);
    if (left.length) this.ctx.setTimer("away", Math.min(...left));
  }

  // -- lifecycle -----------------------------------------------------------------

  start() { for (const p of this.ctx.players) this.name(p.id); }

  onPlayerJoin(player) {
    this.name(player.id);
    if (this.s.phase === "setup") return;
    this.seat(player.id);
    if (!["vote-keep", "vote-pack", "vote-done", "final"].includes(this.s.phase)) this.fill(player.id);
  }

  onPlayerDisconnect(id) { this.s.awaySince[id] = this.ctx.now(); this.armAway(); }

  onPlayerReconnect(player) { delete this.s.awaySince[player.id]; }

  onPlayerLeave(id) {
    delete this.s.awaySince[id];
    const p = this.s.players[id];
    if (p) {
      this.s.discard.push(...p.hand);
      delete this.s.players[id];
      this.s.order = this.s.order.filter((x) => x !== id);
    }
    if (this.s.phase === "submit" && this.s.cur.judge === id) this.passTheGavel();
    this.settle();
  }

  /** The judge left while people were choosing. Someone who hasn't played yet
   *  takes over; if everyone has, the cards go back and the round is a wash. */
  passTheGavel() {
    const cur = this.s.cur;
    const next = this.nextJudge(this.here().filter((id) => !cur.plays[id]));
    if (next) { cur.judge = next; delete cur.picks[next]; } else this.finishRound(null, "gone");
  }

  onTimer(name) {
    if (this.s.paused) return;
    if (name === "away") { this.armAway(); this.settle(); return; }
    if (name !== "phase") return;
    switch (this.s.phase) {
      case "submit": this.finishSubmit(); break;
      case "judging": this.finishRound(null, "slow"); break;
      case "vote-keep": this.finishKeep(); break;
      case "vote-pack": this.finishPack(); break;
    }
  }

  setClock(ms, leeway = 0) {
    this.s.endsAt = this.ctx.now() + ms;
    this.ctx.setTimer("phase", ms + leeway);
  }
  stopClock() { this.s.endsAt = null; this.ctx.clearTimer("phase"); }

  /** Moves on early if nobody is left to wait for. */
  settle() {
    if (this.s.paused) return;
    const wait = this.waitingIds();
    const { phase, cur, vote } = this.s;
    if (phase === "submit") {
      if (wait.every((id) => id === cur.judge || cur.plays[id] || !this.s.players[id] || !this.canPlay(id))) this.finishSubmit();
    } else if (phase === "judging") {
      const j = this.ctx.players.find((p) => p.id === cur.judge);
      const since = Math.max(this.s.awaySince[cur.judge] || 0, cur.judgingAt);
      if (!j || (!j.connected && this.ctx.now() >= since + AWAY_HOLD_MS)) this.finishRound(null, "gone");
      else if (!j.connected) this.ctx.setTimer("away", since + AWAY_HOLD_MS - this.ctx.now());
    } else if (phase === "vote-keep") {
      if (wait.every((id) => id in vote.votes)) this.finishKeep();
    } else if (phase === "vote-pack") {
      if (wait.every((id) => id in vote.votes)) this.finishPack();
    }
  }

  // -- the host's buttons ----------------------------------------------------------

  onHostAction(a) {
    const s = this.s;
    if (a.action === "setGameScore") {
      if (s.players[a.playerId]) s.players[a.playerId].score = a.value;
      return;
    }
    if (a.action !== "gameOption") return;
    if (a.key === "pause") { if (a.value) this.pause(); else this.resume(); return; }
    if (a.key === "x" && (a.value === "auto" || (Number.isInteger(a.value) && a.value >= X_MIN && a.value <= X_MAX))) {
      s.xSetting = a.value;
      this.updateX();
      return;
    }
    if (s.phase !== "setup") return;
    if (a.key === "pack" && PACKS.includes(a.value)) {
      const next = PACKS.filter((p) => (p === a.value) !== s.packs.includes(p));
      if (next.length) s.packs = next; // one pack always stays in
    } else if (a.key === "made" && typeof a.value === "boolean") s.madeIn = a.value;
    else if (a.key === "turns" && [1, 2, 3].includes(a.value)) s.turns = a.value;
  }

  pause() {
    if (this.s.paused || !this.s.endsAt) return; // only a screen with a clock needs holding
    this.s.paused = { left: Math.max(5_000, this.s.endsAt - this.ctx.now()) };
    this.stopClock();
  }

  resume() {
    if (!this.s.paused) return;
    const { left } = this.s.paused;
    this.s.paused = null;
    this.setClock(left, this.s.phase === "submit" ? LEEWAY_MS : 0);
    if (this.s.cur) this.s.cur.judgingAt = Math.max(this.s.cur.judgingAt || 0, this.ctx.now());
    this.armAway();
    this.settle();
  }

  onAdvance() {
    const s = this.s;
    if (s.paused) return;
    if (s.phase === "setup") this.deal();
    else if (s.phase === "submit") { if (this.canSkip()) this.finishSubmit(); }
    else if (s.phase === "result") { if (s.round >= s.rounds) this.startVotes(); else this.startRound(); }
    else if (s.phase === "vote-done") s.phase = "final";
    else if (s.phase === "final") this.finishGame();
  }

  // -- rounds ------------------------------------------------------------------------

  deal() {
    const ids = shuffle(this.ctx.players.map((p) => p.id), () => this.ctx.random());
    for (const id of ids) this.seat(id);
    if (this.ctx.night) this.ctx.night.packs = this.s.packs; // Smart Mouth follows the same decks
    this.buildPiles();
    for (const id of ids) this.fill(id);
    this.updateX();
    this.s.rounds = ids.length * this.s.turns;
    this.startRound();
  }

  /** Whoever has judged least, in seating order. */
  nextJudge(from) {
    const ok = this.s.order.filter((id) => from.includes(id));
    if (!ok.length) return null;
    const least = Math.min(...ok.map((id) => this.s.players[id].judged));
    return ok.find((id) => this.s.players[id].judged === least);
  }

  startRound() {
    const s = this.s;
    for (const p of this.ctx.players) { this.seat(p.id); this.name(p.id); s.players[p.id].tool = null; this.fill(p.id); }
    if (!s.promptPile.length) s.promptPile = this.freshPrompts();
    const index = s.promptPile.pop();
    if (this.ctx.memory) {
      const seen = (this.ctx.memory.seen || []).filter((i) => i !== index);
      this.ctx.memory.seen = [...seen, index].slice(-80);
    }
    const shared = typeof index === "string" ? Number(index.slice(1)) : null;
    if (shared !== null && this.ctx.night) this.ctx.night.seenShared = [...new Set([...(this.ctx.night.seenShared || []), shared])];
    const text = (shared === null ? PROMPTS[index] : SHARED[shared])[0];
    const judge = this.nextJudge(this.here()) || this.nextJudge(s.order);
    s.round += 1;
    s.cur = { text, need: blanksIn(text), judge, picks: {}, plays: {}, shown: [], judgingAt: 0, result: null };
    s.phase = "submit";
    this.setClock(s.cur.need > 1 ? SUBMIT_TWO_MS : SUBMIT_MS, LEEWAY_MS);
  }

  canPlay(id) { return this.s.players[id].hand.length >= this.s.cur.need; }

  /** Enough people have played that the rest can be left behind. */
  canSkip() { return Object.keys(this.s.cur.plays).length >= 2; }

  play(id, cards) {
    const p = this.s.players[id];
    p.hand = p.hand.filter((c) => !cards.includes(c));
    this.s.cur.plays[id] = cards;
    delete this.s.cur.picks[id];
  }

  finishSubmit() {
    const { cur } = this.s;
    // Picked but never locked in: it still counts.
    for (const [id, cards] of Object.entries(cur.picks)) {
      if (this.s.players[id] && id !== cur.judge && !cur.plays[id] && cards.length === cur.need) this.play(id, cards);
    }
    this.stopClock();
    cur.shown = shuffle(Object.keys(cur.plays), () => this.ctx.random());
    if (!cur.shown.length) { this.finishRound(null, "empty"); return; }
    this.s.phase = "judging";
    cur.judgingAt = this.ctx.now();
    this.setClock(JUDGE_MS);
    this.settle(); // the judge's phone may be gone already
  }

  /** `why` says what happened when nobody won: 'slow', 'gone' or 'empty'. */
  finishRound(winner, why = null) {
    const s = this.s, { cur } = s;
    this.stopClock();
    const earned = [];
    for (const [id, cards] of Object.entries(cur.plays)) {
      s.discard.push(...cards);
      const p = s.players[id];
      if (!p || !winner) continue; // no winner, no losers
      if (id === winner) {
        if (p.rut) s.streaks.push(p.rut);
        p.score += 1; p.rut = 0; p.toward = 0;
      } else { p.rut += 1; p.toward += 1; }
    }
    if (winner) this.updateX();
    for (const id of Object.keys(cur.plays)) {
      const p = s.players[id];
      if (p && winner && p.toward >= s.x) { p.tokens += 1; p.toward = 0; earned.push(id); }
    }
    if (s.players[cur.judge]) s.players[cur.judge].judged += 1;
    // Anyone still writing when the judge picked keeps their token.
    const roadwork = Object.keys(s.players).filter((id) => s.players[id].tool === "pave");
    for (const p of Object.values(s.players)) p.tool = null;
    cur.result = { winner, why, earned, roadwork };
    if (winner) this.name(winner);
    s.phase = "result";
  }

  /** The automatic number. Long losing streaks bring tokens sooner, because
   *  that is where the waiting hurts. Counts finished streaks and ones still going. */
  updateX() {
    const s = this.s;
    if (s.xSetting !== "auto") { s.x = s.xSetting; return; }
    const long = [...s.streaks, ...Object.values(s.players).map((p) => p.rut)].filter((n) => n >= LONG_STREAKS);
    s.x = this.ctx.players.length <= SMALL_TABLE || long.length >= LONG_STREAKS ? X_HELP : X_USUAL;
  }

  // -- phones ---------------------------------------------------------------------------

  onAction(id, a) {
    const s = this.s, p = s.players[id];
    if (!p || s.paused || !a) return;
    if (s.phase === "submit") {
      const { cur } = s;
      if (id === cur.judge || cur.plays[id]) return;
      if (a.action !== "choose" && a.action !== "play") return;
      const cards = Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
      if (cards.length > cur.need || cards.some((c) => !p.hand.includes(c))) return;
      if (a.action === "choose") { cur.picks[id] = cards; return; }
      if (cards.length !== cur.need) return;
      this.play(id, cards);
      this.settle();
    } else if (s.phase === "judging") {
      if (id === s.cur.judge) {
        if (a.action !== "judge" || !Number.isInteger(a.pick)) return;
        const winner = s.cur.shown[a.pick];
        if (winner) this.finishRound(winner);
      } else this.spend(id, p, a);
    } else if (s.phase === "vote-keep") {
      if (a.action !== "vote" || typeof a.keep !== "boolean" || a.n !== s.vote.at) return;
      s.vote.votes[id] = a.keep;
      this.settle();
    } else if (s.phase === "vote-pack") {
      if (a.action !== "vote" || !PACKS.includes(a.pack) || a.n !== s.vote.at) return;
      s.vote.votes[id] = a.pack;
      this.settle();
    }
  }

  /** Tokens, only while the judge is thinking. */
  spend(id, p, a) {
    const text = clean(a.text);
    switch (a.action) {
      case "repave": {
        const dump = Array.isArray(a.cards) ? [...new Set(a.cards)] : [];
        if (!p.tokens || p.tool || !dump.length || dump.some((c) => !p.hand.includes(c))) return;
        const size = p.hand.length;
        p.tokens -= 1;
        p.hand = p.hand.filter((c) => !dump.includes(c));
        this.fill(id, size); // before they hit the discard, so the same card can't come straight back
        this.s.discard.push(...dump);
        this.fill(id, size);
        this.ctx.toast(id, "info", "Freshly paved. New cards are in your hand.");
        break;
      }
      case "patch": {
        if (!p.tokens || p.tool || !text || !p.hand.includes(a.card) || text === this.cardText(a.card)) return;
        p.tokens -= 1;
        const old = this.s.made.find((c) => c.id === a.card);
        if (old) { old.text = text; old.by = id; } else {
          const made = this.make(id, text, "patch");
          p.hand = p.hand.map((c) => (c === a.card ? made : c));
          this.s.discard.push(a.card);
        }
        this.ctx.toast(id, "info", "Patched. It's in your hand.");
        break;
      }
      case "pave-start":
        if (p.tokens && !p.tool) p.tool = "pave";
        break;
      case "pave-stop":
        p.tool = null;
        break;
      case "pave":
        if (p.tool !== "pave" || !p.tokens || !text) return;
        p.tokens -= 1; // only a finished card costs anything
        p.tool = null;
        p.hand.unshift(this.make(id, text, "pave"));
        this.ctx.toast(id, "info", "Paved. It's in your hand for next round.");
        break;
    }
  }

  make(by, text, kind) {
    const id = `m${this.s.made.length}`;
    this.s.made.push({ id, text, by, kind });
    return id;
  }

  // -- the pothole vote -------------------------------------------------------------------

  startVotes() {
    const seen = new Set(this.kept.map((c) => c.text.toLowerCase()));
    const queue = [];
    for (const c of this.s.made) {
      const key = c.text.toLowerCase();
      if (!seen.has(key) && queue.length < MAX_MADE) { seen.add(key); queue.push(c.id); }
    }
    this.s.vote = { queue, at: -1, votes: {}, kept: [], dumped: [] };
    if (queue.length) this.nextVote(); else this.s.phase = "final";
  }

  nextVote() {
    const v = this.s.vote;
    v.at += 1; v.votes = {};
    if (v.at >= v.queue.length) { this.stopClock(); this.s.phase = "vote-done"; return; }
    this.s.phase = "vote-keep";
    this.setClock(VOTE_MS);
    this.settle();
  }

  finishKeep() {
    const v = this.s.vote, all = Object.values(v.votes);
    const yes = all.filter(Boolean).length;
    if (yes > all.length - yes) {
      v.votes = {};
      this.s.phase = "vote-pack";
      this.setClock(VOTE_MS);
      this.settle();
    } else { v.dumped.push(this.cardText(v.queue[v.at])); this.nextVote(); }
  }

  finishPack() {
    const v = this.s.vote, count = (p) => Object.values(v.votes).filter((x) => x === p).length;
    const top = Math.max(...PACKS.map(count));
    // A tie goes to the wilder pack, so a questionable card never lands in a clean one.
    const pack = ["unhinged", "lds", "family-friendly"].find((p) => count(p) === top);
    const card = { text: this.cardText(v.queue[v.at]), pack };
    v.kept.push(card);
    if (this.ctx.memory) this.ctx.memory.kept = [...this.kept, card];
    if (this.ctx.saveCard) this.ctx.saveCard(card);
    this.nextVote();
  }

  leaders() {
    const rows = this.ctx.players.map((p) => ({ id: p.id, score: (this.s.players[p.id] || { score: 0 }).score }));
    const top = Math.max(0, ...rows.map((r) => r.score));
    return top > 0 ? rows.filter((r) => r.score === top).map((r) => r.id) : [];
  }

  /** Same as Smart Mouth: most points gets 1 Bragging Right, and a tie shares it. */
  finishGame() { this.ctx.end(this.leaders().map((playerId) => ({ playerId, points: 1 }))); }

  // -- views ---------------------------------------------------------------------------------

  rows() {
    return this.ctx.players.filter((p) => this.s.players[p.id])
      .map((p) => ({ id: p.id, name: p.name, score: this.s.players[p.id].score }))
      .sort((a, b) => b.score - a.score);
  }

  shared() {
    const s = this.s, { cur, vote } = s;
    const base = { round: s.round, rounds: s.rounds, endsAt: s.endsAt, rows: this.rows() };
    if (s.paused) return { ...base, secondsLeft: Math.ceil(s.paused.left / 1000), x: s.xSetting };
    switch (s.phase) {
      case "setup": {
        const n = this.ctx.players.length;
        return { packs: s.packs, turns: s.turns, rounds: n * s.turns, x: s.xSetting, madeIn: s.madeIn, made: this.kept.filter((c) => s.packs.includes(c.pack) && !GONE.has(c.text.toLowerCase())).length,
          counts: Object.fromEntries(PACKS.map((p) => [p, RESPONSES.filter((c) => c[1] === p).length])) };
      }
      case "submit":
        return { ...base, promptText: cur.text, need: cur.need, judge: { id: cur.judge, name: this.name(cur.judge) },
          doneIds: Object.keys(cur.plays), waitingFor: this.ctx.players.filter((p) => p.id !== cur.judge && !cur.plays[p.id]).length };
      case "judging":
        return { ...base, promptText: cur.text, judge: { id: cur.judge, name: this.name(cur.judge) },
          plays: cur.shown.map((id) => cur.plays[id].map((c) => this.cardText(c))) };
      case "result": {
        const { winner, why } = cur.result;
        return { ...base, promptText: cur.text, why, last: s.round >= s.rounds, judge: { id: cur.judge, name: this.name(cur.judge) },
          winner: winner ? { id: winner, name: this.name(winner), texts: cur.plays[winner].map((c) => this.cardText(c)) } : null };
      }
      case "vote-keep":
      case "vote-pack": {
        const c = s.made.find((m) => m.id === vote.queue[vote.at]);
        return { ...base, matchupNumber: vote.at + 1, count: vote.queue.length, n: vote.at, text: c.text, by: this.name(c.by), kind: c.kind,
          votedIds: Object.keys(vote.votes) };
      }
      case "vote-done": return { ...base, kept: vote.kept, dumped: vote.dumped };
      default: return { ...base, winners: this.leaders() };
    }
  }

  view() { return this.s.paused ? "paused" : this.s.phase; }

  displayView() {
    const data = this.shared();
    if (this.view() === "submit") data.canSkip = this.canSkip();
    return { view: this.view(), data };
  }

  controllerView(id) {
    const s = this.s, p = s.players[id], data = this.shared(), view = this.view();
    delete data.doneIds; delete data.votedIds;
    if (!p) return { view, data: { ...data, out: true } };
    const cards = () => p.hand.map((c) => ({ id: c, text: this.cardText(c), made: c[0] === "m" }));
    if (["submit", "judging", "result"].includes(view)) data.rut = { n: p.toward, x: s.x, tokens: p.tokens };
    if (view === "submit") {
      data.isJudge = id === s.cur.judge;
      data.played = s.cur.plays[id] ? s.cur.plays[id].map((c) => this.cardText(c)) : null;
      data.hand = data.isJudge || data.played ? [] : cards();
      data.picks = s.cur.picks[id] || [];
    } else if (view === "judging") {
      data.isJudge = id === s.cur.judge;
      if (!data.isJudge) { delete data.plays; data.hand = p.tokens || p.tool ? cards() : []; data.tool = p.tool; }
    } else if (view === "result") {
      data.won = s.cur.result.winner === id;
      data.earned = s.cur.result.earned.includes(id);
      data.roadwork = s.cur.result.roadwork.includes(id);
    } else if (view === "vote-keep" || view === "vote-pack") data.myVote = s.vote.votes[id] ?? null;
    return { view, data };
  }

  serialize() { return this.s; }
  restore(saved) { this.s = { ...this.s, ...saved }; }
}

