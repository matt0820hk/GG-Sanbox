// AT4 level 2 boss. A small state machine driven by config.boss:
//   idle -> windup (telegraph) -> pattern (charge | jump | shoot | summon) -> recover -> idle
// "recover" is the vulnerable window when weakness === 'afterAttack'.

import Phaser from 'phaser';
import { state } from './state.js';
import { createEnemy } from './enemies.js';

const ALL_PATTERNS = ['charge', 'jump', 'shoot', 'summon'];

export class Boss {
  constructor(scene, x, y) {
    this.scene = scene;
    this.c = scene.cfg.boss;
    this.maxHp = this.c.hp;
    this.hp = state.run.bossHp ?? this.maxHp;
    this.spawn = { x, y };
    this.sprite = scene.physics.add.sprite(x, y, 'boss');
    this.sprite.setCollideWorldBounds(true);
    this.sprite.body.setSize(56, 58).setOffset(4, 6);
    this.sprite.bossRef = this;
    this.phase2 = this.c.phase !== 'none' && this.hp <= this.maxHp / 2;
    this.defeated = false;
    this.patternIndex = 0;
    this.setState('idle', 1500);
  }

  get patterns() {
    const chosen = this.c.patterns && this.c.patterns.length ? this.c.patterns : ['charge'];
    if (this.phase2 && this.c.phase === 'switch') {
      const others = ALL_PATTERNS.filter((p) => !chosen.includes(p));
      return others.length ? others : ALL_PATTERNS;
    }
    return chosen;
  }

  get speedMul() {
    return this.phase2 && this.c.phase === 'speedUp' ? 1.5 : 1;
  }

  get vulnerable() {
    return this.c.weakness !== 'afterAttack' || this.state === 'recover';
  }

  setState(name, durationMs) {
    this.state = name;
    this.stateUntil = this.scene.time.now + (durationMs ?? 0);
  }

  update(time) {
    if (this.defeated) return;
    const s = this.sprite;
    const p = this.scene.player;
    const onGround = s.body.blocked.down;

    switch (this.state) {
      case 'idle':
        s.setVelocityX(0);
        s.setFlipX(p.x > s.x);
        if (time > this.stateUntil && !this.scene.playerDead) {
          this.nextPattern = this.patterns[this.patternIndex++ % this.patterns.length];
          this.setState('windup', 450 / this.speedMul);
        }
        break;
      case 'windup':
        s.setTint(Math.floor(time / 80) % 2 ? 0xffffff : 0xffab91);
        if (time > this.stateUntil) {
          s.clearTint();
          this.execute(this.nextPattern, time);
        }
        break;
      case 'charge':
        if (s.body.blocked.left || s.body.blocked.right || time > this.stateUntil) this.recover();
        break;
      case 'jump':
        if (onGround && time > this.jumpStart + 250) {
          this.shockwave();
          this.recover();
        }
        break;
      case 'shoot':
      case 'summon':
        if (time > this.stateUntil) this.recover();
        break;
      case 'recover':
        s.setVelocityX(0);
        if (this.c.weakness === 'afterAttack') s.setTint(0xfff59d);
        if (time > this.stateUntil) {
          s.clearTint();
          this.setState('idle', 900 / this.speedMul);
        }
        break;
      default:
        break;
    }
  }

