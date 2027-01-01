// Jest Fest — Display bootstrap (display.html).
//
// The Display is the shared screen: it creates the room, shows the code +
// QR + roster + BR scoreboard while the room is in the lobby, and hands
// in-game frames to the shell's game-module router. It never plays —
// there are no answer inputs anywhere in this file (spec §2, PROTOCOL.md §0).
//
// Per Jest fest-spec.md §4, the game menu is part of the *lobby* state, not
// a separate screen before a room code exists (that's how the Claude Design
// prototype had it, back when the code was fake demo data — see
// /tmp/build-notes/client.md for the full note on this). So "Host: game
// library" and "Host: lobby (TV)" from the design file are combined into
// one lobby panel here: code/QR/roster always visible, game picker below it.

import { el, clear, captureFocus } from './el.js';
import { propHat, crowd, fish, bigMouth, logoChip } from './party.js';
import { createRoom, RoomSocket, joinUrl, loadHostSeat, clearHostSeat } from './net.js';
import { renderQR } from './qr.js';
import { cone } from './cars.js';
import { playLesson, hasLesson } from './tutorial.js';
import { sendReport, REPORT_RESULT, logSocket } from './report.js';
import { renderGameFrame, makeApi, showToast, renderConnBanner, preloadGame } from './shell.js';

const GAME_LIBRARY = [
  {
    id: 'kwiplash',
    title: 'Smart Mouth',
    blurb: 'Two answers. Funniest wins.',
    minPlayers: 3,
    art: bigMouth,
  },
  {
    id: 'fish-and-slips',
    title: 'Fish and Slips',
    blurb: 'Secret bids. Steal the Market.',
    minPlayers: 2,
    art: () => fish('?', '#FF9E7A'),
  },
  {
    id: 'potholes',
    title: 'Potholes',
    blurb: 'Fill in the blank. The judge picks.',
    minPlayers: 3,
    art: cone,
  },
];

const app = document.getElementById('app');

/** @type {import('./net.js').RoomSocket|null} */
let socket = null;
let room = { code: '', state: 'lobby', currentGame: null, players: [] };
let connStatus = 'connecting';
let endedReason = null;
let relayError = null;
// The home page's game tiles link here with the game already picked.
let selectedGameId = GAME_LIBRARY.some((g) => g.id === new URLSearchParams(location.search).get('game')) ? new URLSearchParams(location.search).get('game') : null;
let lesson = null; // the how-to-play overlay, while it's up
let lastDisplayFrame = null;

// -- host tools: Display-only score correction + bug report (PROTOCOL.md
// v1.1). None of this is game state -- it's UI-only scratch, same spirit as
// `selectedGameId` above -- so it's fine as plain module-level variables.
let hostPanelOpen = false;
let bugNote = '';
let bugReportText = null; // set only if clipboard copy fails, so the host can select-all by hand

// render() clears and rebuilds the entire tree, which destroys whatever the
// host is typing into the bug-note box (and the caret with it) -- and the
// relay pushes `room`/`display` frames constantly, most of which change
// nothing on screen. Same fix as controller.js: fingerprint exactly what
// render() reads and skip the rebuild when none of it moved. `bugNote` is
// deliberately NOT in the key -- it's read only when the textarea is built,
// so keystrokes must not trigger a re-render at all.
let lastRenderKey = null;

/** Someone changing their character redraws the TV at once in the lobby and
 *  while people are writing. During results it waits for the next screen, or
 *  every tap would replay the animations. */
function calmPlayers() {
  const view = lastDisplayFrame && lastDisplayFrame.view;
  if (room.state !== 'in-game' || view === 'bidding' || view === 'writing' || view === 'submit' || view === 'setup') return room.players;
  return room.players.map((p) => ({ ...p, looks: null }));
}

function renderKey() {
  return JSON.stringify([
    relayError ? String(relayError.message || relayError) : null,
    endedReason, room.code, connStatus, room.state, room.currentGame,
    calmPlayers(), selectedGameId, lastDisplayFrame,
    hostPanelOpen, bugReportText,
  ]);
}

boot();

