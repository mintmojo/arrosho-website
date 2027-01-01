// Jest Fest — shell: the shared plumbing between display.js and controller.js.
//
// Two jobs, both defined by PROTOCOL.md §7:
//   1. Given a `{t:'display'|'controller', gameId, view, data}` push from the
//      relay, lazily import `jestfest/games/<gameId>.js` and hand the frame's
//      `data` to that module's matching `[side][view]` renderer, then mount
//      whatever HTMLElement it returns.
//   2. Build the `api` object every renderer receives.
//
// Nothing here knows any game's rules — it's just the router. Kwiplash and
// Fish and Slips both ship renderer modules; the "missing renderer" fallback
// below is what a room sees if a future game is half-wired, instead of a
// blank screen.

import { el, clear } from './el.js';
import { serverNow } from './net.js';

const moduleCache = new Map();
// Modules that have finished loading. Once a game is in here its frames render
// synchronously, inside the caller's clear()/captureFocus() pass. Awaiting an
// already-loaded module still yields a tick, so focus was being restored before
// the textarea existed again, and the phone keyboard closed mid-answer.
const readyModules = new Map();

function loadGame(gameId) {
  if (!moduleCache.has(gameId)) {
    moduleCache.set(
      gameId,
      import(`../games/${gameId}.js`)
        .then((m) => { readyModules.set(gameId, m.default); return m.default; })
        .catch((err) => {
          console.warn(`[shell] could not load the "${gameId}" screens`, err);
          moduleCache.delete(gameId); // a Wi-Fi blip here must not break the game for the whole night
          return null;
        })
    );
  }
  return moduleCache.get(gameId);
}

/** Warm the import cache (e.g. as soon as the lobby's game library renders, so
 *  the module is likely already loaded by the time `start` actually fires). */
export function preloadGame(gameId) {
  return loadGame(gameId);
}

/**
 * Renders one display/controller game frame into `mount`.
 * @param {HTMLElement} mount
 * @param {{gameId: string, view: string, data: any}} frame
 * @param {'display'|'controller'} side
 * @param {object} api  see makeApi() below
 */
export function renderGameFrame(mount, frame, side, api, fallbackGameId) {
  const { view, data } = frame || {};
  // The relay is supposed to stamp `gameId` on every frame (PROTOCOL.md §2),
  // but the client already knows which game is running from the room frame's
  // `currentGame`. Falling back to it means an older relay -- or any future
  // game module that forgets -- degrades to "works" instead of "renders
  // nothing". This exact gap is what made Fish and Slips look unhostable.
  const gameId = (frame && frame.gameId) || fallbackGameId;
  if (!gameId) {
    clear(mount);
    mount.appendChild(missingRendererNode(null, gameId, side, view));
    return;
  }
  if (readyModules.has(gameId)) {
    mountFrame(mount, readyModules.get(gameId), gameId, side, view, data, api);
    return;
  }
  loadGame(gameId).then((game) => mountFrame(mount, game, gameId, side, view, data, api));
}

function mountFrame(mount, game, gameId, side, view, data, api) {
  clear(mount);

  const renderer = game && game[side] && game[side][view];
  if (typeof renderer !== 'function') {
    mount.appendChild(missingRendererNode(game, gameId, side, view));
    return;
  }

  let node;
  try {
    node = renderer(data, api);
  } catch (err) {
    console.error(`[shell] renderer threw for ${gameId}/${side}/${view}`, err);
    node = el('div', { class: 'jf-game-missing' },
      el('p', {}, 'Something went wrong rendering this screen.'));
  }
  if (node instanceof Node) mount.appendChild(node);
}

function missingRendererNode(game, gameId, side, view) {
  const title = (game && game.title) || gameId || 'This game';
  // Say what is actually missing. The old copy printed `"undefined" isn't
  // wired up` and hid the useful half in a screen-reader-only line, which is
  // useless to whoever is standing in front of the TV trying to fix it.
  const detail = !gameId
    ? 'The relay did not say which game is running.'
    : `No ${side} renderer for the "${view}" screen.`;
  return el('div', { class: 'jf-game-missing pp-card' },
    el('p', { class: 'pp-title' }, `${title} can't be shown.`),
    el('p', {}, detail)
  );
}

