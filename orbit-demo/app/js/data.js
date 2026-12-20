// Orbit demo: sample plans, past plans, and helpers that read the state.
import { PEOPLE, GUESTS, MY_GROUPS, matchPull, closeness, categoryOf, CATEGORY_COLORS, nameOf } from '../../shared/cast.js';
import { planStatus } from '../../shared/link.js';

// Upcoming sample plans. Dates are worked out from "now" so they never go stale.
// dow: 0 = Sunday ... 6 = Saturday. Saturday is left open for the interview task.
export const SAMPLE_PLANS = [
  { id: 's-boulder', title: 'Bouldering night', pull: 'bouldering', dow: 4, hour: 19, min: 0, endHour: 21, where: 'the climbing gym', host: 'tyler',
    going: ['tyler', 'nina'], invited: ['leo', 'sam'],
    chat: [['tyler', 'gym opens at 6, meet by the front desk'], ['nina', 'bringing extra chalk']] },
  { id: 's-movie', title: "Movie night at {hannah}'s", pull: 'movie night', dow: 5, hour: 20, min: 0, endHour: 23, where: "{hannah}'s place", host: 'hannah',
    going: ['hannah', 'grace'], invited: ['leo', 'sofia'],
    chat: [['hannah', 'vote on the movie in here'], ['grace', 'anything but horror pls']] },
  { id: 's-hotdogs', title: 'Hot dogs at the park', pull: 'hot dogs', dow: 2, hour: 18, min: 0, endHour: 20, where: 'the park pavilion', host: 'john',
    going: GUESTS.slice(), invited: ['sofia', 'omar'],
    chat: [['maya', "I'll bring chips"], ['daniel', 'ketchup people only'], ['priya', 'running 10 min late']] }
];

// Past plans. "came" lists who was there; guests in it aren't friends yet.
export const PAST_PLANS = [
  { id: 'p-taco', title: 'Taco night', pull: 'tacos', daysAgo: 5, hour: 19, where: "{tyler}'s place", host: 'tyler', came: ['tyler', 'nina', 'priya'], photos: ['tacos', 'lights'] },
  { id: 'p-pickle', title: 'Pickleball at the park', pull: 'pickleball', daysAgo: 12, hour: 10, where: 'the park courts', host: 'john', came: ['tyler', 'sofia', 'maya', 'daniel'], photos: ['court', 'sunset'] },
  { id: 'p-bonfire', title: 'Bonfire at the lake', pull: 'bonfire', daysAgo: 26, hour: 20, where: 'the lake', host: 'nina', came: ['nina', 'leo', 'hannah', 'marcus'], photos: ['fire'] }
];

// Sample text can name someone as {key}, so it follows the name set: "Movie night at {hannah}'s".
export function fill(text, names) {
  return String(text).replace(/\{([a-z]+)\}/g, (m, k) => (PEOPLE[k] ? nameOf(k, names) : m));
}

// What the four guests say in a plan made in the demo, once they've RSVP'd.
export const GUEST_LINES = ["I'm in!", 'what should I bring?', 'running 10 min late', 'can I bring a friend?'];
export const RSVP_STEP = 1000; // ms between guest RSVPs

function nextOccurrence(dow, hour, min, endHour) {
  const now = new Date();
  for (let add = -1; add < 8; add++) { // from yesterday: last night's plan can still be ending soon after midnight
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, hour, min || 0);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), endHour, 0);
    // Keep this week's date until 6 hours after the end, so it goes Live, then Ending soon, before moving to next week.
    if (d.getDay() === dow && end.getTime() + 6 * 3600000 > now.getTime()) return { start: d, end };
  }
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, hour, min || 0);
  return { start: d, end: new Date(d.getFullYear(), d.getMonth(), d.getDate(), endHour, 0) };
}

// Friends John can see (blocked people hidden, the QR friend once added).
export function friendKeys(s) {
  return Object.keys(PEOPLE).filter(k => {
    const p = PEOPLE[k];
    if (s.blocked.indexOf(k) >= 0) return false;
    if (s.exFriends && s.exFriends.indexOf(k) >= 0) return false; // blocked once: unblocking doesn't make them friends again
    if (p.kind === 'friend') return true;
    if (p.kind === 'qr') return s.added.indexOf(k) >= 0;
    return false;
  });
}
export function isFriend(s, k) { return friendKeys(s).indexOf(k) >= 0; }
export function suggestedKeys(s) {
  return Object.keys(PEOPLE).filter(k => PEOPLE[k].kind === 'suggested' && s.blocked.indexOf(k) < 0);
}
export function relation(s, k) {
  if (k === 'john') return 'you';
  if (s.blocked.indexOf(k) >= 0) return 'blocked';
  if (isFriend(s, k)) return 'friend';
  if (s.requests.indexOf(k) >= 0) return 'requested';
  const p = PEOPLE[k];
  return p && p.kind === 'suggested' ? 'suggested' : 'stranger';
}

export function pullColor(s, pull) {
  const cat = categoryOf(pull);
  return (s.colors && s.colors[cat]) || CATEGORY_COLORS[cat];
}

