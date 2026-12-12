// Pixel-art sprites for the "test chamber" look (v0.4). Original art — do not imitate any commercial game.
// Every sprite is a text pixel map: one character = one logical pixel, drawn at SCALE (2x) so that
// Phaser's pixelArt mode keeps hard edges. Palette letters are defined in PAL.
// To change a sprite, edit its rows (all rows of one sprite must have the same length).

const SCALE = 2;

export const PAL = {
  k: 0x0b0e15, // outline / near black
  d: 0x232a3a, // dark metal
  m: 0x3b4560, // metal
  l: 0x6b7894, // light metal
  w: 0xe8edf5, // white highlight
  c: 0x4fd1c5, // cyan (player visor, UI accent)
  C: 0x1f8f8a, // dark cyan
  o: 0xf28c28, // orange
  O: 0xa85a12, // dark orange
  r: 0xe5484d, // red
  R: 0x8c1d24, // dark red
  y: 0xf2c14e, // yellow
  Y: 0x9a7420, // dark yellow
  g: 0x3ccf91, // green
  G: 0x1f7a52, // dark green
  p: 0x9d7cf6, // violet
  P: 0x5a3fb0, // dark violet
  b: 0x4c8dff, // blue (魔塔 blue doors / keys / gems)
  B: 0x1f4fa8, // dark blue
};

