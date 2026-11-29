// 作品平台 (D-032): the second tab. Publish your own design; play classmates' latest published designs.
// Their playtests (route, deaths, one optional sentence) come back to the designer's 「比較版本」.
// Storage: src/platform/store.js (cloud = Supabase when configured; otherwise this browser only).

import Phaser from 'phaser';
import { state, startPlatformPlay, commitVersion } from '../state.js';
import { designSnapshot, clone } from '../config.js';
import { BG_COLOR } from './PlayScene.js';
import { h, addToOverlay, clearOverlay, toast, modal } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { appTabs } from '../ui/tabs.js';
import { createMapCanvas, drawMap } from '../ui/mapCanvas.js';
import * as ops from '../design/ops.js';
import { platformMode, classCode, listDesigns, publishDesign, flushOutbox, outboxCount, TITLE_MAX } from '../platform/store.js';

const THUMB = 3; // game px per tile: 80 × 17 tiles → 240 × 51

const titleOf = (e) => e.title || `${e.designerId} 的關卡`;

export class PlatformScene extends Phaser.Scene {
  constructor() {
    super('Platform');
  }

  create() {
    this.cameras.main.setBackgroundColor(BG_COLOR);
    this.events.once('shutdown', () => clearOverlay('Platform'));
    this.entries = null;
    this.error = null;
    this.loading = false;
    this.buildTop();
    this.main = h('div', { class: 'plat-body' });
    addToOverlay(this.main, 'Platform');
    this.render();
    this.refresh();
  }

