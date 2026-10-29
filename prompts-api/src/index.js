// Unqualified (prompt giver + slideshow karaoke) API — Cloudflare Worker + one Durable Object per lobby.
//
// JSON (POST):
//   POST /lobby                         {password}                 -> {code}
//   POST /lobby/:code/player            {number}                   -> {prompt, round}
//   POST /lobby/:code/submit            {text}                     -> {ok}
//   POST /lobby/:code/nav               {number, dir}              -> {ok}   presenter's phone clicker
//   POST /lobby/:code/host              {password, action, ...}    -> full lobby state
//        actions: "get" | "add" {text} | "set" {id, status} | "edit" {id, text}
//                 | "assign" {count} | "clear"
//                 | "deck" {id, status}                       deck active/unused
//                 | "next" {number?}                          start a talk (random number + random deck unless number given)
//                 | "go" {dir}                                host-side slide nav
//                 | "end"                                     end the talk
// Multipart (POST):
//   POST /lobby/:code/deck              form: title, by, slide0..slideN (images)  -> {id}
// GET:
//   GET  /lobby/:code/slide/:deck/:i    -> image
//   GET  /lobby/:code/live              -> WebSocket; server pushes {t:"stage", ...} on every change
//
// Prompt statuses: "active" | "unused" | "pending". Decks: "active" | "unused". Nothing is ever deleted.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no O/0/I/1
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
};
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...CORS } });
const fail = (msg, s = 400) => json({ error: msg }, s);

const MAX_SLIDES = 40, MAX_SLIDE_BYTES = 1_500_000, MAX_DECKS = 40;

function randCode() {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return [...b].map((x) => ALPHABET[x % ALPHABET.length]).join("");
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(bits);
}
const rint = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const clean = (t, n = 500) => String(t || "").trim().slice(0, n);

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const parts = new URL(req.url).pathname.split("/").filter(Boolean);

    if (req.method === "POST" && parts.length === 1 && parts[0] === "lobby") {
      let body = {}; try { body = await req.json(); } catch {}
      const pw = String(body.password || "");
      if (pw.length < 4) return fail("Password must be at least 4 characters");
      for (let i = 0; i < 8; i++) {
        const code = randCode();
        const stub = env.LOBBY.get(env.LOBBY.idFromName(code));
        const r = await stub.fetch("https://do/init", { method: "POST", body: JSON.stringify({ code, password: pw }) });
        if (r.status === 201) return json({ code }, 201);
      }
      return fail("Could not create a lobby, try again", 500);
    }

    if (parts[0] === "lobby" && parts.length >= 3) {
      const code = parts[1].toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(code)) return fail("Bad code", 404);
      const stub = env.LOBBY.get(env.LOBBY.idFromName(code));
      const rest = "/" + parts.slice(2).join("/");
      // Forward the original request (keeps method, body, and WebSocket upgrade headers).
      const r = await stub.fetch(new Request("https://do" + rest, req));
      if (r.webSocket) return r;
      const h = new Headers(r.headers); for (const [k, v] of Object.entries(CORS)) h.set(k, v);
      return new Response(r.body, { status: r.status, headers: h });
    }
    return fail("Not found", 404);
  },
};

const IDLE_TTL = 60 * 24 * 60 * 60 * 1000; // lobby wiped after 60 days untouched

export class Lobby {
  constructor(ctx) {
    this.ctx = ctx; this.s = ctx.storage;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async load() {
    const l = (await this.s.get("lobby")) || null;
    if (l) { l.decks ||= []; l.presented ||= []; l.usedDecks ||= []; l.turn ||= null; l.nextDeck ||= 1; }
    return l;
  }
  async save(l) {
    l.touched = Date.now();
    await this.s.put("lobby", l);
    await this.s.setAlarm(Date.now() + IDLE_TTL);
  }
  async alarm() { await this.s.deleteAll(); }

  stage(l) {
    const t = l.turn;
    return {
      t: "stage", round: l.round, count: l.count,
      presented: l.presented,
      turn: t && { number: t.number, deck: t.deck, title: t.title, slides: t.slides, slide: t.slide,
                   elapsed: (t.endedAt || Date.now()) - t.startedAt, ended: !!t.endedAt, v: t.v },
      decks: l.decks.filter((d) => d.status === "active").length,
    };
  }
  broadcast(l) {
    const msg = JSON.stringify(this.stage(l));
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch {} }
  }
  webSocketMessage() {}
  webSocketClose(ws, code) { try { ws.close(code, "bye"); } catch {} }

