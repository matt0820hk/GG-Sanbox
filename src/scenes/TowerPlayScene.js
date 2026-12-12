// 魔塔 play (D-035): grid movement on 11 × 11 floors, automatic combat, three colours of doors and keys, stairs.
// Combat (owner's rule): the hero hits first, hits alternate quickly; damage per hit = ATK − the other's DEF.
// If the hero cannot win (cannot hurt it, or would lose all HP) the fight does not start: the hero stops and
// "打不過" is shown (owner's decision) — so the hero never dies; a stuck player ends with 回到設計 / 重新開始.
// Everything is read from state.run.design (the student's own tower, or a classmate's from the 作品平台).
// Every meaningful event goes to telemetry (research data): fights with HP before / after, refused fights,
// doors, items, floors, and the route (one segment per floor visit).

import Phaser from 'phaser';
import { state, restartRun, backToEdit } from '../state.js';
import { clone } from '../config.js';
import { SIZE, BOSS, DOORS, KEYS, ITEMS, COLOR_NAME, NAMES, fight, findAll, findInTower, setCell, monsterOf, monsterName } from '../tower/design.js';
import { fightText } from '../tower/ui.js';
import { TOWER_SPRITE, monsterSprite } from '../textures.js';
import { h, addToOverlay, clearOverlay, toast } from '../ui/overlay.js';
import { mount, setGameSize, onLayout, isTouch, clearShell } from '../ui/shell.js';
import { playBar, padButton, guardTouches } from '../ui/play.js';
import { icon } from '../ui/icons.js';
import { BG_COLOR } from './PlayScene.js';
import { t } from '../i18n.js';

const CELL = 32;
const VIEW_CELL = 32; // the canvas is the floor (352 × 352 game pixels); the panels are HTML around it (UI v2, D-042)
const BOARD = { x: 0, y: 0, size: SIZE * VIEW_CELL };
const STEP_MS = 90; // one cell
const FIRST_REPEAT = 230; // hold a key: first repeat after this, then every REPEAT ms
const REPEAT = 120;
const FIGHT_MS = 1500; // a whole fight animation takes at most this long
const STAT_NAME = { atk: t('攻擊力'), def: t('防禦力'), hp: 'HP' };
const DIRS = [
  ['up', 'w', 0, -1],
  ['down', 's', 0, 1],
  ['left', 'a', -1, 0],
  ['right', 'd', 1, 0],
];

export class TowerPlayScene extends Phaser.Scene {
  constructor() {
    super('TowerPlay');
  }

