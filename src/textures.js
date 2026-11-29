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
};

function pixel(scene, key, rows, scale = SCALE) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  const w = rows[0].length;
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`sprite ${key}: row ${y} has ${row.length} px, expected ${w}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      g.fillStyle(PAL[ch], 1).fillRect(x * scale, y * scale, scale, scale);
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
const ENEMY_BULLET = ['.rrr.', 'rwwor', 'rwoor', 'roorr', '.rrr.'];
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

  g.destroy();
}

// ---------- animation frames (derived from the base maps) ----------

/** Replace whole rows: { rowIndex: 'new row' }. */
const withRows = (base, rep) => base.map((r, i) => (rep[i] !== undefined ? rep[i] : r));
/** Recolour palette letters: from 'ab' to 'cd' maps a→c, b→d. */
const recolor = (base, from, to) => base.map((r) => [...r].map((c) => (from.includes(c) ? to[from.indexOf(c)] : c)).join(''));
/** Set single pixels [[row, col], ...] to a palette letter (only where the sprite is not transparent). */
const setPx = (base, pts, ch) => base.map((r, y) => [...r].map((c, x) => (c !== '.' && pts.some(([py, px]) => py === y && px === x) ? ch : c)).join(''));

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
  pixel(scene, 'playerBullet', PLAYER_BULLET);
  pixel(scene, 'enemyBullet', ENEMY_BULLET);
  pixel(scene, 'slash', SLASH);
  for (const [name, list] of Object.entries(FRAMES)) list.forEach((rows, i) => pixel(scene, `${name}_${i}`, rows));
  tiles(scene);
  makeAnimations(scene);
}

/** Every character and item loops a small animation (owner's requirement: everything has motion). */
function makeAnimations(scene) {
  for (const [key, base, fps] of ANIMS) {
    if (scene.anims.exists(key)) continue;
    const frames = [];
    for (let i = 0; scene.textures.exists(`${base}_${i}`); i++) frames.push({ key: `${base}_${i}` });
    scene.anims.create({ key, frames, frameRate: fps, repeat: -1 });
  }
}