function pixel(scene, key, rows, scale = SCALE, pal = PAL) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  const w = rows[0].length;
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`sprite ${key}: row ${y} has ${row.length} px, expected ${w}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      g.fillStyle(pal[ch], 1).fillRect(x * scale, y * scale, scale, scale);
    }
  });
  g.generateTexture(key, w * scale, rows.length * scale);
  g.destroy();
}

// ---------- characters ----------

const PLAYER = [
  '...kkkkkk...',
  '..kllllllk..',
  '..klccccck..',
  '..klcwccck..',
  '..kllllllk..',
  '...kmmmmk...',
  '..kommmmok..',
  '.kdmmmmmmdk.',
  '.kdmmccmmdk.',
  '.kdmmmmmmdk.',
  '..kmmmmmmk..',
  '..kmmkkmmk..',
  '..kmk..kmk..',
  '..kmk..kmk..',
  '.kook..kook.',
];

const FLYER = [
  '..kllllllllk..',
  '......kk......',
  '....kkkkkk....',
  '...kppppppk...',
  '..kpPrrPPppk..',
  '..kpPrwPPppk..',
  '..kppppppppk..',
  '...kPPPPPPk...',
  '....k.kk.k....',
  '....y....y....',
];

const WALKER = [
  '....kkkkkk....',
  '...krrrrrrk...',
  '..krrRRRRrrk..',
  '..kryyrryyrk..',
  '..krrrrrrrrk..',
  '.kmmmmmmmmmmk.',
  '.kmdmdmdmdmdk.',
  '.kmmmmmmmmmmk.',
  '..kd..kd..kd..',
  '..kd..kd..kd..',
  '.kdd.kdd.kdd..',
  '.kkk.kkk.kkk..',
];

// ---------- items ----------

const TREASURE = [
  '....kk....',
  '...kyyk...',
  '..kywyyk..',
  '.kywyyyyk.',
  'kyyyyyyYYk',
  'kyyyyyYYYk',
  '.kyyYYYYk.',
  '..kYYYYk..',
  '...kYYk...',
  '....kk....',
];

const KEY = [
  'kkkkkkkkkkkk',
  'kyyyyyyyyyyk',
  'kykkkyyyyyyk',
  'kykwkyyykkyk',
  'kykkkyyyyyyk',
  'kyyyyyyyyyyk',
  'kkkkkkkkkkkk',
];

const MEDKIT = [
  '...kkkk...',
  '..kddddk..',
  'kkkkkkkkkk',
  'kwwwrrwwwk',
  'kwwwrrwwwk',
  'kwrrrrrrwk',
  'kwwwrrwwwk',
  'kwwwrrwwwk',
  'kkkkkkkkkk',
];

const MEDKIT_EMPTY = MEDKIT.map((r) => r.replace(/[wr]/g, (c) => (c === 'w' ? 'm' : 'd')));

const CHECKPOINT_OFF = [
  '..kkkkkk..',
  '.kmmmmmmk.',
  '.kmddddmk.',
  '.kmddddmk.',
  '.kmmmmmmk.',
  '..kkkkkk..',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '....km....',
  '...kmmk...',
  '..kmmmmk..',
  '.kmmmmmmk.',
  'kkkkkkkkkk',
];
const CHECKPOINT_ON = CHECKPOINT_OFF.map((r, i) => (i >= 2 && i <= 3 ? r.replace(/d/g, 'g') : r));

// 反應物 (D-046): a round button on a plate, in the bottom half of its cell. x = colour, X = dark colour.
// Pressed (something is touching it): the dome sinks and lights up.
const SWITCH = [
  '.....kkkkkk.....',
  '...kkxxxxxxkk...',
  '..kxwwxxxxxxXk..',
  '..kxxxxxxxxxXk..',
  '.kkkkkkkkkkkkkk.',
  'kllllllllllllllk',
  'kmmmmmmmmmmmmmmk',
  'kkkkkkkkkkkkkkkk',
];
const SWITCH_ON = [
  '................',
  '................',
  '...kkkkkkkkkk...',
  '..kwwwwwwwwwwk..',
  '.kkkkkkkkkkkkkk.',
  'kllllllllllllllk',
  'kxxxxxxxxxxxxxxk',
  'kkkkkkkkkkkkkkkk',
];
/** Map character → the two palette letters of its colour (R red, B blue, Y yellow). */
export const SWITCH_COLORS = { R: 'rR', B: 'bB', Y: 'yY' };

const SPIKES = [
  '...w.......w....',
  '..klk.....klk...',
  '..klk.....klk...',
  '.klllk...klllk..',
  '.klllk...klllk..',
  'klllllk.klllllk.',
  'kykkykkykkykkykk',
  'kkykkykkykkykkyk',
];

const PLAYER_BULLET = ['.cccc.', 'cwwwwc', '.cccc.'];
// Mouse aim in 2D play (owner 2026-12-08): the protagonist attacks towards it.
const CROSSHAIR = [
  '.....c.....',
  '.....c.....',
  '.....c.....',
  '...........',
  '...........',
  'ccc..w..ccc',
  '...........',
  '...........',
  '.....c.....',
  '.....c.....',
  '.....c.....',
];
const ENEMY_BULLET = ['.rrr.', 'rwwor', 'rwoor', 'roorr', '.rrr.'];
// Hit burst (owner 2026-12-08): every attack that touches something plays this once, then disappears.
// 'x' is the attacker's colour: cyan for the protagonist, orange for enemies.
const HIT = [
  ['.........', '.........', '...www...', '..wwwww..', '..wwwww..', '..wwwww..', '...www...', '.........', '.........'],
  ['....x....', '.x..x..x.', '..x.w.x..', '...www...', 'xxwwwwwxx', '...www...', '..x.w.x..', '.x..x..x.', '....x....'],
  ['x...x...x', '.........', '..x...x..', '.........', 'x...w...x', '.........', '..x...x..', '.........', 'x...x...x'],
  ['x.......x', '.........', '.........', '.........', '.........', '.........', '.........', '.........', 'x.......x'],
];
const SLASH = [
  '......wwww.....',
  '........wcc....',
  '..........cc...',
  '...........cc..',
  '............c..',
  '............cc.',
  '.............c.',
  '.............c.',
  '.............c.',
  '............cc.',
  '............c..',
  '...........cc..',
  '..........cc...',
  '........wcc....',
  '......wwww.....',
];

// ---------- tiles (drawn with rects on a 2 px grid) ----------

function tiles(scene) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  const S = SCALE;
  const px = (x, y, w, h, c) => g.fillStyle(PAL[c], 1).fillRect(x * S, y * S, w * S, h * S);
  const done = (key, w, h) => {
    g.generateTexture(key, w, h);
    g.clear();
  };

  // floor block (top surface): metal plate with a cyan safety edge
  px(0, 0, 16, 16, 'm');
  px(0, 0, 16, 1, 'c');
  px(0, 1, 16, 1, 'l');
  px(0, 15, 16, 1, 'd');
  px(15, 1, 1, 15, 'd');
  px(2, 4, 1, 1, 'd');
  px(13, 4, 1, 1, 'd');
  px(2, 12, 1, 1, 'd');
  px(13, 12, 1, 1, 'd');
  px(5, 7, 6, 1, 'd');
  done('groundTop', 32, 32);

  // floor block (inside)
  px(0, 0, 16, 16, 'd');
  px(0, 0, 16, 1, 'm');
  px(0, 0, 1, 16, 'm');
  px(3, 3, 1, 1, 'k');
  px(12, 3, 1, 1, 'k');
  px(3, 12, 1, 1, 'k');
  px(12, 12, 1, 1, 'k');
  done('ground', 32, 32);

  // one-way platform (grate), 16 x 6 logical
  px(0, 0, 16, 1, 'l');
  px(0, 1, 16, 4, 'k');
  for (let x = 0; x < 16; x += 2) px(x, 1, 1, 4, 'm');
  px(0, 5, 16, 1, 'd');
  done('platform', 32, 12);

  // exit door, locked: blast door with red indicator and hazard stripes
  const door = (light, open) => {
    px(0, 0, 16, 32, 'k');
    px(1, 1, 14, 31, 'd');
    if (open) {
      px(2, 4, 12, 28, 'k');
      px(2, 4, 2, 28, 'm');
      px(12, 4, 2, 28, 'm');
      px(5, 10, 6, 1, 'G');
      px(5, 16, 6, 1, 'G');
      px(5, 22, 6, 1, 'G');
    } else {
      px(2, 4, 12, 28, 'm');
      px(7, 4, 2, 28, 'k');
      px(3, 8, 3, 1, 'l');
      px(10, 8, 3, 1, 'l');
      for (let x = 2; x < 14; x += 4) {
        px(x, 28, 2, 3, 'y');
        px(x + 2, 28, 2, 3, 'k');
      }
    }
    px(6, 1, 4, 2, light);
  };
  door('r', false);
  done('doorLocked', 32, 64);
  door('r', false);
  done('doorLocked_0', 32, 64);
  door('R', false);
  done('doorLocked_1', 32, 64);
  door('g', true);
  done('doorOpen', 32, 64);
  door('g', true);
  done('doorOpen_0', 32, 64);
  door('G', true);
  done('doorOpen_1', 32, 64);

  // background cell of the test chamber (grid line on top / left)
  px(0, 0, 16, 16, 'k');
  g.fillStyle(0x121826, 1).fillRect(0, 0, 32, 32);
  g.fillStyle(0x1b2335, 1).fillRect(0, 0, 32, 2).fillRect(0, 0, 2, 32);
  done('bgCell', 32, 32);

  // 魔塔 floor: light stone slab with a bevel and two specks (lighter than the walls, so corridors read clearly)
  g.fillStyle(0x2b3549, 1).fillRect(0, 0, 32, 32);
  g.fillStyle(0x36425a, 1).fillRect(0, 0, 32, 2).fillRect(0, 0, 2, 32);
  g.fillStyle(0x222a3b, 1).fillRect(30, 0, 2, 32).fillRect(0, 30, 32, 2);
  g.fillStyle(0x3a4762, 1).fillRect(8, 10, 2, 2).fillRect(22, 20, 2, 2);
  done('tFloor', 32, 32);

  // 魔塔 wall: dark bricks with a lit top edge
  px(0, 0, 16, 16, 'k');
  for (const [y, off] of [[0, 0], [4, 4], [8, 0], [12, 4]]) {
    for (let x = -off; x < 16; x += 8) {
      const x0 = Math.max(0, x);
      const w = Math.min(x + 7, 16) - x0;
      if (w <= 0) continue;
      px(x0, y, w, 3, 'd');
      px(x0, y, w, 1, 'm');
    }
  }
  done('tWall', 32, 32);

  g.destroy();
}

// ---------- animation frames (derived from the base maps) ----------

/** Replace whole rows: { rowIndex: 'new row' }. */
const withRows = (base, rep) => base.map((r, i) => (rep[i] !== undefined ? rep[i] : r));
/** Recolour palette letters: from 'ab' to 'cd' maps a→c, b→d. */
const recolor = (base, from, to) => base.map((r) => [...r].map((c) => (from.includes(c) ? to[from.indexOf(c)] : c)).join(''));
/** Set single pixels [[row, col], ...] to a palette letter (only where the sprite is not transparent). */
const setPx = (base, pts, ch) => base.map((r, y) => [...r].map((c, x) => (c !== '.' && pts.some(([py, px]) => py === y && px === x) ? ch : c)).join(''));


// ---------- 魔塔 (D-035): top-view sprites, 16 × 16 logical px. Original art. ----------

const T_HERO = [
  '......kkkk......',
  '.....kllllk.....',
  '....kllllllk....',
  '....klcwcclk....',
  '....klcccclk....',
  '.....kllllk.....',
  '...kkommmmokk...',
  '..kdkmmccmmkdk..',
  '..kdkmmmmmmkdk..',
  '..kkkmmmmmmkkk..',
  '....kmmmmmmk....',
  '....kmmkkmmk....',
  '....kmk..kmk....',
  '....kok..kok....',
  '....kkk..kkk....',
  '................',
];

const T_JELLY = [
  '................',
  '................',
  '................',
  '......kkkk......',
  '....kkggggkk....',
  '...kggggggggk...',
  '..kggwwggggggk..',
  '..kgwwggggggGk..',
  '.kggggkggkggggk.',
  '.kggggkggkgggGk.',
  '.kgggggggggggGk.',
  '.kGggggggggggGk.',
  '..kGGGGGGGGGGk..',
  '...kkkkkkkkkk...',
  '................',
  '................',
];

const T_BAT = [
  '................',
  '................',
  'k..............k',
  'kk............kk',
  'kpk...k..k...kpk',
  'kppk..kkkk..kppk',
  'kpppkkppppkkpppk',
  '.kpppprwwrppppk.',
  '.kPppppppppppPk.',
  '..kPPppppppPPk..',
  '...kkPPPPPPkk...',
  '.....kk..kk.....',
  '................',
  '................',
  '................',
  '................',
];

const T_GOLEM = [
  '................',
  '....kkkkkkkk....',
  '...kllllllllk...',
  '...klmmmmmmlk...',
  '...kmoommoomk...',
  '...kmmmmmmmmk...',
  '..kkkmmddmmkkk..',
  '.kllkmmmmmmkllk.',
  '.klmkmmddmmkmlk.',
  '.kmmkmmmmmmkmmk.',
  '.kkkkmmddmmkkkk.',
  '....kmmmmmmk....',
  '....kmmkkmmk....',
  '...kddk..kddk...',
  '...kkkk..kkkk...',
  '................',
];

const T_BOSS = [
  '.kk..........kk.',
  '.kwk........kwk.',
  '..kwk.kkkk.kwk..',
  '...kkkRRRRkkk...',
  '....kRRRRRRk....',
  '....kRyRRyRk....',
  '....kRRRRRRk....',
  '..kkkkRwwRkkkk..',
  '.krrrkkkkkkrrrk.',
  'krrrrrRRRRrrrrrk',
  'krRrrrRyyRrrrRrk',
  'krRkrrRRRRrrkRrk',
  '.kk.krrrrrrk.kk.',
  '....krrkkrrk....',
  '....kkk..kkk....',
  '................',
];

const T_KEY = [
  '................',
  '................',
  '................',
  '................',
  '.kkkk...........',
  'kywyyk..........',
  'kykkykkkkkkkkk..',
  'kykkyyyyyyyyyyk.',
  'kyyyykkkkkkyyyk.',
  '.kkkk......kyk..',
  '...........kkk..',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const T_DOOR = [
  'kkkkkkkkkkkkkkkk',
  'kYyyyyyyyyyyyyYk',
  'kyYYYYYYYYYYYYyk',
  'kyYyyyyyyyyyyYyk',
  'kyYyyyyyyyyyyYyk',
  'kyYyyyykkyyyyYyk',
  'kyYyyykkkkyyyYyk',
  'kyYyyyykkyyyyYyk',
  'kyYyyyykkyyyyYyk',
  'kyYyyyyyyyyyyYyk',
  'kyYyyyyyyyyyyYyk',
  'kyYYYYYYYYYYYYyk',
  'kyyyyyyyyyyyyyyk',
  'kYYYYYYYYYYYYYYk',
  'kmmmmmmmmmmmmmmk',
  'kkkkkkkkkkkkkkkk',
];

const T_GEM = [
  '................',
  '................',
  '................',
  '......kkkk......',
  '.....krrrrk.....',
  '....krwrrrRk....',
  '...krwrrrrrRk...',
  '..krrrrrrrrrRk..',
  '..kRrrrrrrrRRk..',
  '...kRrrrrrRRk...',
  '....kRrrrRRk....',
  '.....kRRRRk.....',
  '......kRRk......',
  '.......kk.......',
  '................',
  '................',
];

const T_POTION = [
  '................',
  '......kkkk......',
  '......kOOk......',
  '......kkkk......',
  '......kwlk......',
  '......kwlk......',
  '.....kwlllk.....',
  '....kwrrrrrk....',
  '...kwrrrrrrrk...',
  '...krwrrrrrrk...',
  '...krrrrrrRRk...',
  '...krrrrrRRRk...',
  '....kRRRRRRk....',
  '.....kkkkkk.....',
  '................',
  '................',
];

const T_STAIRS = [
  '................',
  '...........kkkkk',
  '...........kwwlk',
  '........kkkkllmk',
  '........kwwlmmmk',
  '.....kkkkllmmmmk',
  '.....kwwlmmmmmmk',
  '..kkkkllmmmmmmmk',
  '..kwwlmmmmmmmmmk',
  'kkkllmmmmmmmmmmk',
  'kwlmmmmmmmmmmmmk',
  'kmmmmmmmmmmmmmmk',
  'kddddddddddddddk',
  'kkkkkkkkkkkkkkkk',
  '................',
  '................',
];

const T_EXIT = [
  '....kkkkkkkk....',
  '...kggggggggk...',
  '..kgGGGGGGGGgk..',
  '.kgGkkkkkkkkGgk.',
  '.kgGkcccccckGgk.',
  '.kgGkcwccwckGgk.',
  '.kgGkccwwcckGgk.',
  '.kgGkccwwcckGgk.',
  '.kgGkcwccwckGgk.',
  '.kgGkcccccckGgk.',
  '.kgGkcccccckGgk.',
  '.kgGkcccccckGgk.',
  '.kgGkkkkkkkkGgk.',
  '.kggggggggggggk.',
  '.kkkkkkkkkkkkkk.',
  '................',
];

/** Set pixels [[row, col], ...] to a palette letter, transparent ones too. */
const paintPx = (base, pts, ch) => base.map((r, y) => [...r].map((c, x) => (pts.some(([py, px]) => py === y && px === x) ? ch : c)).join(''));
/** Move the sprite down by 1 px (the last row must be empty): a small bob. */
const bob = (base) => ['.'.repeat(base[0].length), ...base.slice(0, -1)];
const mirror = (base) => base.map((r) => [...r].reverse().join(''));
const ARROW_UP = [[1, 2], [2, 1], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [4, 2], [5, 2]];
const ARROW_DOWN = [[1, 13], [2, 13], [3, 11], [3, 12], [3, 13], [3, 14], [3, 15], [4, 12], [4, 13], [4, 14], [5, 13]];
const T_UP = paintPx(T_STAIRS, ARROW_UP, 'c');
const T_DOWN = paintPx(mirror(T_STAIRS), ARROW_DOWN, 'o');
const KEY_COLORS = { y: 'yY', b: 'bB', r: 'rR' };
const DOOR_COLORS = { Y: 'yY', B: 'bB', R: 'rR' };

/** 魔塔 map character → [texture, animation]. */
export const TOWER_SPRITE = {
  P: ['tHero', 't-hero-idle'],
  X: ['tExit', 't-exit'],
  '>': ['tUp', 't-up'],
  '<': ['tDown', 't-down'],
  y: ['tKey_y', 't-key-y'],
  b: ['tKey_b', 't-key-b'],
  r: ['tKey_r', 't-key-r'],
  Y: ['tDoor_Y', 't-door-Y'],
  B: ['tDoor_B', 't-door-B'],
  R: ['tDoor_R', 't-door-R'],
  A: ['tGem_A', 't-gem-A'],
  D: ['tGem_D', 't-gem-D'],
  H: ['tPotion', 't-potion'],
  J: ['tJelly', 't-jelly'],
  V: ['tBat', 't-bat'],
  G: ['tGolem', 't-golem'],
  M: ['tBoss', 't-boss'],
};


const FRAMES = {
  player_idle: [PLAYER, withRows(PLAYER, { 3: '..klccwcck..', 8: '.kdmmCCmmdk.' })],
  player_walk: [
    PLAYER,
    withRows(PLAYER, { 12: '..kmk..kmk..', 13: '.kmk....kmk.', 14: 'kook....kook' }),
    PLAYER,
    withRows(PLAYER, { 12: '...kmkkmk...', 13: '...kmkkmk...', 14: '..kookkook..' }),
  ],
  player_jump: [withRows(PLAYER, { 11: '..kmmmmmmk..', 12: '.kmk....kmk.', 13: '.kok....kok.', 14: '............' })],
  flyer: [FLYER, withRows(FLYER, { 0: '....kllllk....', 9: '....o....o....' })],
  walker: [WALKER, withRows(WALKER, { 8: '...kd..kd..kd.', 9: '...kd..kd..kd.', 10: '..kdd.kdd.kdd.', 11: '..kkk.kkk.kkk.' })],
  treasure: [TREASURE, setPx(TREASURE, [[4, 5], [5, 6]], 'w'), setPx(TREASURE, [[6, 4], [7, 5]], 'w'), recolor(TREASURE, 'yY', 'Yy')],
  heart: [MEDKIT, recolor(MEDKIT, 'r', 'R')],
  checkpointOn: [CHECKPOINT_ON, CHECKPOINT_OFF.map((r, i) => (i >= 2 && i <= 3 ? r.replace(/d/g, 'G') : r))],
  spikes: [SPIKES, recolor(SPIKES, 'w', 'l')],
};


// 魔塔 frames: monsters bob, items shine, doors glint, stairs blink.
const shine = (base, pts) => setPx(base, pts, 'w');
FRAMES.tHeroIdle = [T_HERO, withRows(T_HERO, { 3: '....klccwclk....' })];
FRAMES.tHeroWalk = [T_HERO, withRows(T_HERO, { 12: '...kmk....kmk...', 13: '...kok....kok...', 14: '...kkk....kkk...' })];
FRAMES.tJelly = [T_JELLY, bob(T_JELLY)];
FRAMES.tBat = [T_BAT, withRows(T_BAT, { 2: '................', 3: '................', 4: '......k..k......', 5: 'kk....kkkk....kk', 6: 'kppkkkppppkkkppk' })];
FRAMES.tGolem = [T_GOLEM, recolor(T_GOLEM, 'o', 'y')];
FRAMES.tBoss = [T_BOSS, recolor(T_BOSS, 'y', 'o'), bob(T_BOSS)];
for (const [k, to] of Object.entries(KEY_COLORS)) {
  const base = recolor(T_KEY, 'yY', to);
  FRAMES[`tKey_${k}`] = [base, shine(base, [[7, 6], [7, 7]]), shine(base, [[7, 10], [7, 11]])];
}
for (const [k, to] of Object.entries(DOOR_COLORS)) {
  const base = recolor(T_DOOR, 'yY', to);
  FRAMES[`tDoor_${k}`] = [base, shine(base, [[3, 3], [4, 3], [3, 4]])];
}
FRAMES.tGem_A = [T_GEM, shine(T_GEM, [[6, 6], [7, 7]]), shine(T_GEM, [[8, 9], [9, 8]])];
FRAMES.tGem_D = FRAMES.tGem_A.map((f) => recolor(f, 'rR', 'bB'));
FRAMES.tPotion = [T_POTION, shine(T_POTION, [[10, 5], [11, 6]]), shine(T_POTION, [[8, 8], [9, 9]])];
FRAMES.tUp = [T_UP, recolor(T_UP, 'c', 'C')];
FRAMES.tDown = [T_DOWN, recolor(T_DOWN, 'o', 'O')];
FRAMES.tExit = [T_EXIT, recolor(T_EXIT, 'cw', 'wc'), recolor(T_EXIT, 'gG', 'Gg')];

// Protagonist looks for the rule-card effect 「主角變身」 (D-031): recolours of every player frame.
// Palette swap helmet (l), suit (m), dark parts (d), visor (c / C). Ids match LOOKS in src/rules/vocab.js.
export const PLAYER_LOOKS = {
  gold: ['lmdcC', 'wyYrR'], // 金色戰甲
  red: ['lmdcC', 'wrRyY'], // 紅色疾風
  shadow: ['lmdcC', 'lpPgG'], // 紫色暗影
};
for (const [look, [from, to]] of Object.entries(PLAYER_LOOKS)) {
  for (const part of ['idle', 'walk', 'jump']) FRAMES[`player_${part}_${look}`] = FRAMES[`player_${part}`].map((f) => recolor(f, from, to));
}

// key, frames, frames per second
const ANIMS = [
  ['player-idle', 'player_idle', 2],
  ['player-walk', 'player_walk', 10],
  ['player-jump', 'player_jump', 1],
  ...Object.keys(PLAYER_LOOKS).flatMap((look) => [
    [`player-idle-${look}`, `player_idle_${look}`, 2],
    [`player-walk-${look}`, `player_walk_${look}`, 10],
    [`player-jump-${look}`, `player_jump_${look}`, 1],
  ]),
  ['flyer-fly', 'flyer', 12],
  ['walker-walk', 'walker', 6],
  ['treasure-shine', 'treasure', 6],
  ['heart-pulse', 'heart', 3],
  ['checkpoint-on', 'checkpointOn', 3],
  ['spikes-glint', 'spikes', 1.5],
  ['door-locked', 'doorLocked', 2],
  ['door-open', 'doorOpen', 2],
  // 魔塔
  ['t-hero-idle', 'tHeroIdle', 2],
  ['t-hero-walk', 'tHeroWalk', 10],
  ['t-jelly', 'tJelly', 3],
  ['t-bat', 'tBat', 6],
  ['t-golem', 'tGolem', 1.5],
  ['t-boss', 'tBoss', 3],
  ['t-key-y', 'tKey_y', 3],
  ['t-key-b', 'tKey_b', 3],
  ['t-key-r', 'tKey_r', 3],
  ['t-door-Y', 'tDoor_Y', 1.5],
  ['t-door-B', 'tDoor_B', 1.5],
  ['t-door-R', 'tDoor_R', 1.5],
  ['t-gem-A', 'tGem_A', 4],
  ['t-gem-D', 'tGem_D', 4],
  ['t-potion', 'tPotion', 3],
  ['t-up', 'tUp', 2],
  ['t-down', 'tDown', 2],
  ['t-exit', 'tExit', 4],
];

export function makeTextures(scene) {
  // Base textures (frame 0) keep their plain keys for static use (toolbar icons, HUD).
  pixel(scene, 'player', PLAYER);
  pixel(scene, 'flyer', FLYER);
  pixel(scene, 'walker', WALKER);
  pixel(scene, 'treasure', TREASURE);
  pixel(scene, 'key', KEY);
  pixel(scene, 'heart', MEDKIT);
  pixel(scene, 'heartEmpty', MEDKIT_EMPTY);
  pixel(scene, 'checkpointOff', CHECKPOINT_OFF);
  pixel(scene, 'checkpointOn', CHECKPOINT_ON);
  pixel(scene, 'spikes', SPIKES);
  for (const [ch, to] of Object.entries(SWITCH_COLORS)) {
    pixel(scene, `switch${ch}`, recolor(SWITCH, 'xX', to));
    pixel(scene, `switch${ch}On`, recolor(SWITCH_ON, 'xX', to));
  }
  pixel(scene, 'playerBullet', PLAYER_BULLET);
  pixel(scene, 'enemyBullet', ENEMY_BULLET);
  pixel(scene, 'slash', SLASH);
  pixel(scene, 'crosshair', CROSSHAIR);
  HIT.forEach((rows, i) => {
    pixel(scene, `hitP_${i}`, recolor(rows, 'x', 'c'));
    pixel(scene, `hitE_${i}`, recolor(rows, 'x', 'o'));
  });
  // 魔塔 base textures (toolbar icons, drag ghosts)
  pixel(scene, 'tHero', T_HERO);
  pixel(scene, 'tJelly', T_JELLY);
  pixel(scene, 'tBat', T_BAT);
  pixel(scene, 'tGolem', T_GOLEM);
  pixel(scene, 'tBoss', T_BOSS);
  pixel(scene, 'tGem_A', T_GEM);
  pixel(scene, 'tGem_D', recolor(T_GEM, 'rR', 'bB'));
  pixel(scene, 'tPotion', T_POTION);
  pixel(scene, 'tUp', T_UP);
  pixel(scene, 'tDown', T_DOWN);
  pixel(scene, 'tExit', T_EXIT);
  for (const [k, to] of Object.entries(KEY_COLORS)) pixel(scene, `tKey_${k}`, recolor(T_KEY, 'yY', to));
  for (const [k, to] of Object.entries(DOOR_COLORS)) pixel(scene, `tDoor_${k}`, recolor(T_DOOR, 'yY', to));
  for (const [name, list] of Object.entries(FRAMES)) list.forEach((rows, i) => pixel(scene, `${name}_${i}`, rows));
  tiles(scene);
  makeAnimations(scene);
}

// ---------- 魔塔 monster kinds (owner, 2026-12-06): one of four looks in any colour ----------
// The body's palette letters become 1 / 2 / 3 (light / main / dark) of the chosen colour; outline, eyes and highlights stay.
const LOOK_FRAMES = { jelly: ['tJelly', 3], bat: ['tBat', 6], golem: ['tGolem', 1.5], boss: ['tBoss', 3] };
const LOOK_BODY = { jelly: ['gG', '23'], bat: ['pP', '23'], golem: ['lmd', '123'], boss: ['rR', '23'] };
// Preset colours that are palette colours keep their exact dark shade (so the example monsters look as before).
const EXACT = { '#3ccf91': PAL.G, '#9d7cf6': PAL.P, '#e5484d': PAL.R, '#f2c14e': PAL.Y, '#4c8dff': PAL.B, '#f28c28': PAL.O, '#4fd1c5': PAL.C };
const mix = (c, to, t) => [16, 8, 0].reduce((out, sh) => out | (Math.round(((c >> sh) & 255) * (1 - t) + ((to >> sh) & 255) * t) << sh), 0);

function shades(hex) {
  const c = parseInt(hex.slice(1), 16);
  if (hex === '#3b4560') return [PAL.l, PAL.m, PAL.d]; // the golem's own grey
  return [mix(c, 0xffffff, 0.35), c, EXACT[hex] ?? mix(c, 0x000000, 0.45)];
}

/** Texture and animation keys of a monster look in a colour (#rrggbb); made the first time they are needed. */
export function monsterSprite(scene, look, hex) {
  const id = `tMon_${look}_${hex.slice(1)}`;
  const anim = `t-mon-${look}-${hex.slice(1)}`;
  if (!scene.textures.exists(id)) {
    const [light, main, dark] = shades(hex);
    const pal = { ...PAL, 1: light, 2: main, 3: dark };
    const [frames, fps] = LOOK_FRAMES[look];
    const [from, to] = LOOK_BODY[look];
    const list = FRAMES[frames].map((f) => recolor(f, from, to));
    pixel(scene, id, list[0], SCALE, pal);
    list.forEach((rows, i) => pixel(scene, `${id}_${i}`, rows, SCALE, pal));
  }
  if (!scene.anims.exists(anim)) {
    const n = FRAMES[LOOK_FRAMES[look][0]].length;
    scene.anims.create({ key: anim, frames: Array.from({ length: n }, (_, i) => ({ key: `${id}_${i}` })), frameRate: LOOK_FRAMES[look][1], repeat: -1 });
  }
  return [id, anim];
}

/** Every character and item loops a small animation (owner's requirement: everything has motion). */
function makeAnimations(scene) {
  for (const [key, base, fps] of ANIMS) {
    if (scene.anims.exists(key)) continue;
    const frames = [];
    for (let i = 0; scene.textures.exists(`${base}_${i}`); i++) frames.push({ key: `${base}_${i}` });
    scene.anims.create({ key, frames, frameRate: fps, repeat: -1 });
  }
  // Hit bursts play once.
  for (const [key, base] of [['hit-player', 'hitP'], ['hit-enemy', 'hitE']]) {
    if (scene.anims.exists(key)) continue;
    scene.anims.create({ key, frames: HIT.map((_, i) => ({ key: `${base}_${i}` })), frameRate: 20, repeat: 0 });
  }
}