  hostState(l) {
    return { code: l.code, prompts: l.prompts, players: l.players, count: l.count, round: l.round,
             decks: l.decks, stage: this.stage(l) };
  }

  startTurn(l, number) {
    const remaining = [];
    for (let i = 1; i <= l.count; i++) if (!l.presented.includes(i)) remaining.push(i);
    if (number == null) {
      if (!l.count) throw new Error("Hand out prompts first");
      if (!remaining.length) throw new Error("Everyone has presented this round. Reshuffle or pick a number.");
      number = remaining[rint(remaining.length)];
    }
    number = parseInt(number, 10);
    if (!(number >= 1 && number <= l.count)) throw new Error(`Pick a number from 1 to ${l.count}`);
    const active = l.decks.filter((d) => d.status === "active");
    if (!active.length) throw new Error("No decks yet. Upload one first.");
    let fresh = active.filter((d) => !l.usedDecks.includes(d.id));
    if (!fresh.length) { l.usedDecks = []; fresh = active; }
    const deck = fresh[rint(fresh.length)];
    l.usedDecks.push(deck.id);
    if (!l.presented.includes(number)) l.presented.push(number);
    l.turn = { number, deck: deck.id, title: deck.title, slides: deck.count, slide: 0, startedAt: Date.now(), endedAt: 0, v: (l.turn?.v || 0) + 1 };
  }
  move(l, dir) {
    const t = l.turn; if (!t || t.endedAt) throw new Error("No talk running");
    t.slide = Math.max(0, Math.min(t.slides - 1, t.slide + (dir < 0 ? -1 : 1)));
  }

