// Result screen after a playthrough: the "Dynamics" evidence for the designer.
// All of it is HTML in the overlay: the summary card and the map (src/ui/mapCanvas.js) with the route (one colour
// per life), stops and deaths, plus a "播放路線" replay (v0.7).

import Phaser from 'phaser';
import { attachFeedback, flushOutbox, FEEDBACK_MAX } from '../platform/store.js';
import { restartRun, backToEdit } from '../state.js';
import { DEFAULT_LEVELS } from '../levels.js';
import { BG_COLOR, fmtTime } from './PlayScene.js';
import { h, addToOverlay, clearOverlay } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { STOP_SECONDS } from '../route.js';
import { createMapCanvas, drawMap, runData } from '../ui/mapCanvas.js';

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
    const sum = s.summary;
    const clear = sum.outcome === 'clear';
    const peer = s.mode === 'peer';
    this.cameras.main.setBackgroundColor(BG_COLOR);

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
    addToOverlay(card, 'End');

    // 作品平台: the player may leave one sentence for the designer (course v2: 「給一項具體回饋」), then the
    // session (already in the outbox) is sent. Leaving = 回到作品平台.
    const platform = !!s.platformEntry;
    this.feedbackEl = platform
      ? h('input', { type: 'text', class: 'pill-input end-feedback', maxlength: FEEDBACK_MAX, placeholder: `一句意見給 ${s.designerId}（可以略過）`, 'aria-label': '一句意見' })
      : null;
    const leave = () => {
      if (platform) {
        attachFeedback(s.id, this.feedbackEl.value);
        flushOutbox();
      }
      backToEdit(this.game);
    };
    const bar = h(
      'div',
      { class: 'end-bar' },
      peer ? null : h('button', { class: 'btn', onclick: () => restartRun(this.game) }, h('span', { html: icon('player-play', 16) }), '再玩一次（R）'),
      this.feedbackEl,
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
    drawMap(this.mapCanvas, { rows: this.rows, scale: MAP_SCALE, runs: [this.run], tMax });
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
