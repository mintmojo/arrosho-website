# Orbit demo

The interview prototype from the vault note "Orbit demo PWA spec". Plain HTML, CSS and JavaScript modules: no build step, no server, nothing loaded from other sites.

| Address | What it is |
| --- | --- |
| `arrosho.com/orbit-demo/` | "This is a demo of Orbit" page. Also what a real camera scan of the QR code opens. |
| `arrosho.com/orbit-demo/app/` | The app (John Smith's account). Install it to the Home Screen. |
| `arrosho.com/orbit-demo/plan/#…` | The plan link page. Sits outside `app/` so an installed Android app can't grab plan links. |

## Folders
- `app/` the app: `index.html`, `app.css`, `js/` (one file per screen), `sw.js` (offline), `manifest.webmanifest`, `icons/` (`icons/splash/` holds the iPhone launch screens, one per screen size), `qr.svg`.
- `plan/` the plan link page: `index.html` (preview card tags), `plan.js`, `sw.js`, `card.png` (the 1200×630 preview picture).
- `shared/` used by both: `cast.js` (names, people, the v0 word table, matching), `link.js` (link format, dates), `dom.js`, `base.css`.
- `fonts/` self-hosted fonts (OFL, see `fonts/OFL.txt`).

## Pushing a fix
1. Bump the version in **three** places, all to the same number: `app/sw.js`, `plan/sw.js`, `app/js/version.js`.
2. If you added a file to the app, add it to `ASSETS` in `app/sw.js` (and `plan/sw.js` for the link page).
3. Commit and push. GitHub Pages updates in a minute or two.
4. On the phone, on Wi-Fi: close the app fully and open it again. The new version downloads in the background, and if that finishes in the first few seconds the app reloads itself into it. Settings shows the version: "Up to date" when the phone matches the site, "Update ready" when it needs one more close and reopen.

## Data
Everything is fake and stays on the phone, in `localStorage` keys that start with `orbit-demo.` (state, plus an old name-set key that's no longer used) and caches named `orbit-demo-app-…` / `orbit-demo-plan-…`. Bedrock's data is untouched.

## Two things to keep in mind when editing
- **Back closes what's on top.** Every sheet, menu, the in-app link page and New plan's Invite step get their own history entry (`trackOverlay` in `shared/dom.js`), so Android's Back button closes them instead of leaving the screen or the app. Open sheets with `openSheet` and menus with `popover`, and move between screens with `go` / `replace` / `back` from `app/js/ui.js` (they step off those entries first). Setting `location.hash` directly skips that.
- **Double taps are filtered.** For about a third of a second after a screen, sheet or menu appears, taps on it are ignored (`settleTaps`), and a second quick tap on the same spot never lands on a different button that just took the first one's place (`guardDoubleTaps`). That stops a double tap from opening a profile and hitting Block. Controls meant for quick repeat taps, like the week grid, carry `data-repeat`.

## Hidden menu
Settings → Restart the demo (with a confirm) clears everything and plays the tutorial again. The hidden menu: Settings → hold the version line at the bottom for 2 seconds: open paid tiers, open the plan link page here (no-signal fallback), reset demo.

## Test locally
From the repo root: `python -m http.server 8123`, then open `http://localhost:8123/orbit-demo/app/`.

Automated checks live in a folder beside this repo, `orbit-demo-tests` (kept out of the repo so they're never published). Run `node run-all.mjs` there before pushing.