  async fetch(req) {
    const path = new URL(req.url).pathname.split("/").filter(Boolean);
    const op = path[0];

    if (op === "live") {
      if (req.headers.get("upgrade") !== "websocket") return fail("Expected WebSocket", 426);
      const l = await this.load(); if (!l) return fail("No lobby with that code", 404);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].send(JSON.stringify(this.stage(l)));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    if (op === "slide" && req.method === "GET") {
      const v = await this.s.get(`slide:${Number(path[1])}:${Number(path[2])}`);
      if (!v) return fail("No such slide", 404);
      return new Response(v.data, { headers: { "content-type": v.type, "cache-control": "public, max-age=31536000, immutable", ...CORS } });
    }

    if (req.method !== "POST") return fail("Not found", 404);
    let l = await this.load();

    if (op === "deck") {
      if (!l) return fail("No lobby with that code", 404);
      if (l.decks.length >= MAX_DECKS) return fail("This lobby has the max number of decks");
      let form; try { form = await req.formData(); } catch { return fail("Bad upload"); }
      const title = clean(form.get("title"), 80) || "Untitled deck";
      const by = clean(form.get("by"), 40);
      const files = [];
      for (let i = 0; i < MAX_SLIDES + 1; i++) { const f = form.get("slide" + i); if (!f) break; files.push(f); }
      if (!files.length) return fail("No slides in that upload");
      if (files.length > MAX_SLIDES) return fail(`Max ${MAX_SLIDES} slides per deck`);
      const id = l.nextDeck++;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (typeof f === "string" || !/^image\//.test(f.type)) return fail("Slides must be images");
        if (f.size > MAX_SLIDE_BYTES) return fail(`Slide ${i + 1} is too big`);
        await this.s.put(`slide:${id}:${i}`, { type: f.type, data: await f.arrayBuffer() });
      }
      l.decks.push({ id, title, by, count: files.length, status: "active", at: Date.now() });
      await this.save(l); this.broadcast(l);
      return json({ id, count: files.length });
    }

    const b = await req.json().catch(() => ({}));

    if (op === "init") {
      if (l) return fail("taken", 409);
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      l = { code: b.code, salt, hash: await hashPw(b.password, salt), prompts: [], players: {}, count: 0, round: 0, nextId: 1,
            decks: [], nextDeck: 1, presented: [], usedDecks: [], turn: null };
      await this.save(l);
      return json({ ok: true }, 201);
    }
    if (!l) return fail("No lobby with that code", 404);

    if (op === "player") {
      const n = parseInt(b.number, 10);
      if (!l.count) return fail("The host hasn't handed out prompts yet", 409);
      const pid = l.players[n];
      if (!pid) return fail(`Number ${n} isn't in this round (1–${l.count})`, 404);
      const p = l.prompts.find((x) => x.id === pid);
      return json({ number: n, prompt: p ? p.text : "", round: l.round });
    }

    if (op === "nav") {
      const t = l.turn;
      if (!t || t.endedAt || t.number !== parseInt(b.number, 10)) return fail("It's not your turn", 409);
      this.move(l, Number(b.dir)); await this.save(l); this.broadcast(l);
      return json({ ok: true, slide: l.turn.slide });
    }

    if (op === "submit") {
      const text = clean(b.text);
      if (!text) return fail("Prompt is empty");
      if (l.prompts.filter((p) => p.status === "pending").length >= 200) return fail("Too many pending submissions", 429);
      l.prompts.push({ id: l.nextId++, text, status: "pending", from: "submitted", at: Date.now() });
      await this.save(l);
      return json({ ok: true });
    }

    if (op === "host") {
      if ((await hashPw(String(b.password || ""), l.salt)) !== l.hash) return fail("Wrong password", 401);
      const find = () => l.prompts.find((p) => p.id === Number(b.id));
      let live = false;
      try {
        switch (b.action) {
          case "get": break;
          case "add": {
            const lines = String(b.text || "").split("\n").map((t) => clean(t)).filter(Boolean);
            if (!lines.length) return fail("Prompt is empty");
            for (const text of lines) l.prompts.push({ id: l.nextId++, text, status: "active", from: "host", at: Date.now() });
            break;
          }
          case "set": {
            const p = find(); if (!p) return fail("No such prompt", 404);
            if (!["active", "unused", "pending"].includes(b.status)) return fail("Bad status");
            p.status = b.status; break;
          }
          case "edit": {
            const p = find(); if (!p) return fail("No such prompt", 404);
            const t = clean(b.text); if (!t) return fail("Prompt is empty");
            p.text = t; break;
          }
          case "assign": {
            const count = parseInt(b.count, 10);
            if (!(count >= 1 && count <= 500)) return fail("Number of people must be 1–500");
            const pool = l.prompts.filter((p) => p.status === "active").map((p) => p.id);
            if (!pool.length) return fail("No active prompts to hand out");
            // Every prompt gets used before any repeats; extras share prompts.
            let deck = [];
            while (deck.length < count) deck = deck.concat(shuffle(pool.slice()));
            deck = shuffle(deck.slice(0, count));
            l.players = {};
            deck.forEach((id, i) => (l.players[i + 1] = id));
            l.count = count; l.round++; l.presented = []; l.turn = null; live = true;
            break;
          }
          case "clear": l.players = {}; l.count = 0; l.presented = []; l.turn = null; live = true; break;
          case "deck": {
            const d = l.decks.find((x) => x.id === Number(b.id)); if (!d) return fail("No such deck", 404);
            if (!["active", "unused"].includes(b.status)) return fail("Bad status");
            d.status = b.status; live = true; break;
          }
          case "next": this.startTurn(l, b.number ?? null); live = true; break;
          case "go": this.move(l, Number(b.dir)); live = true; break;
          case "end": if (l.turn && !l.turn.endedAt) l.turn.endedAt = Date.now(); live = true; break;
          default: return fail("Unknown action");
        }
      } catch (e) { return fail(e.message, 409); }
      if (b.action !== "get") await this.save(l);
      if (live) this.broadcast(l);
      return json(this.hostState(l));
    }
    return fail("Not found", 404);
  }
}
