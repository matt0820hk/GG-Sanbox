// Runtime for rule cards during a playtest (D-030, v2: D-031).
// PlayScene calls fire(moment, info) when something happens, and update(time) every frame. update() also creates
// the frame-based moments ('reach', 'every', 'press') and fires rules whose state conditions have just become true.
// A rule fires on the rising edge of its conditions, never every frame (see src/rules/vocab.js).
// Every firing is logged to telemetry as 'rule_fired' — evidence of whether a student's rule ever happened.

import Phaser from 'phaser';
import { createEnemy } from '../enemies.js';
import { TILE } from '../levels.js';
import { toast } from '../ui/overlay.js';
import { ROW_UI } from '../ui/bubbles.js';
import { COND, validateRule, migrateRule } from './vocab.js';
import { t } from '../i18n.js';

const ESPEED = { slow: 0.5, normal: 1, fast: 1.6 };
const KINDS = { F: ['flying'], W: ['walking'], all: ['flying', 'walking'] };
const KIND_CODE = { flying: 'F', walking: 'W' };
const CAUSE_ENEMY = { flying_enemy: 'F', flying_bullet: 'F', walking_enemy: 'W', walking_bullet: 'W' };
const BOUNCE = { low: 0.6, mid: 0.85, high: 1.1 }; // × current jump power
const MAX_SPAWNED = 8; // safety cap for enemies created by rules in one playthrough
const MAX_DEPTH = 3; // a rule's effects may trigger other rules (e.g. 主角死亡 → 「如果主角死亡」), but not endlessly
const COUNTER_MAX = 99;

// 「接觸」 (D-046): which physics object or group holds each kind, and whether an object is of that kind.
const TOUCH_GROUP = {
  player: (s) => s.player,
  enemy: (s) => s.enemies,
  F: (s) => s.enemies,
  W: (s) => s.enemies,
  R: (s) => s.switches,
  B: (s) => s.switches,
  Y: (s) => s.switches,
  T: (s) => s.treasures,
  H: (s) => s.hearts,
  C: (s) => s.checkpoints,
  '^': (s) => s.spikes,
  D: (s) => s.door,
};
const TOUCH_IS = {
  player: (s, o) => o === s.player,
  enemy: (s, o) => !!o.kind && s.enemies.contains(o),
  F: (s, o) => o.kind === 'flying' && s.enemies.contains(o),
  W: (s, o) => o.kind === 'walking' && s.enemies.contains(o),
  R: (s, o) => o.switchColor === 'R',
  B: (s, o) => o.switchColor === 'B',
  Y: (s, o) => o.switchColor === 'Y',
  T: (s, o) => s.treasures.contains(o),
  H: (s, o) => s.hearts.contains(o),
  C: (s, o) => s.checkpoints.contains(o),
  '^': (s, o) => s.spikes.contains(o),
  D: (s, o) => o === s.door,
};

/** Scale a sprite (and its physics body) while keeping its feet where they are. */
export function resizeKeepFeet(obj, scale) {
  const bottom = obj.body.bottom;
  const v = { x: obj.body.velocity.x, y: obj.body.velocity.y };
  obj.setScale(scale);
  obj.body.updateFromGameObject();
  const y = obj.y - (obj.body.bottom - bottom);
  obj.body.reset(obj.x, y);
  obj.body.setVelocity(v.x, v.y);
}

export class RuleEngine {
  constructor(scene, rules) {
    this.scene = scene;
    this.items = (rules || [])
      .map(migrateRule)
      .map((r, i) => ({ r, index: i + 1, fired: 0, last: false }))
      .filter((x) => x.r && x.r.enabled && !validateRule(x.r));
    this.spawned = 0;
    this.depth = 0;
    this.deaths = 0;
    this.counters = { score: 0, energy: 0 };
    const conds = (id) => this.items.flatMap((x) => x.r.if.filter((c) => c.id === id));
    this.reach = new Map(conds('reach').map((c) => [c.col, true])); // col → armed
    this.every = new Map(conds('every').map((c) => [c.seconds, 0])); // seconds → next time (ms)
    this.keys = new Set(conds('press').map((c) => c.key));
    this.usesCounters = this.items.some((x) => x.r.if.some((c) => c.id === 'counter') || x.r.then.some((e) => e.id === 'counter'));
    this.watchTouches(conds('touch'));
  }

