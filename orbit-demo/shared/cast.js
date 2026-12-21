// Orbit demo: the fake cast, the v0 word table, and matching.
// Shared by the app (orbit-demo/app/) and the plan link page (orbit-demo/plan/).
// Everything here is fake. Nothing is fetched or sent anywhere.

// ---------- Names ----------
// One set of plain names (the meme set was dropped on 2026-12-20). Names avoid everyone on the interview list.
// The account is John Smith; Mike Davis is who a link-joiner signs in as.
export const NAMES = {
  normal: {
    john: ['John Smith', 'JS'], jimmy: ['Mike Davis', 'MD'],
    maya: ['Maya', 'MC'], daniel: ['Daniel', 'DR'], priya: ['Priya', 'PS'], marcus: ['Marcus', 'MJ'],
    sofia: ['Sofia', 'SR'], omar: ['Omar', 'OK'], hannah: ['Hannah', 'HL'], leo: ['Leo', 'LM'],
    grace: ['Grace', 'GP'], tyler: ['Tyler', 'TB'], nina: ['Nina', 'NV'], sam: ['Sam', 'SD'],
    chris: ['Chris', 'CW'],
    jordan: ['Jordan', 'JO'], alex: ['Alex', 'AL'], riley: ['Riley', 'RI']
  }
};

// The set argument is kept so callers don't change; there's only one set now (old saved "fun" reads as plain).
export function nameSet() { return 'normal'; }
export function nameOf(key) { const n = NAMES.normal[key]; return n ? n[0] : key; }
export function initialsOf(key) { const n = NAMES.normal[key]; return n ? n[1] : '?'; }

// ---------- Friend groups ----------
// Shape = friend group. Group shapes and colors are the user's own choice (Profile > Friend groups, stored on the phone).
export const SHAPES = {
  circle: { label: 'Circle', radius: '50%', clip: 'none' },
  rounded: { label: 'Rounded', radius: '30%', clip: 'none' },
  square: { label: 'Square', radius: '8%', clip: 'none' },
  diamond: { label: 'Diamond', radius: '0', clip: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' },
  hexagon: { label: 'Hexagon', radius: '0', clip: 'polygon(25% 6%, 75% 6%, 100% 50%, 75% 94%, 25% 94%, 0 50%)' },
  pentagon: { label: 'Pentagon', radius: '0', clip: 'polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%)' }
};
export const GROUPS = {
  roommates: { label: 'Roommates', color: '#AEB8F0', bg: '#2A2A3A', shape: 'circle' },
  work: { label: 'Work', color: '#F2B38A', bg: '#33291F', shape: 'rounded' },
  school: { label: 'School', color: '#D7D27E', bg: '#2E2A1C', shape: 'diamond' },
  hometown: { label: 'Hometown', color: '#9FD3C0', bg: '#232C2C', shape: 'hexagon' }
};
// Close friends keep their group's shape and glow. null = the accent color.
export const CLOSE_LOOK = { label: 'Close friends', color: null };

// The app's own choices ({ group or 'close': { shape, color } }), handed over by its store. The link page has none.
let looks = {};
export function setLooks(l) { looks = l || {}; }
// A dark fill in the group's color, for avatars (15% of the color over the page).
function tint(hex) {
  const n = parseInt(hex.slice(1), 16), base = [0x14, 0x14, 0x16];
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c, i) => Math.round(c * 0.15 + base[i] * 0.85).toString(16).padStart(2, '0')).join('');
}
export function lookOf(g) {
  const G = GROUPS[g] || GROUPS.roommates, o = looks[g] || {};
  const shape = SHAPES[o.shape] ? o.shape : G.shape, color = o.color || G.color;
  return { label: G.label, shape, color, bg: o.color ? tint(color) : G.bg, radius: SHAPES[shape].radius, clip: SHAPES[shape].clip, pointy: SHAPES[shape].clip !== 'none' };
}
export function closeColor() { return (looks.close && looks.close.color) || CLOSE_LOOK.color; }
// Spark holds 3 friend groups. These are John Smith's three.
export const MY_GROUPS = ['roommates', 'work', 'school'];