async function boot() {
  render({ force: true });
  // A refresh of this tab goes back to the room it was already hosting.
  const seat = loadHostSeat();
  let resumed = false;
  let code = seat && seat.code;
  if (!code) {
    try {
      code = await createRoom();
    } catch (err) {
      relayError = err;
      render();
      return;
    }
  }
  room = { ...room, code };
  const sock = new RoomSocket({ role: 'display', code, reconnectToken: seat ? seat.reconnectToken : '' });
  socket = sock;
  logSocket(sock);
  socket.addEventListener('hello', () => { resumed = true; });
  socket.addEventListener('status', (e) => { if (sock !== socket) return; connStatus = e.detail; render(); });
  socket.addEventListener('room', (e) => {
    room = { ...room, ...e.detail };
    // Otherwise the next game opens on a flash of the last one's results.
    if (room.state !== 'in-game') lastDisplayFrame = null;
    render();
  });
  socket.addEventListener('display', (e) => { lastDisplayFrame = e.detail; render(); });
  socket.addEventListener('toast', (e) => showToast(e.detail));
  socket.addEventListener('error', (e) => {
    const errCode = e.detail && e.detail.code;
    if (errCode === 'room_not_found' || errCode === 'display_taken') {
      clearHostSeat();
      if (seat && !resumed) {
        // The remembered room is over: quietly host a new one instead.
        sock.close();
        room = { code: '', state: 'lobby', currentGame: null, players: [] };
        boot();
        return;
      }
      endedReason = 'gone';
      render();
      return;
    }
    if (e.detail && e.detail.code) showToast({ level: 'error', text: describeError(e.detail.code) });
  });
  socket.addEventListener('ended', (e) => { endedReason = (e.detail && e.detail.reason) || 'explicit'; clearHostSeat(); render(); });
  render();
  for (const g of GAME_LIBRARY) preloadGame(g.id);
}

function describeError(code) {
  switch (code) {
    case 'too_few_players': return 'Not enough players yet for that game.';
    case 'display_taken': return 'Another screen is already hosting this room.';
    case 'room_not_found': return 'This room no longer exists.';
    default: return code;
  }
}

// ---------------------------------------------------------------------
// Top-level render dispatch
// ---------------------------------------------------------------------

function render({ force = false } = {}) {
  // The lesson covers the lobby. Take it down once the game is on, or if the
  // room has gone away underneath it.
  if (lesson && (relayError || endedReason || connStatus === 'lost' || connStatus === 'replaced' || room.state === 'in-game')) closeLesson();
  const key = renderKey();
  if (!force && key === lastRenderKey) return;
  lastRenderKey = key;

  // Carry the focused field (currently the host tools' bug note) and its
  // caret across the rebuilds that genuinely are needed.
  // Lets a game bring its own look (css/smart-mouth.css) while it is running.
  document.body.dataset.game = room.state === 'in-game' && !endedReason ? room.currentGame || '' : '';
  const restore = captureFocus(app);
  clear(app);
  if (relayError) { app.appendChild(relayUnreachableScreen()); restore(); return; }
  if (endedReason) { app.appendChild(endedScreen()); restore(); return; }
  if (!room.code) { app.appendChild(loadingScreen('Creating your room…')); restore(); return; }
  if (connStatus === 'lost') { app.appendChild(lostScreen()); restore(); return; }
  if (connStatus === 'replaced') { app.appendChild(replacedScreen()); restore(); return; }

  app.appendChild(shellChrome(
    room.state === 'in-game' ? inGamePanel() : lobbyPanel()
  ));
  restore();
}

// ---------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------

function stateScreen(title, ...kids) {
  return el('div', { class: 'jf-state-screen' },
    el('div', { class: 'jf-state-card pp-card' }, title ? el('h1', { class: 'pp-title' }, title) : null, ...kids));
}

function loadingScreen(text) {
  return stateScreen(null, el('div', { class: 'jf-spinner' }, propHat(0)), el('p', {}, text));
}

const homeLink = (label, primary) => el('a', { href: './index.html', class: primary ? 'jf-btn jf-btn-primary' : 'jf-btn' }, label);

function relayUnreachableScreen() {
  return stateScreen("Can't open a room",
    el('p', {}, "The game server didn't answer. Check this screen's internet, then try again."),
    el('details', {}, el('summary', {}, 'Technical details'),
      el('p', {}, String(relayError && relayError.message || relayError || ''))),
    el('button', { class: 'jf-btn jf-btn-primary', onClick: () => { relayError = null; boot(); } }, 'Try again'),
    homeLink('Back to Jest Fest'));
}

