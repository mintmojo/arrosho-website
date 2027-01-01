// Jest Fest — Controller bootstrap (controller.html).
//
// The Controller is one player's phone: join a room by code + name, wait
// for the host to start something, then render that game's controller view
// (delegated to the shell/game-module router). Reconnect-with-backoff is
// spec §3.4's core requirement, not a stretch goal — see net.js's
// RoomSocket, which does the actual retrying; this file just reflects its
// 'status' events as a calm "Reconnecting…" banner instead of anything
// alarming.

import { el, clear, captureFocus } from './el.js';
import { propHat, seatOf, logoChip } from './party.js';
import {
  RoomSocket, sanitizeRoomCode, isCompleteRoomCode, CODE_LENGTH,
  loadReconnect, clearReconnect, buildRoomCodeInput, rememberedSeat,
} from './net.js';
import { renderGameFrame, makeApi, showToast, renderConnBanner, preloadGame } from './shell.js';
import { openPicker, LOOKS } from './picker.js';
import { openReport, logSocket, sendWaiting } from './report.js';

const GAME_TITLES = { kwiplash: 'Smart Mouth', 'fish-and-slips': 'Fish and Slips', potholes: 'Potholes' };
const MAX_NAME = 24; // the server's limit

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);

/** @type {import('./net.js').RoomSocket|null} */
let socket = null;
let code = sanitizeRoomCode(params.get('code') || '');
let name = (params.get('name') || '').slice(0, MAX_NAME);
let joinError = '';
let connStatus = 'connecting';
let room = { code: '', state: 'lobby', currentGame: null, players: [] };
let me = null; // {id, name, brTotal} — filled in from `hello` + kept in sync via `room`
let endedReason = null;
let lastControllerFrame = null;
let picker = null; // the open "pick your cat" sheet, if any
let reporting = false; // the "Report a bug" sheet is open

// render() tears the whole tree down (clear(app)) and rebuilds it, which
// destroys any focused <textarea> along with whatever the player had typed
// into it -- on a phone that reads as "the keyboard closed and ate my
// answer". Sockets push `room` frames constantly (every join, leave,
// submit, reconnect), and almost none of them change anything this view
// actually renders. So: fingerprint exactly the state render() reads, and
// skip the rebuild when nothing in it moved. Anything not listed here is,
// by definition, not on screen.
let lastRenderKey = null;

function renderKey() {
  return JSON.stringify([
    !!socket, joinError, connStatus, endedReason, code,
    me && [me.id, me.name, me.brTotal],
    room.state, room.currentGame,
    me && seatOf(room.players, me.id), // which hat to draw
    me && Object.values(LOOKS).map((l) => l.mine(room, me.id)), canPick(),
    lastControllerFrame,
  ]);
}

// A stored reconnectToken for this exact code means a page reload mid-game
// can rejoin without asking again — sessionStorage is what makes that
// possible across a reload, not just a live socket drop.
const stored = code ? loadReconnect(code) : { reconnectToken: '', name: '' };

render();
if (code && stored.reconnectToken && stored.name) {
  // Reload mid-game: resume the existing seat without asking anything.
  name = stored.name;
  connect();
} else if (isCompleteRoomCode(code) && name.trim()) {
  // Arrived from the landing page (or a shared link) already carrying both a
  // room code and a name -- there is nothing left to ask, so connect straight
  // away instead of re-rendering the same two fields and making the player
  // tap Join a second time.
  name = name.trim();
  // Drop the name back out of the address bar so a copied/shared link is just
  // the room code, and nobody inherits someone else's name.
  try {
    const clean = new URL(location.href);
    clean.searchParams.delete('name');
    history.replaceState(null, '', clean.toString());
  } catch { /* non-fatal: the join already worked */ }
  connect();
}

// ---------------------------------------------------------------------
// Connect
// ---------------------------------------------------------------------

