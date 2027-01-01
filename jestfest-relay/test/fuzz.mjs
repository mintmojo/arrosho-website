// usage: node fuzz.mjs <relaySrcDir> <games> [seed]
import { pathToFileURL } from 'url';
const [,, src, N='1500', only] = process.argv;
const { Room } = await import(pathToFileURL(src + '/room.js'));
const { SHARED, blanks } = await import(pathToFileURL(src + '/games/shared-prompts.js'));
const { PROMPTS, RESPONSES } = await import(pathToFileURL(src + '/games/potholes-deck.js'));
let clock = 1.8e12;
Room.prototype.now = () => clock;
const errs = []; Room.prototype.logGameError = (w, e) => errs.push(w + ': ' + (e?.stack || e).toString().split('\n').slice(0,2).join(' | '));
let S; const rnd = () => { S |= 0; S = S + 0x6D2B79F5 | 0; let t = Math.imul(S ^ S >>> 15, 1 | S); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;
const J = x => JSON.parse(JSON.stringify(x));
class WS { constructor() { this.last = {}; this.open = true; this.toasts=[]; } send(s) { const f = JSON.parse(s); this.last[f.t] = f; if (f.t==='toast') this.toasts.push(f.text); if (f.t === 'error') this.err = f.code; } close() { this.open = false; } serializeAttachment(a) { this.att = J(a); } deserializeAttachment() { return this.att ?? null; } }
class Sim {
  constructor() { const st = new Map(); this.st = st; this.socks = []; this.alarmAt = null;
    this.state = { storage: { get: async ks => new Map(ks.filter(k => st.has(k)).map(k => [k, J(st.get(k))])), put: async o => { for (const k in o) st.set(k, J(o[k])); }, delete: async k => st.delete(k), deleteAll: async () => st.clear(), setAlarm: async t => { this.alarmAt = t; }, deleteAlarm: async () => { this.alarmAt = null; } }, getWebSockets: () => this.socks.filter(s => s.open), acceptWebSocket() {} };
    this.wake(); this.players = []; }
  wake() { this.room = new Room(this.state, {}); }
  maybeSleep() { if (chance(.25)) this.wake(); }
  async conn(o) { const w = new WS(); this.socks.push(w); await this.room.handleNewConnection(w, { role: 'controller', name: '', rt: '', ...o }); return w; }
  async msg(w, t, f = {}) { this.maybeSleep(); if (w?.open) await this.room.webSocketMessage(w, JSON.stringify({ t, ...f })); }
  async drop(w) { w.open = false; this.maybeSleep(); await this.room.webSocketClose(w); }
  async tick(ms) { const end = clock + ms; let g = 0; while (this.alarmAt != null && this.alarmAt <= end && g++ < 200) { clock = Math.max(clock, this.alarmAt); this.alarmAt = null; this.maybeSleep(); await this.room.alarm(); } clock = end; }
  async init() { await this.room.handleInit({ json: async () => ({ code: 'ABCD' }) }); this.tv = await this.conn({ role: 'display' }); }
  async join(name) { const w = await this.conn({ name }); const p = { name, w, id: w.last.hello.playerId, rt: w.last.hello.reconnectToken }; this.players.push(p); return p; }
  async rejoin(p) { p.w = await this.conn({ name: p.name, rt: p.rt }); p.id = p.w.last.hello.playerId; p.rt = p.w.last.hello.reconnectToken; }
  live() { return this.players.filter(p => p.w.open); }
}
const viol = new Map(); let curSeed; const bad = (k, d = '') => { const v = viol.get(k) || { n: 0, ex: [] }; v.n++; if (v.ex.length < 2) v.ex.push(`seed ${curSeed} ${d}`); viol.set(k, v); };
// ---- independent Fish & Slips rules, written from the note. returns null when a DUEL is needed
function oracle(bids, stash, bank) {
  const s = { ...stash }, es = Object.entries(bids).map(([id, b]) => ({ id, ...b }));
  if (es.length >= 3 && es.every(e => !e.slip && e.value === es[0].value)) return s;
  let pool = es.filter(e => !e.slip); const sl = es.filter(e => e.slip);
  if (sl.length > 1) sl.forEach(e => s[e.id] = 10);
  if (sl.length === 1) { s[sl[0].id] += bank; return s; } // a lone Slip: the whole Market, no Toll
  let lead = null;
  for (;;) {
    let second = null;
    if (!pool.length) return s; pool.sort((a, b) => b.value - a.value); if (pool.length > 1 && pool[0].value === pool[1].value) return null; lead = pool.shift(); if (pool.length > 1 && pool[0].value === pool[1].value) return null; second = pool[0] || null;
    const toll = second ? Math.max(0, lead.value - second.value) : 0;
    if (toll > s[lead.id]) { s[lead.id] = 10; lead = null; continue; }
    s[lead.id] += bank - toll; if (second && toll > 0) s[second.id] += toll; return s;
  }
}
const G = s => s.st.get('gameState')?.data;
function scan(sim) {
  while (errs.length) bad('server code threw an error', errs.pop());
  const room = sim.st.get('meta'); if (!room || room.state !== 'in-game') return;
  const g = G(sim), seated = new Set(sim.st.get('players').map(p => p.id));
  for (const w of [sim.tv, ...sim.live().map(p => p.w)]) for (const t of ['display', 'controller']) if (w.last[t]) { const j = JSON.stringify(w.last[t]); if (/"name":"\?"|undefined|NaN/.test(j)) bad('screen shows a "?" player', w.last[t].view); }
  if (room.currentGame === 'kwiplash' && g) for (const m of [...(g.matchups || []), g.finalRound].filter(Boolean)) { const c = SHARED.find(c => c[0] === m.promptText); if (c) { sharedN++; if (!(room.night?.packs || ['family-friendly']).includes(c[1])) bad('Smart Mouth: shared prompt from a deck that is off', c[0]); if (blanks(c[0]) > 1) bad('Smart Mouth: two-blank prompt'); } }
  if (room.currentGame === 'potholes' && g?.cur) { const c = SHARED.find(c => c[0] === g.cur.text); if (c) { sharedN++; if (!g.packs.includes(c[1]) || (c[2] && g.packs.includes('unhinged'))) bad('Potholes: shared prompt that should be out', c[0]); } }
  if (room.currentGame === 'potholes' && g && g.phase !== 'setup') {
    const all = [...g.drawPile, ...g.discard, ...Object.values(g.players).flatMap(p => p.hand), ...(['submit', 'judging'].includes(g.phase) ? Object.values(g.cur.plays).flat() : [])];
    if (new Set(all).size !== all.length) bad('Potholes: the same card is in two places');
    const wild = g.packs.includes('unhinged');
    for (const c of all) if (c[0] === 'r') { const [, pack, kids] = RESPONSES[+c.slice(1)]; if (!g.packs.includes(pack)) bad('Potholes: card from a pack that is off'); if (wild && kids) bad('Potholes: a card with kids in it while Unhinged is on'); }
    if (wild && g.cur && PROMPTS.find(p => p[0] === g.cur.text)?.[2]) bad('Potholes: a prompt with kids in it while Unhinged is on');
    for (const [id, p] of Object.entries(g.players)) { if (p.tokens < 0) bad('Potholes: spent a token they did not have'); if (p.hand.length > 11 + 1) bad('Potholes: hand too big', p.hand.length); if (!seated.has(id)) bad('Potholes: ghost player'); }
    if (g.phase === 'submit' && g.players[g.cur.judge] && g.cur.plays[g.cur.judge]) bad('Potholes: the judge played a card');
    if (g.x < 2 || g.x > 5) bad('Potholes: X out of range', g.x);
    const tv = sim.tv.last.display;
    if (sim.tv.open && tv?.view === 'submit') { const t = JSON.stringify(tv.data); for (const [id, p] of Object.entries(g.players)) if (p.hand.some(c => c[0] === 'r' && t.includes(RESPONSES[+c.slice(1)][0]))) bad('Potholes: the TV shows a secret card'); }
    if (tv?.view === 'judging') for (const w of [sim.tv, ...sim.live().map(p => p.w)]) { const f = w.last.display || w.last.controller; if (f?.view !== 'judging') continue; const { judge, rows, ...rest } = f.data; /* rows is the public scoreboard */ const t = JSON.stringify(rest); for (const id of g.cur.shown) if (t.includes(id)) bad('Potholes: judging gives away who wrote what'); }
  }
  if (room.currentGame === 'fish-and-slips') {
    for (const id of Object.keys(g.stashes)) if (!seated.has(id)) { bad('F&S: ghost score of someone who left skews the Market'); break; }
    const nc = new Set([...(g.poach?.candidateIds || []), ...g.duelStack.filter(d => d.reason === 'newcomer').flatMap(d => d.candidateIds)]);
    const duelNc = g.duelStack.some(d => d.reason === 'newcomer');
    if (!duelNc && !g.pendingGameEnd) for (const id of seated) if (!(id in g.stashes) && !nc.has(id)) bad('F&S: late joiner never gets their fish');
    if (g.phase === 'poach' && g.pendingGameEnd) bad('F&S: late joiner cancels the finished game');
    if (g.phase === 'revealed' && g.pendingGameEnd && g.round.resolution.kind === 'win' && g.roundsPlayed > g.roundLimit) bad('F&S: played past the last round');
  }
}
async function act(sim, p, wild) {
  const f = p.w.last.controller; const room = p.w.last.room; if (!p.w.open || room?.state !== 'in-game' || !f) return;
  const d = f.data, a = (action, x) => sim.msg(p.w, 'action', { action, ...x });
  switch (f.view) {
    case 'writing': for (const q of d.prompts || []) if (!q.submitted && (!wild || chance(.7))) await a('submit', { promptId: q.promptId, text: 'ans' + Math.floor(rnd() * 99) }); break;
    case 'voting': if (d.canVote && !d.myVote) await a('vote', { matchupId: d.matchupId, choice: pick(['A', 'B']) }); break;
    case 'final-voting': { // taps medals one at a time, the way the phone does
      const b = d.myBallot || { gold: null, silver: null, bronze: null }; const used = new Set(Object.values(b)); const free = d.entries.filter(e => !used.has(e.playerId)); const slot = ['gold', 'silver', 'bronze'].find(k => !b[k]); if (slot && free.length) await a('ballot', { ...b, [slot]: pick(free).playerId }); break; }
    case 'bidding': if (!d.hasSubmitted) await a('bid', { value: chance(.35) ? 5 : Math.floor(rnd() * (chance(.3) ? 60 : 14)), slip: chance(d.canSlip === false ? .05 : .3) }); break;
    case 'duel-vote': if (d.isVoter && !d.myVote) await a('duelVote', { candidateId: pick(d.duel.candidates).id }); break;
    case 'submit': if (d.hand?.length) { const c = [...d.hand].sort(() => rnd() - .5).slice(0, d.need).map(x => x.id); await a(wild && chance(.3) ? 'choose' : 'play', { cards: c }); } break;
    case 'judging':
      if (d.isJudge) { if (!wild || chance(.4)) await a('judge', { pick: Math.floor(rnd() * d.plays.length) }); }
      else if (d.tool === 'pave') { if (chance(.15)) await a('pave-stop'); else if (chance(.6)) await a('pave', { text: 'made ' + Math.floor(rnd() * 1e4) }); }
      else if (d.hand?.length) { const c = pick(d.hand).id; await a(...pick([['repave', { cards: d.hand.slice(0, 4).map(x => x.id) }], ['patch', { card: c, text: 'fixed ' + Math.floor(rnd() * 1e4) }], ['pave-start', {}]])); }
      break;
    case 'vote-keep': if (d.myVote === null) await a('vote', { n: d.n, keep: chance(.6) }); break;
    case 'vote-pack': if (d.myVote === null) await a('vote', { n: d.n, pack: pick(['lds', 'family-friendly', 'unhinged']) }); break;
    case 'duel-race': if (d.isCandidate && chance(.6)) await a('duelRace', {}); break;
  }
}
const BTN = { setup: 1, result: 1, 'vote-done': 1, final: 1, reveal: 1, standings: 1, 'final-reveal': 1, revealed: 1 };
const adv = (sim) => { const f = sim.tv.last.display; return sim.msg(sim.tv, 'advance', { view: f?.view, step: f?.step }); };
async function game(seed) {
  curSeed = seed; S = seed; const sim = new Sim(); await sim.init(); const n = 2 + Math.floor(rnd() * 6); for (let i = 0; i < n; i++) await sim.join('P' + i);
  const gid = only || (n >= 3 && chance(.6) ? pick(['kwiplash', 'potholes']) : 'fish-and-slips'); if (gid !== 'fish-and-slips' && n < 3) return;
  const clean = chance(.3); await sim.msg(sim.tv, 'start', { gameId: gid });
  let steps = 0, nj = 0;
  const state = () => sim.st.get('meta')?.state;
  const press = async () => {
    const f = sim.tv.last.display; if (!f) return; const before = G(sim);
    if (f.view === 'final-reveal') { const w = [...f.data.winners].sort(); const br = Object.fromEntries(sim.st.get('players').map(p => [p.name, p.brTotal])); await adv(sim); const got = sim.st.get('players')?.filter(p => p.brTotal > br[p.name]).map(p => p.name).sort(); if (JSON.stringify(w) !== JSON.stringify(got)) bad('Smart Mouth: winner on screen is not who got the point', `${w} vs ${got}`); return; }
    await adv(sim); };
  while (state() === 'in-game' && steps++ < 260) {
    const g0 = G(sim), phase0 = g0?.phase, sub0 = g0?.round?.submittedIds;
    const r = rnd(); let hostAct = false;
    if (clean || r < .55) { const p = pick(sim.live()); if (p) { const v = p.w.last.controller?.view; await act(sim, p, !clean);
        const g1 = G(sim);
        if (gid === 'fish-and-slips' && phase0 === 'bidding' && g1 && g1.phase !== 'bidding' && state() === 'in-game') {
          const miss = sim.live().filter(q => !g1.round.submittedIds.includes(q.id)); if (miss.length) bad('F&S: round ended before a connected player could cast', miss.map(m => m.name).join());
          if (g1.round.submittedIds.length === 1 && sim.st.get('players').length > 1) bad('F&S: one player wins alone because the others\' phones were asleep');
        }
        if (v === 'final-voting' && g1?.phase === 'final-reveal') { const need = Math.min(3, g1.finalRound.authors.length - 1); const short = sim.live().filter(q => { const b = g1.finalRound.ballots[q.id]; const mine = g1.finalRound.authors.includes(q.id) ? 1 : 0; return Object.values(b||{}).filter(Boolean).length < Math.min(3, g1.finalRound.authors.filter(i=>g1.finalRound.answers[i]!=='(no answer)' && i!==q.id).length); }); if (short.length) bad('Smart Mouth: final vote closes before people pick silver and bronze'); }
        // payout check
        if (gid === 'fish-and-slips' && phase0 === 'bidding' && g1?.phase === 'revealed' && state() === 'in-game') { const exp = oracle(Object.fromEntries(Object.entries(g1.round.bids).filter(([i]) => g1.round.participantIds.includes(i))), g0.stashes, g0.bank); if (exp) { oracleN++; for (const i in exp) if (exp[i] !== g1.stashes[i]) { bad('F&S: payout does not match the rules', JSON.stringify({ b: g1.round.bids, g0: g0.stashes, bank: g0.bank, exp, got: g1.stashes })); break; } } }
      } }
    else if (r < .70) { hostAct = true; const v = sim.tv.last.display?.view; if (BTN[v]) { await press(); if (chance(.2)) { // double tap: second tap carries the screen the host was looking at
            const f = G(sim); } } else if (chance(.15)) await adv(sim); }
    else if (gid === 'potholes' && r < .74) { const o = (key, value) => sim.msg(sim.tv, 'hostAction', { action: 'gameOption', key, value });
      if (phase0 === 'setup') { await o('pack', pick(['lds', 'family-friendly', 'unhinged', 'nope'])); await o('turns', pick([1, 2, 9])); } else await o('x', pick(['auto', 2, 5, 99]));
      if (chance(.3)) { await o('pause', true); await sim.tick(90000); scan(sim); await o('pause', false); } }
    else if (r < .73) { // host taps "go without" twice quickly: 2nd tap was aimed at the same screen
      const f = sim.tv.last.display; if (f && (f.view === 'bidding' || f.view === 'duel-vote')) { const rp = G(sim)?.roundsPlayed; const m = { view: f.view, step: f.step }; await sim.msg(sim.tv, 'advance', m); const mid = G(sim); await sim.msg(sim.tv, 'advance', m); const g2 = G(sim); if (mid?.phase === 'revealed' && g2?.phase !== 'revealed') bad('F&S: double-tapping the skip button skips the results screen'); } }
    else if (r < .80) { const p = pick(sim.live()); if (p && sim.live().length > 1) await sim.drop(p.w); }
    else if (r < .88) { const off = sim.players.filter(p => !p.w.open); if (off.length) await sim.rejoin(pick(off)); }
    else if (r < .905 && nj < 4) { nj++; await sim.join('N' + nj); if (chance(.4)) { nj++; await sim.tick(chance(.5) ? 500 : 3200); scan(sim); await sim.join('N' + nj); } }
    else if (r < .92) { await sim.drop(sim.tv); const rt = sim.tv.last.hello.reconnectToken; await sim.tick(2000); sim.tv = await sim.conn({ role: 'display', rt }); }
    else await sim.tick(pick([1000, 4000, 15000, 61000, 200000]));
    if (clean && BTN[sim.tv.last.display?.view]) await press();
    scan(sim); sim.players = sim.players.filter(p => p.w.open || sim.st.get('players')?.some(q => q.id === p.id) || chance(.5));
  }
  // liveness: everyone comes back and plays properly; the game must finish
  for (const p of sim.players) if (!p.w.open) await sim.rejoin(p);
  let k = 0; const live0 = G(sim)?.roundsPlayed;
  while (state() === 'in-game' && k++ < 1500) { for (const p of sim.live()) await act(sim, p); if (BTN[sim.tv.last.display?.view]) await press(); await sim.tick(500); scan(sim); }
  for (const c of sim.st.get('meta')?.memory?.potholes?.kept || []) keptN++;
  if (state() === 'in-game') bad('game never finishes even with everyone playing', sim.tv.last.display?.view);
  else done++;
  if (state() === 'lobby' && gid !== 'potholes' && !sim.st.get('players').some(p => p.brTotal > 0)) bad('game finished and nobody got a Bragging Rights point', gid);
  total++;
}
let done = 0, total = 0, oracleN = 0, keptN = 0, sharedN = 0;
for (let i = 1; i <= +N; i++) { try { await game(i); } catch (e) { bad('HARNESS ' + e.message.slice(0, 80), e.stack.split('\n')[1]); } }
console.log(`games ${total}, finished ${done}, payouts checked ${oracleN}, cards voted in ${keptN}, shared prompts seen ${sharedN}`);
for (const [k, v] of [...viol].sort((a, b) => b[1].n - a[1].n)) console.log(String(v.n).padStart(6), k, '\n         ', v.ex.join('\n          ').slice(0, 420));
if (!viol.size) console.log('NO PROBLEMS FOUND');
