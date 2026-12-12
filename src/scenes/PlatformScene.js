// 作品平台 (D-032, D-033, D-034): the second tab. Publish your own design; play everyone else's latest published designs;
// both game modes (D-035): each student can have one 2D 平台 work and one 魔塔 work, each with its own versions;
// like and comment (「我玩到… / 我建議…」) on what you played. Playtests and comments come back to the designer's
// 「比較版本」. The teacher can hide comments. Storage: src/platform/store.js (cloud = Supabase with Google sign-in
// when configured; otherwise this browser only).

import Phaser from 'phaser';
import { state, startPlatformPlay, commitVersion } from '../state.js';
import { designSnapshot, clone } from '../config.js';
import { towerPayload, floorCount } from '../tower/design.js';
import * as towerOps from '../tower/ops.js';
import { createTowerCanvas, drawTower } from '../tower/towerMap.js';
import { UI_BG } from './PlayScene.js';
import { h, clearOverlay, toast, modal } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { appTabs, langSwitch } from '../ui/tabs.js';
import { mount } from '../ui/shell.js';
import { createMapCanvas, drawMap } from '../ui/mapCanvas.js';
import * as ops from '../design/ops.js';
import {
  platformMode,
  listDesigns,
  publishDesign,
  flushOutbox,
  outboxCount,
  setLike,
  addComment,
  listComments,
  deleteComment,
  setCommentHidden,
  isTeacher,
  signOut,
  TITLE_MAX,
  COMMENT_MAX,
} from '../platform/store.js';
import { t } from '../i18n.js';

const THUMB = 3; // game px per tile: 80 × 17 tiles → 240 × 51
const DETAIL_THUMB = 7; // → 560 × 119