function lostScreen() {
  return stateScreen('Connection lost',
    el('p', {}, 'This screen was offline for too long, so the room has ended.'),
    homeLink('Host a new game', true));
}

function replacedScreen() {
  return stateScreen('Open in another tab',
    el('p', {}, `Room ${room.code} is showing in a different tab. You can close this one.`),
    el('button', { class: 'jf-btn jf-btn-primary', onClick: () => socket.retryNow() }, 'Show it here instead'));
}

function endedScreen() {
  const messages = {
    display_left: 'The host screen disconnected.',
    timeout: 'This room timed out from inactivity.',
    explicit: 'The room was closed.',
    gone: 'This screen was offline too long, so the room ended.',
  };
  return stateScreen('Room closed',
    el('p', {}, messages[endedReason] || messages.explicit),
    homeLink('Host a new game', true));
}

function shellChrome(mainContent) {
  return el('div', { class: 'jf-display-shell' },
    el('header', { class: 'jf-display-header' },
      el('div', { class: 'jf-display-tools' }, connBannerMount(), hostToolsButton())),
    el('main', { class: 'jf-display-main' }, mainContent),
    hostPanelOverlay()
  );
}

function connBannerMount() {
  const mount = el('div', { class: 'jf-conn-banner-mount' });
  renderConnBanner(mount, connStatus === 'open' ? null : connStatus);
  return mount;
}

// ---------------------------------------------------------------------
// Lobby: join card, game picker, and everyone standing along the bottom
// ---------------------------------------------------------------------

const hereNow = () => room.players.filter((p) => p.connected).length;

function lobbyPanel() {
  const n = room.players.length;
  return el('div', { class: 'pp-tv' },
    el('div', { class: 'pp-bar' },
      logoChip(),
      n ? el('span', { class: 'pp-pill' }, `${n} ${n === 1 ? 'player' : 'players'} in`) : null,
      anyPoints() ? el('span', { class: 'pp-pill' }, 'Numbers are Bragging Rights') : null),
    el('div', { class: 'pp-lobby' }, codePanel(joinUrl(room.code)), gamePicker()),
    n ? lobbyCrowd() : el('div', { class: 'pp-empty' }, el('span', { class: 'pp-pill' }, "Nobody's here yet. Get your phone out."))
  );
}

const anyPoints = () => room.players.some((p) => p.brTotal);

function lobbyCrowd() {
  const top = Math.max(...room.players.map((p) => p.brTotal || 0));
  return crowd(room.players, {
    chip: anyPoints() ? (p) => p.brTotal || 0 : null,
    best: (p) => top > 0 && p.brTotal === top,
    chipClass: 'jf-scoreboard-score',
  });
}

function codePanel(url) {
  return el('div', { class: 'jf-code-panel pp-card' },
    el('div', { class: 'jf-qr-wrap' }, renderQR(url)),
    el('div', {},
      el('h1', { class: 'pp-title' }, 'Scan to play'),
      el('p', {}, 'Or go to ', el('b', {}, 'arrosho.com/jestfest'), ' and type'),
      el('div', { class: 'jf-code-value', dataset: { wide: String(room.code.replace(/[^WMNQ]/g, '').length > 1) } }, room.code)));
}

function gamePicker() {
  const game = GAME_LIBRARY.find((g) => g.id === selectedGameId);
  const enough = !!game && hereNow() >= game.minPlayers;
  return el('div', { class: 'jf-picker' },
    GAME_LIBRARY.map((g) => gameCard(g)),
    el('div', { class: 'jf-start-row' },
      el('button', { class: 'jf-btn jf-start', disabled: !enough, onClick: startSelected },
        !game ? 'Pick a game' : enough ? `Start ${game.title}` : `${game.title} needs ${game.minPlayers} players`),
      game && hasLesson(game.id) ? el('button', { class: 'jf-btn', onClick: () => showLesson(game.id, 'Got it', closeLesson) }, 'How to play') : null));
}

// The lesson plays every time a game starts, because there may be new people.
// Skip goes straight into the game.
function showLesson(gameId, last, onDone) {
  closeLesson();
  lesson = playLesson(gameId, { getPlayers: () => room.players, code: room.code, last, onDone });
}
function closeLesson() { if (lesson) { const l = lesson; lesson = null; l.close(); } }