  buildTop() {
    const cloud = platformMode() === 'cloud';
    const top = h(
      'div',
      { class: 'ed-top plat-top' },
      appTabs(this.game, 'Platform'),
      h(
        'span',
        { class: `pill-badge${cloud ? ' peer' : ''}`, title: cloud ? '作品和試玩數據存在雲端，全班共用' : '未連接雲端：作品和試玩數據只存在這部電腦' },
        h('span', { html: icon(cloud ? 'cloud' : 'device-desktop', 14) }),
        cloud ? ' 雲端' : ' 本機示範',
      ),
      h('span', { class: 'pill-badge' }, `班別 ${classCode()}`),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => this.refresh() }, h('span', { html: icon('refresh', 16) }), '重新整理'),
    );
    addToOverlay(top, 'Platform');
  }

  async refresh() {
    if (this.loading) return;
    this.loading = true;
    this.render();
    try {
      await flushOutbox(); // send playtests that could not be sent before
      this.entries = await listDesigns();
      this.error = null;
    } catch {
      this.error = '未能連接作品平台（網絡問題？）。稍後按「重新整理」再試。';
    }
    this.loading = false;
    if (this.sys.isActive()) this.render();
  }

  thumb(rows) {
    const c = createMapCanvas(rows, THUMB, 'plat-thumb');
    drawMap(c, { rows, scale: THUMB });
    return c;
  }

  myCard() {
    const me = state.design.designerId;
    const mine = this.entries ? this.entries.find((e) => e.designerId === me) : null;
    const same = mine && designSnapshot(mine.design) === designSnapshot(state.design);
    let status;
    if (!me) status = '先到設計室輸入你的編號。';
    else if (this.entries == null) status = this.loading ? '載入中…' : '—';
    else if (!mine) status = '未發佈。發佈後，同學可以在自己的電腦試玩你的關卡。';
    else if (same) status = `平台上是你現在的設計（第 ${mine.version} 版）。`;
    else status = `平台上是第 ${mine.version} 版；你之後改過設計。想同學試新版本，就再發佈。`;
    return h(
      'div',
      { class: 'plat-mine' },
      this.thumb(state.design.levels[1]),
      h(
        'div',
        { class: 'plat-mine-text' },
        h('div', { class: 'plat-title' }, '我的作品', mine ? h('span', { class: 'muted' }, `　${titleOf(mine)}`) : null),
        h('div', { class: 'plat-meta' }, status),
        mine
          ? h('div', { class: 'plat-meta' }, `同學在平台試玩了 ${mine.plays} 次（通關 ${mine.clears} 次）。到設計室按「比較版本」看他們的路線和意見。`)
          : null,
      ),
      h(
        'button',
        { class: 'btn primary', disabled: !me || same || this.entries == null, onclick: () => this.publish(mine) },
        h('span', { html: icon('cloud-upload', 16) }),
        same ? '已發佈' : '發佈到平台',
      ),
    );
  }

  card(e, me) {
    const played = e.playedBy.has(me);
    return h(
      'div',
      { class: 'plat-card' },
      this.thumb(e.design.levels[1]),
      h('div', { class: 'plat-title' }, titleOf(e)),
      h('div', { class: 'plat-meta' }, `${e.designerId}・第 ${e.version} 版`),
      h('div', { class: 'plat-meta' }, `試玩 ${e.plays} 次・通關 ${e.clears} 次`),
      played
        ? h('span', { class: 'pill-badge plat-done' }, h('span', { html: icon('check', 14) }), ' 你已試玩這個版本')
        : h('button', { class: 'btn small primary', onclick: () => this.play(e) }, h('span', { html: icon('player-play', 14) }), '試玩'),
    );
  }

  render() {
    const me = state.design.designerId;
    const others = (this.entries || []).filter((e) => e.designerId !== me);
    const pending = outboxCount();
    let list;
    if (this.error) list = h('p', { class: 'plat-error' }, this.error);
    else if (this.entries == null) list = h('p', { class: 'muted' }, '載入中…');
    else if (!others.length) {
      list = h(
        'p',
        { class: 'muted plat-empty' },
        platformMode() === 'cloud' ? '未有同學發佈作品。' : '本機示範模式：這裏只會看到在這部電腦發佈的作品。老師設定雲端後，全班的作品會在這裏出現。',
      );
    } else list = h('div', { class: 'plat-grid' }, others.map((e) => this.card(e, me)));
    this.main.replaceChildren(
      this.myCard(),
      h(
        'div',
        { class: 'plat-head' },
        h('strong', {}, `同學的作品${this.entries ? `（${others.length}）` : ''}`),
        h('span', { class: 'muted' }, '每個版本只玩一次；玩完可以留一句意見。'),
        pending ? h('span', { class: 'plat-pending' }, `${pending} 次試玩未上載，會自動再試`) : null,
      ),
      list,
    );
  }

  publish(mine) {
    const me = state.design.designerId;
    if (!me) return toast('請先到設計室輸入你的編號');
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    const prev = mine ? mine.title : `${me} 的關卡`;
    modal({
      owner: 'Platform',
      title: '發佈到作品平台',
      body: `會分享你的關卡（地圖、設定、規則卡）和編號 ${me}。同學在平台試玩後，路線、死亡和意見會回到你的「比較版本」。名稱不要寫真實姓名。`,
      inputLabel: `關卡名稱（最多 ${TITLE_MAX} 字）`,
      value: prev,
      maxLength: TITLE_MAX,
      okText: '發佈',
      cancelText: '取消',
      onOk: (v) => {
        this.doPublish(v || prev);
        return '';
      },
    });
  }

  async doPublish(title) {
    const version = commitVersion(); // a published design is a version, like a played one
    const d = state.design;
    try {
      await publishDesign({ designerId: d.designerId, version, title, design: clone({ config: d.config, levels: d.levels, rules: d.rules || [] }) });
      toast(`已發佈第 ${version} 版`);
    } catch {
      toast('發佈失敗：未能連接作品平台，請稍後再試', 2600);
    }
    this.entries = null;
    this.refresh();
  }

  play(e) {
    const me = state.design.designerId;
    if (!me) return toast('請先到設計室輸入你的編號');
    modal({
      owner: 'Platform',
      title: `試玩：${titleOf(e)}`,
      body: `這是 ${e.designerId} 的第 ${e.version} 版。只玩一次、不可以重來，照你平時的玩法就可以。你的路線和死亡位置會交給 ${e.designerId} 作試玩證據；玩完可以留一句意見。`,
      okText: '開始試玩',
      cancelText: '取消',
      onOk: () => {
        startPlatformPlay(this.game, e);
        return '';
      },
    });
  }
}
