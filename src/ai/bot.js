// G-Bot's body (D-047; 32-bit look D-048): a small original pixel robot that stands beside the chat and acts out what
// G-Bot is doing. Drawn on a 48 × 48 canvas (shown 2 × size) from shapes, no image files: every part gets five
// shades lit from the top left and its own dark outline, the way 32-bit era sprites were shaded.
//
// Moods
//   idle   — breathes, blinks              listen — looks down at what you type, nods
//   wave   — waves (panel opened, new chat) think  — hand on chin, 「?」 (問我 waiting)
//   build  — hammers (幫我改 waiting)        talk   — talks with its hands (a reply came)
//   happy  — jumps, sparkles (changes made) oops   — shakes, sweat drop (an error)
//   sleep  — Zzz (cannot talk here: playing, other screens, AI not set up)
// Priority: busy (think / build) > a one-off reaction > listen > rest (idle or sleep).

const N = 48;

// Five shades per material (deep → hi) and the outline drawn around the part.
const RAMP = {
  shell: { line: '#26303d', deep: '#8ea2b5', shadow: '#b6c5d3', mid: '#dbe5ee', light: '#f1f5f9', hi: '#ffffff' },
  gold: { line: '#4a3608', deep: '#c48600', shadow: '#e6a800', mid: '#ffd21f', light: '#ffe36a', hi: '#fff6c8' },
  metal: { line: '#151b23', deep: '#364353', shadow: '#526276', mid: '#75879b', light: '#9fb0c2', hi: '#d3dce6' },
  navy: { line: '#0b0f14', deep: '#192230', shadow: '#232f40', mid: '#314159', light: '#465b78', hi: '#6a819f' },
  pink: { line: '#5a1f2c', deep: '#c2506a', shadow: '#e06e88', mid: '#ff8fa3', light: '#ffc2cf', hi: '#ffffff' },
  blue: { line: '#163a7a', deep: '#2f5fb3', shadow: '#3f78d6', mid: '#5b95f0', light: '#9cc2ff', hi: '#eef5ff' },
  wood: { line: '#3a2210', deep: '#6b4220', shadow: '#83532a', mid: '#9b6a3c', light: '#b98552', hi: '#d6a46e' },
};
const FACE = { '#': '#1b2330', i: '#3d6fd0', w: '#ffffff', p: '#ff7f98', b: '#ff9db2', l: '#ffc8d4' };
const LED = { blue: ['#4c8dff', '#c2d8ff'], gold: ['#ffbf00', '#fff2a6'], pink: ['#ff5f80', '#ffd0da'], off: ['#56667a', '#7a8a9c'] };
const SHADOW = 'rgba(18, 23, 29, 0.18)';

