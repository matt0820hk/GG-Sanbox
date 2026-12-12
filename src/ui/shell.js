// The page around the game (UI v2, D-042): real CSS-pixel HTML, not scaled with the game.
//
//   ┌ rail ─────────────────────────────────────────────────────────┐  logo, tabs, mode switch, language
//   │ panel │ spine │ stage                                 │ G-Bot  │  panel = teacher (hidden from students)
//   │       │       │  mode row / hud                       │        │  spine = the screen's mode word (desktop)
//   │       │       │  tools │ game (canvas) │ side         │        │
//   │       │       │  controls (touch) / dock              │        │
//   └ strip ────────────────────────────────────────────────────────┘  status and controls (desktop)
//     tab bar (phone) · scrim + G-Bot drawer (tablet) · bottom sheets (phone) · dialogs
//
// Three layouts (UI_SPEC §5): body[data-layout] = 'desktop' (≥ 1200 px wide), 'tablet' (760–1199) or 'phone' (< 760, or
// a phone turned sideways: less than 520 px high). body[data-orient] = 'landscape' | 'portrait'. body.touch = the
// on-screen controls are shown (a coarse pointer, or the screen was touched). CSS places the slots for each layout;
// scenes rebuild their HTML when the layout changes (onLayout).
//
// Scenes put their HTML into named slots with mount(slot, el, owner) and the overlay's clearOverlay(owner) takes it
// away again (same owner tagging as addToOverlay). setScreen() sets the mode word and whether the game is shown.
// layoutGame() sizes #game to the largest gameW:gameH box that fits its grid cell (#game-cell).

const SLOTS = {
  rail: 'rail-slot', // left part of the top rail (tabs, mode switch)
  railEnd: 'rail-end', // right part of the top rail (badges, buttons), before the language switch
  mode: 'mode-slot', // the mode row (tablet and phone): version, saved state, the phone's game switch
  hud: 'hud', // above the game while playing
  tools: 'tools', // the editor's tools: a row under the game (desktop 2D), a column (tablet, 魔塔) or a scrolling row
  side: 'side', // right of the game (魔塔 floors / hero), or under it (phone: minimap and context card)
  controls: 'controls', // touch controls while playing
  dock: 'dock', // under the game (actions)
  over: 'over', // over the game box, not scaled (rule cards, readouts)
  cover: 'cover', // over the whole stage (version comparison)
  page: 'page', // a screen with no game (result, 作品平台, sign-in)
  strip: 'strip-slot', // bottom status strip, left part (desktop)
  sheet: 'sheet-host', // bottom sheets (phone)
  modal: 'modal-host', // dialogs over the whole page
  toast: 'toast-host', // short messages over the stage
};

let game = null;
let gameW = 960;
let gameH = 544;
let current = { layout: '', orient: '', touch: false };
const layoutListeners = new Set();
let touchSeen = false;
let touchForced = null; // tests: shell.setTouch(true | false | null)

const el = (slot) => document.getElementById(SLOTS[slot]);

// ---------- layouts ----------

function detect() {
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  const layout = w < 760 || (hgt < 520 && w < 1000) ? 'phone' : w < 1200 ? 'tablet' : 'desktop';
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return { layout, orient: hgt > w ? 'portrait' : 'landscape', touch: touchForced ?? (coarse || touchSeen) };
}

function applyLayout() {
  const next = detect();
  if (next.layout === current.layout && next.orient === current.orient && next.touch === current.touch) return false;
  current = next;
  const b = document.body;
  b.dataset.layout = next.layout;
  b.dataset.orient = next.orient;
  b.classList.toggle('touch', next.touch);
  if (next.layout === 'desktop') setAiOpen(false);
  for (const fn of [...layoutListeners]) fn(current);
  return true;
}

/** 'desktop' | 'tablet' | 'phone' */
export const layout = () => current.layout || detect().layout;
/** 'landscape' | 'portrait' */
export const orient = () => current.orient || detect().orient;
/** Are the touch controls shown? */
export const isTouch = () => current.touch;

/** Call fn({ layout, orient, touch }) whenever one of them changes. Returns a function that stops it. */
export function onLayout(fn) {
  layoutListeners.add(fn);
  return () => layoutListeners.delete(fn);
}

/** For tests in a desktop browser: force the touch controls on (true), off (false) or back to automatic (null). */
export function setTouch(v) {
  touchForced = v;
  applyLayout();
  layoutGame();
}

export function initShell(g) {
  game = g;
  applyLayout();
  // #over: panels over the game box that keep their CSS-pixel size (not scaled with the game)
  const over = document.createElement('div');
  over.id = 'over';
  document.getElementById('game').appendChild(over);

  const cell = document.getElementById('game-cell');
  new ResizeObserver(() => layoutGame()).observe(cell);
  const onResize = () => {
    applyLayout();
    layoutGame();
  };
  window.addEventListener('resize', onResize);
  // the page's own size too: some mobile browsers change the layout viewport without a resize event
  new ResizeObserver(onResize).observe(document.documentElement);
  // a real touch turns the touch controls on (some tablets report a fine pointer)
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && !touchSeen) {
        touchSeen = true;
        applyLayout();
      }
    },
    true,
  );
  // G-Bot drawer (tablet) / page (phone): the scrim and Esc close it
  document.getElementById('scrim').addEventListener('click', () => setAiOpen(false));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && document.body.classList.contains('ai-open') && setAiOpen(false));
  // bottom sheets: a tap on the dark part closes the top sheet
  const sheets = el('sheet');
  sheets.addEventListener('click', (e) => {
    if (e.target !== sheets) return;
    const top = sheets.lastElementChild;
    if (top && top.onSheetClose) top.onSheetClose();
    else if (top) top.remove();
  });
  layoutGame();
}

