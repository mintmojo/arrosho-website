// Bug reports from phones and the TV. One Durable Object holds them all.
//
// Anyone can send one, so everything here is capped: size, how many per
// sender, and how many are kept. Only the Mini PC can read them, with the
// key that setup made (REPORTS_KEY). See PROTOCOL.md "Bug reports".

const KEEP = 300; // newest reports kept
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const PER_SENDER = 25; // in WINDOW_MS. A whole party shares one address.
const PER_EVERYONE = 60;
const WINDOW_MS = 10 * 60 * 1000;
export const MAX_REPORT_BYTES = 60_000;
const BATCH = 20;

export class Reports {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, body TEXT NOT NULL)");
    this.recent = []; // [{who, at}], in memory only: senders' addresses are never stored
  }

  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    if (request.method === "POST") {
      this.recent = this.recent.filter((r) => now - r.at < WINDOW_MS);
      const who = request.headers.get("x-sender") || "";
      if (this.recent.length >= PER_EVERYONE || this.recent.filter((r) => r.who === who).length >= PER_SENDER) {
        return Response.json({ error: "too_many" }, { status: 429 });
      }
      this.recent.push({ who, at: now });
      this.sql.exec("INSERT INTO reports (at, body) VALUES (?, ?)", now, await request.text());
      this.sql.exec("DELETE FROM reports WHERE at < ? OR id <= (SELECT MAX(id) FROM reports) - ?", now - KEEP_MS, KEEP);
      return Response.json({ ok: true }, { status: 201 });
    }
    const after = Number(url.searchParams.get("after")) || 0;
    const rows = this.sql.exec("SELECT id, at, body FROM reports WHERE id > ? ORDER BY id LIMIT ?", after, BATCH).toArray();
    return Response.json({ reports: rows.map((r) => ({ id: r.id, at: r.at, ...JSON.parse(r.body) })), more: rows.length === BATCH });
  }
}

const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

/** Turns whatever a client sent into the shape that is stored, or null. */
export function cleanReport(raw) {
  let r;
  try { r = JSON.parse(raw); } catch { return null; }
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;
  return {
    from: r.from === "tv" ? "tv" : "phone",
    note: text(r.note, 1000),
    name: text(r.name, 24),
    code: /^[A-Z0-9]{4}$/.test(r.code) ? r.code : "",
    game: text(r.game, 40),
    details: r.details && typeof r.details === "object" ? r.details : null,
  };
}

/** Compares without giving away how much of the key was right. */
export async function keyMatches(given, wanted) {
  if (!wanted || !given) return false;
  const h = (s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [a, b] = (await Promise.all([h(given), h(wanted)])).map((x) => new Uint8Array(x));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