// ---- shapes: lists of [x, y] cells ----
function rrect(x, y, w, h, r) {
  const out = [];
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      const cx = Math.min(Math.max(i + 0.5, x + r), x + w - r);
      const cy = Math.min(Math.max(j + 0.5, y + r), y + h - r);
      if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r * r + 0.01) out.push([i, j]);
    }
  return out;
}
function oval(cx, cy, rx, ry) {
  const out = [];
  for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++)
    for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) if (((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 <= 1) out.push([i, j]);
  return out;
}
function stick(x1, y1, x2, y2, rad) {
  const out = [];
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy || 1;
  for (let j = Math.floor(Math.min(y1, y2) - rad); j <= Math.ceil(Math.max(y1, y2) + rad); j++)
    for (let i = Math.floor(Math.min(x1, x2) - rad); i <= Math.ceil(Math.max(x1, x2) + rad); i++) {
      const t = Math.max(0, Math.min(1, ((i + 0.5 - x1) * vx + (j + 0.5 - y1) * vy) / len2));
      if ((x1 + t * vx - i - 0.5) ** 2 + (y1 + t * vy - j - 0.5) ** 2 <= rad * rad) out.push([i, j]);
    }
  return out;
}
function bits(x, y, rows, ch = '#') {
  const out = [];
  rows.forEach((row, j) => [...row].forEach((c, i) => c === ch && out.push([x + i, y + j])));
  return out;
}

// ---- face details (drawn straight onto the head) ----
const EYE = {
  open: [0, 18, ['.##.', '#ww#', '#w##', '####', '#ii#', '.ii.']],
  down: [0, 19, ['.##.', '#ww#', '#w##', '####', '#ii#', '.ii.']],
  up: [0, 17, ['.##.', '#ww#', '#w##', '####', '#ii#', '.ii.']],
  blink: [0, 21, ['####', '.##.']],
  focus: [0, 19, ['####', '#w##', '####', '#ii#', '.ii.']],
  happy: [-1, 20, ['..##..', '.#..#.', '#....#']],
  shut: [-1, 20, ['#....#', '.#..#.', '..##..']],
  oops: [0, 18, ['#...', '.##.', '...#', '.##.', '#...'], ['...#', '.##.', '#...', '.##.', '...#']],
};
const MOUTH = {
  smile: [25, ['.#..#.', '..##..']],
  open: [25, ['.####.', '.#pp#.', '..##..']],
  grin: [25, ['######', '#pppp#', '.####.']],
  o: [25, ['..##..', '.####.', '..##..']],
  flat: [26, ['.####.']],
  wavy: [25, ['.#..#.', '#.##.#']],
};

// ---- arms: shoulder → hand ----
const LEFT = { down: [12, 40], up: [5, 24], chin: [18.5, 29.5] };
const RIGHT = { down: [36, 40], up: [43, 24], wave: [45, 28], out: [41.5, 33], hammerUp: [40.5, 28.5], hammerDown: [39.5, 38.5] };

/** One picture of G-Bot. o: { dx, dy, eyes, mouth, l, r, tip, led, extra, f } */
function paint(ctx, o) {
  const dx = o.dx || 0;
  const dy = o.dy || 0;
  const air = dy < 0;
  const px = new Array(N * N).fill(null);
  const put = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c;
  };
  const M = (cells) => cells.map(([x, y]) => [x + dx, y + dy]); // moves with the body
  const G = (cells) => cells.map(([x, y]) => [x + dx, y]); // stays on the floor

  // A part: outline around it, then five shades lit from the top left (bottom and right edges darker, top and left
  // edges lighter), then any hand-placed shine.
  function part(cells, ramp, opt = {}) {
    if (!cells.length) return;
    const has = new Set(cells.map(([x, y]) => `${x},${y}`));
    const inside = (x, y) => has.has(`${x},${y}`);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of cells) ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)));
    if (opt.line !== false)
      for (const [x, y] of cells)
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!inside(x + ax, y + ay)) put(x + ax, y + ay, ramp.line);
    const cx = (x0 + x1 + 1) / 2;
    const cy = (y0 + y1 + 1) / 2;
    const hw = Math.max(1, (x1 - x0 + 1) / 2);
    const hh = Math.max(1, (y1 - y0 + 1) / 2);
    for (const [x, y] of cells) {
      let shade = opt.flat;
      if (!shade) {
        let v = -0.3 * ((x + 0.5 - cx) / hw) - 0.7 * ((y + 0.5 - cy) / hh);
        if (!inside(x, y + 1)) v -= 0.6;
        if (!inside(x + 1, y)) v -= 0.35;
        if (!inside(x, y - 1) || !inside(x - 1, y)) v += 0.35;
        if (opt.ao) v += opt.ao(x, y);
        shade = v > 0.6 ? 'light' : v > -0.35 ? 'mid' : v > -0.8 ? 'shadow' : 'deep';
      }
      put(x, y, ramp[shade]);
    }
    for (const [x, y] of opt.hi || []) put(x, y, ramp.hi);
  }
  const face = (x, y, rows) => rows.forEach((row, j) => [...row].forEach((c, i) => FACE[c] && put(x + i + dx, y + j + dy, FACE[c])));

  function arm(shoulder, hand) {
    part(M(stick(shoulder[0], shoulder[1], hand[0], hand[1], 1.6)), RAMP.metal);
    part(M(oval(hand[0], hand[1], 2.6, 2.6)), RAMP.shell, { hi: M([[Math.floor(hand[0]) - 1, Math.floor(hand[1]) - 1]]) });
  }

  // floor shadow, feet
  for (const [x, y] of G(oval(24, 46.5, air ? 7 : 11, 1.5))) put(x, y, SHADOW);
  const feet = air ? M : G;
  part(feet(rrect(15, 41, 8, 5, 2)), RAMP.navy);
  part(feet(rrect(25, 41, 8, 5, 2)), RAMP.navy);
  // ears (behind the head) with a small light, antenna
  part(M(rrect(6, 16, 6, 11, 2)), RAMP.metal);
  part(M(rrect(36, 16, 6, 11, 2)), RAMP.metal);
  for (const [x, y] of M([[7, 19], [7, 20], [7, 21], [40, 19], [40, 20], [40, 21]])) put(x, y, RAMP.gold.mid);
  part(M(stick(24, 6, 24, 11, 1.1)), RAMP.metal);
  part(M(oval(24, 5, 3, 3)), RAMP[o.tip || 'gold'], { hi: M([[22, 3], [23, 3], [22, 4]]) });
  // body, belly screen with its light
  part(M(rrect(15, 30, 18, 12, 4)), RAMP.gold, { ao: (x, y) => (y - dy < 34 ? -0.55 : 0), hi: M([[17, 34], [17, 35]]) });
  part(M(rrect(20, 35, 8, 5, 2)), RAMP.shell, { flat: 'shadow' });
  const [led, glow] = LED[o.led || 'blue'];
  for (const [x, y] of M([[23, 36], [24, 36], [23, 37], [24, 37]])) put(x, y, led);
  for (const [x, y] of M([[23, 36]])) put(x, y, glow);
  // head with its shine
  part(M(rrect(10, 11, 28, 21, 7)), RAMP.shell, { hi: M([[14, 14], [15, 14], [16, 14], [13, 15], [13, 16], [33, 13]]) });
  // face
  const [ex, ey, left, right] = EYE[o.eyes || 'open'];
  face(16 + ex, ey, left);
  face(28 + ex, ey, right || left);
  face(13, 24, ['.lb.', 'bbbb']);
  face(31, 24, ['.lb.', 'bbbb']);
  const [my, mouth] = MOUTH[o.mouth || 'smile'];
  face(21, my, mouth);
  // arms (and the hammer)
  arm([14, 34], LEFT[o.l || 'down']);
  const r = o.r || 'down';
  if (r === 'hammerUp') {
    arm([34, 34], RIGHT[r]);
    part(M(stick(40.5, 27, 40.5, 14, 0.9)), RAMP.wood);
    part(M(rrect(35, 8, 11, 6, 1)), RAMP.metal, { hi: M([[36, 9], [37, 9]]) });
    part(M(oval(40.5, 28.5, 2.6, 2.6)), RAMP.shell);
  } else if (r === 'hammerDown') {
    arm([34, 34], RIGHT[r]);
    part(M(stick(41, 38.5, 43, 38.5, 0.9)), RAMP.wood);
    part(M(rrect(42, 33, 5, 11, 1)), RAMP.metal, { hi: M([[43, 34], [43, 35]]) });
    part(M(oval(39.5, 38.5, 2.6, 2.6)), RAMP.shell);
  } else arm([34, 34], RIGHT[r]);
  // floating marks
  const f = o.f || 0;
  for (const e of [].concat(o.extra || [])) {
    if (e === 'ask') part(bits(40, 1 + f, ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..']), RAMP.gold, { flat: 'mid' });
    if (e === 'zzz') {
      const z = { line: false, flat: 'shadow' };
      if (f < 2) part(bits(37, 10, ['####', '..#.', '.#..', '####']), RAMP.metal, z);
      if (f > 0) part(bits(41, 2, ['######', '....#.', '...#..', '..#...', '.#....', '######']), RAMP.metal, z);
    }
    if (e === 'stars')
      for (const [sx, sy] of f ? [[3, 31], [41, 35]] : [[4, 5], [40, 10]]) {
        part(bits(sx, sy, ['..#..', '..#..', '#####', '..#..', '..#..']), RAMP.gold, { line: false, flat: 'mid' });
        put(sx + 2, sy + 2, RAMP.gold.hi);
      }
    if (e === 'sweat') part(M(bits(39, 7, ['.#.', '###', '###', '.#.'])), RAMP.blue, { flat: 'mid', hi: M([[39, 8]]) });
    if (e === 'sparks') for (const [x, y] of G([[40, 44], [46, 45], [43, 46], [47, 42]])) put(x, y, RAMP.gold.hi);
  }

  ctx.clearRect(0, 0, N, N);
  for (let k = 0; k < N * N; k++) {
    if (!px[k]) continue;
    ctx.fillStyle = px[k];
    ctx.fillRect(k % N, Math.floor(k / N), 1, 1);
  }
}

// Each mood: its look, its frames (changes to the look) and how long a frame lasts.
const MOODS = {
  idle: { look: {}, ms: 320, blink: true, frames: [{}, {}, { dy: 1 }, { dy: 1 }] },
  listen: { look: { eyes: 'down' }, ms: 420, blink: true, frames: [{}, { dy: 1 }] },
  wave: { look: { eyes: 'happy', mouth: 'open' }, ms: 200, frames: [{ r: 'up' }, { r: 'wave' }] },
  think: { look: { l: 'chin', eyes: 'up', mouth: 'o', extra: 'ask' }, ms: 450, frames: [{}, { f: -1, tip: 'shell', led: 'gold' }] },
  build: { look: { eyes: 'focus', mouth: 'flat' }, ms: 240, frames: [{ r: 'hammerUp' }, { r: 'hammerDown', dy: 1, extra: 'sparks', led: 'gold' }] },
  talk: { look: { r: 'out' }, ms: 170, blink: true, frames: [{ mouth: 'open' }, {}, { mouth: 'open', r: 'down' }, { r: 'down' }] },
  happy: { look: { l: 'up', r: 'up', eyes: 'happy', mouth: 'grin', extra: 'stars', led: 'gold' }, ms: 260, frames: [{ dy: -2 }, { f: 1 }] },
  oops: { look: { eyes: 'oops', mouth: 'wavy', extra: 'sweat', tip: 'pink', led: 'pink' }, ms: 90, hold: true, frames: [{ dx: -1 }, { dx: 1 }, { dx: -1 }, { dx: 1 }, {}] },
  sleep: { look: { eyes: 'shut', mouth: 'flat', tip: 'metal', led: 'off', extra: 'zzz' }, ms: 650, frames: [{}, { dy: 1, f: 1 }, { dy: 1, f: 2 }, { f: 2 }] },
};

// G-Bot's small head (D-049): the same robot as a 16 × 16 icon for the top bar, tabs and panel header, hand-placed
// pixels in the same colours (light from the top left, shine on the head, dark eyes with blue at the bottom, gold antenna).
const ICON = [
  '.......oo.......',
  '......oYGo......',
  '......oGgo......',
  '.......oo.......',
  '.......Mn.......',
  '...kkkkkkkkkk...',
  '..kWWWlllllmmk..',
  '.klWlllllmmmmsk.',
  'xklleemmmmeemskx',
  'GklleemmmmeemskG',
  'gklmiimmmmiimskg',
  'xkmbbmemmembbskx',
  '.kmmmmmeemmmsdk.',
  '.ksmmmmmmmmssdk.',
  '..kssssssssddk..',
  '...kkkkkkkkkk...',
];
const ICON_COLOR = {
  o: RAMP.gold.line, Y: RAMP.gold.hi, G: RAMP.gold.mid, g: RAMP.gold.shadow, x: RAMP.metal.line,
  k: RAMP.shell.line, W: RAMP.shell.hi, l: RAMP.shell.light, m: RAMP.shell.mid, s: RAMP.shell.shadow, d: RAMP.shell.deep,
  M: RAMP.metal.mid, n: RAMP.metal.shadow, e: FACE['#'], i: FACE.i, b: FACE.b,
};
let iconRects = '';
/** G-Bot's head as an SVG string (size in px; 32 = 2 × each pixel). */
export function botFace(size) {
  if (!iconRects)
    ICON.forEach((row, y) => {
      for (let x = 0; x < row.length; ) {
        let w = 1;
        while (row[x + w] === row[x]) w++;
        if (ICON_COLOR[row[x]]) iconRects += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${ICON_COLOR[row[x]]}"/>`;
        x += w;
      }
    });
  return `<svg class="gg-face" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${iconRects}</svg>`;
}

export function createBot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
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
