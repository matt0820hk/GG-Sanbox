// Minor enemies (AT4 level 1 has one flying and one walking type).
// Behaviour is fully driven by config.flying / config.walking so students can change it from the panel.

import Phaser from 'phaser';

const PATROL_RANGE = 96; // px either side of the spawn point for flying patrol

export function createEnemy(scene, ch, x, y) {
  const flying = ch === 'F';
  const c = scene.cfg[flying ? 'flying' : 'walking'];
  const e = scene.enemies.create(x, y, flying ? 'flyer' : 'walker');
  e.kind = flying ? 'flying' : 'walking';
  e.ecfg = c;
  e.hp = c.hp;
  e.home = { x, y };
  e.dir = -1;
  e.speedMul = 1;
  e.wave = Math.random() * 1000;
  e.nextShot = scene.time.now + 1000 + Math.random() * 1000;
  e.nextJump = scene.time.now + 1000 + Math.random() * 1000;
  e.nextRandom = scene.time.now + 1000;
  if (flying) {
    e.body.setAllowGravity(false);
    e.body.setSize(22, 16);
  } else {
    e.body.setSize(24, 22).setOffset(2, 2);
  }
  e.play({ key: flying ? 'flyer-fly' : 'walker-walk', startFrame: Phaser.Math.Between(0, 1) });
  return e;
}

export function updateEnemy(scene, e, time, delta) {
  if (!e.active) return;
  // 'freeze' rule action: hold still (tinted, animation paused) until scene.freezeUntil.
  if (time < (scene.freezeUntil || 0)) {
    e.setVelocityX(0);
    if (e.kind === 'flying') e.setVelocityY(0);
    if (!e.frozen) {
      e.frozen = true;
      e.setTint(0x7fd6ff);
      e.anims.pause();
    }
    return;
  }
  if (e.frozen) {
    e.frozen = false;
    e.clearTint();
    e.anims.resume();
  }
  const c = e.ecfg;
  const p = scene.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const dist = Math.hypot(dx, dy);
  const playerAlive = !scene.playerDead;

  // "Randomness" mechanic: unpredictable direction / speed changes.
  if (c.randomness > 0 && time > e.nextRandom) {
    e.nextRandom = time + 1000;
    if (Math.random() * 100 < c.randomness) {
      if (Math.random() < 0.5) e.dir *= -1;
      e.speedMul = Phaser.Math.FloatBetween(0.5, 1.7);
    }
  }
  const sp = c.speed * e.speedMul * ((scene.ruleSpeed && scene.ruleSpeed[e.kind]) || 1); // 'speed' rule action

  if (e.kind === 'flying') {
    if (c.movement === 'chase' && dist < 320 && playerAlive) {
      const a = Math.atan2(dy, dx);
      e.setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
      e.dir = Math.sign(dx) || e.dir;
    } else {
      if (e.x < e.home.x - PATROL_RANGE) e.dir = 1;
      else if (e.x > e.home.x + PATROL_RANGE) e.dir = -1;
      e.setVelocityX(sp * e.dir);
      if (c.movement === 'wave') {
        e.wave += delta;
        const targetY = e.home.y + Math.sin(e.wave / 380) * 48;
        e.setVelocityY((targetY - e.y) * 4);
      } else {
        e.setVelocityY((e.home.y - e.y) * 2); // drift back to patrol height (after chasing)
      }
    }
  } else {
    const onGround = e.body.blocked.down;
    let charging = false;
    if (c.movement === 'charge' && playerAlive && Math.abs(dx) < 260 && Math.abs(dy) < 48) {
      e.dir = Math.sign(dx) || e.dir;
      charging = true;
    }
    if (e.body.blocked.left) e.dir = 1;
    else if (e.body.blocked.right) e.dir = -1;
    let vx = sp * (charging ? 2.5 : 1) * e.dir;
    if (onGround) {
      const aheadX = e.dir > 0 ? e.body.right + 2 : e.body.left - 2;
      if (!scene.isSolidPx(aheadX, e.body.bottom + 4)) {
        if (charging) vx = 0; // stop at the edge instead of falling
        else {
          e.dir *= -1;
          vx = -vx;
        }
      }
    }
    e.setVelocityX(vx);
    if (c.movement === 'jump' && onGround && time > e.nextJump) {
      e.nextJump = time + 1600 + Math.random() * 900;
      e.setVelocityY(-430);
    }
  }
  e.setFlipX(e.dir > 0);

  if (c.attack === 'shoot' && playerAlive && time > e.nextShot && dist < 420) {
    e.nextShot = time + 2200;
    if (e.kind === 'flying') {
      const a = Math.atan2(dy, dx);
      scene.fireEnemyBullet(e.x, e.y, Math.cos(a) * 220, Math.sin(a) * 220, 'enemyBullet', 'flying_bullet', e);
    } else {
      scene.fireEnemyBullet(e.x, e.y - 2, (Math.sign(dx) || e.dir) * 240, 0, 'enemyBullet', 'walking_bullet', e);
    }
  }
}