function startSelected() {
  const id = selectedGameId;
  if (!socket || lesson) return;
  if (!hasLesson(id)) { socket.start(id); return; }
  showLesson(id, "Let's play", () => {
    socket.start(id);
    // Normally the room going in-game takes it down. If the start was refused
    // (someone left, or the Wi-Fi blinked), don't leave the TV stuck on it.
    const mine = lesson;
    setTimeout(() => { if (lesson && lesson === mine) closeLesson(); }, 3000);
  });
}

function gameCard(g) {
  return el('button', {
    class: 'jf-game-card pp-card', dataset: { game: g.id },
    'aria-pressed': String(g.id === selectedGameId),
    onClick: () => { selectedGameId = g.id; render(); },
  },
    g.art(),
    el('div', {},
      el('h3', { class: 'pp-title' }, g.title),
      el('p', {}, g.blurb)),
    el('span', { class: 'jf-game-min' }, `${g.minPlayers}+`, el('small', {}, 'players')));
}

// ---------------------------------------------------------------------
// In-game (delegates to the game module via shell.js)
// ---------------------------------------------------------------------

function inGamePanel() {
  const mount = el('div', { class: 'jf-ingame-mount' });
  if (lastDisplayFrame) {
    const api = makeApi(socket, () => room, null, lastDisplayFrame.step);
    renderGameFrame(mount, lastDisplayFrame, 'display', api, room.currentGame);
  } else {
    mount.appendChild(loadingScreen('Starting the game…'));
  }
  return mount;
}

// ---------------------------------------------------------------------
// Host tools (PROTOCOL.md v1.1): Display-only score correction + bug
// report. Deliberately independent of which game (if any) is running —
// this lives in the shared shell, not a per-game renderer, so every
// current and future game gets it for free per PROTOCOL.md §5's optional
// onHostAction() hook.
// ---------------------------------------------------------------------

/** Best-effort read of "this game's own score" out of the last frame the
 *  Display actually received. There's no protocol-wide guarantee every
 *  view's `data` carries a per-player score (Kwiplash's writing/voting
 *  screens don't), so this returns null rather than showing stale or
 *  invented numbers — the panel falls back to an explanatory line instead. */
function extractGameScores(gameId, frame) {
  if (!frame || !frame.data) return null;
  if (gameId === 'fish-and-slips' && Array.isArray(frame.data.standings)) {
    return { label: 'Stash', rows: frame.data.standings.map((p) => ({ id: p.id, name: p.name, value: p.stash })) };
  }
  if (gameId === 'kwiplash' || gameId === 'potholes') {
    const rows = frame.data.rows || frame.data.overall;
    if (Array.isArray(rows)) {
      return { label: 'Points', rows: rows.map((p) => ({ id: p.id, name: p.name, value: p.score })) };
    }
  }
  return null;
}

function hostToolsButton() {
  return el('button', {
    class: 'jf-btn jf-btn-small',
    onClick: () => { hostPanelOpen = !hostPanelOpen; bugReportText = null; render(); },
  }, hostPanelOpen ? 'Close host tools' : 'Host tools');
}

function hostPanelOverlay() {
  if (!hostPanelOpen) return null;
  const gameScores = room.state === 'in-game' ? extractGameScores(room.currentGame, lastDisplayFrame) : null;
  return el('div', {
    class: 'jf-host-overlay',
    onClick: (e) => { if (e.target === e.currentTarget) { hostPanelOpen = false; render(); } },
  },
    el('div', { class: 'jf-host-panel pp-card' },
      el('div', { class: 'jf-host-top' },
        el('h2', { class: 'pp-title' }, 'Host tools'),
        el('button', { class: 'jf-btn jf-btn-small', onClick: () => { hostPanelOpen = false; render(); } }, 'Close')),
      el('p', {}, 'Only this screen shows these.'),

      el('div', { class: 'jf-host-buttons' },
        room.state === 'in-game' ? confirmButton('End this game', 'Tap again to end it', () => socket.endGame()) : null,
        confirmButton('Close the room', 'Tap again to close it', () => socket.endRoom())),

      el('h3', {}, 'Fix Bragging Rights'),
      brEditorRows(),

      el('h3', {}, gameScores ? `Fix this game (${gameScores.label})` : "Fix this game's score"),
      gameScores
        ? gameScoreEditorRows(gameScores)
        : el('p', {}, room.state === 'in-game'
            ? "This screen doesn't show scores. Try again on the results."
            : 'Start a game first.'),

      el('h3', {}, 'Report a bug'),
      el('textarea', {
        class: 'jf-field', rows: 3, placeholder: 'What went wrong? (optional)',
        value: bugNote, onInput: (e) => { bugNote = e.target.value; },
        dataset: { jfFocus: 'host-bug-note' },
      }),
      el('div', { class: 'jf-host-buttons' },
        el('button', { class: 'jf-btn jf-btn-small jf-btn-primary', onClick: sendBugReport }, 'Send'),
        el('button', { class: 'jf-btn jf-btn-small', onClick: copyBugReport }, 'Copy it instead')),
      bugReportText
        ? el('div', {},
            el('p', {}, "Copying didn't work here. Select all the text below and copy it by hand."),
            el('textarea', { class: 'jf-field', rows: 6, readOnly: true, value: bugReportText, onClick: (e) => e.target.select() }))
        : null
    )
  );
}

