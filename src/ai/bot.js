// G-Bot's body (D-047): a small original pixel character that stands beside the chat and acts out what G-Bot is
// doing. Drawn on a 32 × 32 canvas (shown 3 × size, crisp pixels) from rectangles, no image files.
//
// Moods
//   idle   — breathes, blinks              listen — looks down at what you type, nods
//   wave   — waves (panel opened, new chat) think  — hand on chin, 「?」 (問我 waiting)
//   build  — hammers (幫我改 waiting)        talk   — talks with its hands (a reply came)
//   happy  — jumps, sparkles (changes made) oops   — shakes, sweat drop (an error)
//   sleep  — Zzz (cannot talk here: playing, other screens, AI not set up)
// Priority: busy (think / build) > a one-off reaction > listen > rest (idle or sleep).

const K = '#12171d'; // ink
const W = '#f7fafc'; // head shell
const S = '#c4d1dc'; // head shade
const Y = '#ffd21f'; // accent: body, antenna
const P = '#ff8fa3'; // blush, tongue
const B = '#4c8dff'; // belly light, sweat
const G = '#8a9aa8'; // hammer head
const M = '#9b6a3c'; // hammer handle
const Z = '#5b6b7a'; // asleep
const SH = 'rgba(18, 23, 29, 0.16)';

const EYES = {
  open: (r) => (r(11, 12, 2, 3, K), r(19, 12, 2, 3, K), r(11, 12, 1, 1, W), r(19, 12, 1, 1, W)),
  blink: (r) => (r(11, 14, 2, 1, K), r(19, 14, 2, 1, K)),
  down: (r) => (r(11, 13, 2, 3, K), r(19, 13, 2, 3, K), r(11, 13, 1, 1, W), r(19, 13, 1, 1, W)),
  up: (r) => (r(11, 11, 2, 3, K), r(19, 11, 2, 3, K), r(11, 11, 1, 1, W), r(19, 11, 1, 1, W)),
  focus: (r) => (r(11, 13, 2, 2, K), r(19, 13, 2, 2, K)),
  happy: (r) => (r(10, 14, 1, 1, K), r(11, 13, 2, 1, K), r(13, 14, 1, 1, K), r(18, 14, 1, 1, K), r(19, 13, 2, 1, K), r(21, 14, 1, 1, K)),
  shut: (r) => (r(10, 13, 1, 1, K), r(11, 14, 2, 1, K), r(13, 13, 1, 1, K), r(18, 13, 1, 1, K), r(19, 14, 2, 1, K), r(21, 13, 1, 1, K)),
  oops: (r) => (r(10, 12, 2, 1, K), r(12, 13, 1, 1, K), r(10, 14, 2, 1, K), r(20, 12, 2, 1, K), r(19, 13, 1, 1, K), r(20, 14, 2, 1, K)),
};

const MOUTH = {
  smile: (r) => (r(14, 16, 1, 1, K), r(15, 17, 2, 1, K), r(17, 16, 1, 1, K)),
  open: (r) => (r(14, 16, 4, 2, K), r(15, 17, 2, 1, P)),
  grin: (r) => (r(13, 16, 6, 1, K), r(14, 17, 1, 1, K), r(15, 17, 2, 1, P), r(17, 17, 1, 1, K)),
  o: (r) => r(15, 16, 2, 2, K),
  flat: (r) => r(15, 17, 2, 1, K),
  wavy: (r) => (r(13, 17, 1, 1, K), r(14, 16, 1, 1, K), r(15, 17, 1, 1, K), r(16, 16, 1, 1, K), r(17, 17, 1, 1, K), r(18, 16, 1, 1, K)),
};

