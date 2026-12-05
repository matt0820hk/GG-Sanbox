// Result screen after a playthrough: the "Dynamics" evidence for the designer.
// All of it is HTML in the overlay: the summary card and the map (src/ui/mapCanvas.js) with the route (one colour
// per life), stops and deaths, plus a "播放路線" replay (v0.7).

import Phaser from 'phaser';
import { afterPlatformPlay, flushOutbox, COMMENT_MAX } from '../platform/store.js';
import { state, restartRun, backToEdit } from '../state.js';
import { DEFAULT_LEVELS } from '../levels.js';
import { BG_COLOR, fmtTime } from './PlayScene.js';
import { h, addToOverlay, clearOverlay } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { STOP_SECONDS } from '../route.js';
import { createMapCanvas, drawMap, runData } from '../ui/mapCanvas.js';
import { createTowerCanvas, drawTower, towerRunData } from '../tower/towerMap.js';

export const CAUSE_LABELS = {
  spikes: '尖刺',
  pit: '跌落深坑',
  flying_enemy: '飛行怪',
  walking_enemy: '地面怪',
  flying_bullet: '飛行怪子彈',
  walking_bullet: '地面怪子彈',
  rule: '規則卡',
};

const MAP_SCALE = 10; // game pixels per tile on the result map (80 × 17 tiles → 800 × 170)