/** Needs two taps, since both uses throw something away. */
function confirmButton(label, confirmLabel, action) {
  const btn = el('button', {
    class: 'jf-btn jf-btn-small',
    onClick: () => {
      if (btn.dataset.armed) { hostPanelOpen = false; action(); render(); return; }
      btn.dataset.armed = '1';
      btn.textContent = confirmLabel;
    },
  }, label);
  return btn;
}

function brEditorRows() {
  if (!room.players.length) {
    return el('p', {}, 'No players in the room yet.');
  }
  return el('div', { class: 'jf-score-rows' },
    room.players.map((p) => scoreEditRow(p.name, p.brTotal || 0, (value) => {
      socket && socket.hostAction('editBrTotal', { playerId: p.id, value });
    }, `br-${p.id}`))
  );
}

function gameScoreEditorRows(gameScores) {
  return el('div', { class: 'jf-score-rows' },
    gameScores.rows.map((p) => scoreEditRow(p.name, p.value ?? 0, (value) => {
      socket && socket.hostAction('setGameScore', { playerId: p.id, value });
    }, `game-${p.id}`))
  );
}

/** One "name [number field] [Save]" row. Keeps its own draft in a plain DOM
 *  input (uncontrolled) rather than module state — this panel re-renders
 *  on every server push, and a controlled input here would fight the host
 *  mid-keystroke every time a `room`/`display` frame arrives. */
function scoreEditRow(name, currentValue, onSave, focusKey) {
  const input = el('input', {
    class: 'jf-field', type: 'number', step: '1', value: String(currentValue),
    // Keyed per player so a rebuild mid-correction keeps the host's cursor
    // and half-typed number in the right row (captureFocus in el.js).
    dataset: { jfFocus: `score-${focusKey}` },
  });
  return el('div', { class: 'jf-score-row' },
    el('span', {}, name),
    input,
    el('button', {
      class: 'jf-btn jf-btn-small',
      onClick: () => {
        const v = Math.round(Number(input.value));
        if (!Number.isFinite(v)) return;
        onSave(v);
        showToast({ level: 'info', text: `${name} set to ${v}.` });
      },
    }, 'Save')
  );
}

async function sendBugReport(e) {
  const btn = e.currentTarget;
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Sending…';
  const r = await sendReport({
    from: 'tv', note: bugNote.trim(), code: room.code, game: room.currentGame,
    details: { connection: connStatus, roomState: room.state, players: room.players, lastFrame: lastDisplayFrame },
  });
  if (r !== 'failed') bugNote = '';
  showToast(REPORT_RESULT[r]);
  render({ force: true });
}

async function copyBugReport() {
  const payload = {
    createdAt: new Date().toISOString(),
    roomCode: room.code,
    currentGame: room.currentGame,
    roomState: room.state,
    note: bugNote,
    players: room.players,
    lastDisplayFrame,
  };
  const text = JSON.stringify(payload, null, 2);
  try {
    if (!navigator.clipboard) throw new Error('no clipboard API');
    await navigator.clipboard.writeText(text);
    bugReportText = null;
    showToast({ level: 'info', text: 'Copied. Paste it into a chat with Claude.' });
  } catch {
    // Clipboard blocked (no permission, insecure context, older browser) —
    // fall back to a selectable textarea instead of silently failing.
    bugReportText = text;
    showToast({ level: 'warn', text: "Couldn't copy it. Select the text below by hand." });
  }
  render();
}