/** Put an element into a slot of the page, owned by a scene key. */
export function mount(slot, node, owner) {
  const host = el(slot);
  if (!host) throw new Error(`no shell slot ${slot}`);
  node.dataset.owner = owner;
  host.appendChild(node);
  queueFit();
  return node;
}

// Bars around the game change its cell. The ResizeObserver can miss a change made in the same frame as the game's own
// resize (a new scene mounts its bars right after setGameSize), so fit again once the current task is done.
let fitQueued = false;
function queueFit() {
  if (fitQueued) return;
  fitQueued = true;
  queueMicrotask(() => {
    fitQueued = false;
    layoutGame();
  });
}

/** Remove a scene's elements from every slot, or only from the named slots (all elements when owner is empty). */
export function clearShell(owner, slots = null) {
  for (const id of (slots || Object.keys(SLOTS)).map((k) => SLOTS[k])) {
    const host = document.getElementById(id);
    if (!host) continue;
    for (const c of [...host.children]) if (!owner || c.dataset.owner === owner) c.remove();
  }
  queueFit();
}

/**
 * A bottom sheet (phone): the node slides up from the bottom (at most 85% of the screen); the rest of the screen is
 * dimmed and a tap there calls onClose. The caller removes the node (onClose usually does).
 */
export function openSheet(node, owner, onClose) {
  node.classList.add('sheet');
  node.onSheetClose = onClose;
  return mount('sheet', node, owner);
}

/**
 * A panel over the game box ('over': rule cards) or over the whole stage ('cover': version comparison) on the desktop
 * and tablet; a bottom sheet on the phone.
 */
export function mountPanel(node, owner, onClose, slot = 'over') {
  if (layout() === 'phone') return openSheet(node, owner, onClose);
  return mount(slot, node, owner);
}

/** G-Bot on the tablet (drawer from the right) and the phone (a page of its own). Not used on the desktop. */
export function setAiOpen(open) {
  document.body.classList.toggle('ai-open', !!open);
  for (const fn of [...aiListeners]) fn(!!open);
}
const aiListeners = new Set();
export function onAiOpen(fn) {
  aiListeners.add(fn);
  return () => aiListeners.delete(fn);
}

/**
 * The screen being shown: its mode word (English in both languages, decoration only), the name for screen readers,
 * and whether the game canvas is part of it (false = the page slot fills the stage).
 */
export function setScreen({ word, name, game: withGame = true }) {
  const spine = document.getElementById('spine');
  if (spine) {
    spine.querySelector('.spine-en').textContent = word;
    spine.querySelector('.spine-zh').textContent = name;
    // replay the one-off glitch of the mode word
    const t = spine.querySelector('.spine-t');
    t.classList.remove('glitch');
    void t.offsetWidth;
    t.classList.add('glitch');
  }
  const row = document.querySelector('#mode-row .mode-word');
  if (row) {
    row.querySelector('.mode-en').textContent = word;
    row.querySelector('.mode-zh').textContent = name;
  }
  const title = document.getElementById('screen-name');
  if (title) title.textContent = name;
  document.body.classList.toggle('no-game', !withGame);
  layoutGame();
  if (withGame && game) requestAnimationFrame(() => game.scale.refresh());
}

/** The game's own size in game pixels: 960 × 544 (2D 平台), 352 × 352 (魔塔: one 11 × 11 floor). */
export function setGameSize(w, h) {
  gameW = w;
  gameH = h;
  if (game && (game.scale.width !== w || game.scale.height !== h)) game.scale.setGameSize(w, h);
  layoutGame();
}

/**
 * Size #game to the largest gameW:gameH box that fits #game-cell. The cell's CSS says how: --fit: both (fit the
 * cell) or width (full width; the page scrolls). --fit-pad: room kept for the hard shadow.
 */
export function layoutGame() {
  const stage = document.getElementById('stage');
  const cell = document.getElementById('game-cell');
  const box = document.getElementById('game');
  if (!stage || !cell || !box || document.body.classList.contains('no-game')) return;
  const cs = getComputedStyle(cell);
  const fit = cs.getPropertyValue('--fit').trim() || 'both';
  const pad = parseFloat(cs.getPropertyValue('--fit-pad')) || 0;
  const availW = Math.max(120, cell.clientWidth - pad);
  const availH = fit === 'width' ? Infinity : Math.max(90, cell.clientHeight - pad);
  const w = Math.floor(Math.min(availW, (availH * gameW) / gameH));
  const h = Math.floor((w * gameH) / gameW);
  if (box.style.width !== `${w}px` || box.style.height !== `${h}px`) {
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    stage.style.setProperty('--game-w', `${w}px`);
    stage.style.setProperty('--game-h', `${h}px`);
    if (game) requestAnimationFrame(() => game.scale.refresh());
  }
}

/** Is a browser point inside an element (e.g. the tool row as a drop-to-delete zone)? */
export function pointIn(node, clientX, clientY) {
  if (!node || !node.isConnected) return false;
  const r = node.getBoundingClientRect();
  return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
}