// How many guests have RSVP'd to a plan made in the demo.
export function rsvpCount(plan, now) {
  const t = now == null ? Date.now() : now;
  const cap = plan.max ? Math.max(0, Math.min(GUESTS.length, plan.max - 1)) : GUESTS.length;
  if (!plan.rsvpAt || t < plan.rsvpAt) return 0;
  return Math.min(cap, Math.floor((t - plan.rsvpAt) / RSVP_STEP) + 1);
}

// Every plan in one shape: { id, title, pull, start, end, where, host, going, invited, open, max, mine, sample }
export function allPlans(s) {
  const out = [];
  SAMPLE_PLANS.forEach(p => {
    if (p.host !== 'john' && !isFriend(s, p.host)) return; // blocked, or no longer friends
    const t = nextOccurrence(p.dow, p.hour, p.min, p.endHour);
    const going = p.going.filter(k => s.blocked.indexOf(k) < 0);
    if (p.host !== 'john' && s.joined[p.id]) going.push('john');
    out.push({ id: p.id, title: fill(p.title, s.names), pull: p.pull, start: t.start, end: t.end, where: fill(p.where, s.names), host: p.host,
      going, invited: p.invited.concat((s.moreInvited || {})[p.id] || []).filter(k => s.blocked.indexOf(k) < 0), open: false, max: null, mine: p.host === 'john', sample: true, seed: p.chat });
  });
  s.plans.forEach(p => {
    const n = rsvpCount(p);
    const going = GUESTS.slice(0, n).filter(k => s.blocked.indexOf(k) < 0);
    out.push({ id: p.id, title: p.title, pull: p.pull, start: new Date(p.start), end: p.end ? new Date(p.end) : null, where: p.where, host: 'john',
      going, invited: p.invited.filter(k => s.blocked.indexOf(k) < 0), open: !!p.open, max: p.max || null, mine: true, sample: false, rsvpAt: p.rsvpAt });
  });
  return out;
}
export function findPlan(s, id) { return allPlans(s).find(p => p.id === id) || null; }
export function upcomingPlans(s) {
  return allPlans(s).filter(p => planStatus(p.start, p.end).key !== 'over').sort((a, b) => a.start - b.start);
}

// Chat lines for a plan: seeded lines from people who are going, then John's own.
export function chatFor(s, plan, now) {
  const t = now == null ? Date.now() : now;
  const lines = [];
  if (plan.sample) {
    (plan.seed || []).forEach(([who, text]) => { if (s.blocked.indexOf(who) < 0 && s.muted.indexOf(who) < 0) lines.push({ who, text }); });
  } else {
    GUESTS.forEach((who, i) => {
      if (s.blocked.indexOf(who) >= 0 || s.muted.indexOf(who) >= 0) return;
      if (plan.rsvpAt && t >= plan.rsvpAt + i * RSVP_STEP + 1800 && plan.going.indexOf(who) >= 0) lines.push({ who, text: GUEST_LINES[i] });
    });
  }
  (s.chats[plan.id] || []).forEach(m => lines.push({ who: 'john', text: m.text }));
  return lines;
}

// Rings for a plan sun: going, invited, people who share that Pull.
export function planRings(s, plan) {
  const going = plan.going.filter(k => k !== 'john');
  const invited = plan.invited.filter(k => going.indexOf(k) < 0 && k !== 'john');
  const taken = going.concat(invited, [plan.host]);
  const shares = matchPull(plan.pull, friendKeys(s)).slice(0, 2).flat().map(x => x[0]).filter(k => taken.indexOf(k) < 0);
  return [going.map(k => [k, 'going']), invited.map(k => [k, 'invited']), shares.map(k => [k, 'shares ' + plan.pull])];
}

// Friend-group rings: close friends, other friends, suggested.
export function groupRings(s, g) {
  const fr = friendKeys(s).filter(k => PEOPLE[k].group === g);
  const close = fr.filter(k => PEOPLE[k].close).map(k => [k, 'close friend']);
  const rest = fr.filter(k => !PEOPLE[k].close).map(k => [k, PEOPLE[k].kind === 'qr' ? 'new friend' : 'friend']);
  const sug = suggestedKeys(s).filter(k => PEOPLE[k].group === g).map(k => [k, s.requests.indexOf(k) >= 0 ? 'requested' : 'suggested']);
  return [close, rest, sug];
}
export { MY_GROUPS };

export function availRings(s) {
  const fr = friendKeys(s);
  return [
    fr.filter(k => PEOPLE[k].avail === 'now').map(k => [k, 'free now']),
    fr.filter(k => PEOPLE[k].avail === 'soon').map(k => [k, 'free soon']),
    fr.filter(k => PEOPLE[k].avail === 'busy').map(k => [k, 'busy'])
  ];
}

export function relevanceRings(s) {
  const out = [[], [], []];
  friendKeys(s).forEach(k => {
    const p = PEOPLE[k];
    const n = s.pulls.filter(m => p.pulls.some(w => { const c = closeness(m, w); return c === 1 || c === 2; })).length;
    out[n >= 2 ? 0 : n === 1 ? 1 : 2].push([k, n + (n === 1 ? ' shared Pull' : ' shared Pulls')]);
  });
  return out;
}

// Is John free right now? The live toggle always wins.
export function freeNow(s) { return !!(s.free && s.free.until > Date.now()); }
