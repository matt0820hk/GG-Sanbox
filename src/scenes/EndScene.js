// Result screen after a playthrough: the "Dynamics" evidence for the designer.
// All of it is HTML: the summary and the map (src/ui/mapCanvas.js) with the route (one colour per life), stops and
// deaths, plus a "播放路線" replay (v0.7). UI v2 (D-042): printed like a receipt, in the page (no game on this screen).

import Phaser from 'phaser';
import { afterPlatformPlay, flushOutbox, COMMENT_MAX, updateQueuedSession, releaseSession } from '../platform/store.js';
import { updateSession } from '../telemetry.js';
import { state, restartRun, backToEdit } from '../state.js';
import { DEFAULT_LEVELS } from '../levels.js';
import { UI_BG, fmtTime } from './PlayScene.js';
import { h, clearOverlay } from '../ui/overlay.js';
import { mount } from '../ui/shell.js';
import { goButton } from '../ui/tabs.js';
import { icon } from '../ui/icons.js';
import { STOP_SECONDS } from '../route.js';
import { createMapCanvas, drawMap, runData, FEEL_SPOTS_MAX, feelSpotsOf } from '../ui/mapCanvas.js';
import { createTowerCanvas, drawTower, towerRunData, towerLayout } from '../tower/towerMap.js';
import { kindName, normalizeTowerConfig } from '../tower/design.js';
import { t } from '../i18n.js';

