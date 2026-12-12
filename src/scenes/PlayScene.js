// The playable sandbox stage (single level, D-020): collect 8 treasures → key → exit door = stage clear.
// Everything the student can change is read from state.run.design (the student's own design, or a classmate's
// published design from the 作品平台): config (src/config.js), levels[1], rules. Every meaningful event goes to telemetry (src/telemetry.js) — that is the research data.

import Phaser from 'phaser';
import { state, restartRun, backToEdit, saveUi } from '../state.js';
import { LEVEL_NAMES, TILE, parseLevel } from '../levels.js';
import { createEnemy, updateEnemy } from '../enemies.js';
import { RuleEngine, KIND_CODE } from '../rules/engine.js';
import { h, addToOverlay, clearOverlay, toast } from '../ui/overlay.js';
import { mount, setGameSize, onLayout, isTouch, clearShell } from '../ui/shell.js';
import { playBar, padButton, guardTouches } from '../ui/play.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n.js';

// In-game text is (almost) all HTML for readability (D-027); FONT is only used for the faint column ruler.
export const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
export const BG_COLOR = '#0e131d';
export const UI_BG = '#000000'; // screens with no game world (result, 作品平台, sign-in) use the page colour (D-041)
const MIN_IFRAMES = 0.2; // seconds; stops one touch from removing several HP in consecutive frames
// Rule-card changes to the protagonist (D-031). Reset when the player respawns (a rule on 主角重生 can re-apply them).
const PLAYER_MOD = { look: 'base', size: 1, moveSpeed: null, jumpPower: null, attack: null };
const BODY_W = 20; // player body at size 1 (sprite 24 × 32, body 20 × 28, offset 2, 2)
const BODY_H = 28;

export function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** Test-chamber backdrop shared by the play and edit scenes: grid cells, a brighter line every 5 tiles, column ruler. */
export function drawChamber(scene, lvl, depth = -10) {
  const W = lvl.width * TILE;
  const H = lvl.height * TILE;
  scene.add.tileSprite(0, 0, W, H, 'bgCell').setOrigin(0).setDepth(depth);
  const g = scene.add.graphics().setDepth(depth + 1);
  g.lineStyle(2, 0x26324a, 1);
  for (let c = 0; c <= lvl.width; c += 5) g.lineBetween(c * TILE, 0, c * TILE, H);
  for (let c = 5; c < lvl.width; c += 5) {
    scene.add
      .text(c * TILE + 4, 4, String(c).padStart(2, '0'), { fontFamily: FONT, fontSize: '14px', color: '#4a5a7d', resolution: 2 })
      .setDepth(depth + 1);
  }
  return g;
}

export class PlayScene extends Phaser.Scene {
  constructor() {
    super('Play');
  }

  init(data) {
    this.level = data.level || 1;
  }

