// Orbit demo: app state. Everything is fake and stays on this phone (localStorage, keys start with "orbit-demo.").
import { setLooks } from '../../shared/cast.js';

const KEY = 'orbit-demo.state';
const NAMES_KEY = 'orbit-demo.names';
const SCHEMA = 3;

// John Smith's week. Keys are "<day 0-6, Sunday=0>-<am|pm|eve>". Missing = not set.
function defaultWeek() {
  const w = {};
  for (let d = 1; d <= 5; d++) { w[d + '-am'] = 'busy'; w[d + '-pm'] = 'busy'; }
  w['1-eve'] = 'free'; w['2-eve'] = 'free'; w['3-eve'] = 'busy'; w['4-eve'] = 'free'; w['5-eve'] = 'free';
  w['6-pm'] = 'free'; w['6-eve'] = 'free';
  w['0-am'] = 'busy'; w['0-pm'] = 'busy'; w['0-eve'] = 'busy';
  return w;
}

export function defaults(names) {
  return {
    schema: SCHEMA,
    names: 'normal',               // one plain name set since 2026-12-20
    tutorial: 'slides',            // slides -> tip0 ... tip10 -> done
    view: 'pulls', sortP: 0, sortF: 0,
    pulls: ['climbing', 'movie night'],
    plans: [],                     // plans made in the demo
    joined: {},                    // sample plan id -> true when John RSVPs
    chats: {},                     // plan id -> [{ text, at }]
    free: null,                    // { until: ms }
    week: defaultWeek(),
    dates: [],                     // [{ date: 'YYYY-MM-DD', state: 'free'|'busy' }]
    who: 'all', picked: [],        // Who can see this
    added: [],                     // friends added by QR (instant, mutual)
    requests: [],                  // one-way friend requests sent
    blocked: [], muted: [],
    notif: { invites: true, nearby: true, ending: true, rsvps: true, requests: true },
    privacy: { pulls: true, linkJoiners: 'pulls', city: true },
    city: 'New York',
    colors: {},                    // Pull color by category
    looks: {},                     // friend group (and close friends) look: { shape, color }
    pushAsked: false,
    pastAdded: {},                 // past plan id -> true after "Add them?"
    moreInvited: {},               // sample plan id -> people invited later with "Invite more"
    exFriends: []                  // friends who were blocked (blocking ends the friendship)
  };
}

function savedNames() {
  return 'normal'; // the meme name set is gone; an old saved choice is ignored
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.schema === SCHEMA) {
        if (s.city === 'Riverside') s.city = 'New York'; // the old default, before 2026-12-20
        return Object.assign(defaults(s.names), s);
      }
    }
  } catch (e) { /* fall through to a fresh start */ }
  return defaults(savedNames());
}

let state = load();
setLooks(state.looks); // friend group shapes and colors, for every avatar and sun
const subs = new Set();
let saveTimer = 0;

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.setItem(NAMES_KEY, state.names); } catch (e) { /* private mode: keep going in memory */ }
  }, 50);
}

export const store = {
  get s() { return state; },
  update(fn) { fn(state); setLooks(state.looks); save(); subs.forEach(f => { try { f(state); } catch (e) { console.error(e); } }); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  // Reset used to keep the name set picked in the hidden menu; there's one set now.
  reset() {
    state = defaults(state.names);
    setLooks(state.looks);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    subs.forEach(f => { try { f(state); } catch (e) { console.error(e); } });
  },
  flush() { clearTimeout(saveTimer); try { localStorage.setItem(KEY, JSON.stringify(state)); localStorage.setItem(NAMES_KEY, state.names); } catch (e) { /* ignore */ } }
};

// The app open in two tabs (a remote organizer, or "Get the app" from the plan link page): when the other tab
// saves, take its state, so this tab never writes an old copy back over it.
window.addEventListener('storage', e => {
  if (e.key !== KEY && e.key !== null) return;
  clearTimeout(saveTimer);
  state = load();
  setLooks(state.looks);
  subs.forEach(f => { try { f(state); } catch (err) { console.error(err); } });
});

window.addEventListener('pagehide', () => store.flush());