// a round 3 × 3 hand (a plus) at its top-left corner
const hand = (r, x, y) => (r(x + 1, y, 1, 3, K), r(x, y + 1, 3, 1, K));
const LEFT = {
  down: (r) => r(8, 22, 2, 3, K),
  up: (r) => (r(9, 21, 2, 2, K), r(7, 20, 2, 2, K), r(5, 18, 2, 2, K), r(3, 15, 2, 3, K), hand(r, 2, 12)),
  chin: (r) => (r(9, 21, 2, 2, K), r(10, 20, 2, 1, K), r(11, 18, 3, 3, K)),
};
const RIGHT = {
  down: (r) => r(22, 22, 2, 3, K),
  up: (r) => (r(21, 21, 2, 2, K), r(23, 20, 2, 2, K), r(25, 18, 2, 2, K), r(27, 15, 2, 3, K), hand(r, 27, 12)),
  wave: (r) => (r(21, 21, 2, 2, K), r(23, 20, 2, 2, K), r(25, 18, 2, 2, K), r(27, 17, 2, 2, K), hand(r, 28, 14)),
  out: (r) => (r(21, 21, 2, 2, K), r(23, 21, 2, 1, K), hand(r, 25, 19)),
  hammerUp: (r) => (r(21, 21, 2, 2, K), r(23, 19, 2, 2, K), r(26, 10, 1, 7, M), r(24, 7, 5, 3, K), r(25, 8, 3, 1, G), hand(r, 25, 16)),
  hammerDown: (r) => (r(21, 21, 2, 2, K), r(23, 22, 1, 1, K), r(26, 23, 3, 1, M), r(29, 20, 3, 6, K), r(30, 21, 1, 4, G), hand(r, 24, 22)),
};

const star = (r, x, y) => (r(x, y - 1, 1, 3, Y), r(x - 1, y, 3, 1, Y));
const zz = (r, x, y) => (r(x, y, 4, 1, Z), r(x + 2, y + 1, 1, 1, Z), r(x + 1, y + 2, 1, 1, Z), r(x, y + 3, 4, 1, Z));
const ZZ = (r, x, y) => (r(x, y, 5, 1, Z), r(x + 3, y + 1, 1, 1, Z), r(x + 2, y + 2, 1, 1, Z), r(x + 1, y + 3, 1, 1, Z), r(x, y + 4, 5, 1, Z));
const EXTRA = {
  ask: (r, f) => (r(27, 3 + f, 3, 1, K), r(29, 4 + f, 1, 1, K), r(28, 5 + f, 2, 1, K), r(28, 7 + f, 1, 1, K)),
  sparks: (r) => (r(28, 27, 1, 1, Y), r(31, 27, 1, 1, Y), r(30, 28, 1, 1, Y)),
  stars: (r, f) => (f ? (star(r, 4, 22), star(r, 29, 25)) : (star(r, 4, 6), star(r, 28, 10))),
  sweat: (r) => (r(25, 7, 1, 1, B), r(24, 8, 2, 2, B)),
  zzz: (r, f) => (f === 0 ? zz(r, 25, 7) : f === 1 ? (zz(r, 25, 7), ZZ(r, 26, 1)) : ZZ(r, 26, 1)),
};

/** One picture of G-Bot. o: { dx, dy, eyes, mouth, l, r, tip, led, extra, f } */
function paint(ctx, o) {
  const dx = o.dx || 0;
  const dy = o.dy || 0;
  const air = dy < 0;
  ctx.clearRect(0, 0, 32, 32);
  const at = (still) => (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + dx, y + (still ? 0 : dy), w, h);
  };
  const r = at(false); // moves with the body
  const g = at(true); // stays put (floor, legs while bobbing, floating marks)
  g(air ? 12 : 10, 30, air ? 8 : 12, 1, SH);
  if (air) (r(12, 27, 3, 2, K), r(17, 27, 3, 2, K), r(11, 28, 4, 1, K), r(17, 28, 4, 1, K));
  else (g(12, 27 + dy, 3, 2 - dy, K), g(17, 27 + dy, 3, 2 - dy, K), g(11, 28, 4, 1, K), g(17, 28, 4, 1, K));
  // body
  r(11, 21, 10, 5, K), r(12, 26, 8, 1, K), r(12, 21, 8, 5, Y), r(14, 22, 4, 3, W), r(15, 23, 2, 1, o.led || B);
  // antenna and head
  r(15, 7, 2, 2, K), r(15, 3, 2, 4, K), r(14, 4, 4, 2, K), r(15, 4, 2, 2, o.tip || Y);
  r(9, 9, 14, 12, K), r(8, 10, 16, 10, K), r(9, 10, 14, 10, W), r(9, 19, 14, 1, S);
  r(6, 12, 2, 5, K), r(24, 12, 2, 5, K);
  r(9, 16, 2, 1, P), r(21, 16, 2, 1, P);
  EYES[o.eyes || 'open'](r);
  MOUTH[o.mouth || 'smile'](r);
  LEFT[o.l || 'down'](r);
  RIGHT[o.r || 'down'](r);
  for (const e of [].concat(o.extra || [])) EXTRA[e](e === 'sweat' || e === 'sparks' ? r : g, o.f || 0);
}