  create() {
    this.cfg = state.run.design.config;
    this.run = state.run;
    this.telemetry = state.telemetry;
    this.playerDead = false;
    this.ended = false;
    this.invulnUntil = 0;
    this.knockbackUntil = 0;
    this.stompGraceUntil = 0;
    this.bounceUntil = 0;
    this.nextAttackAt = 0;
    this.doorMsgAt = 0;
    this.freezeUntil = 0; // set by the 'freeze' rule action
    this.ruleSpeed = { flying: 1, walking: 1 }; // set by the 'espeed' rule action
    this.ruleEnemySize = { flying: 1, walking: 1 }; // set by the 'esize' rule action
    this.pmod = { ...PLAYER_MOD };
    this.starUntil = 0; // 'star' rule action: invincible, touching an enemy defeats it
    this.pendingSize = 0; // a 'size' change waiting for enough room above the player
    this.nextSizeTry = 0;
    this.sizeMsgAt = 0;
    this.pressed = new Set(); // rule keys pressed this frame ('jump', 'attack', 'down', 'q', 'k')

    // touch controls (UI v2, D-042): held = ◀ ▶ 跳; taps = presses not read yet (jump and the rule-card keys)
    this.touch = { left: false, right: false, jump: false, taps: new Set() };
    this.tapAim = null; // where the last tap on the game was (touch attack aims there)

    setGameSize(960, 544);
    this.cameras.main.setViewport(0, 0, 960, 544);
    this.lvl = parseLevel(state.run.design.levels[this.level]);
    const W = this.lvl.width * TILE;
    const H = this.lvl.height * TILE;
    this.worldH = H;
    this.physics.world.setBounds(0, 0, W, H + 400); // extra space below so the player can fall into pits
    this.cameras.main.setBounds(0, 0, W, H);
    this.cameras.main.setBackgroundColor(BG_COLOR);
    drawChamber(this, this.lvl);

    this.buildTiles();
    this.buildObjects();
    this.buildPlayer();
    // before buildColliders: the engine's 「接觸」 overlaps must run before a pickup disables what was touched
    this.rules = new RuleEngine(this, state.run.design.rules);
    this.buildColliders();
    this.buildHud();
    this.keys = this.input.keyboard.addKeys(
      { left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', a: 'A', d: 'D', w: 'W', s: 'S', space: 'SPACE', r: 'R', e: 'E', q: 'Q', k: 'K' },
      false, // no global key capture: HTML text fields still need these keys
    );
    this.buildCrosshair();
    this.buildOverlay();
    const offLayout = onLayout(() => {
      clearShell('Play', ['hud', 'controls']);
      this.buildOverlay();
      this.hudKey = '';
    });
    this.events.once('shutdown', () => {
      offLayout();
      clearOverlay('Play');
    });

    this.levelStartedAt = this.telemetry.now();
    this.telemetry.log('level_start', { level: this.level });
    this.telemetry.routeStart('start', this.player.x, this.player.y);
    this.rules.start();
    this.cameras.main.fadeIn(250);
    this.flashMessage(t('{0}　TEST START', LEVEL_NAMES[this.level]), 1300);
  }

  // ---------- building the level ----------

  buildTiles() {
    this.solids = this.physics.add.staticGroup();
    this.oneways = this.physics.add.staticGroup();
    const { grid, width, height } = this.lvl;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const t = grid[r][c];
        if (t === '#') {
          const top = this.lvl.tileAt(c, r - 1) !== '#';
          this.solids.create(c * TILE + 16, r * TILE + 16, top ? 'groundTop' : 'ground');
        } else if (t === '=') {
          this.oneways.create(c * TILE + 16, r * TILE + 6, 'platform');
        }
      }
    }
  }

  buildObjects() {
    this.treasures = this.physics.add.staticGroup();
    this.spikes = this.physics.add.staticGroup();
    this.hearts = this.physics.add.staticGroup();
    this.checkpoints = this.physics.add.staticGroup();
    this.switches = this.physics.add.staticGroup(); // 反應物 (D-046)
    this.enemies = this.physics.add.group();
    this.enemyBullets = this.physics.add.group({ allowGravity: false });
    this.playerBullets = this.physics.add.group({ allowGravity: false });
    this.spawn = { x: 3 * TILE, y: 13 * TILE };
    this.door = null;
    this.activeCheckpoint = null;
    this.totalTreasures = 0;
    const useCheckpoints = this.cfg.player.respawn === 'checkpoint';

    for (const o of this.lvl.objects) {
      const x = o.col * TILE + 16;
      const y = o.row * TILE + 16;
      switch (o.ch) {
        case 'P':
          this.spawn = { x, y };
          break;
        case 'T': {
          this.totalTreasures += 1;
          const t = this.treasures.create(x, y, 'treasure');
          t.tid = `${o.col},${o.row}`;
          if (this.run.collected.has(t.tid)) t.disableBody(true, true);
          t.play({ key: 'treasure-shine', startFrame: Phaser.Math.Between(0, 3) });
          this.tweens.add({ targets: t, y: y - 4, yoyo: true, repeat: -1, duration: 700, ease: 'Stepped', easeParams: [4] });
          break;
        }
        case '^': {
          const s = this.spikes.create(x, o.row * TILE + 24, 'spikes');
          s.body.setSize(26, 10);
          s.play({ key: 'spikes-glint', startFrame: Phaser.Math.Between(0, 1) });
          break;
        }
        case 'H':
          this.hearts.create(x, y, 'heart').play('heart-pulse');
          break;
        case 'C':
          if (useCheckpoints) this.checkpoints.create(x, o.row * TILE + 12, 'checkpointOff');
          break;
        case 'D':
          this.door = this.physics.add.staticSprite(x, (o.row + 1) * TILE - 32, 'doorLocked');
          this.door.play(this.run.hasKey ? 'door-open' : 'door-locked');
          break;
        case 'F':
        case 'W':
          createEnemy(this, o.ch, x, y);
          break;
        case 'R':
        case 'B':
        case 'Y': {
          // 反應物 (D-046): not solid, attacks pass; it does nothing itself — rule cards react to 「接觸」 (src/rules/engine.js)
          const sw = this.switches.create(x, o.row * TILE + 24, `switch${o.ch}`);
          sw.switchColor = o.ch;
          sw.pressedAt = -1e9;
          break;
        }
        default:
          break;
      }
    }
  }

  buildPlayer() {
    const p = this.physics.add.sprite(this.spawn.x, this.spawn.y, 'player');
    p.setCollideWorldBounds(true);
    p.body.setSize(20, 28).setOffset(2, 2);
    p.setDepth(10);
    this.player = p;
    this.facing = 1;
    this.lastSafe = { x: this.spawn.x, y: this.spawn.y };
    this.cameras.main.startFollow(p, true, 0.15, 0.15);
  }

  buildColliders() {
    // One-way platforms: only collide when falling onto them from above.
    const oneWay = (a, plat) => a.body.velocity.y >= 0 && a.body.bottom <= plat.body.top + 10;
    const pick = (a, b, test) => (test(a) ? [a, b] : [b, a]);

    this.physics.add.collider(this.player, this.solids);
    this.physics.add.collider(this.player, this.oneways, null, oneWay);
    this.physics.add.collider(this.enemies, this.solids);
    this.physics.add.collider(this.enemies, this.oneways, null, oneWay);
    // Attacks never pass through (owner 2026-12-08): a bullet stops at the first thing it touches, with a hit burst.
    // Only what the shooter stood in when it fired (b.skip) and bullets of its own side are ignored.
    const free = (a, b) => {
      const [bullet, other] = pick(a, b, (o) => o.isBullet);
      return bullet.active && other.active && !bullet.skip?.has(other);
    };
    const stop = (a, b) => this.bulletHit(pick(a, b, (o) => o.isBullet)[0]);
    for (const grp of [this.enemyBullets, this.playerBullets]) {
      this.physics.add.collider(grp, this.solids, stop);
      for (const thing of this.things()) this.physics.add.overlap(grp, thing, stop, free);
    }
    this.physics.add.overlap(this.enemyBullets, this.enemies, stop, free);
    this.physics.add.overlap(this.playerBullets, this.enemyBullets, (a, b) => {
      this.bulletHit(a);
      this.bulletHit(b);
    });

    this.physics.add.overlap(this.player, this.treasures, (p, t) => this.collectTreasure(t));
    this.physics.add.overlap(this.player, this.spikes, () => this.hurtPlayer('spikes'));
    this.physics.add.overlap(this.player, this.hearts, (p, hh) => this.pickHeart(hh));
    this.physics.add.overlap(this.player, this.checkpoints, (p, cp) => this.activateCheckpoint(cp));
    this.physics.add.overlap(this.player, this.enemies, (p, e) => this.touchEnemy(e));
    this.physics.add.overlap(this.player, this.enemyBullets, (a, b) => {
      const [bullet] = pick(a, b, (o) => o.isBullet);
      const cause = bullet.cause;
      this.bulletHit(bullet);
      this.hurtPlayer(cause);
    }, free);
    this.physics.add.overlap(this.playerBullets, this.enemies, (a, b) => {
      const [bullet, enemy] = pick(a, b, (o) => o.isBullet);
      this.bulletHit(bullet);
      this.damageEnemy(enemy, this.cfg.player.attackPower, 'shoot');
    }, free);
    if (this.door) this.physics.add.overlap(this.player, this.door, () => this.tryDoor());
    // 反應物 press down while the hero or an enemy is on them (only a look: the rule engine does the rest)
    const press = (a, b) => ((a.switchColor ? a : b).pressedAt = this.time.now);
    this.physics.add.overlap(this.player, this.switches, press);
    this.physics.add.overlap(this.enemies, this.switches, press);
  }

  /** 反應物 look pressed for a moment after something touched them. */
  updateSwitches() {
    for (const sw of this.switches.getChildren()) {
      const tex = this.time.now - sw.pressedAt < 150 ? `switch${sw.switchColor}On` : `switch${sw.switchColor}`;
      if (sw.texture.key !== tex) sw.setTexture(tex);
    }
  }

  /** Objects (besides walls, characters and bullets) that stop an attack. Pickups (treasures, hearts) let attacks pass (owner 2026-12-08). */
  things() {
    return [this.oneways, this.spikes, this.checkpoints, this.door].filter(Boolean);
  }

  /** The things an attacker stands in (a door, a checkpoint, a platform it jumps through): its own attack ignores them. */
  standingIn(who) {
    const box = who.getBounds();
    const out = new Set([who]);
    for (const thing of this.things()) {
      const list = thing.getChildren ? thing.getChildren() : [thing];
      for (const o of list) if (o.active && Phaser.Geom.Intersects.RectangleToRectangle(box, o.getBounds())) out.add(o);
    }
    return out;
  }

  /** Hit burst where an attack touched something (cyan: the protagonist's, orange: an enemy's). */
  hitFx(x, y, byEnemy, scale = 1) {
    const fx = this.add.sprite(x, y, byEnemy ? 'hitE_0' : 'hitP_0').setDepth(12).setScale(scale);
    fx.play(byEnemy ? 'hit-enemy' : 'hit-player');
    fx.once('animationcomplete', () => fx.destroy());
  }

  bulletHit(b) {
    if (!b.active) return;
    this.hitFx(b.x, b.y, b.byEnemy);
    b.destroy();
  }

  /** Is there a wall or a platform at this point? (A platform is only its thin top strip.) */
  terrainPx(x, y) {
    const col = Math.floor(x / TILE);
    const row = Math.floor(y / TILE);
    const t = this.lvl.tileAt(col, row);
    return t === '#' || (t === '=' && y - row * TILE < 12);
  }

  /** HUD is HTML (crisp text): hearts, lives, treasures, key, time. Updated only when a value changes. */
  buildHud() {
    this.hudEl = h('div', { class: 'hud', 'aria-live': 'off' });
    this.hudKey = '';
  }

  /** The HUD bar above the game (UI v2, D-042) and, on touch screens, the touch controls. */
  buildOverlay() {
    const peer = state.run.mode === 'peer';
    const sticker = state.run.platformEntry ? t('作品平台・{0} 的作品', this.telemetry.session.designerId) : peer ? t('同學試玩・{0}', state.testerId) : t('自己試');
    // A peer playtest is a first impression: one attempt only, no restart.
    mount('hud', playBar({ peer, stats: this.hudEl, sticker, onBack: () => backToEdit(this.game), onRestart: () => restartRun(this.game) }), 'Play');
    if (isTouch()) mount('controls', this.buildTouchControls(), 'Play');
  }

  /**
   * ◀ ▶ (hold), 跳 (hold = higher jump), a tap on the game = attack towards that point. The rule-card keys ↓ / Q / K
   * get small buttons only when a rule card listens to them (「按下按鍵」).
   */
  buildTouchControls() {
    const T = this.touch;
    const used = () => this.telemetry.usedTouch();
    const hold = (name, cls, ic, label) =>
      padButton({
        cls,
        content: h('span', { html: icon(ic, 40) }),
        label,
        onDown: () => {
          used();
          T[name] = true;
        },
        onUp: () => (T[name] = false),
      });
    const ruleKeys = new Set();
    for (const r of state.run.design.rules || []) if (r.enabled !== false) for (const c of r.if || []) if (c.id === 'press' && ['down', 'q', 'k'].includes(c.key)) ruleKeys.add(c.key);
    const keyBtns = ['down', 'q', 'k']
      .filter((k) => ruleKeys.has(k))
      .map((k) =>
        padButton({
          cls: 'pad-key',
          content: k === 'down' ? h('span', { html: icon('caret-down', 26) }) : k.toUpperCase(),
          label: k === 'down' ? t('↓ 鍵') : t('{0} 鍵', k.toUpperCase()),
          onDown: () => {
            used();
            T.taps.add(k);
          },
        }),
      );
    const jump = padButton({
      cls: 'go jump',
      content: h('b', {}, h('span', {}, t('跳'), h('small', {}, 'JUMP'))),
      label: t('跳'),
      onDown: () => {
        used();
        T.jump = true;
        T.taps.add('jump');
      },
      onUp: () => (T.jump = false),
    });
    const aims = ['melee', 'shoot'].includes(this.attackMode());
    this.tapCue = aims && !state.ui.seen.tapAttack ? h('div', { class: 'tapcue' }, h('b', {}, 'TAP'), t('點畫面＝向那裏攻擊')) : null;
    return guardTouches(
      h(
        'div',
        { class: 'tc tc-2d' },
        h('div', { class: 'tc-l' }, hold('left', '', 'caret-left', t('向左')), hold('right', '', 'caret-right', t('向右'))),
        h('div', { class: 'tc-r' }, keyBtns.length ? h('div', { class: 'tc-keys' }, keyBtns) : null, this.tapCue, jump),
        h('p', { class: 'tc-rotate' }, t('手機打橫，畫面會更大')),
      ),
    );
  }

  /** A touch-control press since the last frame (and forget it). */
  takeTap(name) {
    return this.touch.taps.delete(name);
  }

  // ---------- frame loop ----------

  update(time, delta) {
    if (this.ended) return;
    this.updatePlayer(time);
    // R / E may have stopped this scene inside updatePlayer (scene.stop is immediate): touch nothing else.
    if (this.ended || !this.sys.isActive()) return;
    for (const e of this.enemies.getChildren().slice()) updateEnemy(this, e, time, delta);
    this.updateSwitches();
    this.rules.update(time);
    if (this.ended || !this.sys.isActive()) return;
    for (const grp of [this.enemyBullets, this.playerBullets]) {
      for (const b of grp.getChildren().slice()) if (time > b.dieAt) b.destroy();
    }
    this.updateCrosshair();
    this.updateHud();
  }

  // ---------- mouse aim (owner 2026-12-08: attack with the left mouse button, not J / X) ----------

  buildCrosshair() {
    this.clickQueued = false;
    this.pointerIn = true;
    this.cursorNow = null;
    this.crosshair = this.add.image(0, 0, 'crosshair').setDepth(30).setVisible(false);
    this.input.on('pointerdown', (pointer) => {
      if (pointer.button !== 0 || pointer.downElement !== this.game.canvas) return;
      this.clickQueued = true;
      // a tap (touch screens): attack towards the tapped point (UI v2 §5.2)
      this.tapAim = pointer.wasTouch ? { x: pointer.x, y: pointer.y } : null;
      if (pointer.wasTouch) {
        this.telemetry.usedTouch();
        if (this.tapCue && ['melee', 'shoot'].includes(this.attackMode())) {
          this.tapCue.remove();
          this.tapCue = null;
          state.ui.seen.tapAttack = true;
          saveUi();
        }
      }
    });
    this.input.on('gameout', () => (this.pointerIn = false));
    this.input.on('gameover', () => (this.pointerIn = true));
    this.events.once('shutdown', () => this.input.setDefaultCursor(''));
  }

  /** Where the mouse points, in world coordinates (the camera scrolls). */
  aimPoint() {
    const pt = this.tapAim || this.input.activePointer;
    return this.cameras.main.getWorldPoint(pt.x, pt.y);
  }

  /** The crosshair replaces the mouse cursor while the protagonist has an attack that aims (近戰 / 射擊). */
  updateCrosshair() {
    const mode = this.attackMode();
    // no crosshair on touch screens: a tap shows where
    const show = (mode === 'melee' || mode === 'shoot') && this.pointerIn && !isTouch() && !this.input.activePointer.wasTouch;
    if (show) {
      const a = this.aimPoint();
      this.crosshair.setPosition(Math.round(a.x), Math.round(a.y));
    }
    this.crosshair.setVisible(show);
    const cursor = show ? 'none' : '';
    if (cursor !== this.cursorNow) {
      this.input.setDefaultCursor(cursor);
      this.cursorNow = cursor;
    }
  }

  updatePlayer(time) {
    const p = this.player;
    const k = this.keys;
    if (Phaser.Input.Keyboard.JustDown(k.r) && state.run.mode !== 'peer') {
      this.ended = true;
      restartRun(this.game);
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(k.e)) {
      this.ended = true;
      backToEdit(this.game);
      return;
    }
    this.pressed.clear();
    const clicked = this.clickQueued; // left mouse button since the last frame (a click while dead is dropped)
    this.clickQueued = false;
    if (this.playerDead) {
      this.touch.taps.clear(); // presses while dead are dropped too
      return;
    }
    const speed = this.moveSpeed();
    const jumpPower = this.jumpPower();
    const T = this.touch;
    const left = k.left.isDown || k.a.isDown || T.left;
    const right = k.right.isDown || k.d.isDown || T.right;
    if (time > this.knockbackUntil) {
      if (left && !right) {
        p.setVelocityX(-speed);
        this.facing = -1;
      } else if (right && !left) {
        p.setVelocityX(speed);
        this.facing = 1;
      } else {
        p.setVelocityX(0);
      }
    }
    p.setFlipX(this.facing < 0);

    const onGround = p.body.blocked.down || p.body.touching.down;
    const look = this.pmod.look === 'base' ? '' : `-${this.pmod.look}`;
    if (!onGround) p.anims.play(`player-jump${look}`, true);
    else if (Math.abs(p.body.velocity.x) > 5) p.anims.play(`player-walk${look}`, true);
    else p.anims.play(`player-idle${look}`, true);
    const jumpHeld = k.up.isDown || k.w.isDown || k.space.isDown || T.jump;
    const JD = Phaser.Input.Keyboard.JustDown;
    const jumpPressed = this.takeTap('jump') || JD(k.up) || JD(k.w) || JD(k.space);
    const attackPressed = clicked;
    // Keys a rule card can listen to (「按下按鍵」). JustDown is read once here, then shared via this.pressed.
    if (jumpPressed) this.pressed.add('jump');
    if (attackPressed) this.pressed.add('attack');
    if (this.takeTap('down') || JD(k.down) || JD(k.s)) this.pressed.add('down');
    if (this.takeTap('q') || JD(k.q)) this.pressed.add('q');
    if (this.takeTap('k') || JD(k.k)) this.pressed.add('k');
    if (jumpPressed && onGround) {
      p.setVelocityY(-jumpPower);
      this.rules.fire('jump');
    }
    // Variable jump height: releasing the key early cuts the rise (not for a rule's 主角彈起).
    if (!jumpHeld && p.body.velocity.y < -jumpPower * 0.35 && time > this.bounceUntil) p.setVelocityY(-jumpPower * 0.35);

    if (attackPressed) this.attack(time);
    if (this.pendingSize && time > this.nextSizeTry) {
      this.nextSizeTry = time + 150;
      this.setPlayerSize(this.pendingSize, true);
    }

    if (onGround && !this.physics.overlap(p, this.spikes)) this.lastSafe = { x: p.x, y: p.y - 4 };
    if (p.y > this.worldH + 24) this.killPlayer('pit');
    if (!this.playerDead) this.telemetry.sample(p.x, p.y); // route recording (throttled in telemetry)

    p.setAlpha(time < this.invulnUntil ? (Math.floor(time / 90) % 2 ? 0.35 : 1) : 1);
    if (time < this.starUntil) {
      p.setTint(Math.floor(time / 80) % 2 ? 0xf2c14e : 0xffffff);
      this.starTinted = true;
    } else if (this.starTinted) {
      p.clearTint();
      this.starTinted = false;
    }
  }

  // ---------- protagonist changes made by rule cards (D-031) ----------

  moveSpeed() {
    return this.pmod.moveSpeed ?? this.cfg.player.moveSpeed;
  }

  jumpPower() {
    return this.pmod.jumpPower ?? this.cfg.player.jumpPower;
  }

  attackMode() {
    return this.pmod.attack ?? this.cfg.player.attack;
  }

  /** 'bounce' rule action: an upward push that the jump-key release does not cut short. */
  bouncePlayer(factor) {
    if (this.playerDead) return;
    this.player.setVelocityY(-this.jumpPower() * factor);
    this.bounceUntil = this.time.now + 350;
  }

  /** White flash: shows the student that a rule changed the protagonist. */
  transformFlash() {
    const p = this.player;
    p.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (!this.playerDead && p.active) p.clearTint();
    });
  }

  setPlayerLook(look) {
    if (this.playerDead || this.pmod.look === look) return;
    this.pmod.look = look;
    this.transformFlash();
  }

  /**
   * Height in tiles (1–3). Grows from the feet; if there is no room above (or up to one tile to either side),
   * the change waits until there is (pendingSize), so the player never gets stuck inside the ground.
   */
  setPlayerSize(n, retry = false) {
    if (this.playerDead) return;
    if (n === this.pmod.size) {
      this.pendingSize = 0;
      return;
    }
    const p = this.player;
    const bottom = p.body.bottom;
    const cx = p.body.center.x;
    const halfW = (BODY_W * n) / 2;
    const top = bottom - BODY_H * n;
    const free = (x) => {
      for (let c = Math.floor((x - halfW) / TILE); c <= Math.floor((x + halfW - 1) / TILE); c++) {
        for (let r = Math.floor(top / TILE); r <= Math.floor((bottom - 1) / TILE); r++) if (this.lvl.tileAt(c, r) === '#') return false; // one-way platforms do not block
      }
      return true;
    };
    const shift = n < this.pmod.size ? 0 : [0, -16, 16, -32, 32].find((dx) => free(cx + dx));
    if (shift === undefined) {
      this.pendingSize = n;
      if (!retry || this.time.now > this.sizeMsgAt) {
        this.sizeMsgAt = this.time.now + 3000;
        this.flashMessage(t('這裏太窄：到空曠的地方會自動變大'), 1200);
      }
      return;
    }
    this.pendingSize = 0;
    this.pmod.size = n;
    const v = { x: p.body.velocity.x, y: p.body.velocity.y };
    p.setScale(n);
    // The body (20 × 28, offset 2, 2) is scaled by Phaser, so its bottom is y + 14 × scale.
    p.body.reset(cx + shift, bottom - (BODY_H / 2) * n);
    p.body.setVelocity(v.x, v.y);
    this.transformFlash();
  }

  /** silent = respawn (no flash; the caller moves the player). */
  resetPlayerMods(silent = false) {
    const was = this.pmod;
    this.pmod = { ...PLAYER_MOD };
    this.pendingSize = 0;
    const p = this.player;
    if (was.size !== 1) {
      const bottom = p.body.bottom;
      const cx = p.body.center.x;
      p.setScale(1);
      if (!silent) p.body.reset(cx, bottom - BODY_H / 2);
    }
    if (!silent && !this.playerDead) this.transformFlash();
  }

  /** 'rule' damage (主角扣 1 血): ignores invincibility because the student asked for it. */
  ruleDamage() {
    if (this.playerDead || this.ended) return;
    this.run.hp -= 1;
    this.telemetry.log('damage', { level: this.level, cause: 'rule', hp: this.run.hp, x: this.player.x, y: this.player.y });
    if (this.run.hp <= 0) this.killPlayer('rule');
    else this.cameras.main.shake(100, 0.004);
  }

  /** to: 'start' | 'checkpoint' | 'col'. For a column: lands on the ground surface nearest to the player's height. */
  teleportPlayer(to, col) {
    if (this.playerDead || this.ended) return;
    const p = this.player;
    const half = (BODY_H / 2) * this.pmod.size;
    let x;
    let feet;
    if (to === 'col') {
      x = col * TILE + 16;
      let best = null;
      for (let r = 1; r < this.lvl.height; r++) {
        if (this.lvl.isSolid(col, r) && !this.lvl.isSolid(col, r - 1)) {
          const d = Math.abs(r * TILE - p.body.bottom);
          if (!best || d < best.d) best = { r, d };
        }
      }
      feet = best ? best.r * TILE - 1 : 2 * TILE;
    } else {
      const pos = to === 'checkpoint' && this.activeCheckpoint ? this.activeCheckpoint : this.spawn;
      x = pos.x;
      feet = pos.y + BODY_H / 2;
    }
    this.telemetry.sample(p.x, p.y, true);
    p.body.reset(x, feet - half);
    this.telemetry.sample(p.x, p.y, true);
    this.lastSafe = { x: p.x, y: p.y - 4 };
    this.transformFlash();
  }

  updateHud() {
    const r = this.run;
    const sec = Math.floor(this.telemetry.now());
    const ct = this.rules && this.rules.usesCounters ? this.rules.counters : null;
    const key = `${r.hp}|${r.lives}|${r.collected.size}|${r.hasKey}|${sec}|${ct ? `${ct.score},${ct.energy}` : ''}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    const hearts = Array.from({ length: this.cfg.player.maxHp }, (_, i) => `<span class="hp${i < r.hp ? ' on' : ''}">${icon('heart', 16)}</span>`).join('');
    this.hudEl.innerHTML = `
      <span class="hud-group">${hearts}</span>
      <span class="hud-item">${t('命')} <b>${r.lives === -1 ? '∞' : r.lives}</b></span>
      <span class="hud-item">${icon('diamond', 15)} <b>${r.collected.size}/${this.totalTreasures}</b></span>
      <span class="hud-item${r.hasKey ? ' got' : ''}">KEY <b>${r.hasKey ? '✓' : '—'}</b></span>
      ${ct ? `<span class="hud-item">${t('分數')} <b>${ct.score}</b></span><span class="hud-item">${t('能量')} <b>${ct.energy}</b></span>` : ''}
      <span class="hud-item mono">${fmtTime(sec)}</span>`;
  }

  // ---------- player actions ----------

  attack(time) {
    const cfg = this.cfg.player;
    const p = this.player;
    const mode = this.attackMode();
    const sz = this.pmod.size;
    if (mode !== 'melee' && mode !== 'shoot') return;
    if (time < this.nextAttackAt) return;
    // Towards the crosshair; the protagonist turns to that side.
    const aim = this.aimPoint();
    const ang = Phaser.Math.Angle.Between(p.x, p.y, aim.x, aim.y);
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    if (Math.abs(dx) > 0.05) {
      this.facing = dx < 0 ? -1 : 1;
      p.setFlipX(this.facing < 0);
    }
    if (mode === 'melee') {
      this.nextAttackAt = time + 350;
      this.meleeSwing(p, ang, sz, cfg.attackPower);
      this.telemetry.log('attack', { level: this.level, kind: 'melee' });
    } else {
      this.nextAttackAt = time + cfg.shootCooldown * 1000;
      const from = 10 * sz + 4;
      const skip = this.standingIn(p);
      const b = this.playerBullets.create(p.x + dx * from, p.y - 2 * sz + dy * from, 'playerBullet');
      b.isBullet = true;
      b.skip = skip;
      b.body.setAllowGravity(false);
      b.setVelocity(dx * 460, dy * 460);
      b.setRotation(ang);
      b.dieAt = time + 1200;
      this.telemetry.log('attack', { level: this.level, kind: 'shoot' });
    }
  }

  /**
   * Melee swing: it travels out from the protagonist along the aim and stops at the first thing it touches
   * (owner 2026-12-08: no hitting through walls). Same reach as before: up to 24 + 18 px (× size) from the centre.
   */
  meleeSwing(p, ang, sz, power) {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const reach = 12 * sz + 12;
    const r = 10 * sz; // width of the swing
    const end = reach + 18 * sz - r;
    const skip = this.standingIn(p);
    const targets = [this.enemies, this.enemyBullets, ...this.things().filter((g) => g !== this.oneways)];
    const probe = new Phaser.Geom.Circle(0, 0, r);
    let hit = null;
    let d = 0;
    for (; d <= end; d += 3) {
      const x = p.x + dx * d;
      const y = p.y + dy * d;
      // Walls and platforms: the middle of the swing touches them.
      if (d >= 6 * sz && this.terrainPx(x, y) && !this.insidePlatform(p, x, y)) hit = { x, y };
      probe.setTo(x, y, r);
      for (const g of hit ? [] : targets) {
        for (const o of g.getChildren ? g.getChildren() : [g]) {
          if (!o.active || skip.has(o)) continue;
          const box = o.getBounds();
          if (!Phaser.Geom.Intersects.CircleToRectangle(probe, box)) continue;
          hit = { x: Phaser.Math.Clamp(x, box.left, box.right), y: Phaser.Math.Clamp(y, box.top, box.bottom), o };
          break;
        }
        if (hit) break;
      }
      if (hit) break;
    }
    const at = Math.min(d, reach);
    const fx = this.add.image(p.x + dx * at, p.y + dy * at, 'slash').setDepth(11).setRotation(ang).setScale(1, sz);
    this.tweens.add({ targets: fx, alpha: 0, duration: hit ? 90 : 140, onComplete: () => fx.destroy() });
    if (!hit) return;
    this.hitFx(hit.x, hit.y, false, sz);
    if (!hit.o) return;
    if (hit.o.isBullet) this.bulletHit(hit.o);
    else if (this.enemies.contains(hit.o)) this.damageEnemy(hit.o, power, 'melee');
  }

  /** A platform the protagonist is jumping up through (its body is inside the platform's strip) does not stop the swing. */
  insidePlatform(p, x, y) {
    const row = Math.floor(y / TILE);
    return this.lvl.tileAt(Math.floor(x / TILE), row) === '=' && p.body.bottom > row * TILE + 2 && p.body.top < row * TILE + 12;
  }

  /** cause is stored in telemetry, e.g. 'flying_bullet'. */
  fireEnemyBullet(x, y, vx, vy, texture = 'enemyBullet', cause = 'enemy_bullet', shooter = null) {
    const b = this.enemyBullets.create(x, y, texture);
    b.isBullet = true;
    b.byEnemy = true;
    b.skip = shooter ? this.standingIn(shooter) : null;
    b.cause = cause;
    b.body.setAllowGravity(false);
    b.setVelocity(vx, vy);
    b.dieAt = this.time.now + 3000;
    return b;
  }

  isSolidPx(x, y) {
    return this.lvl.isSolid(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  // ---------- interactions ----------

  collectTreasure(tr) {
    if (!tr.active || this.playerDead) return;
    tr.disableBody(true, true);
    this.run.collected.add(tr.tid);
    const count = this.run.collected.size;
    this.telemetry.log('treasure', { level: this.level, id: tr.tid, count, x: tr.x, y: tr.y });
    if (count >= this.totalTreasures && !this.run.hasKey) {
      this.run.hasKey = true;
      this.telemetry.log('key', { level: this.level });
      if (this.door) this.door.play('door-open');
      this.flashMessage(t('寶物 {0}/{1}　取得 KEY → 前往出口門', this.totalTreasures, this.totalTreasures), 2000);
    } else {
      this.flashMessage(t('寶物 {0}/{1}', count, this.totalTreasures), 700);
    }
    this.rules.fire('treasure');
    if (this.run.hasKey && count >= this.totalTreasures) this.rules.fire('key');
  }

  pickHeart(hh) {
    if (!hh.active || this.playerDead) return;
    if (this.run.hp >= this.cfg.player.maxHp) return;
    hh.disableBody(true, true);
    this.run.hp += 1;
    this.telemetry.log('heal', { level: this.level, hp: this.run.hp, x: hh.x, y: hh.y });
    this.flashMessage(t('補血 +1'), 700);
    this.rules.fire('heart');
  }

  activateCheckpoint(cp) {
    if (cp.activated || this.playerDead) return;
    cp.activated = true;
    cp.play('checkpoint-on');
    this.activeCheckpoint = { x: cp.x, y: cp.y - 4 };
    this.telemetry.log('checkpoint', { level: this.level, x: cp.x, y: cp.y });
    this.rules.fire('checkpoint');
    this.flashMessage(t('CHECKPOINT　已記錄'), 900);
  }

  /** Reaching the exit door with the key clears the stage. */
  tryDoor() {
    if (this.playerDead || this.ended) return;
    if (!this.run.hasKey) {
      if (this.time.now > this.doorMsgAt) {
        this.doorMsgAt = this.time.now + 1500;
        this.flashMessage(t('門鎖住了：要集齊 {0} 個寶物（{1}/{2}）', this.totalTreasures, this.run.collected.size, this.totalTreasures), 1400);
      }
      return;
    }
    this.finishRun('clear');
  }

  touchEnemy(e) {
    if (this.playerDead || !e.active) return;
    const p = this.player;
    if (this.time.now < this.starUntil) {
      this.damageEnemy(e, 99, 'star');
      return;
    }
    const stomping = this.attackMode() === 'stomp' && p.body.velocity.y > 0 && p.body.bottom <= e.body.top + 12;
    if (stomping) {
      this.damageEnemy(e, this.cfg.player.attackPower, 'stomp');
      p.setVelocityY(-this.jumpPower() * 0.6);
      this.stompGraceUntil = this.time.now + 200;
      return;
    }
    this.hurtPlayer(`${e.kind}_enemy`);
  }

  damageEnemy(e, dmg, by) {
    if (!e.active || this.time.now < (e.hitUntil || 0)) return;
    e.hitUntil = this.time.now + 200;
    e.hp -= dmg;
    e.setTintFill(0xffffff);
    this.time.delayedCall(80, () => e.active && e.clearTint());
    if (e.hp <= 0) {
      this.telemetry.log('enemy_defeated', { level: this.level, kind: e.kind, by, x: e.x, y: e.y });
      e.disableBody(true, true);
      this.rules.fire('defeat', { what: KIND_CODE[e.kind] });
    }
  }

  hurtPlayer(cause) {
    const now = this.time.now;
    if (this.playerDead || this.ended || now < this.invulnUntil || now < this.stompGraceUntil || now < this.starUntil) return;
    this.run.hp -= 1;
    this.telemetry.log('damage', { level: this.level, cause, hp: this.run.hp, x: this.player.x, y: this.player.y });
    if (this.run.hp <= 0) {
      this.killPlayer(cause);
      return;
    }
    this.invulnUntil = now + Math.max(MIN_IFRAMES, this.cfg.player.iframes) * 1000;
    this.knockbackUntil = now + 180;
    this.player.setVelocity(-this.facing * 180, -260);
    this.cameras.main.shake(100, 0.004);
    this.rules.fire('hurt', { cause });
  }

  killPlayer(cause) {
    if (this.playerDead || this.ended) return;
    this.playerDead = true;
    const p = this.player;
    this.telemetry.log('death', {
      level: this.level,
      cause,
      x: p.x,
      y: Math.min(p.y, this.worldH),
      livesBefore: this.run.lives,
    });
    this.telemetry.routeEnd('death', p.x, Math.min(p.y, this.worldH));
    p.setVelocity(0, 0);
    p.body.enable = false;
    this.starUntil = 0;
    this.starTinted = false;
    p.setTint(0x555555);
    this.tweens.add({ targets: p, alpha: 0, duration: 500 });
    if (this.run.lives !== -1) this.run.lives -= 1;
    this.rules.fire('death');
    if (this.run.lives === 0) {
      this.time.delayedCall(700, () => this.finishRun('gameover'));
      return;
    }
    this.time.delayedCall(800, () => this.respawn());
  }

  respawn() {
    if (this.ended) return;
    const cfg = this.cfg.player;
    let mode = cfg.respawn;
    let pos = this.spawn;
    if (mode === 'checkpoint') {
      if (this.activeCheckpoint) pos = this.activeCheckpoint;
      else mode = 'start';
    } else if (mode === 'inplace') {
      pos = this.lastSafe;
    }

    if (cfg.treasureOnDeath === 'drop' && this.run.collected.size > 0) {
      const lost = this.run.collected.size;
      this.run.collected.clear();
      this.run.hasKey = false;
      for (const t of this.treasures.getChildren()) if (!t.active) t.enableBody(false, 0, 0, true, true);
      if (this.door) this.door.play('door-locked');
      this.telemetry.log('treasure_drop', { level: this.level, count: lost });
      this.flashMessage(t('死亡懲罰：{0} 個寶物全部掉回原位', lost), 1800);
    }

    const p = this.player;
    this.tweens.killTweensOf(p);
    this.resetPlayerMods(true); // transformations end with the life
    p.body.enable = true;
    p.body.reset(pos.x, pos.y);
    p.clearTint();
    p.setAlpha(1);
    this.run.hp = cfg.maxHp;
    this.playerDead = false;
    this.invulnUntil = this.time.now + 1500;
    this.enemyBullets.clear(true, true);
    this.telemetry.log('respawn', { level: this.level, mode, x: pos.x, y: pos.y });
    this.telemetry.routeStart('respawn', pos.x, pos.y);
    this.rules.fire('respawn');
  }

  /** outcome: 'clear' | 'gameover' */
  finishRun(outcome) {
    if (this.ended) return;
    this.ended = true;
    if (outcome === 'clear') {
      this.telemetry.log('level_complete', { level: this.level, time: +(this.telemetry.now() - this.levelStartedAt).toFixed(2) });
      this.telemetry.sample(this.player.x, this.player.y, true); // last route point at the exit door
    }
    this.telemetry.end(outcome);
    const session = this.telemetry.session;
    this.game.events.emit('run-ended', session, { toResult: true });
    this.physics.pause();
    this.time.delayedCall(250, () => this.scene.start('End', { session }));
  }

  flashMessage(text, ms = 1200) {
    toast(text, ms + 300);
  }
}