const MODE_NAME = { platform: t('2D 平台'), tower: t('魔塔') };
const titleOf = (e) => e.title || t('{0} 的{1}', e.designerId, e.gameMode === 'tower' ? t('魔塔') : t('關卡'));
const own = (gameMode) => (gameMode === 'tower' ? state.tower : state.design);
const me = () => state.design.designerId;
const when = (iso) => {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const heart = (on, size) => h('span', { html: icon(on ? 'heart-filled' : 'heart', size) });

export class PlatformScene extends Phaser.Scene {
  constructor() {
    super('Platform');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI_BG);
    this.events.once('shutdown', () => {
      document.removeEventListener('keydown', this.onKey);
      clearOverlay('Platform');
    });
    this.entries = null;
    this.error = null;
    this.loading = false;
    this.detail = null; // { designerId, comments, error, el }
    this.onKey = (e) => e.key === 'Escape' && this.detail && this.closeDetail();
    document.addEventListener('keydown', this.onKey);
    this.buildTop();
    this.main = h('div', { class: 'plat-body' });
    mount('page', this.main, 'Platform');
    this.render();
    this.refresh();
  }

  buildTop() {
    const cloud = platformMode() === 'cloud';
    // UI v2 (D-042): the tabs in the top rail; where the works are kept, who is signed in, refresh and sign out at its end
    mount('rail', h('div', { class: 'rail-group' }, appTabs(this.game, 'Platform')), 'Platform');
    const top = h(
      'div',
      { class: 'rail-group' },
      h(
        'span',
        { class: `pill-badge${cloud ? ' peer' : ''}`, title: cloud ? t('作品、試玩數據和留言存在雲端，所有登入的人共用') : t('未連接雲端：作品和試玩數據只存在這部電腦') },
        h('span', { html: icon(cloud ? 'cloud' : 'device-desktop', 14) }),
        cloud ? t(' 雲端') : t(' 本機示範'),
      ),
      cloud ? h('span', { class: 'pill-badge' }, `${me()}${isTeacher() ? t('・老師帳戶') : ''}`) : null,
      h('button', { class: 'btn', 'aria-label': t('重新整理'), onclick: () => this.refresh() }, h('span', { html: icon('refresh', 16) }), h('span', { class: 'btn-label' }, t('重新整理'))),
      cloud ? h('button', { class: 'btn', 'aria-label': t('登出'), onclick: () => this.logout() }, h('span', { html: icon('logout', 16) }), h('span', { class: 'btn-label' }, t('登出'))) : null,
    );
    mount('railEnd', top, 'Platform');
    // phone (UI_SPEC §5.3): the language switch is here, not in the top bar
    mount('page', h('div', { class: 'phone-only plat-lang' }, langSwitch()), 'Platform');
  }

  async refresh() {
    if (this.loading) return;
    this.loading = true;
    this.render();
    try {
      await flushOutbox(); // send playtests, likes and comments that could not be sent before
      this.entries = await listDesigns();
      this.error = null;
    } catch {
      this.error = t('未能連接作品平台（網絡問題？）。稍後按「重新整理」再試。');
    }
    this.loading = false;
    if (!this.sys.isActive()) return;
    this.render();
    if (this.detail) this.renderDetail();
  }

  /** Map thumbnail of a design: the 2D 平台 stage, or the first floors of a 魔塔. */
  thumb(design, gameMode, big = false, onclick = null) {
    const cls = `plat-thumb${onclick ? ' click' : ''}`;
    let c;
    if (gameMode === 'tower') {
      const opts = big ? { scale: 10, perRow: 5, gap: 8 } : { scale: 5, perRow: 4, gap: 4, labels: false, maxFloors: 4 };
      c = createTowerCanvas(design.levels, opts, cls);
      drawTower(c, { levels: design.levels, config: design.config, ...opts });
    } else {
      const rows = design.levels[1];
      const scale = big ? DETAIL_THUMB : THUMB;
      c = createMapCanvas(rows, scale, cls);
      drawMap(c, { rows, scale });
    }
    if (onclick) c.addEventListener('click', onclick);
    return c;
  }

  entryOf(designerId, gameMode) {
    return (this.entries || []).find((e) => e.designerId === designerId && e.gameMode === gameMode) || null;
  }

  myCard(gameMode) {
    const id = me();
    const mine = this.entryOf(id, gameMode);
    const same = mine && designSnapshot(mine.design) === designSnapshot(own(gameMode));
    const what = gameMode === 'tower' ? t('魔塔|in a sentence') : t('關卡');
    let status;
    if (!id) status = t('先到設計室輸入你的暱稱。');
    else if (this.entries == null) status = this.loading ? t('載入中…') : '—';
    else if (!mine) status = t('未發佈。發佈後，同學可以在自己的電腦試玩你的{0}，並讚好和留言。', what);
    else if (same) status = t('平台上是你現在的設計（第 {0} 版）。', mine.version);
    else status = t('平台上是第 {0} 版；你之後改過設計。想同學試新版本，就再發佈。', mine.version);
    return h(
      'div',
      { class: 'plat-mine' },
      this.thumb(own(gameMode), gameMode),
      h(
        'div',
        { class: 'plat-mine-text' },
        h('div', { class: 'plat-title' }, h('span', { class: `mode-tag ${gameMode}` }, MODE_NAME[gameMode]), t('我的作品'), mine ? h('span', { class: 'muted' }, t('　{0}', titleOf(mine))) : null),
        h('div', { class: 'plat-meta' }, status),
        mine
          ? h(
              'div',
              { class: 'plat-meta' },
              t('同學試玩了 {0} 次（通關 {1} 次）・讚 {2}・留言 {3}。路線和留言也會在設計室的「比較版本」出現。', mine.plays, mine.clears, mine.likes, mine.comments),
            )
          : null,
      ),
      mine ? h('button', { class: 'btn', onclick: () => this.openDetail(mine) }, h('span', { html: icon('message', 16) }), t('看留言')) : null,
      h(
        'button',
        { class: 'btn primary', disabled: !id || same || this.entries == null, onclick: () => this.publish(mine, gameMode) },
        h('span', { html: icon('cloud-upload', 16) }),
        same ? t('已發佈') : t('發佈到平台'),
      ),
    );
  }

  likeButton(e, small = true) {
    const liked = e.likedBy.has(me());
    const can = e.playedWork.has(me());
    return h(
      'button',
      {
        class: `btn${small ? ' small' : ''} like${liked ? ' on' : ''}`,
        disabled: !can,
        'aria-pressed': String(liked),
        title: can ? (liked ? t('取消讚好') : t('讚好')) : t('試玩後才可以讚好'),
        onclick: () => this.toggleLike(e),
      },
      heart(liked, 14),
      t('讚 {0}', e.likes),
    );
  }

  card(e) {
    const played = e.playedBy.has(me());
    return h(
      'div',
      { class: 'plat-card' },
      this.thumb(e.design, e.gameMode, false, () => this.openDetail(e)),
      h('div', { class: 'plat-title' }, h('span', { class: `mode-tag ${e.gameMode}` }, MODE_NAME[e.gameMode]), titleOf(e)),
      h('div', { class: 'plat-meta' }, t('{0}・第 {1} 版{2}', e.designerId, e.version, e.gameMode === 'tower' ? t('・{0} 層', floorCount(e.design)) : '')),
      h('div', { class: 'plat-meta' }, t('試玩 {0} 次・通關 {1} 次', e.plays, e.clears)),
      h(
        'div',
        { class: 'plat-actions' },
        played
          ? h('span', { class: 'pill-badge plat-done', title: t('每個版本只玩一次') }, h('span', { html: icon('check', 14) }), t(' 已試玩'))
          : h('button', { class: 'btn small primary', onclick: () => this.play(e) }, h('span', { html: icon('player-play', 14) }), t('試玩')),
        this.likeButton(e),
        h('button', { class: 'btn small', onclick: () => this.openDetail(e) }, h('span', { html: icon('message', 14) }), t('留言 {0}', e.comments)),
      ),
    );
  }

  render() {
    const others = (this.entries || []).filter((e) => e.designerId !== me());
    const pending = outboxCount();
    let list;
    if (this.error) list = h('p', { class: 'plat-error' }, this.error);
    else if (this.entries == null) list = h('p', { class: 'muted' }, t('載入中…'));
    else if (!others.length) {
      list = h(
        'p',
        { class: 'muted plat-empty' },
        platformMode() === 'cloud' ? t('未有其他人發佈作品。') : t('本機示範模式：這裏只會看到在這部電腦發佈的作品。設定雲端後，所有人的作品都會在這裏出現。'),
      );
    } else list = h('div', { class: 'plat-grid' }, others.map((e) => this.card(e)));
    this.main.replaceChildren(
      this.myCard('platform'),
      this.myCard('tower'),
      h(
        'div',
        { class: 'plat-head' },
        h('strong', {}, t('大家的作品{0}', this.entries ? t('（{0}）', others.length) : '')),
        h('span', { class: 'muted' }, t('每個版本只玩一次。玩完可以讚好和留言：講你玩到甚麼，再建議一樣可以試的改動。')),
        pending ? h('span', { class: 'plat-pending' }, t('{0} 項未上載，會自動再試', pending)) : null,
      ),
      list,
    );
  }

  // ---------- likes ----------

  async toggleLike(e) {
    const id = me();
    const on = !e.likedBy.has(id);
    const apply = (yes) => {
      if (yes) e.likedBy.add(id);
      else e.likedBy.delete(id);
      e.likes = e.likedBy.size;
      this.render();
      if (this.detail) this.renderDetail();
    };
    apply(on);
    try {
      await setLike(e, id, on);
    } catch {
      apply(!on);
      toast(t('未能讚好（網絡問題？），請再試'), 2200);
    }
  }

  // ---------- one work: details and comments ----------

  openDetail(e) {
    this.closeDetail();
    this.detail = { designerId: e.designerId, gameMode: e.gameMode, comments: null, error: null, el: null };
    this.renderDetail();
    this.loadComments();
  }

  closeDetail() {
    if (this.detail && this.detail.el) this.detail.el.remove();
    this.detail = null;
  }

  async loadComments() {
    const d = this.detail;
    if (!d) return;
    try {
      const all = await listComments(d.designerId, me());
      const e = this.entryOf(d.designerId, d.gameMode);
      d.comments = e ? all.filter((c) => e.entryIds.has(c.entry)) : all; // this work only (a designer may have two)
      d.error = null;
    } catch {
      d.error = t('未能載入留言（網絡問題？）。');
    }
    if (this.detail === d && this.sys.isActive()) this.renderDetail();
  }

  commentView(c) {
    const teacher = isTeacher();
    const tools = [];
    if (teacher) {
      tools.push(
        h(
          'button',
          { class: 'btn small', onclick: () => this.hideComment(c, !c.hidden) },
          h('span', { html: icon(c.hidden ? 'eye' : 'eye-off', 14) }),
          c.hidden ? t('取消隱藏') : t('隱藏'),
        ),
      );
    }
    if (c.mine) tools.push(h('button', { class: 'btn small', onclick: () => this.removeComment(c) }, h('span', { html: icon('trash', 14) }), t('刪除')));
    return h(
      'div',
      { class: `plat-cmt${c.hidden ? ' is-hidden' : ''}` },
      h(
        'div',
        { class: 'plat-cmt-head' },
        h('b', {}, c.authorId),
        h('span', {}, t('第 {0} 版・{1}', c.version, when(c.createdAt))),
        c.hidden ? h('span', { class: 'plat-cmt-flag' }, teacher ? t('已隱藏（只有老師看到）') : t('老師已隱藏')) : null,
        h('span', { class: 'spacer' }),
        tools,
      ),
      c.saw ? h('div', {}, h('span', { class: 'muted' }, t('我玩到：')), c.saw) : null,
      c.suggest ? h('div', {}, h('span', { class: 'muted' }, t('我建議：')), c.suggest) : null,
    );
  }

  commentForm(e) {
    const field = (label, ph) => h('input', { type: 'text', class: 'pill-input', maxlength: COMMENT_MAX, placeholder: ph, 'aria-label': label });
    const tower = e.gameMode === 'tower';
    const saw = field(t('我玩到'), tower ? t('我玩到…（例如：2F 的石像兵一直打不過）') : t('我玩到…（例如：第 30 格一直跌落深坑）'));
    const suggest = field(t('我建議'), tower ? t('我建議…（例如：把藍寶石放早一點）') : t('我建議…（例如：把尖刺移後兩格）'));
    const err = h('span', { class: 'plat-error' });
    const send = h(
      'button',
      {
        class: 'btn primary',
        onclick: async () => {
          if (!saw.value.trim() && !suggest.value.trim()) return (err.textContent = t('寫「我玩到」或「我建議」其中一樣就可以'));
          send.disabled = true;
          try {
            await addComment(e, me(), { saw: saw.value, suggest: suggest.value });
            saw.value = '';
            suggest.value = '';
            err.textContent = '';
            e.comments += 1;
            this.render();
            await this.loadComments();
          } catch {
            err.textContent = t('未能送出（網絡問題？），請再試');
          }
          send.disabled = false;
          return null;
        },
      },
      h('span', { html: icon('send', 16) }),
      t('送出'),
    );
    return h('div', { class: 'plat-form' }, h('div', { class: 'plat-form-fields' }, saw, suggest), send, err);
  }

  renderDetail() {
    const d = this.detail;
    if (!d) return;
    const e = this.entryOf(d.designerId, d.gameMode);
    if (!e) return this.closeDetail();
    const id = me();
    const own = e.designerId === id;
    const playedThis = e.playedBy.has(id);
    let formOrHint;
    if (own) formOrHint = h('p', { class: 'muted plat-hint' }, t('這是你的作品。同學的留言會在這裏出現，也會在設計室的「比較版本」出現。'));
    else if (playedThis) formOrHint = this.commentForm(e);
    else if (e.playedWork.has(id)) formOrHint = h('p', { class: 'muted plat-hint' }, t('你玩過舊版本。試玩第 {0} 版後再留言，{1} 就知道你講的是新版本。', e.version, e.designerId));
    else formOrHint = h('p', { class: 'muted plat-hint' }, t('試玩這個作品後，就可以讚好和留言。'));

    let list;
    if (d.error) list = h('p', { class: 'plat-error' }, d.error);
    else if (d.comments == null) list = h('p', { class: 'muted' }, t('載入中…'));
    else if (!d.comments.length) list = h('p', { class: 'muted plat-hint' }, t('未有留言。'));
    else list = d.comments.map((c) => this.commentView(c));

    const panel = h(
      'div',
      { class: 'plat-detail', role: 'dialog', 'aria-label': titleOf(e) },
      h(
        'div',
        { class: 'plat-detail-head' },
        h('div', {}, h('div', { class: 'plat-title' }, titleOf(e)), h('div', { class: 'plat-meta' }, t('{0}・第 {1} 版・試玩 {2} 次・通關 {3} 次', e.designerId, e.version, e.plays, e.clears))),
        h('span', { class: 'spacer' }),
        own ? h('span', { class: 'pill-badge' }, heart(false, 14), ` ${e.likes}`) : this.likeButton(e, false),
        !own && !playedThis ? h('button', { class: 'btn primary', onclick: () => this.play(e) }, h('span', { html: icon('player-play', 16) }), t('試玩')) : null,
        h('button', { class: 'b-close', 'aria-label': t('關閉'), html: icon('x', 16), onclick: () => this.closeDetail() }),
      ),
      this.thumb(e.design, e.gameMode, true),
      formOrHint,
      h('div', { class: 'plat-cmt-title' }, t('留言（{0}）', d.comments ? d.comments.length : e.comments)),
      list,
    );
    const box = h('div', { class: 'modal-backdrop plat-detail-bg' }, panel);
    box.addEventListener('mousedown', (ev) => ev.target === box && this.closeDetail());
    if (d.el) d.el.replaceWith(box);
    else mount('modal', box, 'Platform');
    d.el = box;
    return null;
  }

  async hideComment(c, hidden) {
    try {
      await setCommentHidden(c.id, hidden);
      toast(hidden ? t('已隱藏：學生看不到這則留言') : t('已取消隱藏'));
    } catch {
      toast(t('未能更改（網絡問題？）'), 2200);
    }
    this.loadComments();
  }

  removeComment(c) {
    modal({
      owner: 'Platform',
      title: t('刪除留言'),
      body: t('刪除你這則留言？刪除後不能復原。'),
      okText: t('刪除'),
      cancelText: t('取消'),
      onOk: () => {
        deleteComment(c.id)
          .then(() => {
            const e = (this.entries || []).find((x) => x.entryIds.has(c.entry));
            if (e) e.comments = Math.max(0, e.comments - 1);
            this.render();
            this.loadComments();
          })
          .catch(() => toast(t('未能刪除（網絡問題？）'), 2200));
        return '';
      },
    });
  }

  // ---------- publish / play / sign out ----------

  publish(mine, gameMode) {
    const id = me();
    if (!id) return toast(t('請先到設計室輸入你的暱稱'));
    const tower = gameMode === 'tower';
    const issues = tower ? towerOps.validate() : ops.validate();
    if (issues.length) return toast(t('{0}：{1}', MODE_NAME[gameMode], issues[0]), 2600);
    const prev = mine ? mine.title : t('{0} 的{1}', id, tower ? t('魔塔') : t('關卡'));
    modal({
      owner: 'Platform',
      title: t('發佈到作品平台（{0}）', MODE_NAME[gameMode]),
      body: tower
        ? t('會分享你的魔塔（每層地圖、勇者和怪物的數值、通關條件）和暱稱 {0}。其他人在平台試玩後，路線、戰鬥和留言會回到你的「比較版本」。名稱不要寫真實姓名。', id)
        : t('會分享你的關卡（地圖、設定、規則卡）和暱稱 {0}。其他人在平台試玩後，路線、死亡和留言會回到你的「比較版本」。名稱不要寫真實姓名。', id),
      inputLabel: t('{0}名稱（最多 {1} 字）', tower ? t('魔塔') : t('關卡'), TITLE_MAX),
      value: prev,
      maxLength: TITLE_MAX,
      okText: t('發佈'),
      cancelText: t('取消'),
      onOk: (v) => {
        this.doPublish(v || prev, gameMode);
        return '';
      },
    });
    return null;
  }

  async doPublish(title, gameMode) {
    const version = commitVersion(gameMode); // a published design is a version, like a played one
    const d = state.design;
    const design = gameMode === 'tower' ? towerPayload(state.tower) : clone({ config: d.config, levels: d.levels, rules: d.rules || [] });
    try {
      await publishDesign({ designerId: d.designerId, version, title, design });
      toast(t('已發佈第 {0} 版', version));
    } catch {
      toast(t('發佈失敗：未能連接作品平台，請稍後再試'), 2600);
    }
    this.entries = null;
    this.refresh();
  }

  play(e) {
    const id = me();
    if (!id) return toast(t('請先到設計室輸入你的暱稱'));
    this.closeDetail();
    modal({
      owner: 'Platform',
      title: t('試玩：{0}', titleOf(e)),
      body:
        e.gameMode === 'tower'
          ? t('這是 {0} 的魔塔第 {1} 版。只玩一次、不可以重來。你的路線、戰鬥和用了哪些鑰匙會交給 {2} 作試玩證據；玩完可以讚好和留言。', e.designerId, e.version, e.designerId)
          : t('這是 {0} 的第 {1} 版。只玩一次、不可以重來，照你平時的玩法就可以。你的路線和死亡位置會交給 {2} 作試玩證據；玩完可以讚好和留言。', e.designerId, e.version, e.designerId),
      okText: t('開始試玩'),
      cancelText: t('取消'),
      onOk: () => {
        startPlatformPlay(this.game, { ...e, liked: e.likedBy.has(id) });
        return '';
      },
    });
    return null;
  }

  logout() {
    const n = outboxCount();
    modal({
      owner: 'Platform',
      title: t('登出'),
      body: n
        ? t('還有 {0} 項記錄未上載（網絡問題？）。登出會刪除這部電腦上的記錄，未上載的會失去。建議先按「重新整理」，等它上載後再登出。', n)
        : t('你的設計、試玩記錄和留言都已存在雲端。登出後這部電腦不會保留它們；下次用同一個帳戶登入，就會回來。'),
      okText: t('登出'),
      cancelText: t('取消'),
      onOk: () => {
        signOut().finally(() => location.reload());
        return '';
      },
    });
  }
}
