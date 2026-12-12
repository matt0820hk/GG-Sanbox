// The page around the game (UI v2, D-042): real CSS-pixel HTML, not scaled with the game.
//
//   ┌ rail ─────────────────────────────────────────────────────────┐  logo, tabs, mode switch, language
//   │ panel │ spine │ stage: hud / game (canvas) / dock    │ GG 仔  │  panel = teacher (hidden from students)
//   │       │       │        or page (screens with no game) │        │  spine = the screen's mode word
//   └ strip ────────────────────────────────────────────────────────┘  status and controls
//
// Scenes put their HTML into named slots with mount(slot, el, owner) and the overlay's clearOverlay(owner) takes it
// away again (same owner tagging as addToOverlay). setScreen() sets the mode word and whether the game is shown.
// layoutGame() sizes #game to the largest 960:544 box that fits between the HUD and the dock.

const SLOTS = {
  rail: 'rail-slot', // left part of the top rail (tabs, mode switch)
  railEnd: 'rail-end', // right part of the top rail (badges, buttons), before the language switch
  hud: 'hud', // above the game while playing
  dock: 'dock', // under the game (tools, actions)
  page: 'page', // a screen with no game (result, 作品平台, sign-in)
  strip: 'strip-slot', // bottom status strip, left part
  modal: 'modal-host', // dialogs over the whole page
  toast: 'toast-host', // short messages over the stage
};

let game = null;
let gameW = 960;
let gameH = 544;

const el = (slot) => document.getElementById(SLOTS[slot]);

export function initShell(g) {
  game = g;
  const stage = document.getElementById('stage');
  new ResizeObserver(() => layoutGame()).observe(stage);
  for (const s of ['hud', 'dock']) new ResizeObserver(() => layoutGame()).observe(el(s));
  window.addEventListener('resize', layoutGame);
  layoutGame();
}

/** Put an element into a slot of the page, owned by a scene key. */
export function mount(slot, node, owner) {
  const host = el(slot);
  if (!host) throw new Error(`no shell slot ${slot}`);
  node.dataset.owner = owner;
  host.appendChild(node);
  if (slot === 'hud' || slot === 'dock') layoutGame();
  return node;
}

/** Remove a scene's elements from every slot (all elements when owner is empty). */
export function clearShell(owner) {
  for (const id of Object.values(SLOTS)) {
    const host = document.getElementById(id);
    if (!host) continue;
    for (const c of [...host.children]) if (!owner || c.dataset.owner === owner) c.remove();
  }
  layoutGame();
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
  const title = document.getElementById('screen-name');
  if (title) title.textContent = name;
  document.body.classList.toggle('no-game', !withGame);
  layoutGame();
  if (withGame && game) requestAnimationFrame(() => game.scale.refresh());
}

/** The game's own size in game pixels (960 × 544 for every scene for now). */
export function setGameSize(w, h) {
  gameW = w;
  gameH = h;
  layoutGame();
}

/** Size #game to the largest gameW:gameH box that fits the stage between the HUD and the dock. */
export function layoutGame() {
  const stage = document.getElementById('stage');
  const box = document.getElementById('game');
  if (!stage || !box || document.body.classList.contains('no-game')) return;
  const cs = getComputedStyle(stage);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const gap = parseFloat(cs.rowGap) || 0;
  const hud = el('hud');
  const dock = el('dock');
  const used = [hud, dock].filter((n) => n && n.children.length);
  const fixed = used.reduce((s, n) => s + n.offsetHeight, 0) + used.length * gap;
  const availW = Math.max(160, stage.clientWidth - padX - 12); // 12: room for the hard shadow
  const availH = Math.max(90, stage.clientHeight - padY - fixed - 12);
  const w = Math.floor(Math.min(availW, (availH * gameW) / gameH));
  const h = Math.floor((w * gameH) / gameW);
  if (box.style.width !== `${w}px` || box.style.height !== `${h}px`) {
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    stage.style.setProperty('--game-w', `${w}px`);
    if (game) requestAnimationFrame(() => game.scale.refresh());
  }
}

/** Is a browser point inside an element (e.g. the tool row as a drop-to-delete zone)? */
export function pointIn(node, clientX, clientY) {
  if (!node) return false;
  const r = node.getBoundingClientRect();
  return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
}
