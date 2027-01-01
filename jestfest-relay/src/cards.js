// Potholes: the cards people made and the table voted in. One Durable Object
// holds them all, so they outlive every room. See PROTOCOL.md v1.7.
//
// Only rooms can add one (there is no public way to write here). Anyone can
// read the list at GET /cards, the same as anyone who hosts a game can.
// To take a card out, add its text to games/potholes-removed.js.

const KEEP = 3000; // it stops taking new ones here instead of dropping old ones
const PER_DAY = 300;
const DAY_MS = 24 * 60 * 60 * 1000;
const PACKS = ["lds", "family-friendly", "unhinged"];

export class Cards {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS cards (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, text TEXT NOT NULL, pack TEXT NOT NULL, same TEXT NOT NULL UNIQUE)");
  }

  async fetch(request) {
    if (request.method === "POST") {
      const { cards } = await request.json();
      const now = Date.now();
      for (const c of Array.isArray(cards) ? cards : []) {
        if (!c || typeof c.text !== "string" || !c.text.trim() || c.text.length > 120 || !PACKS.includes(c.pack)) continue;
        const { total, today } = this.sql.exec("SELECT COUNT(*) AS total, COALESCE(SUM(at > ?), 0) AS today FROM cards", now - DAY_MS).one();
        if (total >= KEEP || today >= PER_DAY) break;
        this.sql.exec("INSERT OR IGNORE INTO cards (at, text, pack, same) VALUES (?, ?, ?, ?)", now, c.text, c.pack, c.text.toLowerCase());
      }
      return Response.json({ ok: true });
    }
    const limit = Number(new URL(request.url).searchParams.get("limit")) || KEEP;
    return Response.json({ cards: this.sql.exec("SELECT id, at, text, pack FROM cards ORDER BY id DESC LIMIT ?", limit).toArray() });
  }
}