  /**
   * 「接觸」: a physics overlap for each touch the rules ask about. The moment is when a mover STARTS touching that kind
   * (walking along a row of spikes is one touch; stepping off and on again is a new one). Overlaps are collected over
   * one physics step and compared at its end. PlayScene creates the engine before its own colliders, so a treasure or
   * heart is seen in the step it is picked up.
   */
  watchTouches(list) {
    const s = this.scene;
    const sigs = [...new Map(list.map((c) => [`${c.who}>${c.what}`, c])).entries()];
    if (!sigs.length) return;
    const ids = new WeakMap();
    let next = 1;
    const idOf = (o) => {
      if (!ids.has(o)) ids.set(o, next++);
      return ids.get(o);
    };
    let now = new Set();
    let prev = new Set();
    for (const [sig, c] of sigs) {
      const a = TOUCH_GROUP[c.who] && TOUCH_GROUP[c.who](s);
      const b = TOUCH_GROUP[c.what] && TOUCH_GROUP[c.what](s);
      if (!a || !b) continue; // e.g. no exit door
      const isWho = (o) => TOUCH_IS[c.who](s, o);
      const isWhat = (o) => TOUCH_IS[c.what](s, o);
      s.physics.add.overlap(a, b, (x, y) => {
        const [mover, thing] = isWho(x) && isWhat(y) ? [x, y] : [y, x];
        if (mover === thing || !isWho(mover) || !isWhat(thing)) return;
        now.add(`${sig}|${idOf(mover)}`);
      });
    }
    const onStep = () => {
      const started = new Set();
      for (const k of now) if (!prev.has(k)) started.add(k.slice(0, k.lastIndexOf('|')));
      prev = now;
      now = new Set();
      for (const sig of started) this.fire('touch', { sig });
    };
    // keep the world itself: at shutdown Phaser's physics plugin has already set s.physics.world to null, and a throw
    // here would stop the scene's other shutdown handlers (its HUD would stay on screen)
    const world = s.physics.world;
    world.on('worldstep', onStep);
    s.events.once('shutdown', () => world.off('worldstep', onStep));
  }

  get active() {
    return this.items.length > 0;
  }

  start() {
    this.fire('start');
  }

  update(time) {
    const s = this.scene;
    if (!this.active || s.ended || s.playerDead) return;
    const col = Math.floor(s.player.x / TILE);
    // 'reach' fires when the player crosses the column (re-armed after walking back 2+ tiles).
    for (const [c, armed] of this.reach) {
      if (armed && col >= c) {
        this.reach.set(c, false);
        this.fire('reach', { col: c });
      } else if (!armed && col < c - 2) {
        this.reach.set(c, true);
      }
    }
    for (const [sec, next] of this.every) {
      // Timers start on the first frame: the scene clock in create() is not the update() clock.
      if (next === 0) this.every.set(sec, time + sec * 1000);
      else if (time >= next) {
        this.every.set(sec, time + sec * 1000);
        this.fire('every', { seconds: sec });
      }
    }
    for (const k of this.keys) if (s.pressed && s.pressed.has(k)) this.fire('press', { key: k });
    // State conditions: fire when the rule turns from false to true.
    for (const x of this.items) {
      if (s.ended || s.playerDead) return;
      const now = this.evaluate(x.r, null);
      if (now && !x.last) this.tryFire(x, 'state');
      x.last = now;
    }
  }