// Each mood: its look, its frames (changes to the look) and how long a frame lasts.
const MOODS = {
  idle: { look: {}, ms: 320, blink: true, frames: [{}, {}, { dy: 1 }, { dy: 1 }] },
  listen: { look: { eyes: 'down' }, ms: 420, blink: true, frames: [{}, { dy: 1 }] },
  wave: { look: { eyes: 'happy', mouth: 'open' }, ms: 200, frames: [{ r: 'up' }, { r: 'wave' }] },
  think: { look: { l: 'chin', eyes: 'up', mouth: 'o', extra: 'ask' }, ms: 450, frames: [{}, { f: -1, tip: W, led: Y }] },
  build: { look: { eyes: 'focus', mouth: 'flat' }, ms: 240, frames: [{ r: 'hammerUp' }, { r: 'hammerDown', dy: 1, extra: 'sparks', led: Y }] },
  talk: { look: { r: 'out' }, ms: 170, blink: true, frames: [{ mouth: 'open' }, {}, { mouth: 'open', r: 'down' }, { r: 'down' }] },
  happy: { look: { l: 'up', r: 'up', eyes: 'happy', mouth: 'grin', extra: 'stars', led: Y }, ms: 260, frames: [{ dy: -3 }, { f: 1 }] },
  oops: { look: { eyes: 'oops', mouth: 'wavy', extra: 'sweat', tip: P, led: P }, ms: 90, hold: true, frames: [{ dx: -1 }, { dx: 1 }, { dx: -1 }, { dx: 1 }, {}] },
  sleep: { look: { eyes: 'shut', mouth: 'flat', tip: Z, led: Z, extra: 'zzz' }, ms: 650, frames: [{}, { dy: 1, f: 1 }, { dy: 1, f: 2 }, { f: 2 }] },
};

export function createBot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  canvas.className = 'gg-bot';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  let rest = 'idle'; // idle or sleep
  let busy = null; // think or build
  let react = null; // { mood, start, until }
  let listenUntil = 0;
  let shown = '';
  let since = performance.now();
  let current = '';

  function mood(now) {
    if (busy) return busy;
    if (react && now < react.until) return react.mood;
    react = null;
    if (rest === 'idle' && now < listenUntil) return 'listen';
    return rest;
  }

  function draw(now = performance.now()) {
    const name = mood(now);
    if (name !== current) ((current = name), (since = react && react.mood === name ? react.start : now));
    const m = MOODS[name];
    let i = 0;
    let blink = false;
    if (!still.matches) {
      const n = Math.floor((now - since) / m.ms);
      i = m.hold ? Math.min(n, m.frames.length - 1) : n % m.frames.length;
      blink = m.blink && now % 3600 < 140;
    }
    const frame = { ...m.look, ...m.frames[i] };
    if (blink) frame.eyes = 'blink';
    if (still.matches) frame.dx = frame.dy = 0;
    const key = `${name}|${i}|${blink}`;
    if (key === shown) return;
    shown = key;
    paint(ctx, frame);
    canvas.dataset.mood = name;
  }

  const loop = (now) => {
    if (canvas.isConnected && canvas.offsetParent !== null) draw(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  draw();

  return {
    el: canvas,
    /** What G-Bot does when nothing is happening: 'idle', or 'sleep' when it cannot talk here. */
    rest(name) {
      rest = name;
      draw();
    },
    /** 'think' / 'build' while waiting for the AI; null when done. */
    busy(name) {
      busy = name || null;
      draw();
    },
    /** A one-off reaction for a while: wave, talk, happy, oops. */
    react(name, ms = 1400) {
      const now = performance.now();
      react = { mood: name, start: now, until: now + ms };
      current = '';
      draw(now);
    },
    /** The student is typing. */
    listen() {
      listenUntil = performance.now() + 1500;
      draw();
    },
    draw,
  };
}