function connect() {
  closePicker();
  joinError = '';
  connStatus = 'connecting';
  me = null;
  endedReason = null;
  render({ force: true });
  const sock = new RoomSocket({ role: 'controller', code, name });
  socket = sock;
  logSocket(sock);
  Object.keys(GAME_TITLES).forEach(preloadGame);
  socket.addEventListener('status', (e) => { connStatus = e.detail; render(); });
  socket.addEventListener('hello', (e) => {
    me = { id: e.detail.playerId, name: e.detail.name, brTotal: 0 };
    sendWaiting();
    render();
  });
  socket.addEventListener('room', (e) => {
    room = { ...room, ...e.detail };
    const mine = room.players.find((p) => p.id === (me && me.id));
    if (mine) me = { ...me, name: mine.name, brTotal: mine.brTotal };
    if (room.state !== 'in-game') lastControllerFrame = null; // don't flash old results next game
    render();
    if (picker) picker.update();
  });
  socket.addEventListener('controller', (e) => {
    // Never leave the picker sitting on top of a new screen: it may have a timer.
    if (!lastControllerFrame || lastControllerFrame.view !== e.detail.view) closePicker();
    lastControllerFrame = e.detail;
    render();
  });
  socket.addEventListener('toast', (e) => showToast(e.detail));
  socket.addEventListener('error', (e) => {
    const detail = e.detail || {};
    if (detail.code === 'room_not_found' || detail.code === 'room_full' || detail.code === 'not_allowed') {
      joinError = describeJoinError(detail.code);
      clearReconnect(code);
      // Back to the form with the message. Leaving `socket` set here kept the
      // phone on "Joining…" forever after a mistyped code.
      sock.close();
      socket = null;
      me = null;
      render();
    } else if (detail.code) {
      showToast({ level: 'error', text: detail.message || detail.code });
    }
  });
  socket.addEventListener('ended', (e) => {
    endedReason = (e.detail && e.detail.reason) || 'explicit';
    clearReconnect(code);
    closePicker();
    render();
  });
}

// ---------------------------------------------------------------------
// Picking a character
// ---------------------------------------------------------------------

/** An older relay doesn't send `looks`, and would ignore a pick. */
function canPick() {
  const mine = me && room.players.find((p) => p.id === me.id);
  return !!(mine && mine.looks);
}

function pickLook(kind) {
  closePicker();
  picker = openPicker(kind, {
    getRoom: () => room,
    myId: me.id,
    choose: (id) => {
      const sent = socket && socket.look(kind, id);
      if (!sent) showToast({ level: 'warn', text: 'Reconnecting. Try that again in a second.' });
      if (socket) socket.checkNow();
      return !!sent;
    },
    say: (text) => showToast({ level: 'info', text }),
    onClose: () => { picker = null; },
  });
}

function closePicker() { if (picker) picker.close(); }

/** Your cat and your mouth, on the waiting screen. Tap to change. */
function lookButtons() {
  if (!canPick()) return null;
  return el('div', { class: 'pk-mine' }, Object.entries(LOOKS).map(([kind, l]) =>
    el('button', { class: 'jf-tap-option', type: 'button', onClick: () => pickLook(kind) },
      l.draw(l.mine(room, me.id)), el('span', {}, l.label, el('i', { class: 'pk-change' }, 'Change')))));
}

function describeJoinError(errCode) {
  switch (errCode) {
    case 'room_not_found': return "That room code doesn't exist. Check with your host.";
    case 'room_full': return 'This room is full.';
    default: return "Couldn't join that room.";
  }
}

// ---------------------------------------------------------------------
// Top-level render dispatch
// ---------------------------------------------------------------------

function render({ force = false } = {}) {
  const key = renderKey();
  if (!force && key === lastRenderKey) return;
  lastRenderKey = key;

  // A rebuild is genuinely needed -- carry the focused field's identity,
  // text and caret across it so an unavoidable re-render (a view change, a
  // reconnect) doesn't silently discard what is being typed.
  const restore = captureFocus(app);
  clear(app);
  document.body.classList.add('jf-controller');
  document.body.dataset.game = socket && !endedReason && room.state === 'in-game' && lastControllerFrame ? room.currentGame || '' : '';

  if (!socket) { app.appendChild(joinScreen()); restore(); return; }
  if (endedReason) { app.appendChild(shell(endedBody())); restore(); return; }
  if (connStatus === 'lost') { app.appendChild(shell(lostBody())); restore(); return; }
  if (!me) { app.appendChild(shell(centerState(0, 'Joining…', '', true))); restore(); return; }
  if (room.state === 'in-game' && lastControllerFrame) {
    app.appendChild(shell(inGameBody()));
    restore();
    return;
  }
  app.appendChild(shell(waitingBody()));
  restore();
}


function shell(bodyNode) {
  return el('div', { class: 'jf-controller-shell' },
    el('header', { class: 'jf-controller-header' },
      logoChip(),
      bugButton(),
      el('span', { class: 'jf-room-tag' }, code ? `Room ${code}` : '')
    ),
    el('div', { class: 'jf-controller-body' }, bodyNode),
    el('div', { class: 'jf-controller-footer' }, connBanner())
  );
}