/**
 * Builds the `api` object PROTOCOL.md §7 promises every game renderer:
 *   api.send(action, fields) / api.advance() / api.countdown(el, endsAt) /
 *   api.me / api.players / api.code / api.el
 *
 * @param {import('./net.js').RoomSocket} socket
 * @param {() => {code: string, players: any[]}} getRoom  latest room snapshot
 * @param {() => ({id, name, brTotal}|null)} [getMe]  omit on the display side
 */
export function makeApi(socket, getRoom, getMe, step) {
  // Taps made while reconnecting go nowhere, so say so instead of looking broken.
  const sent = (ok) => {
    if (!ok) showToast({ level: 'warn', text: 'Reconnecting. Try that again in a second.' });
    // A connection can be dead without the phone knowing. Every tap checks, so
    // a lost one reconnects in seconds instead of at the next routine ping.
    socket.checkNow();
    return ok;
  };
  return {
    send: (action, fields = {}) => sent(socket.action(action, fields)),
    sendQuietly: (action, fields = {}) => socket.action(action, fields),
    checkConnection: () => socket.checkNow(),
    advance: () => sent(socket.advance(step)),
    // v1.6, TV only: a setting or button of the running game, like its pause button.
    host: (key, value) => sent(socket.hostAction('gameOption', { key, value })),
    now: serverNow,
    countdown: (node, endsAt) => startCountdown(node, endsAt),
    get me() { return getMe ? getMe() : null; },
    get players() { return getRoom().players || []; },
    get code() { return getRoom().code; },
    el,
  };
}

/** Renders a live "seconds remaining" countdown into `node` from a
 *  server-issued endsAt (ms epoch). Returns a stop() function. Purely a
 *  render loop — never decides anything (PROTOCOL.md §6.1: only the server
 *  decides time is up). */
function startCountdown(node, endsAt) {
  let raf = null;
  let first = true;
  const tick = () => {
    // Every re-render starts a fresh countdown; let the old ones stop.
    if (!first && !node.isConnected) return;
    first = false;
    const msLeft = Math.max(0, endsAt - serverNow());
    const secs = String(Math.ceil(msLeft / 1000));
    if (node.textContent !== secs) node.textContent = secs;
    const box = node.closest('[data-countdown]');
    if (box) box.dataset.urgent = String(msLeft <= 10000);
    if (msLeft > 0) raf = requestAnimationFrame(tick);
  };
  tick();
  return () => { if (raf != null) cancelAnimationFrame(raf); };
}

// ---------------------------------------------------------------------
// Small UI bits shared verbatim between display.html and controller.html.
// ---------------------------------------------------------------------

/** Creates (once) and returns the fixed toast stack at the bottom of the page. */
export function toastStack() {
  let stack = document.querySelector('.jf-toast-stack');
  if (!stack) {
    stack = el('div', { class: 'jf-toast-stack', 'aria-live': 'polite' });
    document.body.appendChild(stack);
  }
  return stack;
}

/** Shows one transient toast (PROTOCOL.md §2 `toast` frame: level info|warn|error). */
export function showToast({ level = 'info', text = '' }) {
  const stack = toastStack();
  const node = el('div', { class: 'jf-toast', dataset: { level } }, text);
  stack.appendChild(node);
  const life = level === 'error' ? 5000 : 3200;
  setTimeout(() => node.remove(), life);
}

/** Renders (idempotently, into `mount`) the small "reconnecting…" banner
 *  driven by RoomSocket's 'status' events. Non-alarming per spec §3.4:
 *  no red, no modal, just a quiet pulse. Hidden entirely once open/closed. */
export function renderConnBanner(mount, state) {
  clear(mount);
  if (state === 'open' || state === 'closed' || state === 'replaced' || !state) return;
  const label = state === 'connecting' ? 'Connecting…'
    : state === 'reconnecting' ? 'Reconnecting…'
    : state === 'lost' ? 'Connection lost'
    : state;
  mount.appendChild(
    el('div', { class: 'jf-conn-banner', dataset: { state } },
      el('span', { class: 'jf-conn-dot' }),
      label
    )
  );
}