// ---------- People ----------
// kind: friend (already John's friend), suggested (people he might add),
// guest (came to plans, not friends yet), qr (the friend who "scans" the QR code).
// avail: now / soon / busy (what John can see, since they share with all friends).
export const PEOPLE = {
  sofia: { kind: 'friend', group: 'roommates', close: true, avail: 'now', pulls: ['board games', 'sushi', 'smoothies'], hobbies: ['baking', 'board games'] },
  leo: { kind: 'friend', group: 'roommates', close: true, avail: 'soon', pulls: ['game night', 'sashimi', 'soda'], hobbies: ['video games', 'cooking'] },
  nina: { kind: 'friend', group: 'roommates', close: false, avail: 'soon', pulls: ['climbing', 'bonfire', 'the lake'], hobbies: ['camping', 'photography'] },
  grace: { kind: 'friend', group: 'work', close: true, avail: 'busy', pulls: ['movie night', 'coffee', 'pho'], hobbies: ['film', 'running'] },
  omar: { kind: 'friend', group: 'work', close: false, avail: 'busy', pulls: ['hiking', 'sushi', 'burgers'], hobbies: ['hiking', 'soccer'] },
  sam: { kind: 'friend', group: 'work', close: false, avail: 'busy', pulls: ['bouldering', 'pizza'], hobbies: ['climbing', 'music'] },
  tyler: { kind: 'friend', group: 'school', close: true, avail: 'now', pulls: ['climbing', 'tacos', 'ice cream'], hobbies: ['basketball', 'climbing'] },
  hannah: { kind: 'friend', group: 'school', close: false, avail: 'soon', pulls: ['movie night', 'ramen', 'board games'], hobbies: ['drawing', 'movies'] },
  chris: { kind: 'qr', group: 'school', close: false, avail: 'now', pulls: ['movie night', 'tacos'], hobbies: ['skating', 'movies'] },
  jordan: { kind: 'suggested', group: 'school', close: false, avail: 'soon', pulls: ['pickleball', 'coffee'], hobbies: ['tennis'] },
  alex: { kind: 'suggested', group: 'work', close: false, avail: 'busy', pulls: ['game night', 'pizza'], hobbies: ['chess'] },
  riley: { kind: 'suggested', group: 'roommates', close: false, avail: 'now', pulls: ['hiking', 'smoothies'], hobbies: ['yoga'] },
  maya: { kind: 'guest', group: 'roommates', close: false, avail: 'soon', pulls: ['hot dogs', 'the lake'], hobbies: ['gardening'] },
  daniel: { kind: 'guest', group: 'work', close: false, avail: 'busy', pulls: ['basketball', 'burgers'], hobbies: ['basketball'] },
  priya: { kind: 'guest', group: 'school', close: false, avail: 'now', pulls: ['karaoke', 'tacos'], hobbies: ['singing'] },
  marcus: { kind: 'guest', group: 'hometown', close: false, avail: 'soon', pulls: ['bbq', 'pickleball'], hobbies: ['grilling'] }
};

// The four guests who RSVP to plans, in order.
export const GUESTS = ['maya', 'daniel', 'priya', 'marcus'];
// How many of the four guests fit when the host set a max (one spot stays open for the person RSVPing).
export function guestCap(max) { return max ? Math.max(0, Math.min(GUESTS.length, max - 1)) : GUESTS.length; }
export const SUGGESTED = ['jordan', 'alex', 'riley'];