  create() {
    this.run = state.run;
    this.telemetry = state.telemetry;
    this.cfg = this.run.design.config;
    this.levels = clone(this.run.design.levels); // monsters, doors and items disappear during the run
    const start = findInTower(this.levels, 'P');
    setCell(this.levels[start.floor], start.col, start.row, '.');
    const h0 = this.cfg.hero;
    this.hero = { hp: h0.hp, atk: h0.atk, def: h0.def, keys: { y: 0, b: 0, r: 0 }, floor: start.floor, col: start.col, row: start.row };
    this.ended = false;
    this.busy = false;
    this.repeatAt = 0;
    this.sprites = new Map(); // "col,row" → sprite (objects on the current floor)
    this.images = [];
    this.held = null; // touch D-pad: the direction held [dx, dy]

    setGameSize(BOARD.size, BOARD.size);
    const cam = this.cameras.main;
    cam.setViewport(BOARD.x, BOARD.y, BOARD.size, BOARD.size);
    cam.setZoom(VIEW_CELL / CELL);
    cam.centerOn((SIZE * CELL) / 2, (SIZE * CELL) / 2);
    cam.setBackgroundColor(BG_COLOR);

    this.heroSprite = this.add.sprite(0, 0, 'tHero').setDepth(10).play('t-hero-idle');
    this.buildPanels();
    this.drawFloor();
    this.placeHero();

    this.keys = this.input.keyboard.addKeys(
      { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D', r: 'R', e: 'E' },
      false,
    );
    // A tap is never lost: the key's down event queues one step, even when key down and key up arrive in the same frame
    // (a quick tap, or a slow computer). Holding the key repeats (update()).
    this.queued = null;
    for (const [a, b, dx, dy] of DIRS) for (const n of [a, b]) this.keys[n].on('down', () => (this.queued = [dx, dy]));
    const peer = this.run.mode === 'peer';
    this.keys.r.on('down', () => !peer && !this.ended && restartRun(this.game));
    this.keys.e.on('down', () => !this.ended && this.leave());
    const offLayout = onLayout(() => {
      clearShell('TowerPlay', ['hud', 'controls']);
      this.buildBar();
      this.refreshPanels();
    });
    this.events.once('shutdown', () => {
      offLayout();
      clearOverlay('TowerPlay');
    });

    this.telemetry.log('level_start', { level: 1 });
    this.telemetry.log('floor_enter', { floor: this.hero.floor, from: 'start' });
    this.telemetry.routeStart('start', this.heroX(), this.heroY(), { floor: this.hero.floor });
    this.startedAt = this.telemetry.now();
    toast(t('魔塔　第 {0} 層　{1}', this.hero.floor, this.cfg.game.goal === 'boss' ? t('目標：打倒魔王') : t('目標：到出口')), 1800);
  }

  get rows() {
    return this.levels[this.hero.floor];
  }

  heroX() {
    return this.hero.col * CELL + 16;
  }

  heroY() {
    return this.hero.row * CELL + 16;
  }

  /** The hero's numbers, attached to every fight / door / item event. */
  snap() {
    const k = this.hero.keys;
    return { hp: this.hero.hp, atk: this.hero.atk, def: this.hero.def, keys: { y: k.y, b: k.b, r: k.r } };
  }

  // ---------- drawing ----------

  drawFloor() {
    for (const o of this.images) o.destroy();
    for (const s of this.sprites.values()) s.destroy();
    this.images = [];
    this.sprites.clear();
    const rows = this.rows;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const ch = rows[r][c];
        const x = c * CELL + 16;
        const y = r * CELL + 16;
        this.images.push(this.add.image(x, y, ch === '#' ? 'tWall' : 'tFloor').setDepth(1));
        const spr = this.spriteOf(ch);
        if (spr) {
          const [tex, anim] = spr;
          const s = this.add.sprite(x, y, tex).setDepth(5);
          if (anim) s.play({ key: anim, startFrame: Phaser.Math.Between(0, 1) });
          this.sprites.set(`${c},${r}`, s);
        }
      }
    }
    this.refreshPanels();
  }

  /** [texture, animation] of a map character (monsters in their own look and colour). */
  spriteOf(ch) {
    const m = monsterOf(this.cfg, ch);
    return m ? monsterSprite(this, m.look, m.color) : TOWER_SPRITE[ch];
  }

  placeHero() {
    this.heroSprite.setPosition(this.heroX(), this.heroY());
  }

  removeAt(col, row, fade = true) {
    setCell(this.rows, col, row, '.');
    const s = this.sprites.get(`${col},${row}`);
    this.sprites.delete(`${col},${row}`);
    if (!s) return;
    if (fade) this.tweens.add({ targets: s, alpha: 0, scale: 1.4, duration: 180, onComplete: () => s.destroy() });
    else s.destroy();
  }

  /** Floating number / word over a cell (HTML, rises and fades). */
  float(col, row, text, cls = '') {
    const el = h('div', { class: `tw-float ${cls}` }, text);
    el.style.left = `${BOARD.x + (col + 0.5) * VIEW_CELL}px`;
    el.style.top = `${BOARD.y + row * VIEW_CELL + 6}px`;
    addToOverlay(el, 'TowerPlay');
    setTimeout(() => el.remove(), 700);
  }

  // ---------- HUD bar (top), hero panel (left / tools slot), monster list (right / side slot), labels on the map ----------

  buildPanels() {
    this.hudEl = h('div', { class: 'tw-hud', 'aria-live': 'off' });
    this.infoEl = h('div', { class: 'tw-info' });
    this.predEl = h('div', { class: 'tw-preds' });
    mount('tools', this.hudEl, 'TowerPlay');
    mount('side', this.infoEl, 'TowerPlay');
    addToOverlay(this.predEl, 'TowerPlay');
    this.buildBar();
  }

  /** The bar above the game (UI v2, D-042) and, on touch screens, the D-pad. */
  buildBar() {
    const peer = this.run.mode === 'peer';
    const sticker = this.run.platformEntry ? t('作品平台・{0} 的作品', this.telemetry.session.designerId) : peer ? t('同學試玩・{0}', state.testerId) : t('自己試');
    const title = h('span', { class: 'hud-title' }, t('魔塔'));
    mount('hud', playBar({ peer, stats: title, sticker, onBack: () => !this.ended && this.leave(), onRestart: () => restartRun(this.game) }), 'TowerPlay');
    if (isTouch()) mount('controls', this.buildDpad(), 'TowerPlay');
  }

  /** Touch D-pad (UI_SPEC §5.2): a press = one step, holding it repeats (the same as holding an arrow key). */
  buildDpad() {
    const dir = (cls, ic, label, dx, dy) =>
      padButton({
        cls: `dpad-${cls}`,
        content: h('span', { html: icon(ic, 40) }),
        label,
        onDown: () => {
          this.telemetry.usedTouch();
          this.queued = [dx, dy];
          this.held = [dx, dy];
        },
        onUp: () => {
          if (this.held && this.held[0] === dx && this.held[1] === dy) this.held = null;
        },
      });
    return guardTouches(
      h(
        'div',
        { class: 'tc tc-tower' },
        h('div', { class: 'dpad' }, dir('up', 'caret-up', t('向上'), 0, -1), dir('left', 'caret-left', t('向左'), -1, 0), dir('right', 'caret-right', t('向右'), 1, 0), dir('down', 'caret-down', t('向下'), 0, 1)),
      ),
    );
  }

  refreshPanels() {
    const H = this.hero;
    const img = (tex) => h('img', { src: this.textures.getBase64(tex), alt: '' });
    const stat = (ic, label, v) => h('div', { class: 'tw-stat' }, h('span', { html: icon(ic, 18) }), h('span', { class: 'muted' }, label), h('b', {}, String(v)));
    const key = (k) => h('div', { class: `tw-key${H.keys[k] ? '' : ' none'}` }, img(`tKey_${k}`), h('span', { class: 'muted' }, t('{0}鑰匙', COLOR_NAME[k])), h('b', {}, `× ${H.keys[k]}`));
    this.hudEl.replaceChildren(
      h('div', { class: 'tw-floor-title' }, t('第 {0} 層', H.floor)),
      stat('heart', 'HP', H.hp),
      stat('sword', t('攻擊力'), H.atk),
      stat('shield', t('防禦力'), H.def),
      key('y'),
      key('b'),
      key('r'),
      h('div', { class: 'tw-goal' }, h('span', { html: icon(this.cfg.game.goal === 'boss' ? 'crown' : 'door-exit', 16) }), this.cfg.game.goal === 'boss' ? t('目標：打倒魔王') : t('目標：到出口')),
      h('p', { class: 'tw-hint muted' }, isTouch() ? t('按方向掣移動。碰到怪物自動戰鬥；打不過會停下來。碰到門會用同色鑰匙打開。') : t('方向鍵或 WASD 移動。碰到怪物自動戰鬥；打不過會停下來。碰到門會用同色鑰匙打開。')),
    );

    // Monsters on this floor (a small "monster book"): stats, and the predicted HP loss if the designer turned it on.
    const predict = this.cfg.game.predict;
    const kinds = [...new Set(this.rows.join('').split('').filter((ch) => monsterOf(this.cfg, ch)))];
    // replaceChildren() does not flatten arrays and prints null: wrap the list in one element.
    this.infoEl.replaceChildren(
      h('div', { class: 'tw-head' }, t('這層的怪物')),
      h(
        'div',
        { class: 'tw-mons' },
        kinds.length
        ? kinds.map((ch) => {
            const m = monsterOf(this.cfg, ch);
            const f = fightText(H, m);
            return h(
              'div',
              { class: 'tw-mon' },
              img(this.spriteOf(ch)[0]),
              h(
                'div',
                {},
                h('b', {}, monsterName(this.cfg, ch)),
                h('div', { class: 'muted' }, t('HP {0}・攻 {1}・防 {2}', m.hp, m.atk, m.def)),
                predict ? h('div', { class: f.bad ? 'tw-bad-text' : 'tw-dmg-text' }, f.bad ? f.text : t('打倒會扣 {0} HP', f.r.loss)) : null,
              ),
            );
          })
        : h('p', { class: 'muted' }, t('沒有怪物')),
      ),
      h('p', { class: 'tw-hint muted' }, predict ? t('數字是打倒它會扣的 HP（用你現在的能力計算）。') : t('設計者關掉了預測傷害：要自己計算。')),
      // What each gem / potion on this floor gives, before the player takes it (owner, 2026-12-06).
      ...this.itemList(img),
    );

    // Damage labels under each monster on the map.
    const labels = [];
    if (predict) {
      this.rows.forEach((row, r) => {
        for (let c = 0; c < SIZE; c++) {
          const ch = row[c];
          if (!monsterOf(this.cfg, ch)) continue;
          const f = fightText(H, monsterOf(this.cfg, ch));
          const el = h('div', { class: `tw-pred${f.bad ? ' bad' : ''}` }, f.bad ? t('打不過') : `−${f.r.loss}`);
          el.style.left = `${BOARD.x + (c + 0.5) * VIEW_CELL}px`;
          el.style.top = `${BOARD.y + (r + 1) * VIEW_CELL - 13}px`;
          labels.push(el);
        }
      });
    }
    this.predEl.replaceChildren(...labels);
  }

  /** 「這層的寶物」: red gem / blue gem / potion on this floor, how many, and what each gives. [] if there are none. */
  itemList(img) {
    const all = this.rows.join('');
    const rows = Object.entries(ITEMS)
      .map(([ch, stat]) => [ch, stat, all.split(ch).length - 1])
      .filter(([, , n]) => n > 0)
      .map(([ch, stat, n]) =>
        h(
          'div',
          { class: 'tw-item' },
          img(TOWER_SPRITE[ch][0]),
          h('b', {}, NAMES[ch]),
          h('span', { class: 'muted' }, `× ${n}`),
          h('span', { class: `tw-item-fx item-${stat}` }, `${STAT_NAME[stat]} +${this.cfg.item[stat]}`),
        ),
      );
    return rows.length ? [h('div', { class: 'tw-head' }, t('這層的寶物')), h('div', { class: 'tw-items' }, rows)] : [];
  }

  // ---------- movement ----------

  update(time) {
    if (this.ended) return;
    this.telemetry.sample(this.heroX(), this.heroY()); // throttled; standing still is recorded once a second (stops)
    if (this.busy) return;
    const k = this.keys;
    if (this.queued) {
      const [dx, dy] = this.queued;
      this.queued = null;
      this.repeatAt = time + FIRST_REPEAT;
      this.step(dx, dy);
      return;
    }
    if (time < this.repeatAt) return;
    if (this.held) {
      this.repeatAt = time + REPEAT;
      this.step(this.held[0], this.held[1]);
      return;
    }
    for (const [a, b, dx, dy] of DIRS) {
      if (k[a].isDown || k[b].isDown) {
        this.repeatAt = time + REPEAT;
        this.step(dx, dy);
        return;
      }
    }
  }

  step(dx, dy) {
    const c = this.hero.col + dx;
    const r = this.hero.row + dy;
    if (dx) this.heroSprite.setFlipX(dx < 0);
    if (c < 0 || r < 0 || c >= SIZE || r >= SIZE) return;
    const ch = this.rows[r][c];
    if (ch === '#') return this.bump(dx, dy);
    if (monsterOf(this.cfg, ch)) return this.tryFight(c, r, ch);
    if (DOORS[ch]) return this.tryDoor(c, r, ch);
    this.busy = true;
    this.hero.col = c;
    this.hero.row = r;
    this.heroSprite.play('t-hero-walk', true);
    this.tweens.add({
      targets: this.heroSprite,
      x: this.heroX(),
      y: this.heroY(),
      duration: STEP_MS,
      onComplete: () => {
        this.heroSprite.play('t-hero-idle', true);
        this.busy = false;
        this.arrive();
      },
    });
    return null;
  }

  bump(dx, dy) {
    this.busy = true;
    this.tweens.add({
      targets: this.heroSprite,
      x: this.heroX() + dx * 4,
      y: this.heroY() + dy * 4,
      duration: 50,
      yoyo: true,
      onComplete: () => {
        this.placeHero();
        this.busy = false;
      },
    });
  }

  arrive() {
    if (this.ended) return;
    this.telemetry.sample(this.heroX(), this.heroY(), true);
    const { col, row, floor } = this.hero;
    const ch = this.rows[row][col];
    const where = { floor, col, row };
    if (KEYS.has(ch)) {
      this.hero.keys[ch] += 1;
      this.removeAt(col, row);
      this.float(col, row, t('{0}鑰匙 +1', COLOR_NAME[ch]), `key-${ch}`);
      this.telemetry.log('item', { ...where, item: `key_${ch}`, ...this.snap() });
      this.refreshPanels();
    } else if (ITEMS[ch]) {
      const stat = ITEMS[ch];
      const add = this.cfg.item[stat];
      this.hero[stat] += add;
      this.removeAt(col, row);
      this.float(col, row, `${STAT_NAME[stat]} +${add}`, `item-${stat}`);
      this.telemetry.log('item', { ...where, item: stat, value: add, ...this.snap() });
      this.refreshPanels();
    } else if (ch === '>') this.changeFloor(floor + 1, '<', 'up');
    else if (ch === '<') this.changeFloor(floor - 1, '>', 'down');
    else if (ch === 'X') {
      if (this.cfg.game.goal === 'exit') this.finish('clear');
      else toast(t('這座塔的通關條件是：打倒魔王'), 1600);
    }
  }

  changeFloor(f, arriveCh, from) {
    const rows = this.levels[f];
    const cell = rows ? findAll(rows, arriveCh)[0] : null;
    if (!cell) return toast(from === 'up' ? t('上面沒有路') : t('下面沒有路'), 1200);
    this.telemetry.routeEnd(from);
    this.hero.floor = f;
    this.hero.col = cell.col;
    this.hero.row = cell.row;
    this.drawFloor();
    this.placeHero();
    this.cameras.main.flash(160, 14, 19, 29);
    this.telemetry.log('floor_enter', { floor: f, from });
    this.telemetry.routeStart(from, this.heroX(), this.heroY(), { floor: f });
    toast(t('第 {0} 層', f), 900);
    return null;
  }

  // ---------- doors ----------

  tryDoor(col, row, ch) {
    const k = DOORS[ch];
    const where = { floor: this.hero.floor, col, row, color: k };
    if (this.hero.keys[k] <= 0) {
      this.telemetry.log('door_locked', { ...where, ...this.snap() });
      toast(t('{0}：要一條{1}鑰匙', NAMES[ch], COLOR_NAME[k]), 1300);
      const s = this.sprites.get(`${col},${row}`);
      if (s) this.tweens.add({ targets: s, x: s.x + 2, duration: 40, yoyo: true, repeat: 2 });
      return;
    }
    this.hero.keys[k] -= 1;
    this.removeAt(col, row);
    this.telemetry.log('door', { ...where, ...this.snap() });
    this.refreshPanels();
  }

  // ---------- combat ----------

  tryFight(col, row, ch) {
    const mon = monsterOf(this.cfg, ch);
    const name = monsterName(this.cfg, ch);
    const res = fight(this.hero, mon);
    // kind = the monster's map character (schema 5; before: 'jelly' / 'bat' / 'golem' / 'boss'); name as shown
    const where = { floor: this.hero.floor, col, row, kind: ch, name };
    const s = this.sprites.get(`${col},${row}`);
    if (!res.canHurt || !res.win) {
      this.telemetry.log('fight_refused', { ...where, reason: res.canHurt ? 'too_strong' : 'no_damage', loss: res.canHurt ? res.loss : null, ...this.snap() });
      toast(
        res.canHurt
          ? t('打不過！打倒{0}要扣 {1} HP，你只有 {2} HP', name, res.loss, this.hero.hp)
          : t('打不過！你的攻擊力 {0} 不高過{1}的防禦力 {2}，打不動它', this.hero.atk, name, mon.def),
        2200,
      );
      this.float(col, row, t('打不過'), 'bad');
      if (s) this.tweens.add({ targets: s, x: s.x + 3, duration: 45, yoyo: true, repeat: 3 });
      return;
    }
    this.busy = true;
    const hpBefore = this.hero.hp;
    const hits = 2 * res.rounds - 1; // hero, monster, hero, ... the hero lands the last hit
    const ticks = Math.min(hits, 16);
    const tickMs = Math.max(45, Math.min(130, FIGHT_MS / ticks));
    let done = 0;
    let monHp = mon.hp;
    let tick = 0;
    // One running total per side instead of a new number per hit (those piled up and were hard to read). The hero's
    // total ends at exactly the predicted HP loss, so the player can check the prediction. Monster: above it; hero: below.
    const tally = (c, r, cls, below) => {
      const el = h('div', { class: `tw-float tw-tally ${cls}` });
      el.style.left = `${BOARD.x + (c + 0.5) * VIEW_CELL}px`;
      el.style.top = `${BOARD.y + (below ? (r + 1) * VIEW_CELL - 4 : r * VIEW_CELL - 14)}px`;
      addToOverlay(el, 'TowerPlay');
      return el;
    };
    const monTally = tally(col, row, 'hit', false);
    const heroTally = tally(this.hero.col, this.hero.row, 'hurt', true);
    let lost = 0;
    const timer = this.time.addEvent({
      delay: tickMs,
      repeat: ticks - 1,
      callback: () => {
        const upto = Math.round(((tick + 1) * hits) / ticks);
        let heroDealt = 0;
        let taken = 0;
        for (; done < upto; done++) {
          if (done % 2 === 0) heroDealt += res.heroHit;
          else taken += res.monsterHit;
        }
        tick += 1;
        if (heroDealt) {
          monHp = Math.max(0, monHp - heroDealt);
          monTally.textContent = `−${mon.hp - monHp}`;
          if (s) s.setTintFill(0xffffff);
          this.time.delayedCall(50, () => s && s.active && s.clearTint());
        }
        if (taken) {
          this.hero.hp -= taken;
          lost += taken;
          heroTally.textContent = `−${lost}`;
          this.heroSprite.setTint(0xff6b6b);
          this.time.delayedCall(60, () => this.heroSprite.clearTint());
          this.hudEl.querySelector('.tw-stat b').textContent = String(this.hero.hp);
        }
        if (tick >= ticks) {
          timer.remove();
          this.hero.hp = hpBefore - res.loss; // exact, whatever the rounding of the animation
          if (res.loss) heroTally.textContent = `−${res.loss}`;
          for (const el of [monTally, heroTally]) {
            el.classList.add('done'); // rise and fade
            setTimeout(() => el.remove(), 900);
          }
          this.removeAt(col, row);
          this.telemetry.log('fight', { ...where, hpBefore, hpAfter: this.hero.hp, rounds: res.rounds, ...this.snap() });
          this.busy = false;
          this.refreshPanels();
          if (ch === BOSS) {
            this.telemetry.log('boss_defeated', { floor: this.hero.floor });
            if (this.cfg.game.goal === 'boss') this.finish('clear');
          }
        }
      },
    });
  }

  // ---------- end ----------

  /**
   * E / 結束試玩. A classmate who stops (often: stuck, every way blocked) still sees the result screen, so they can
   * like and comment, and the run counts as evidence ('quit'). The designer's own quick test goes straight back.
   */
  leave() {
    if (this.run.mode === 'peer') this.finish('quit');
    else backToEdit(this.game);
  }

  /** outcome: 'clear' | 'quit' (a classmate ended the playtest). Restart and the designer's quit go through state.js. */
  finish(outcome) {
    if (this.ended) return;
    this.ended = true;
    this.busy = true;
    if (outcome === 'clear') this.telemetry.log('level_complete', { level: 1, time: +(this.telemetry.now() - this.startedAt).toFixed(2) });
    this.telemetry.log('hero', { floor: this.hero.floor, ...this.snap() });
    this.telemetry.sample(this.heroX(), this.heroY(), true);
    this.telemetry.end(outcome);
    const session = this.telemetry.session;
    this.game.events.emit('run-ended', session, { toResult: true });
    if (outcome === 'clear') toast(t('通關！'), 900);
    this.time.delayedCall(450, () => this.scene.start('End', { session }));
  }
}