  /** A moment happened. info: { cause } for hurt, { what } for defeat, { col } / { seconds } / { key } for frame moments, { sig } for touch. */
  fire(id, info = {}) {
    if (!this.active || this.scene.ended) return;
    if (id === 'death') this.deaths += 1;
    const m = { id, ...info };
    for (const x of this.items) {
      if (this.scene.ended) return;
      if (!x.r.if.some((c) => c.id === id)) continue;
      if (this.evaluate(x.r, m)) {
        this.tryFire(x, id);
        x.last = this.evaluate(x.r, null); // so an 或 rule does not fire again for the same change on the next frame
      }
    }
  }

  evaluate(r, moment) {
    const res = r.if.map((c) => this.test(c, moment));
    return r.match === 'any' ? res.some(Boolean) : res.every(Boolean);
  }

  test(c, m) {
    const def = COND[c.id];
    if (!def) return false;
    if (def.kind === 'moment') {
      if (!m || m.id !== c.id) return false;
      switch (c.id) {
        case 'press':
          return m.key === c.key;
        case 'hurt':
          return c.by === 'any' || (c.by === 'spikes' ? m.cause === 'spikes' : CAUSE_ENEMY[m.cause] === c.by);
        case 'defeat':
          return c.what === 'any' || m.what === c.what;
        case 'reach':
          return m.col === c.col;
        case 'every':
          return m.seconds === c.seconds;
        case 'touch':
          return m.sig === `${c.who}>${c.what}`;
        default:
          return true;
      }
    }
    const s = this.scene;
    const run = s.run;
    const cmp = (v) => (c.op === '>=' ? v >= c.value : c.op === '<=' ? v <= c.value : v === c.value);
    switch (c.id) {
      case 'treasures':
        return cmp(run.collected.size);
      case 'hp':
        return cmp(run.hp);
      case 'lives':
        return cmp(run.lives === -1 ? 99 : run.lives);
      case 'deaths':
        return cmp(this.deaths);
      case 'time':
        return cmp(s.telemetry.now());
      case 'hasKey':
        return (c.has === 'yes') === run.hasKey;
      case 'counter':
        return cmp(this.counters[c.name]);
      case 'look':
        return s.pmod.look === c.look;
      case 'size':
        return cmp(s.pmod.size);
      case 'where': {
        const col = Math.floor(s.player.x / TILE);
        return c.side === 'right' ? col >= c.col : col < c.col;
      }
      case 'ground': {
        const g = s.player.body.blocked.down || s.player.body.touching.down;
        return c.on === 'ground' ? g : !g;
      }
      case 'enemies':
        return cmp(s.enemies.getChildren().filter((e) => e.active && KINDS[c.who].includes(e.kind)).length);
      default:
        return false;
    }
  }

  tryFire(x, by) {
    if (x.r.once && x.fired > 0) return;
    if (this.depth >= MAX_DEPTH) return;
    x.fired += 1;
    const p = this.scene.player;
    this.scene.telemetry.log('rule_fired', {
      level: 1,
      rule: x.index,
      ruleId: x.r.id,
      event: by, // the moment that fired it, or 'state'
      action: x.r.then[0].id, // first effect (kept from v1)
      actions: x.r.then.map((e) => e.id),
      x: p.x,
      y: p.y,
    });
    this.depth += 1;
    try {
      for (const e of x.r.then) {
        if (this.scene.ended) break;
        this.run(e);
      }
    } finally {
      this.depth -= 1;
    }
  }

