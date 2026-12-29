// Checks a local server. Run `npx wrangler dev --local --var LIBRARY_PASSWORD:local-test-value`, then `npm test`.
const B = process.argv[2] || "http://localhost:8787", PW = process.argv[3] || "local-test-value";
if (!/localhost|127\.0\.0\.1/.test(B)) throw new Error("Local servers only: this test overwrites the library.");
let bad = 0;
const ok = (n, c) => { console.log(c ? "PASS" : "FAIL", n); if (!c) bad++; };
const call = async (m, p, body, tok) => {
  const r = await fetch(B + p, { method: m, body: body && JSON.stringify(body), headers: { ...(tok && { authorization: "Bearer " + tok }) } });
  return { s: r.status, j: await r.json() };
};
let r = await call("GET", "/library"); const rev = r.j.rev;
ok("anyone can read", r.s === 200 && r.j.owner === false);
const lib = { books: [{ title: "Test book" }], basket: [], rev };
ok("no session: save refused", (await call("PUT", "/library", lib)).s === 401);
ok("made-up session: save refused", (await call("PUT", "/library", lib, "a".repeat(64))).s === 401);
ok("wrong password refused", (await call("POST", "/session", { password: "nope" })).s === 401);
const tok = (await call("POST", "/session", { password: PW })).j.token;
ok("right password signs in", /^[a-f0-9]{64}$/.test(tok));
ok("owner is recognized", (await call("GET", "/library", null, tok)).j.owner === true);
ok("save works", (await call("PUT", "/library", lib, tok)).j.rev === rev + 1);
ok("saved book comes back", (await call("GET", "/library")).j.books[0].title === "Test book");
ok("out-of-date save refused", (await call("PUT", "/library", lib, tok)).s === 409);
ok("bad data refused", (await call("PUT", "/library", { books: "x", basket: [], rev: rev + 1 }, tok)).s === 400);
await call("DELETE", "/session", null, tok);
ok("signing out ends the session", (await call("PUT", "/library", { ...lib, rev: rev + 1 }, tok)).s === 401);
const many = await Promise.all(Array.from({ length: 25 }, () => call("POST", "/session", { password: "guess" })));
ok("a burst of 25 guesses: only 8 get checked", many.filter((x) => x.s === 401).length === 8);
ok("then even the right password waits", (await call("POST", "/session", { password: PW })).s === 429);
process.exit(bad ? 1 : 0);