export const CAUSE_LABELS = {
  spikes: t('尖刺'),
  pit: t('跌落深坑'),
  flying_enemy: t('飛行怪'),
  walking_enemy: t('地面怪'),
  flying_bullet: t('飛行怪子彈'),
  walking_bullet: t('地面怪子彈'),
  rule: t('規則卡'),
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
    this.cameras.main.setBackgroundColor(UI_BG);
    this.tower = s.gameMode === 'tower';
    // the receipt's hard shadow is on a wrapper: the receipt's torn bottom edge is a mask, which would cut it off
    this.page = h('div', { class: 'report' }, h('div', { class: 'receipt-wrap' }, this.tower ? this.towerCard(s) : this.platformCard(s)));
    mount('page', this.page, 'End');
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
      .join(t('、')) || '—';
    const pill = (label, value) => h('div', { class: 'rc-cell' }, h('span', {}, label), h('b', {}, value));

    this.timeLabel = h('span', { class: 'end-replay-time' });
    const tools = hasRoute
      ? h(
          'div',
          { class: 'end-map-tools' },
          this.timeLabel,
          h('button', { class: 'btn small', onclick: () => this.playRoute() }, h('span', { html: icon('player-play', 14) }), t('播放路線')),
        )
      : null;

    const card = h(
      'div',
      { class: 'end-card receipt' },
      this.receiptTop(s),
      h('div', { class: `end-title${clear ? ' clear' : ''}` }, clear ? 'STAGE CLEAR' : 'GAME OVER'),
      h('div', { class: 'end-sub' }, clear ? t('通關') : t('命數用完')),
      h(
        'div',
        { class: 'end-stats' },
        pill(t('設計'), `v${s.designVersion}`),
        s.platformEntry ? pill(t('作品平台'), t('{0} 的作品', s.designerId)) : null,
        pill(peer ? t('同學試玩') : t('自己試'), peer ? s.testerId : s.designerId || '—'),
        pill(t('總時間'), fmtTime(sum.totalTime)),
        pill(t('死亡'), t('{0} 次', sum.deaths)),
        pill(t('寶物'), `${sum.maxTreasures}/8`),
        pill(t('擊倒小怪'), String(sum.enemiesDefeated)),
        sum.furthestCol == null ? null : pill(t('最遠'), t('第 {0} 格', sum.furthestCol)),
      ),
      h('div', { class: 'end-causes' }, t('死因：{0}', causes)),
      this.feelRow(s),
      this.predictionNote(s),
      h('div', { class: 'end-map-head' }, h('span', { class: 'end-map-label' }, hasRoute ? t('路線及死亡地圖') : t('死亡地圖')), tools),
      this.mapBox(),
      h(
        'div',
        { class: 'end-legend' },
        hasRoute ? [h('span', { class: 'lg lg-route' }), t('路線（{0} 條命，每條一種顏色）', this.run.segments.length)] : null,
        hasRoute ? [h('span', { class: 'lg lg-stop' }), t('停留 {0} 秒以上 {1} 處', STOP_SECONDS, this.run.stops.length)] : null,
        h('span', { class: 'lg lg-death' }), t('死亡 {0} 次', this.run.deaths.length),
        h('span', { class: 'lg lg-treasure' }), t('寶物'),
        h('span', { class: 'lg lg-door' }), t('出口門'),
        h('span', { class: 'lg lg-spot' }), t('玩家點的地方'),
      ),
    );
    return card;
  }

  /** 魔塔 (D-035): summary, and every floor with the route, stops and the monsters the hero could not beat. */
  towerCard(s) {
    const sum = s.summary;
    const peer = s.mode === 'peer';
    const goal = s.config && s.config.game && s.config.game.goal === 'boss' ? t('打倒魔王') : t('到達出口');
    this.levels = s.levels;
    this.towerCfg = normalizeTowerConfig(s.config);
    this.run = towerRunData(s);
    const n = Object.keys(s.levels).length;
    this.mapOpts = n <= 5 ? { scale: 14, perRow: 5, gap: 10 } : { scale: 10, perRow: 5, gap: 8 };
    this.mapCanvas = createTowerCanvas(s.levels, this.mapOpts, 'tw-end-map');
    this.drawRoute(Infinity);
    const pill = (label, value) => h('div', { class: 'rc-cell' }, h('span', {}, label), h('b', {}, value));
    const hero = sum.hero;
    const refusedBy = Object.entries(sum.refusedBy || {})
      .map(([k, c]) => `${kindName(normalizeTowerConfig(s.config), k)} ×${c}`)
      .join(t('、'));
    this.timeLabel = h('span', { class: 'end-replay-time' });
    return h(
      'div',
      { class: 'tw-end-card receipt' },
      this.receiptTop(s),
      h('div', { class: `end-title${sum.outcome === 'clear' ? ' clear' : ' tw-quit'}` }, sum.outcome === 'clear' ? 'TOWER CLEAR' : t('試玩結束')),
      h('div', { class: 'end-sub' }, sum.outcome === 'clear' ? t('通關：{0}', goal) : t('未通關（通關條件：{0}）', goal)),
      h(
        'div',
        { class: 'end-stats' },
        pill(t('魔塔'), `v${s.designVersion}`),
        s.platformEntry ? pill(t('作品平台'), t('{0} 的作品', s.designerId)) : null,
        pill(peer ? t('同學試玩') : t('自己試'), peer ? s.testerId : s.designerId || '—'),
        pill(t('總時間'), fmtTime(sum.totalTime)),
        pill(t('最高'), t('第 {0} 層', sum.topFloor)),
        pill(t('戰鬥'), t('{0} 次', sum.fights)),
        pill(t('打不過'), t('{0} 次', sum.refused)),
        pill(t('開門'), t('{0} 道', sum.doors)),
        hero ? pill(t('最後'), t('HP {0}・攻 {1}・防 {2}', hero.hp, hero.atk, hero.def)) : null,
      ),
      h('div', { class: 'end-causes' }, refusedBy ? t('打不過的怪物：{0}', refusedBy) : t('沒有碰到打不過的怪物')),
      this.feelRow(s),
      this.predictionNote(s),
      h(
        'div',
        { class: 'tw-end-tools' },
        h('span', { class: 'muted' }, t('路線地圖（每層）')),
        h('span', { class: 'spacer' }),
        this.timeLabel,
        this.run.segments.length ? h('button', { class: 'btn small', onclick: () => this.playRoute() }, h('span', { html: icon('player-play', 14) }), t('播放路線')) : null,
      ),
      this.mapBox(),
      h(
        'div',
        { class: 'end-legend tw-legend' },
        h('span', { class: 'lg lg-route' }), t('路線'),
        h('span', { class: 'lg lg-stop' }), t('停留 {0} 秒以上 {1} 處', STOP_SECONDS, this.run.stops.length),
        h('span', { class: 'lg tw-lg-x' }, '×'), t('打不過'),
        h('span', { class: 'lg lg-spot' }), t('玩家點的地方'),
      ),
    );
  }

  /**
   * 「玩起來覺得」 (D-044, B): the player's own feeling — the Aesthetics the numbers cannot show. One tap, can be
   * changed, can be left out. Saved in the session at once; the cloud upload waits until this screen closes.
   */
  feelRow(s) {
    const peer = s.mode === 'peer';
    const opts = [
      ['hard', t('太難')],
      ['ok', t('剛好')],
      ['easy', t('太易')],
    ];
    const btns = opts.map(([v, label]) => h('button', { class: 'feel-btn', type: 'button', 'data-v': v, onclick: () => pick(v) }, label));
    // D-045: then 「哪裏最難？」 — players often cannot say which mechanic made them feel so, but they can point at
    // where; the designer works out the why. Tap the map below (up to 3 places; tap again to take one back).
    const WHERE = { hard: () => t('哪裏最難？'), ok: () => t('哪裏最好玩？'), easy: () => t('哪裏太容易？') };
    this.spotHint = h('p', { class: 'end-spot-hint', 'aria-live': 'polite' });
    this.paintSpots = () => {
      const n = feelSpotsOf(s).length;
      this.spotHint.hidden = !s.feel;
      if (s.feel) this.spotHint.textContent = t('{0}在下面的地圖點一下（最多 {1} 處，再點一下取消，可以不點）{2}', WHERE[s.feel](), FEEL_SPOTS_MAX, n ? t('：已點 {0} 處', n) : '');
      this.mapCanvas.classList.toggle('spot-on', !!s.feel);
    };
    const paint = () => {
      for (const b of btns) {
        const on = b.dataset.v === s.feel;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      }
      this.paintSpots();
    };
    const pick = (v) => {
      if (s.feel === v) return;
      // the places answer the question of this feeling: a different feeling starts them again
      const patch = { feel: v, feelSpots: [] };
      Object.assign(s, patch);
      this.saveRun(s, patch);
      paint();
    };
    this.mapCanvas.addEventListener('click', (e) => this.tapMap(s, e));
    paint();
    const label = peer ? t('{0}，你玩起來覺得：', s.testerId) : t('玩起來覺得：');
    return h(
      'div',
      { class: 'end-feel-wrap' },
      h('div', { class: 'end-feel', role: 'group', 'aria-label': label }, h('span', { class: 'end-feel-q' }, label), h('div', { class: 'end-feel-btns' }, btns)),
      this.spotHint,
    );
  }

  /**
   * The map in a box that scrolls sideways on the phone, where the map is shown at its own size: at the page's width
   * a 2D column would be about 4 px, too small to see the route or to point at with a finger (D-045).
   */
  mapBox() {
    this.mapCanvas.style.setProperty('--nat-w', this.mapCanvas.style.width);
    return h('div', { class: 'end-map-scroll' }, this.mapCanvas);
  }

  /** Store an answer in this browser and in the waiting cloud upload. */
  saveRun(s, patch) {
    updateSession(s.id, patch);
    updateQueuedSession(s.id, patch);
  }

  /** A tap on the result map after 「玩起來覺得」: add (or take back) a place, as a map cell (D-045). */
  tapMap(s, e) {
    if (!s.feel) return;
    const c = this.mapCanvas;
    const gx = ((e.clientX - c.getBoundingClientRect().left - c.clientLeft) * (c.width / 2)) / c.clientWidth;
    const gy = ((e.clientY - c.getBoundingClientRect().top - c.clientTop) * (c.height / 2)) / c.clientHeight;
    let spot = null;
    if (this.tower) {
      const n = Object.keys(this.levels).length;
      const L = towerLayout(n, this.mapOpts);
      for (let i = 0; i < n && !spot; i++) {
        const o = L.origin(i);
        if (gx >= o.x && gx < o.x + L.fw && gy >= o.y && gy < o.y + L.fw) spot = { floor: i + 1, col: Math.floor((gx - o.x) / this.mapOpts.scale), row: Math.floor((gy - o.y) / this.mapOpts.scale) };
      }
    } else {
      const col = Math.floor(gx / MAP_SCALE);
      const row = Math.floor(gy / MAP_SCALE);
      if (row >= 0 && row < this.rows.length && col >= 0 && col < this.rows[0].length) spot = { col, row };
    }
    if (!spot) return;
    const r = this.tower ? 1 : 2; // a tap this close to a place takes it back (2D cells are small)
    const near = (p) => (p.floor || 0) === (spot.floor || 0) && Math.abs(p.col - spot.col) <= r && Math.abs(p.row - spot.row) <= r;
    let spots = feelSpotsOf(s);
    const i = spots.findIndex(near);
    if (i >= 0) spots.splice(i, 1);
    else spots = [...spots, spot].slice(-FEEL_SPOTS_MAX); // a 4th place replaces the oldest
    s.feelSpots = spots;
    this.run.spots = spots;
    this.saveRun(s, { feelSpots: spots });
    if (!this.replay) this.drawRoute(Infinity);
    this.paintSpots();
  }

  /**
   * After 自己試: the designer's prediction for this version, next to the numbers (D-044, A). Not shown to a classmate
   * who just played (it could change their answer above); 「比較」 has every version's prediction and the verdict.
   */
  predictionNote(s) {
    if (s.mode === 'peer' || s.platformEntry) return null;
    const p = s.predictions && s.predictions[s.designVersion];
    if (!p || !p.text) return null;
    return h(
      'div',
      { class: 'end-pred' },
      h('b', {}, t('你對第 {0} 版的預測', s.designVersion)),
      h('span', {}, p.text),
      h('span', { class: 'muted' }, t('同學試玩後，在「比較」對照數據，再判斷預測對不對。')),
    );
  }

  /** Receipt header: who played which version, and when. */
  receiptTop(s) {
    const peer = s.mode === 'peer';
    const who = peer ? t('同學試玩・{0}', s.testerId) : t('自己試・{0}', s.designerId || '—');
    const when = new Date(s.startedAt || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return h(
      'div',
      { class: 'rc-top' },
      h('span', {}, who),
      h('span', {}, `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}`),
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
      sawEl = field(t('我玩到'), t('我玩到…（給 {0}，可略過）', s.designerId), tower ? t('例如：2F 的石像兵一直打不過') : t('例如：第 30 格一直跌落深坑'));
      suggestEl = field(t('我建議'), t('我建議…（可略過）'), tower ? t('例如：把藍寶石放早一點') : t('例如：把尖刺移後兩格'));
      const paint = () => {
        likeBtn.classList.toggle('on', liked);
        likeBtn.setAttribute('aria-pressed', String(liked));
        likeBtn.firstChild.innerHTML = icon(liked ? 'heart-filled' : 'heart', 16);
      };
      likeBtn = h('button', { class: 'btn like', title: t('讚好這個作品'), onclick: () => ((liked = !liked), paint()) }, h('span', {}), t('讚'));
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
      peer ? null : h('button', { class: 'btn', onclick: () => restartRun(this.game) }, h('span', { html: icon('player-play', 16) }), t('再玩一次（R）')),
      likeBtn,
      sawEl,
      suggestEl,
      goButton(platform ? t('回到作品平台（E）') : peer ? t('試玩完畢，回到設計（E）') : t('回到設計（E）'), leave, platform ? 'layout-grid' : 'pencil'),
    );
    this.page.append(bar);
    this.events.once('shutdown', () => {
      clearOverlay('End');
      releaseSession(s.id); // D-044: now the session (with the 「玩起來覺得」 answer) can go to the cloud
    });

    const keys = this.input.keyboard.addKeys({ r: 'R', space: 'SPACE', e: 'E' }, false);
    if (!peer) {
      keys.r.once('down', () => restartRun(this.game));
      keys.space.once('down', () => restartRun(this.game));
    }
    keys.e.once('down', leave);
  }

  /** Map with everything up to time tMax (Infinity = the whole run). */
  drawRoute(tMax) {
    if (this.tower) drawTower(this.mapCanvas, { levels: this.levels, config: this.towerCfg, ...this.mapOpts, runs: [this.run], tMax });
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