/** On every screen, stuck ones included: that's when it's needed. */
function bugButton() {
  return el('button', { class: 'jf-bug', type: 'button', onClick: () => {
    if (reporting) return;
    closePicker();
    reporting = true;
    openReport({
      say: showToast,
      onClose: () => { reporting = false; },
      getReport: () => ({
        from: 'phone', name: me ? me.name : name, code: room.code || code, game: room.currentGame,
        details: { playerId: me && me.id, connection: socket ? connStatus : 'not joined', roomState: room.state, endedReason, joinError, lastFrame: lastControllerFrame },
      }),
    });
  } }, 'Report a bug');
}

function connBanner() {
  const mount = el('div', { class: 'jf-conn-banner-mount' });
  renderConnBanner(mount, connStatus === 'open' ? null : connStatus);
  return mount;
}

// ---------------------------------------------------------------------
// Join form
// ---------------------------------------------------------------------

function joinScreen() {
  const seat = isCompleteRoomCode(code) ? rememberedSeat(code) : null;
  let localName = name || (seat ? seat.name : '');
  let localCode = code;

  const nameInput = el('input', {
    class: 'jf-field', placeholder: 'Your name', maxlength: String(MAX_NAME), value: localName,
    autocomplete: 'off', autocapitalize: 'words',
    onInput: (e) => { localName = e.target.value; updateJoinButton(); },
    onKeydown: (e) => { if (e.key === 'Enter') tryJoin(); },
  });

  const codeInputs = buildRoomCodeInput(localCode, (newCode) => {
    localCode = newCode;
    updateJoinButton();
    if (newCode.length === CODE_LENGTH) nameInput.focus();
  });

  const errorEl = el('p', { class: 'jf-join-error' }, joinError);

  const joinBtn = el('button', { class: 'jf-btn jf-btn-primary jf-btn-block', disabled: true, onClick: tryJoin },
    'Join');

  function updateJoinButton() {
    joinBtn.disabled = !(isCompleteRoomCode(localCode) && localName.trim().length > 0);
  }
  function tryJoin() {
    if (joinBtn.disabled) return;
    code = localCode;
    name = localName.trim().slice(0, MAX_NAME);
    connect();
  }
  updateJoinButton();

  return el('div', { class: 'jf-controller-shell' },
    el('header', { class: 'jf-controller-header' }, logoChip(), bugButton()),
    el('div', { class: 'jf-controller-body' },
      el('div', { class: 'jf-join-form pp-card' },
        el('h1', { class: 'pp-title' }, 'Join the game'),
        el('div', {}, el('span', { class: 'jf-label' }, 'Code from the TV'), codeInputs),
        el('label', {}, el('span', { class: 'jf-label' }, 'Your name'), nameInput),
        errorEl,
        joinBtn)));
}

// ---------------------------------------------------------------------
// Waiting / ended / lost / in-game bodies
// ---------------------------------------------------------------------

/** Your hat, sitting on top of a card. */
function centerState(seat, heading, sub, busy = false, extra = null) {
  return el('div', { class: 'jf-center-state' },
    el('div', { class: busy ? 'jf-me jf-spinner' : 'jf-me' }, propHat(seat)),
    el('div', { class: 'pp-card' },
      el('h1', { class: 'pp-title' }, heading),
      sub ? el('p', {}, sub) : null,
      extra));
}

function waitingBody() {
  const gameTitle = GAME_TITLES[room.currentGame];
  return el('div', { class: 'jf-waiting' }, centerState(
    me ? seatOf(room.players, me.id) : 0,
    me ? `You're in, ${me.name}` : "You're in",
    gameTitle ? `${gameTitle} is starting…` : "That's you up on the TV. Keep an eye on it.",
    false,
    me && me.brTotal
      ? el('p', { class: 'jf-me-points pp-pill' }, el('span', { class: 'pp-chip' }, String(me.brTotal)), 'Bragging Rights')
      : null
  ), lookButtons());
}

function endedBody() {
  const messages = {
    display_left: 'The host screen disconnected, so the room ended.',
    timeout: 'This room timed out from inactivity.',
    explicit: 'The host closed the room.',
  };
  return centerState(me ? seatOf(room.players, me.id) : 0, 'Room closed', messages[endedReason] || messages.explicit, false,
    el('a', { href: './index.html', class: 'jf-btn jf-btn-primary' }, 'Back to Jest Fest'));
}

function lostBody() {
  return centerState(me ? seatOf(room.players, me.id) : 0, "Couldn't reconnect",
    'The room may still be going. Rejoin with the same code.', false,
    el('button', { class: 'jf-btn jf-btn-primary', onClick: () => { socket = null; render(); } }, 'Rejoin'));
}

function inGameBody() {
  const mount = el('div', {});
  const api = makeApi(socket, () => room, () => me);
  if (canPick()) api.pickLook = pickLook;
  renderGameFrame(mount, lastControllerFrame, 'controller', api, room.currentGame);
  return mount;
}
