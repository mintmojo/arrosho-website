// Orbit demo: the app's own tutorial. Two short slides, then a tour of the three views in tooltips on the live home screen.
// Shows on first open and again after every reset.
import { h, SETTLE_MS, settleTaps } from '../../shared/dom.js';
import { store } from './store.js';

// Each slide: a big first line, then the explanation (each string after it is its own line).
const SLIDES = [
  ['This is your solar system!', 'Each sun is something someone wants to do, and your friends orbit the ones you have in common.', 'Put those together and plans basically make themselves.'],
  ['That sun is a Pull.', 'The sun\u2019s gravitation \u201Cpulls\u201D toward a topic, like sushi tonight. Friends with the same Pull sit on the inner ring, and related topics are on the following rings.', 'People in the inner ring are plans just waiting to happen.']
];
// Tooltips on the live home screen: a tour of the three views (10-26), switching the app to each in turn.
// view: the view the app switches to for this tip (none: stay). at: what home.tipTarget() points at.
// shape: the cut-out around it. more: smaller lines under the main one.
// tap: the person taps the real thing through the cut-out (its details open), and the tour goes on once they close them.
const TIPS = [
  { view: 'pulls', at: 'tab:pulls', t: 'Pulls: what people are gravitating toward.', more: ["Say you're craving sushi. See who else is, and the plan is half made already."] },
  { view: 'pulls', at: 'sun', tap: 'Tap the Pull', t: "Tap a Pull to see who's gravitating." },
  { view: 'pulls', at: 'plus', shape: 'round', t: 'Add your own Pull. What are you gravitating toward doing?' },
  { view: 'friends', at: 'tab:friends', t: 'Friends: start from people instead.', more: ['Each sun is one of your groups, with your friends orbiting it.'] },
  { view: 'friends', at: 'sun', tap: 'Tap the group', t: "Tap a group to see who's in it." },
  { view: 'friends', at: 'plus', shape: 'round', t: 'Add friends with a QR code, contacts, search or a link, or make a group in your profile. More friends = more plans that make themselves.' },
  { view: 'plans', at: 'tab:plans', t: "Plans: already made, so you just say you're going." },
  { view: 'plans', at: 'sun', tap: 'Tap the plan', t: "Tap a plan to see who's going." },
  { view: 'plans', at: 'newplan', t: 'Or make one yourself. Pick what, when and where, then who to invite.' },
  { at: 'free', shape: 'pill', t: "Up for something? Tap the FREE button and pick how long. Your weekly schedule is in there too, so plans can find you when you're open." },
  { at: 'me', shape: 'round', t: 'Your profile.', more: [
    "Hobbies: the things you're always into, like hiking or cooking. Orbit uses them to suggest Pulls, like a hike on a free Saturday, and people who are into the same things.",
    'Groups: sort friends into Roommates, Work and so on, then invite a whole group at once.'] }
];
const VIEW_NAME = /^(Pulls|Friends|Plans|Hobbies|Groups):/;
// "Pulls: ..." lines: the name before the colon in the accent color (a view's matches its tab).
function withViewName(line) { const m = line.match(VIEW_NAME); return m ? [h('b', null, m[0]), line.slice(m[0].length)] : [line]; }
// The tour ends back on Pulls, where the app starts.
const finish = () => store.update(x => { x.tutorial = 'done'; x.view = 'pulls'; });