  run(e) {
    const s = this.scene;
    switch (e.id) {
      case 'look':
        s.setPlayerLook(e.look);
        break;
      case 'size':
        s.setPlayerSize(e.size);
        break;
      case 'pspeed':
        s.pmod.moveSpeed = ROW_UI['player.moveSpeed'].values[e.level - 1];
        break;
      case 'pjump':
        s.pmod.jumpPower = ROW_UI['player.jumpPower'].values[e.level - 1];
        break;
      case 'pattack':
        s.pmod.attack = e.attack;
        break;
      case 'bounce':
        s.bouncePlayer(BOUNCE[e.power]);
        break;
      case 'star':
        s.starUntil = s.time.now + e.seconds * 1000;
        break;
      case 'hp':
        if (e.amount === '-1') s.ruleDamage();
        else {
          s.run.hp = e.amount === 'full' ? s.cfg.player.maxHp : Math.min(s.cfg.player.maxHp, s.run.hp + 1);
          toast(t('補血！'), 900);
        }
        break;
      case 'life':
        if (s.run.lives !== -1) s.run.lives += 1;
        toast(t('加 1 條命！'), 900);
        break;
      case 'teleport':
        s.teleportPlayer(e.to, e.col);
        break;
      case 'reset':
        s.resetPlayerMods(true);
        break;
      case 'kill':
        s.killPlayer('rule');
        break;
      case 'spawn':
        for (let i = 0; i < e.count && this.spawned < MAX_SPAWNED; i++) {
          const { x, y } = this.spawnPoint(e, i);
          const en = createEnemy(s, e.what, x, y);
          en.fromRule = true;
          const scale = s.ruleEnemySize[en.kind];
          if (scale > 1) resizeKeepFeet(en, scale);
          en.setAlpha(0);
          s.tweens.add({ targets: en, alpha: 1, duration: 300 });
          this.spawned += 1;
        }
        break;
      case 'espeed':
        for (const k of KINDS[e.who]) s.ruleSpeed[k] = ESPEED[e.level];
        break;
      case 'esize':
        for (const k of KINDS[e.who]) s.ruleEnemySize[k] = e.size;
        for (const en of s.enemies.getChildren()) if (en.active && KINDS[e.who].includes(en.kind)) resizeKeepFeet(en, e.size);
        break;
      case 'freeze':
        s.freezeUntil = s.time.now + e.seconds * 1000;
        break;
      case 'eclear':
        for (const en of s.enemies.getChildren().slice()) {
          if (!en.active || !KINDS[e.who].includes(en.kind)) continue;
          en.disableBody(true, true);
        }
        break;
      case 'hint':
        toast(t('提示：{0}', e.text), 2600);
        break;
      case 'glow':
        for (const tr of s.treasures.getChildren()) {
          if (!tr.active) continue;
          s.tweens.add({ targets: tr, scale: 1.6, yoyo: true, repeat: Math.max(1, Math.round(e.seconds * 2) - 1), duration: 250, onComplete: () => tr.setScale(1) });
        }
        break;
      case 'shake':
        s.cameras.main.shake(e.power === 'strong' ? 500 : 250, e.power === 'strong' ? 0.012 : 0.005);
        break;
      case 'counter': {
        const v = this.counters[e.name];
        const next = e.how === 'add' ? v + e.value : e.how === 'sub' ? v - e.value : e.value;
        this.counters[e.name] = Phaser.Math.Clamp(next, 0, COUNTER_MAX);
        break;
      }
      default:
        break;
    }
  }

  spawnPoint(t, i) {
    const s = this.scene;
    const p = s.player;
    const flying = t.what === 'F';
    const worldW = s.lvl.width * TILE;
    let x;
    let y;
    if (t.where === 'door' && s.door) {
      x = s.door.x - 64 - i * 40;
      y = flying ? s.door.y - 110 : s.door.y - 40;
    } else if (t.where === 'col') {
      x = t.col * TILE + 16 + i * 40;
      y = flying ? 6 * TILE : 2 * TILE;
    } else {
      x = p.x + s.facing * (160 + i * 40);
      y = flying ? p.y - 120 : p.y - 60;
    }
    return { x: Phaser.Math.Clamp(x, 16, worldW - 16), y: Phaser.Math.Clamp(y, 40, s.worldH - 60) };
  }
}

export { KIND_CODE };