// ---------- v0 word table ----------
// Real v0 rule (Orbit - decisions, 10-21 and 10-25): about 30 to 50 entries in buckets,
// lowercase and trimmed, falling back to exact match.
// Ring 1 = same Pull. Ring 2 = closely related (the close list). Ring 3 = loosely related (same bucket).
export const CATEGORIES = {
  food: 'Food', drinks: 'Drinks and treats', places: 'Places', active: 'Active stuff', chill: 'Chill stuff', other: 'Everything else'
};
export const CATEGORY_COLORS = {
  food: '#F2B38A', drinks: '#E9A3B8', places: '#9FD3C0', active: '#D7D27E', chill: '#AEB8F0', other: '#CFCBC4'
};
// Other colors a person can pick for a category in Settings (stored on the phone).
export const COLOR_CHOICES = ['#F2B38A', '#E9A3B8', '#9FD3C0', '#D7D27E', '#AEB8F0', '#CFCBC4', '#FF9C6B', '#B58DC5', '#7CC4FF'];

export const WORDS = {
  // food
  sushi: { cat: 'food', close: ['sashimi', 'ramen', 'poke'] },
  sashimi: { cat: 'food', close: ['sushi', 'poke'] },
  poke: { cat: 'food', close: ['sushi', 'sashimi'] },
  ramen: { cat: 'food', close: ['sushi', 'pho', 'udon'] },
  pho: { cat: 'food', close: ['ramen', 'udon'] },
  udon: { cat: 'food', close: ['ramen', 'pho'] },
  tacos: { cat: 'food', close: ['burritos', 'nachos'] },
  burritos: { cat: 'food', close: ['tacos', 'nachos'] },
  nachos: { cat: 'food', close: ['tacos', 'burritos'] },
  pizza: { cat: 'food', close: ['burgers', 'wings'] },
  burgers: { cat: 'food', close: ['pizza', 'hot dogs', 'wings'] },
  'hot dogs': { cat: 'food', close: ['burgers', 'bbq'] },
  bbq: { cat: 'food', close: ['hot dogs', 'burgers'] },
  wings: { cat: 'food', close: ['pizza', 'burgers'] },
  // drinks and treats
  coffee: { cat: 'drinks', close: ['hot chocolate', 'tea'] },
  'hot chocolate': { cat: 'drinks', close: ['coffee', 'tea'] },
  tea: { cat: 'drinks', close: ['coffee', 'hot chocolate'] },
  smoothies: { cat: 'drinks', close: ['shakes', 'juice'] },
  juice: { cat: 'drinks', close: ['smoothies'] },
  shakes: { cat: 'drinks', close: ['smoothies', 'ice cream'] },
  soda: { cat: 'drinks', close: ['dirty soda'] },
  'dirty soda': { cat: 'drinks', close: ['soda'] },
  'ice cream': { cat: 'drinks', close: ['shakes', 'froyo'] },
  froyo: { cat: 'drinks', close: ['ice cream'] },
  donuts: { cat: 'drinks', close: ['cookies'] },
  cookies: { cat: 'drinks', close: ['donuts'] },
  // places
  'the lake': { cat: 'places', close: ['the beach', 'the river'] },
  'the beach': { cat: 'places', close: ['the lake'] },
  'the river': { cat: 'places', close: ['the lake'] },
  downtown: { cat: 'places', close: ['the mall'] },
  'the mall': { cat: 'places', close: ['downtown'] },
  'a park': { cat: 'places', close: ['the lake'] },
  'the mountains': { cat: 'places', close: ['hiking'] },
  // active stuff
  climbing: { cat: 'active', close: ['bouldering', 'hiking'] },
  bouldering: { cat: 'active', close: ['climbing'] },
  hiking: { cat: 'active', close: ['climbing', 'the mountains'] },
  pickleball: { cat: 'active', close: ['tennis'] },
  tennis: { cat: 'active', close: ['pickleball'] },
  basketball: { cat: 'active', close: ['volleyball'] },
  volleyball: { cat: 'active', close: ['basketball'] },
  'the gym': { cat: 'active', close: ['running'] },
  running: { cat: 'active', close: ['the gym'] },
  // chill stuff
  'movie night': { cat: 'chill', close: ['game night', 'movies'] },
  movies: { cat: 'chill', close: ['movie night'] },
  'game night': { cat: 'chill', close: ['board games', 'video games', 'movie night'] },
  'board games': { cat: 'chill', close: ['game night'] },
  'video games': { cat: 'chill', close: ['game night'] },
  bonfire: { cat: 'chill', close: ['stargazing'] },
  stargazing: { cat: 'chill', close: ['bonfire'] },
  karaoke: { cat: 'chill', close: [] }
};