function art(i) {
  // Fixed drawings, no user text.
  const d = document.createElement('div');
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:relative;width:280px;height:280px';
  const ring = (r, a) => '<div style="position:absolute;left:' + (140 - r) + 'px;top:' + (140 - r) + 'px;width:' + 2 * r + 'px;height:' + 2 * r + 'px;border-radius:50%;border:1px solid rgba(242,240,235,' + a + ')"></div>';
  const dot = (r, deg, s, c, shape) => {
    const x = 140 + r * Math.cos(deg * Math.PI / 180) - s / 2, y = 140 + r * Math.sin(deg * Math.PI / 180) - s / 2;
    return '<div style="position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + s + 'px;height:' + s + 'px;background:' + c + ';border-radius:' + (shape || '50%') + '"></div>';
  };
  if (i === 0) {
    d.innerHTML = ring(60, .16) + ring(100, .1) + ring(136, .06) +
      '<div class="sp0" style="position:absolute;inset:0;animation-duration:40s">' + dot(60, 20, 30, '#2A2A3A') + dot(60, 200, 30, '#33291F', '30%') + dot(100, 110, 26, '#2E2A1C', '4px') + dot(136, 300, 22, '#2A2A3A') + '</div>' +
      '<div style="position:absolute;left:0;right:0;top:118px;text-align:center;font-family:var(--pull);font-size:40px;color:#F2B38A">sushi</div>';
  } else if (i === 1) {
    // The Pull in the corner, its rings sweeping out, and a friend on each ring: arrows step from one to the next.
    d.style.cssText = 'position:relative;width:300px;height:260px';
    const C = [44, 222], dir = [Math.cos(-42 * Math.PI / 180), Math.sin(-42 * Math.PI / 180)];
    const at = r => [C[0] + r * dir[0], C[1] + r * dir[1]];
    const R = [[78, 'sushi', 'Same Pull', .42, '#2A2A3A', 'circle'], [142, 'ramen', 'Close', .3, '#33291F', 'rounded'], [206, 'pho', 'Loose', .2, '#2E2A1C', 'square']];
    const arrow = (r0, r1) => { const a = at(r0), b = at(r1); return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="var(--accentText)" stroke-width="2" marker-end="url(#tah)"/>'; };
    let svg = '<svg width="300" height="260" viewBox="0 0 300 260" style="overflow:hidden">' +
      '<defs><marker id="tah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--accentText)"/></marker></defs>';
    R.forEach(([r, , , a]) => { svg += '<circle cx="' + C[0] + '" cy="' + C[1] + '" r="' + r + '" fill="none" stroke="rgba(242,240,235,' + a + ')" stroke-width="1.5"/>'; });
    svg += '<circle cx="' + C[0] + '" cy="' + C[1] + '" r="34" fill="rgba(242,179,138,.10)"/>' +
      '<text x="' + C[0] + '" y="' + (C[1] + 11) + '" text-anchor="middle" style="font-family:var(--pull);font-size:34px" fill="#F2B38A">sushi</text>';
    svg += arrow(38, 78 - 18) + arrow(78 + 18, 142 - 17) + arrow(142 + 17, 206 - 16);
    R.forEach(([r, word, ring, , fill, shape], k) => {
      const [x, y] = at(r), s = 26 - k * 2;
      svg += shape === 'circle' ? '<circle cx="' + x + '" cy="' + y + '" r="' + s / 2 + '" fill="' + fill + '" stroke="rgba(242,240,235,.7)" stroke-width="1.5"/>'
        : '<rect x="' + (x - s / 2) + '" y="' + (y - s / 2) + '" width="' + s + '" height="' + s + '" rx="' + (shape === 'rounded' ? 7 : 3) + '" fill="' + fill + '" stroke="rgba(242,240,235,.7)" stroke-width="1.5"/>';
      // a halo the color of the page, so a ring passing behind a label never cuts through it
      const halo = ' stroke="var(--bg)" stroke-width="5" stroke-linejoin="round" paint-order="stroke"';
      svg += '<text x="' + (x + 18) + '" y="' + (y + 12) + '" style="font-family:var(--pull);font-size:21px" fill="#F2F0EB"' + halo + '>' + word + '</text>' +
        '<text x="' + (x + 18) + '" y="' + (y + 27) + '" style="font-family:var(--ui);font-size:10px;letter-spacing:.12em;font-weight:600" fill="var(--accentText)"' + halo + '>' + ring.toUpperCase() + '</text>';
    });
    d.innerHTML = svg + '</svg>';
  }
  return d;
}

export function runTutorial(home) {
  const s = store.s;
  if (s.tutorial === 'done') return;
  if (s.tutorial === 'slides') slides(home); else tips(home, +String(s.tutorial).replace('tip', '') || 0);
}

function slides(home) {
  let i = 0;
  const box = h('div', { class: 'tut', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Welcome to Orbit', tabindex: '-1' });
  // Built once and updated in place, so the button keeps keyboard and screen-reader focus between slides.
  const artBox = h('div', { class: 'art' });
  // On every slide (hidden after the first), so the drawing doesn't jump between slides.
  const welcome = h('div', { class: 'welcome' }, 'Welcome to Orbit');
  const txt = h('div', { class: 'txt', 'aria-live': 'polite' });
  // The text box keeps the height of the longest slide, so Next doesn't move between slides.
  function sizeText() {
    txt.style.minHeight = '';
    let tall = 0;
    SLIDES.forEach(sl => { txt.replaceChildren(...slideText(sl)); tall = Math.max(tall, txt.offsetHeight); });
    txt.style.minHeight = tall + 'px';
    txt.replaceChildren(...slideText(SLIDES[i]));
  }
  const dots = h('div', { class: 'dots', role: 'img' });
  let shownAt = 0;
  const next = h('button', { class: 'btn block', onclick: e => {
    if (e.detail && performance.now() - shownAt < SETTLE_MS) return; // a quick double tap moves one slide, not two
    if (i === SLIDES.length - 1) { box.remove(); ro.disconnect(); store.update(x => { x.tutorial = 'tip0'; }); tips(home, 0); } else { i++; draw(); }
  } });
  box.append(artBox, welcome, txt, dots, next);
  // Short screens (iPhone SE, big text): shrink the drawing to fit its space instead of running into the text.
  function fit() {
    const d = artBox.firstChild; if (!d) return;
    d.style.transform = '';
    const k = Math.min(1, artBox.clientHeight / d.offsetHeight, artBox.clientWidth / d.offsetWidth);
    if (k < 1) d.style.transform = 'scale(' + k + ')';
  }
  let lastW = 0;
  const ro = new ResizeObserver(() => { if (box.clientWidth !== lastW) { lastW = box.clientWidth; sizeText(); } fit(); });
  ro.observe(artBox);
  function draw() {
    const last = i === SLIDES.length - 1;
    shownAt = performance.now();
    artBox.replaceChildren(art(i));
    fit();
    welcome.style.visibility = i === 0 ? '' : 'hidden';
    if (i === 0) welcome.removeAttribute('aria-hidden'); else welcome.setAttribute('aria-hidden', 'true');
    txt.replaceChildren(...slideText(SLIDES[i]));
    dots.setAttribute('aria-label', 'Slide ' + (i + 1) + ' of ' + SLIDES.length);
    dots.replaceChildren(...SLIDES.map((_, k) => h('i', { class: k === i ? 'on' : '' })));
    next.textContent = last ? 'Got it' : 'Next';
  }
  // swipe between slides
  let sx = null;
  box.addEventListener('pointerdown', e => { sx = e.clientX; });
  box.addEventListener('pointerup', e => {
    if (sx == null) return; const dx = e.clientX - sx; sx = null;
    if (dx < -50 && i < SLIDES.length - 1) { i++; draw(); } else if (dx > 50 && i > 0) { i--; draw(); }
  });
  draw();
  document.body.appendChild(box);
  sizeText(); fit();
  // Screen readers start in the tutorial (the dialog itself, so no focus ring shows on Next for everyone else).
  requestAnimationFrame(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ } });
}

function slideText(sl) { return [h('div', { class: 'big' }, sl[0]), ...sl.slice(1).map(line => h('div', { class: 'sub' }, line))]; }

function tips(home, n) {
  if (n >= TIPS.length) { finish(); return; }
  const tip = TIPS[n];
  // Friends shows its groups (the Groups sort) for the tour.
  if (tip.view === 'friends' && store.s.sortF !== 0) store.update(x => { x.sortF = 0; });
  if (tip.view) home.showView(tip.view);
  const layer = h('div', { class: 'tip', role: 'dialog', 'aria-modal': 'true', 'aria-label': [tip.t, ...(tip.more || [])].join(' ') });
  const hole = h('div', { class: 'hole' });
  const bub = h('div', { class: 'bub' },
    h('div', { class: 't' }, ...withViewName(tip.t)),
    ...(tip.more || []).map(line => h('div', { class: 'm' }, ...withViewName(line))),
    h('div', { class: 'n' }, h('span', null, (n + 1) + ' of ' + TIPS.length), h('span', null, tip.tap || (n === TIPS.length - 1 ? 'Tap to start' : 'Tap to continue'))));
  const next = h('button', { 'aria-label': tip.tap || (n === TIPS.length - 1 ? 'Done' : 'Next tip') });
  if (tip.tap) hole.classList.add('tap');
  layer.append(next, hole, bub);
  settleTaps(layer); // like a sheet: a tap in its first third of a second is the tail of the last one
  function place() {
    if (!layer.isConnected) { window.removeEventListener('resize', place); return; }
    const t = home.tipTarget(tip.at);
    const r = t.getBoundingClientRect();
    const pad = 8;
    Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px', borderRadius: tip.shape === 'round' ? '50%' : tip.shape === 'pill' ? '999px' : '14px' });
    const below = r.top < window.innerHeight / 2;
    bub.style.top = below ? (r.bottom + 18) + 'px' : '';
    bub.style.bottom = below ? '' : (window.innerHeight - r.top + 18) + 'px';
  }
  next.addEventListener('click', e => {
    const nn = n + 1;
    if (tip.tap) {
      // Only a tap on the cut-out counts (Enter or a screen reader's tap has no position, so it counts too).
      const r = hole.getBoundingClientRect();
      if (e.detail && !(e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) {
        bub.classList.remove('nudge'); void bub.offsetWidth; bub.classList.add('nudge');
        return;
      }
      layer.remove(); window.removeEventListener('resize', place);
      store.update(x => { x.tutorial = 'tip' + nn; });
      // Its details open as if tapped twice. Once they're closed, and nothing else is open, the tour goes on.
      // If they left home from the details (a person, Start a plan), home picks the tour up when they're back.
      home.tutorialTap(() => {
        const wait = () => {
          if (!home.el.isConnected || store.s.tutorial !== 'tip' + nn) return;
          if (document.querySelector('.layer,.pop,.frame,.tut,.tip')) { setTimeout(wait, 250); return; }
          tips(home, nn);
        };
        setTimeout(wait, 350);
      });
      return;
    }
    layer.remove(); window.removeEventListener('resize', place);
    if (nn >= TIPS.length) { finish(); return; }
    store.update(x => { x.tutorial = 'tip' + nn; });
    tips(home, nn);
  });
  document.body.appendChild(layer);
  // wait a frame so the home screen has laid out
  requestAnimationFrame(() => requestAnimationFrame(place));
  window.addEventListener('resize', place);
  setTimeout(() => next.focus(), 50);
}
