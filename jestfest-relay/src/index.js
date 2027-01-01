// Jest Fest relay -- Worker entry point.
//
// Routes (PROTOCOL.md §1):
//   POST /room                      -> 201 {"code":"K4M9"}
//   GET  /room/:code/exists         -> 200 {"exists":true,"state":"lobby"} | 404
//   GET  /room/:code/ws?role=...    -> WebSocket upgrade, forwarded to the room's DO
//   POST /report                    -> 201, a bug report (src/reports.js)
//   GET  /reports?after=<id>        -> the reports, only with REPORTS_KEY
//   GET  /cards                     -> every player-made Potholes card (src/cards.js)
//
// This file is intentionally thin: it only resolves a code to a Durable
// Object and forwards. All room/game logic lives in src/room.js.

import { idForCode, roomStatus, pickUnusedCode } from "./registry.js";
import { isValidCodeShape } from "./codes.js";
import { cleanReport, keyMatches, MAX_REPORT_BYTES } from "./reports.js";

export { Room } from "./room.js";
export { Reports } from "./reports.js";
export { Cards } from "./cards.js";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type",
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", ...CORS_HEADERS },
  });
}

/** Saves one report, along with what the room looked like at that moment. */
async function takeReport(request, env) {
  if (Number(request.headers.get("content-length")) > MAX_REPORT_BYTES) return json({ error: "too_big" }, 413);
  const raw = await request.text();
  if (raw.length > MAX_REPORT_BYTES) return json({ error: "too_big" }, 413);
  const report = cleanReport(raw);
  if (!report) return json({ error: "bad_report" }, 400);
  if (report.code && isValidCodeShape(report.code)) {
    try {
      const r = await env.ROOM.get(idForCode(env, report.code)).fetch("https://internal/__snapshot");
      if (r.ok) report.room = await r.json();
    } catch { /* the report matters more than the snapshot */ }
  }
  const saved = await reportsStub(env).fetch("https://internal/", {
    method: "POST",
    headers: { "x-sender": request.headers.get("cf-connecting-ip") || "" },
    body: JSON.stringify(report),
  });
  return json(await saved.json(), saved.status);
}

async function giveReports(request, env, url) {
  const key = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!(await keyMatches(key, env.REPORTS_KEY))) return json({ error: "not_allowed" }, 401);
  const r = await reportsStub(env).fetch("https://internal/?after=" + (Number(url.searchParams.get("after")) || 0));
  return json(await r.json(), r.status);
}

const reportsStub = (env) => env.REPORTS.get(env.REPORTS.idFromName("all"));

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === "POST" && pathname === "/report") return takeReport(request, env);
    if (request.method === "GET" && pathname === "/reports") return giveReports(request, env, url);

    if (request.method === "GET" && pathname === "/cards") {
      const r = await env.CARDS.get(env.CARDS.idFromName("all")).fetch("https://internal/");
      return json(await r.json(), r.status);
    }

    if (request.method === "POST" && pathname === "/room") {
      const code = await pickUnusedCode(env);
      const stub = env.ROOM.get(idForCode(env, code));
      const initResp = await stub.fetch("https://internal/__init", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!initResp.ok) {
        return json({ error: "failed_to_create_room" }, 500);
      }
      return json({ code }, 201);
    }

    const roomMatch = pathname.match(/^\/room\/([A-Za-z0-9]{4})\/(exists|ws)$/);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      const kind = roomMatch[2];

      if (!isValidCodeShape(code)) {
        return kind === "exists" ? json({ exists: false }, 404) : new Response("bad room code", { status: 404 });
      }

      if (kind === "exists" && request.method === "GET") {
        const { open, state } = await roomStatus(env, code);
        if (!open) return json({ exists: false }, 404);
        return json({ exists: true, state }, 200);
      }

      if (kind === "ws") {
        if (request.headers.get("Upgrade") !== "websocket") {
          return new Response("expected websocket upgrade", { status: 426 });
        }
        const stub = env.ROOM.get(idForCode(env, code));
        // Forward the original request (path + query string carry role/name/rt)
        // straight to the room's Durable Object, which owns the actual
        // acceptWebSocket() call. The Worker itself never touches the socket.
        return stub.fetch(request);
      }
    }

    return json({ error: "not_found" }, 404);
  },
};