export class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  init(data) {
    this.session = data.session;
  }

  create() {
    const s = this.session;
    const peer = s.mode === 'peer';
    this.cameras.main.setBackgroundColor(BG_COLOR);
    this.tower = s.gameMode === 'tower';
    addToOverlay(this.tower ? this.towerCard(s) : this.platformCard(s), 'End');
    this.buildBar(s, peer);
  }

  /** 2D platform: summary, route and death map. */
  platformCard(s) {
    const sum = s.summary;
    const clear = sum.outcome === 'clear';
    const peer = s.mode === 'peer';
    this.rows = (s.levels && s.levels[1]) || DEFAULT_LEVELS[1];
    this.run = runData(s);
    const hasRoute = this.run.segments.length > 0;
    this.mapCanvas = createMapCanvas(this.rows, MAP_SCALE, 'end-map');
    this.drawRoute(Infinity);

    const causes = Object.entries(sum.deathCauses)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `${CAUSE_LABELS[c] || c} ×${n}`)
      .join('、') || '—';
    const pill = (label, value) => h('span', { class: 'pill-badge' }, h('span', { class: 'muted' }, label), ' ', h('b', {}, value));

    this.timeLabel = h('span', { class: 'end-replay-time' });
    const tools = hasRoute
      ? h(
          'div',
          { class: 'end-map-tools' },
          this.timeLabel,
          h('button', { class: 'btn small', onclick: () => this.playRoute() }, h('span', { html: icon('player-play', 14) }), '播放路線'),
        )
      : null;

    const card = h(
      'div',
      { class: 'end-card' },
      h('div', { class: `end-title${clear ? ' clear' : ''}` }, clear ? 'STAGE CLEAR' : 'GAME OVER'),
      h('div', { class: 'end-sub' }, clear ? '通關' : '命數用完'),
      h(
        'div',
        { class: 'end-stats' },
        pill('設計', `v${s.designVersion}`),
        s.platformEntry ? pill('作品平台', `${s.designerId} 的作品`) : null,
        pill(peer ? '同學試玩' : '自己試', peer ? s.testerId : s.designerId || '—'),
        pill('總時間', fmtTime(sum.totalTime)),
        pill('死亡', `${sum.deaths} 次`),
        pill('寶物', `${sum.maxTreasures}/8`),
        pill('擊倒小怪', String(sum.enemiesDefeated)),
        sum.furthestCol == null ? null : pill('最遠', `第 ${sum.furthestCol} 格`),
      ),
      h('div', { class: 'end-causes' }, `死因：${causes}`),
      h('div', { class: 'end-map-label' }, hasRoute ? '路線及死亡地圖' : '死亡地圖'),
      tools,
      this.mapCanvas,
      h(
        'div',
        { class: 'end-legend' },
        hasRoute ? [h('span', { class: 'lg lg-route' }), `路線（${this.run.segments.length} 條命，每條一種顏色）`] : null,
        hasRoute ? [h('span', { class: 'lg lg-stop' }), `停留 ${STOP_SECONDS} 秒以上 ${this.run.stops.length} 處`] : null,
        h('span', { class: 'lg lg-death' }), `死亡 ${this.run.deaths.length} 次`,
        h('span', { class: 'lg lg-treasure' }), '寶物',
        h('span', { class: 'lg lg-door' }), '出口門',
      ),
    );
    return card;
  }

  /** 魔塔 (D-035): summary, and every floor with the route, stops and the monsters the hero could not beat. */
  towerCard(s) {
    const sum = s.summary;
    const peer = s.mode === 'peer';
    const goal = s.config && s.config.game && s.config.game.goal === 'boss' ? '打倒魔王' : '到達出口';
    this.levels = s.levels;
    this.run = towerRunData(s);
    const n = Object.keys(s.levels).length;
    this.mapOpts = n <= 5 ? { scale: 14, perRow: 5, gap: 10 } : { scale: 10, perRow: 5, gap: 8 };
    this.mapCanvas = createTowerCanvas(s.levels, this.mapOpts, 'tw-end-map');
    this.drawRoute(Infinity);
    const pill = (label, value) => h('span', { class: 'pill-badge' }, h('span', { class: 'muted' }, label), ' ', h('b', {}, value));
    const hero = sum.hero;
    const refusedBy = Object.entries(sum.refusedBy || {})
      .map(([k, c]) => `${{ jelly: '果凍怪', bat: '蝙蝠', golem: '石像兵', boss: '魔王' }[k] || k} ×${c}`)
      .join('、');
    this.timeLabel = h('span', { class: 'end-replay-time' });
    return h(
      'div',
      { class: 'tw-end-card' },
      h('div', { class: `end-title${sum.outcome === 'clear' ? ' clear' : ' tw-quit'}` }, sum.outcome === 'clear' ? 'TOWER CLEAR' : '試玩結束'),
      h('div', { class: 'end-sub' }, sum.outcome === 'clear' ? `通關：${goal}` : `未通關（通關條件：${goal}）`),
      h(
        'div',
        { class: 'end-stats' },
        pill('魔塔', `v${s.designVersion}`),
        s.platformEntry ? pill('作品平台', `${s.designerId} 的作品`) : null,
        pill(peer ? '同學試玩' : '自己試', peer ? s.testerId : s.designerId || '—'),
        pill('總時間', fmtTime(sum.totalTime)),
        pill('最高', `第 ${sum.topFloor} 層`),
        pill('戰鬥', `${sum.fights} 次`),
        pill('打不過', `${sum.refused} 次`),
        pill('開門', `${sum.doors} 道`),
        hero ? pill('最後', `HP ${hero.hp}・攻 ${hero.atk}・防 ${hero.def}`) : null,
      ),
      h('div', { class: 'end-causes' }, refusedBy ? `打不過的怪物：${refusedBy}` : '沒有碰到打不過的怪物'),
      h(
        'div',
        { class: 'tw-end-tools' },
        h('span', { class: 'muted' }, '路線地圖（每層）'),
        h('span', { class: 'spacer' }),
        this.timeLabel,
        this.run.segments.length ? h('button', { class: 'btn small', onclick: () => this.playRoute() }, h('span', { html: icon('player-play', 14) }), '播放路線') : null,
      ),
      this.mapCanvas,
      h(
        'div',
        { class: 'end-legend tw-legend' },
        h('span', { class: 'lg lg-route' }), '路線',
        h('span', { class: 'lg lg-stop' }), `停留 ${STOP_SECONDS} 秒以上 ${this.run.stops.length} 處`,
        h('span', { class: 'lg tw-lg-x' }, '×'), '打不過',
      ),
    );
  }

  /** Bottom bar: play again / back, and after a 作品平台 play the like and the guided comment. */
  buildBar(s, peer) {
    // 作品平台 (D-033): the player may like the work and leave a guided comment for the designer
    // (course v2: 「給一項具體回饋」: what I saw + one change to try). Both are sent after the playtest itself.
    // Leaving = 回到作品平台.
    const platform = !!s.platformEntry;
    const likedBefore = !!(state.run && state.run.platformLiked);
    let liked = likedBefore;
    let likeBtn = null;
    let sawEl = null;
    let suggestEl = null;
    if (platform) {
      const field = (label, ph, title) => h('input', { type: 'text', class: 'pill-input end-comment', maxlength: COMMENT_MAX, placeholder: ph, title, 'aria-label': label });
      const tower = s.gameMode === 'tower';
      sawEl = field('我玩到', `我玩到…（給 ${s.designerId}，可略過）`, tower ? '例如：2F 的石像兵一直打不過' : '例如：第 30 格一直跌落深坑');
      suggestEl = field('我建議', '我建議…（可略過）', tower ? '例如：把藍寶石放早一點' : '例如：把尖刺移後兩格');
      const paint = () => {
        likeBtn.classList.toggle('on', liked);
        likeBtn.setAttribute('aria-pressed', String(liked));
        likeBtn.firstChild.innerHTML = icon(liked ? 'heart-filled' : 'heart', 16);
      };
      likeBtn = h('button', { class: 'btn like', title: '讚好這個作品', onclick: () => ((liked = !liked), paint()) }, h('span', {}), '讚');
      paint();
    }
    const leave = () => {
      if (platform) {
        afterPlatformPlay({
          entry: { id: s.platformEntry, designerId: s.designerId, version: s.designVersion },
          me: s.testerId,
          like: liked !== likedBefore ? liked : null,
          saw: sawEl.value,
          suggest: suggestEl.value,
        });
        flushOutbox();
      }
      backToEdit(this.game);
    };
    const bar = h(
      'div',
      { class: 'end-bar' },
      peer ? null : h('button', { class: 'btn', onclick: () => restartRun(this.game) }, h('span', { html: icon('player-play', 16) }), '再玩一次（R）'),
      likeBtn,
      sawEl,
      suggestEl,
      h(
        'button',
        { class: 'btn primary', onclick: leave },
        h('span', { html: icon(platform ? 'layout-grid' : 'pencil', 16) }),
        platform ? '回到作品平台（E）' : peer ? '試玩完畢，回到設計（E）' : '回到設計（E）',
      ),
    );
    addToOverlay(bar, 'End');
    this.events.once('shutdown', () => clearOverlay('End'));

    const keys = this.input.keyboard.addKeys({ r: 'R', space: 'SPACE', e: 'E' }, false);
    if (!peer) {
      keys.r.once('down', () => restartRun(this.game));
      keys.space.once('down', () => restartRun(this.game));
    }
    keys.e.once('down', leave);
  }

  /** Map with everything up to time tMax (Infinity = the whole run). */
  drawRoute(tMax) {
    if (this.tower) drawTower(this.mapCanvas, { levels: this.levels, ...this.mapOpts, runs: [this.run], tMax });
    else drawMap(this.mapCanvas, { rows: this.rows, scale: MAP_SCALE, runs: [this.run], tMax });
  }

  /** Replay the route on the map, faster than real time (3–12 s in total). */
  playRoute() {
    if (this.replay) this.replay.stop();
    const total = this.run.endT;
    if (!total) return;
    const ms = Phaser.Math.Clamp(total / 6, 3, 12) * 1000;
    const label = this.timeLabel;
    this.replay = this.tweens.addCounter({
      from: 0,
      to: total,
      duration: ms,
      onUpdate: (tw) => {
        const t = tw.getValue();
        this.drawRoute(t);
        label.textContent = `${fmtTime(t)} / ${fmtTime(total)}`;
      },
      onComplete: () => {
        this.replay = null;
        this.drawRoute(Infinity);
        label.textContent = '';
      },
    });
  }
}
