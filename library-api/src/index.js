// My Library storage: Cloudflare Worker + one Durable Object.
//
//   GET    /library                                -> {books, basket, rev, owner}   anyone; books is null until the first save
//   PUT    /library   Bearer, {books, basket, rev} -> {rev}                         409 if someone saved since `rev`
//   GET    /now                                    -> {items, reading, updated}   the homepage's "right now" list; items is null until the first save
//   PUT    /now       Bearer, {items, reading, updated} -> {ok}
//   POST   /session   {password}                   -> {token}                       signs in for 180 days
//   DELETE /session   Bearer                       -> {ok}
//
// The password lives only in the LIBRARY_PASSWORD secret. Changing it signs every device out.
// The vault sync on the mini PC uses its own key, the LIBRARY_SYNC_KEY secret, in place of a session token.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,PUT,POST,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type,authorization",
  "access-control-max-age": "86400",
};
const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
const fail = (msg, s = 400) => json({ error: msg }, s);

const MIN_PASSWORD = 10;
const SESSION_MS = 180 * 24 * 3600e3;
const WINDOW_MS = 15 * 60e3, MAX_TRIES = 8;      // wrong passwords per address
const MAX_BYTES = 1_000_000, MAX_BOOKS = 3000, MAX_BASKET = 300;
const KEEP = 30;                                  // earlier versions kept, in case a save goes wrong

const sha = async (t) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const sameHex = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const isList = (a, max) => Array.isArray(a) && a.length <= max && a.every((b) => b && typeof b === "object" && !Array.isArray(b) && typeof b.title === "string");

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const path = new URL(req.url).pathname;
    if (!["/library", "/session", "/now"].includes(path)) return fail("Not found", 404);
    return env.LIBRARY.get(env.LIBRARY.idFromName("main")).fetch(req);
  },
};

export class Library {
  constructor(ctx, env) { this.s = ctx.storage; this.env = env; }

  async session(req) {
    const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const syncKey = this.env.LIBRARY_SYNC_KEY || "";
    if (/^[a-f0-9]{64}$/.test(syncKey) && sameHex(await sha(m[1]), await sha(syncKey))) return "sync";
    if (!this.env.LIBRARY_PASSWORD) return null;
    const key = "sess:" + (await sha(m[1])), v = await this.s.get(key);
    return v && v.until > Date.now() && v.pw === (await sha("pw:" + this.env.LIBRARY_PASSWORD)) ? key : null;
  }

  async signIn(req) {
    const real = this.env.LIBRARY_PASSWORD;
    if (!real) return fail("No password has been set yet. Run DEPLOY-LIBRARY.bat.", 503);
    if (real.length < MIN_PASSWORD) return fail(`The password that was set is too short. Run DEPLOY-LIBRARY.bat and use ${MIN_PASSWORD} or more characters.`, 503);
    const now = Date.now(), who = "fail:" + (await sha(req.headers.get("cf-connecting-ip") || "local"));
    // clear out anything expired
    for (const p of ["fail:", "sess:"]) for (const [k, v] of await this.s.list({ prefix: p })) if (v.until <= now) await this.s.delete(k);
    const body = await req.json().catch(() => null);
    // count the try before checking it, so a burst of guesses can't slip under the limit
    const f = (await this.s.get(who)) || { n: 0, until: now + WINDOW_MS };
    if (f.n >= MAX_TRIES) return fail("Too many wrong tries. Wait 15 minutes.", 429);
    await this.s.put(who, { n: f.n + 1, until: f.until });
    if (!sameHex(await sha(String(body?.password ?? "")), await sha(real))) return fail("That password isn't right.", 401);
    await this.s.delete(who);
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await this.s.put("sess:" + (await sha(token)), { until: now + SESSION_MS, pw: await sha("pw:" + real) });
    return json({ token });
  }

  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/session") {
      if (req.method === "POST") return this.signIn(req);
      if (req.method === "DELETE") { const k = await this.session(req); if (k && k !== "sync") await this.s.delete(k); return json({ ok: true }); }
      return fail("Not found", 404);
    }
    if (path === "/now") {
      if (req.method === "GET") return json((await this.s.get("now")) || { items: null });
      if (req.method !== "PUT") return fail("Not found", 404);
      if (!(await this.session(req))) return fail("Sign in again.", 401);
      const n = await req.json().catch(() => null), str = (x, max) => typeof x === "string" && x.length <= max;
      if (!n || !Array.isArray(n.items) || !n.items.length || n.items.length > 12 || !n.items.every((i) => i && str(i.lead, 80) && str(i.text, 240) && (i.lead || i.text)) ||
        !Array.isArray(n.reading) || n.reading.length > 5 || !n.reading.every((r) => str(r, 200)) || !/^\d{4}-\d\d-\d\d$/.test(n.updated)) return fail("Bad request");
      await this.s.put("now", { items: n.items.map(({ lead, text }) => ({ lead, text })), reading: n.reading, updated: n.updated });
      return json({ ok: true });
    }
    if (req.method === "GET") {
      const cur = (await this.s.get("library")) || { rev: 0, books: null, basket: null };
      return json({ ...cur, owner: !!(await this.session(req)) });
    }
    if (req.method !== "PUT") return fail("Not found", 404);
    if (!(await this.session(req))) return fail("Sign in again.", 401);
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BYTES) return fail("That library is too big to save.", 413);
    let b; try { b = JSON.parse(text); } catch { return fail("Bad request"); }
    if (!b || !isList(b.books, MAX_BOOKS) || !isList(b.basket, MAX_BASKET)) return fail("Bad request");
    // read, check and write in one step so two devices can't overwrite each other
    return this.s.transaction(async (tx) => {
      const cur = await tx.get("library"), rev = cur?.rev || 0;
      if (b.rev !== rev) return fail("The library changed on another device.", 409);
      if (cur) await tx.put("old:" + (rev % KEEP), cur);
      await tx.put("library", { rev: rev + 1, books: b.books, basket: b.basket, savedAt: Date.now() });
      return json({ rev: rev + 1 });
    });
  }
}