  execute(pattern, time) {
    const s = this.sprite;
    const p = this.scene.player;
    const m = this.speedMul;
    const dir = Math.sign(p.x - s.x) || -1;
    if (pattern === 'charge') {
      s.setVelocityX(dir * 360 * m);
      this.setState('charge', 2200);
    } else if (pattern === 'jump') {
      s.setVelocity(Phaser.Math.Clamp((p.x - s.x) * 1.1, -320, 320) * m, -640);
      this.jumpStart = time;
      this.setState('jump', 3000);
    } else if (pattern === 'shoot') {
      const base = Math.atan2(p.y - s.y, p.x - s.x);
      for (let i = -2; i <= 2; i++) {
        const a = base + i * 0.18;
        this.scene.fireEnemyBullet(s.x, s.y - 6, Math.cos(a) * 250 * m, Math.sin(a) * 250 * m, 'enemyBullet', 'boss_bullet');
      }
      this.setState('shoot', 650);
    } else if (pattern === 'summon') {
      const alive = this.scene.enemies.getChildren().filter((e) => e.active).length;
      for (let i = 0; i < Math.min(2, 3 - alive); i++) {
        const e = createEnemy(this.scene, 'W', s.x + (i ? 40 : -40), s.y - 20);
        e.summoned = true;
      }
      this.setState('summon', 700);
    }
    this.scene.telemetry.log('boss_pattern', { level: 2, pattern });
  }

  recover() {
    this.sprite.setVelocityX(0);
    this.setState('recover', 1300 / this.speedMul);
  }

  shockwave() {
    const s = this.sprite;
    const y = s.body.bottom - 6;
    this.scene.fireEnemyBullet(s.x - 34, y, -230 * this.speedMul, 0, 'shock', 'boss_shockwave');
    this.scene.fireEnemyBullet(s.x + 34, y, 230 * this.speedMul, 0, 'shock', 'boss_shockwave');
    this.scene.cameras.main.shake(150, 0.006);
  }

  /**
   * Try to damage the boss. source: 'stomp' | 'melee' | 'shoot'. hitY = world y of the hit.
   * Returns true if damage was dealt (false = blocked by the weakness rule).
   */
  takeHit(dmg, source, hitY) {
    if (this.defeated) return false;
    const s = this.sprite;
    let blocked = null;
    if (!this.vulnerable) blocked = 'not_recovering';
    else if (this.c.weakness === 'head' && source !== 'stomp' && hitY > s.body.top + s.body.height * 0.35) blocked = 'not_head';
    if (blocked) {
      this.scene.telemetry.log('boss_blocked', { level: 2, source, reason: blocked });
      this.scene.flashMessage(blocked === 'not_head' ? '打唔入！要打頭部' : '打唔入！等佢攻擊完停低先打', 900);
      return false;
    }
    this.hp = Math.max(0, this.hp - dmg);
    state.run.bossHp = this.hp;
    s.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => s.active && s.clearTint());
    this.scene.telemetry.log('boss_hit', { level: 2, source, hp: this.hp });
    if (!this.phase2 && this.c.phase !== 'none' && this.hp <= this.maxHp / 2 && this.hp > 0) {
      this.phase2 = true;
      this.scene.telemetry.log('boss_phase2', { level: 2 });
      this.scene.flashMessage(this.c.phase === 'speedUp' ? 'Boss 進入第二階段：加速！' : 'Boss 進入第二階段：轉換攻擊！', 1400);
    }
    if (this.hp <= 0) this.defeat();
    return true;
  }

  /** Called when the player dies in the boss room. Applies the "mercy" (feedback loop) rule. */
  onPlayerDeath() {
    if (this.defeated) return;
    const mercy = this.c.mercy;
    if (mercy === 'none') {
      this.hp = this.maxHp;
      this.phase2 = false;
    } else if (mercy === 'weaken') {
      this.hp = Math.max(1, this.hp - Math.ceil(this.maxHp * 0.2));
    }
    state.run.bossHp = this.hp;
    this.sprite.clearTint();
    this.sprite.setVelocity(0, 0);
    this.sprite.setPosition(this.spawn.x, this.spawn.y);
    this.setState('idle', 1500);
    this.scene.telemetry.log('boss_reset', { level: 2, mercy, hp: this.hp });
  }

  defeat() {
    this.defeated = true;
    const s = this.sprite;
    s.setVelocity(0, 0);
    s.body.enable = false;
    this.scene.tweens.add({ targets: s, alpha: 0, angle: 20, duration: 900 });
    this.scene.time.delayedCall(1000, () => this.scene.finishRun('clear'));
  }
}