// Plurals and small spelling differences that should land on a table word.
const ALIAS = {
  taco: 'tacos', burrito: 'burritos', burger: 'burgers', 'hot dog': 'hot dogs', hotdogs: 'hot dogs', hotdog: 'hot dogs',
  'bar-b-q': 'bbq', barbecue: 'bbq', barbeque: 'bbq', smoothie: 'smoothies', shake: 'shakes', milkshakes: 'shakes', milkshake: 'shakes',
  donut: 'donuts', doughnuts: 'donuts', cookie: 'cookies', 'frozen yogurt': 'froyo', boulder: 'bouldering', hike: 'hiking',
  movie: 'movies', 'movie nights': 'movie night', 'game nights': 'game night', 'board game': 'board games', 'video game': 'video games',
  gym: 'the gym', lake: 'the lake', beach: 'the beach', mall: 'the mall', park: 'a park', 'the park': 'a park', mountains: 'the mountains',
  bonfires: 'bonfire', 'dirty sodas': 'dirty soda', sodas: 'soda', wing: 'wings',
  'rock climbing': 'climbing', icecream: 'ice cream', 'pickle ball': 'pickleball', boardgames: 'board games', videogames: 'video games',
  climb: 'climbing', 'rock climb': 'climbing', hikes: 'hiking', river: 'the river', mountain: 'the mountains', 'the mountain': 'the mountains',
  doughnut: 'donuts', nacho: 'nachos', pizzas: 'pizza', juices: 'juice', boardgame: 'board games', videogame: 'video games'
};

// No inherited keys: a Pull called "constructor" is just a word.
Object.setPrototypeOf(WORDS, null); Object.setPrototypeOf(ALIAS, null);

export function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }
// Matching ignores emoji and punctuation ("🍣 sushi!" matches "sushi"). What people typed is still what shows.
export function canon(s) {
  const n = norm(s);
  const bare = n.replace(/[^\p{L}\p{N}\s'&-]/gu, ' ').replace(/\s+/g, ' ').trim() || n;
  const hit = w => ALIAS[w] || (WORDS[w] ? w : '');
  return hit(bare) || hit(bare.replace(/-/g, ' ')) || bare;
}
export function inTable(s) { return !!WORDS[canon(s)]; }
export function categoryOf(s) { const w = WORDS[canon(s)]; return w ? w.cat : 'other'; }

// 1 = same Pull, 2 = closely related, 3 = loosely related (same bucket), 0 = no match.
export function closeness(mine, theirs) {
  const a = canon(mine), b = canon(theirs);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = WORDS[a], B = WORDS[b];
  if (!A || !B) return 0; // words outside the table only match exactly
  if (A.close.indexOf(b) >= 0 || B.close.indexOf(a) >= 0) return 2;
  if (A.cat === B.cat) return 3;
  return 0;
}

// Friends who orbit one Pull: three rings of [key, theirWord], each person once, at their closest ring.
export function matchPull(pull, keys) {
  const rings = [[], [], []];
  keys.forEach(k => {
    const p = PEOPLE[k]; if (!p) return;
    let best = 0, word = '';
    p.pulls.forEach(w => { const c = closeness(pull, w); if (c && (!best || c < best)) { best = c; word = w; } });
    if (best) rings[best - 1].push([k, word]);
  });
  return rings;
}

// How many of my Pulls a person shares (ring 1 or 2 counts as shared).
export function sharedCount(myPulls, key) {
  const p = PEOPLE[key]; if (!p) return 0;
  return myPulls.filter(m => p.pulls.some(w => { const c = closeness(m, w); return c === 1 || c === 2; })).length;
}
