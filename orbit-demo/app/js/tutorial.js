// Orbit demo: the app's own tutorial. Three short slides, then three tooltips on the live home screen.
// Shows on first open and again after every reset.
import { h, SETTLE_MS, settleTaps } from '../../shared/dom.js';
import { store } from './store.js';

// Slide 3 follows the 10-26 views (Pulls / Friends / Plans). The spec's wording named the older views.
const SLIDES = [
  "This is your solar system! Each sun is something someone wants to do soon, and friends orbit the ones they share.",
  'Same Pull sits on the inner ring, related ones on the next rings out.',
  "Three views: Pulls shows what people want, Friends shows your groups and who's free, and Plans shows what's coming up."
];
const TIPS = ['Switch views here.', "Tap a Pull to see who's gravitating.", 'Add your own Pull. What are you gravitating toward?'];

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
    d.innerHTML = ring(60, .3) + ring(100, .18) + ring(136, .1) +
      dot(60, 270, 30, '#2A2A3A') + dot(100, 270, 26, '#33291F', '30%') + dot(136, 270, 22, '#2E2A1C', '4px') +
      '<div style="position:absolute;left:0;right:0;top:118px;text-align:center;font-family:var(--pull);font-size:40px;color:#F2B38A">sushi</div>' +
      '<div class="cap" style="position:absolute;left:162px;top:74px">sushi</div><div class="cap" style="position:absolute;left:162px;top:34px">ramen</div><div class="cap" style="position:absolute;left:162px;top:-2px">pho</div>';
  } else {
    d.style.height = '200px';
    d.innerHTML = '<div style="display:flex;gap:6px;margin-top:80px">' + ['Pulls', 'Friends', 'Plans'].map((t, k) =>
      '<div style="flex:1;height:40px;display:flex;align-items:center;justify-content:center;border-radius:6px;border:1px solid ' + (k === 0 ? 'var(--accentText)' : 'rgba(242,240,235,.16)') + ';color:' + (k === 0 ? 'var(--accentText)' : 'var(--mut)') + ';font-family:var(--ui);font-size:11px;letter-spacing:.1em;text-transform:uppercase;font-weight:' + (k === 0 ? 700 : 500) + '">' + t + '</div>').join('') + '</div>';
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
  const ro = new ResizeObserver(fit);
  ro.observe(artBox);
  function draw() {
    const last = i === SLIDES.length - 1;
    shownAt = performance.now();
    artBox.replaceChildren(art(i));
    fit();
    welcome.style.visibility = i === 0 ? '' : 'hidden';
    if (i === 0) welcome.removeAttribute('aria-hidden'); else welcome.setAttribute('aria-hidden', 'true');
    txt.textContent = SLIDES[i];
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
  // Screen readers start in the tutorial (the dialog itself, so no focus ring shows on Next for everyone else).
  requestAnimationFrame(() => { try { box.focus({ preventScroll: true }); } catch (e) { /* ignore */ } });
}

function tips(home, n) {
  if (n >= TIPS.length) { store.update(x => { x.tutorial = 'done'; }); return; }
  const layer = h('div', { class: 'tip', role: 'dialog', 'aria-modal': 'true', 'aria-label': TIPS[n] });
  const hole = h('div', { class: 'hole' });
  const bub = h('div', { class: 'bub' },
    h('div', { class: 't' }, TIPS[n]),
    h('div', { class: 'n' }, h('span', null, (n + 1) + ' of ' + TIPS.length), h('span', null, n === TIPS.length - 1 ? 'Tap to start' : 'Tap to continue')));
  const next = h('button', { 'aria-label': n === TIPS.length - 1 ? 'Done' : 'Next tip' });
  layer.append(next, hole, bub);
  settleTaps(layer); // like a sheet: a tap in its first third of a second is the tail of the last one
  function place() {
    if (!layer.isConnected) { window.removeEventListener('resize', place); return; }
    const t = home.tipTarget(n);
    const r = t.getBoundingClientRect();
    const pad = 8;
    Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px', borderRadius: n === 2 ? '50%' : '14px' });
    const below = r.top < window.innerHeight / 2;
    bub.style.top = below ? (r.bottom + 18) + 'px' : '';
    bub.style.bottom = below ? '' : (window.innerHeight - r.top + 18) + 'px';
  }
  next.addEventListener('click', () => {
    layer.remove(); window.removeEventListener('resize', place);
    const nn = n + 1;
    store.update(x => { x.tutorial = nn >= TIPS.length ? 'done' : 'tip' + nn; });
    if (nn < TIPS.length) tips(home, nn);
  });
  document.body.appendChild(layer);
  // wait a frame so the home screen has laid out
  requestAnimationFrame(() => requestAnimationFrame(place));
  window.addEventListener('resize', place);
  setTimeout(() => next.focus(), 50);
}
