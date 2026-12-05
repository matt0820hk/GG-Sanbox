// 魔塔 Maker editor (D-035): the 設計室 in 魔塔 mode. Same interaction as the platform editor (D-028):
//   * drag any palette item (left) onto the floor to place it; drag an object to move it; drop it on the palette
//     to delete it, or on a floor button (right) to move it to that floor;
//   * click a palette item (without dragging) to use it as a brush;
//   * click the hero, a monster, a gem or a potion to open its settings bubble.
// One floor (11 × 11) is shown at a time; floors are chosen on the right. Every change goes through src/tower/ops.js.
//
// Layout (game pixels): top bar 0–48 (HTML); palette x 8–256 (HTML); floor x 268–708, y 76–516 (Phaser camera,
// 40 px per cell); side panel x 720–952 (HTML).

import Phaser from 'phaser';
import { appTabs, modeSwitch } from '../ui/tabs.js';
import { platformMode, fetchSessionsFor, listComments, entryModes, NICK_RE } from '../platform/store.js';
import { state, saveUi, saveDesignSoon, startPlay } from '../state.js';
import * as ops from '../tower/ops.js';
import { SIZE, MAX_FLOORS, NAMES, MONSTERS, ONE_PER_TOWER, floorCount, findInTower } from '../tower/design.js';
import { TOWER_DEFS, BUBBLE_OF, fightText } from '../tower/ui.js';
import { buildBubble } from '../ui/bubbles.js';
import { createTowerComparePanel } from '../ui/towerComparePanel.js';
import { TOWER_SPRITE } from '../textures.js';
import { h, addToOverlay, clearOverlay, toast, modal, clientToGame } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { BG_COLOR } from './PlayScene.js';

const BAR_TOP = 48;
const CELL = 32; // world px per cell
const VIEW_CELL = 40; // game px per cell on screen
const BOARD = { x: 268, y: 76, size: SIZE * VIEW_CELL };

export const TOWER_TOOLS = {
  select: { label: '選取', icon: 'hand-finger' },
  erase: { label: '擦除', char: '.', icon: 'eraser' },
  wall: { label: '牆', char: '#', tex: 'tWall' },
  start: { label: '起點', char: 'P', tex: 'tHero' },
  up: { label: '上樓梯', char: '>', tex: 'tUp' },
  down: { label: '下樓梯', char: '<', tex: 'tDown' },
  exit: { label: '出口', char: 'X', tex: 'tExit' },
  boss: { label: '魔王', char: 'M', tex: 'tBoss' },
  doorY: { label: '黃門', char: 'Y', tex: 'tDoor_Y' },
  doorB: { label: '藍門', char: 'B', tex: 'tDoor_B' },
  doorR: { label: '紅門', char: 'R', tex: 'tDoor_R' },
  potion: { label: '血瓶', char: 'H', tex: 'tPotion' },
  keyY: { label: '黃鑰匙', char: 'y', tex: 'tKey_y' },
  keyB: { label: '藍鑰匙', char: 'b', tex: 'tKey_b' },
  keyR: { label: '紅鑰匙', char: 'r', tex: 'tKey_r' },
  gemA: { label: '紅寶石', char: 'A', tex: 'tGem_A' },
  jelly: { label: '果凍怪', char: 'J', tex: 'tJelly' },
  bat: { label: '蝙蝠', char: 'V', tex: 'tBat' },
  golem: { label: '石像兵', char: 'G', tex: 'tGolem' },
  gemD: { label: '藍寶石', char: 'D', tex: 'tGem_D' },
};

let lastFloor = 1; // the floor shown, kept while the student plays and comes back

export class TowerEditScene extends Phaser.Scene {
  constructor() {
    super('TowerEdit');
  }

  create() {
    this.tool = 'select';
    this.floor = Math.min(lastFloor, floorCount(state.tower));
    this.images = [];
    this.objects = []; // { ch, col, row, sprite }
    this.wLabels = [];
    this.bubble = null;
    this.bubbleType = null;
    this.selectedPos = null;
    this.painting = null;
    this.docDrag = null;
    this.ghost = null;

    const cam = this.cameras.main;
    cam.setViewport(BOARD.x, BOARD.y, BOARD.size, BOARD.size);
    cam.setZoom(VIEW_CELL / CELL);
    cam.centerOn((SIZE * CELL) / 2, (SIZE * CELL) / 2);
    cam.setBackgroundColor(BG_COLOR);
    this.hoverG = this.add.graphics().setDepth(30);
    this.selG = this.add.graphics().setDepth(29);

    this.buildBars();
    this.rebuild();
    this.setupInput();
    const unsub = ops.onChange(() => this.onDesignChanged());
    this.events.once('shutdown', () => {
      unsub();
      this.endDocDrag();
      if (this.comparePanel) this.comparePanel.close();
      this.comparePanel = null;
      this.input.keyboard.enabled = true;
      clearOverlay('TowerEdit');
    });
    if (!state.design.designerId) this.showWelcome();
  }

  get rows() {
    return state.tower.levels[this.floor];
  }

  onDesignChanged() {
    if (!state.tower.levels[this.floor]) this.floor = floorCount(state.tower);
    lastFloor = this.floor;
    this.rebuild();
    if (this.bubble && this.bubble.isConnected) this.positionBubble();
  }

  // ---------- drawing ----------

  rebuild() {
    for (const o of this.images) o.destroy();
    for (const o of this.objects) o.sprite.destroy();
    this.images = [];
    this.objects = [];
    const rows = this.rows;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const ch = rows[r][c];
        const x = c * CELL + 16;
        const y = r * CELL + 16;
        this.images.push(this.add.image(x, y, ch === '#' ? 'tWall' : 'tFloor').setDepth(1));
        if (TOWER_SPRITE[ch]) {
          const [tex, anim] = TOWER_SPRITE[ch];
          const s = this.add.sprite(x, y, tex).setDepth(ch === 'P' ? 8 : 6);
          if (anim) s.play({ key: anim, startFrame: Phaser.Math.Between(0, 1) });
          this.objects.push({ ch, col: c, row: r, sprite: s });
        }
      }
    }
    this.drawLabels();
    this.drawSelection();
    this.refreshPanels();
  }

  worldLabel(col, row, text, cls = '', below = false) {
    const el = h('div', { class: `world-label tw-label ${cls}` }, text);
    el.style.left = `${BOARD.x + (col + 0.5) * VIEW_CELL}px`;
    el.style.top = `${BOARD.y + (below ? row + 1 : row) * VIEW_CELL + (below ? 12 : 2)}px`;
    addToOverlay(el, 'TowerEdit');
    this.wLabels.push(el);
  }

  /** Stairs destinations; the open monster bubble's damage preview; "click me" for the hero. */
  drawLabels() {
    for (const el of this.wLabels) el.remove();
    this.wLabels = [];
    const cfg = state.tower.config;
    for (const o of this.objects) {
      if (o.ch === '>') this.worldLabel(o.col, o.row, `往 ${this.floor + 1}F`, '', o.row < SIZE - 1);
      if (o.ch === '<') this.worldLabel(o.col, o.row, `往 ${this.floor - 1}F`, '', o.row < SIZE - 1);
      if (this.bubbleType && MONSTERS[o.ch] === this.bubbleType) {
        const f = fightText(cfg.hero, cfg[this.bubbleType]);
        this.worldLabel(o.col, o.row, f.text, f.bad ? 'tw-bad' : 'tw-dmg', true);
      }
    }
    if (!state.ui.seen.towerHero) {
      const p = this.objects.find((o) => o.ch === 'P');
      if (p) this.worldLabel(p.col, p.row, '點我設定勇者', 'invite tw-above');
    }
  }

  // ---------- input on the floor ----------

  setupInput() {
    this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', (p) => this.onDown(p));
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', () => (this.painting = null));
    this.input.on('gameout', () => !this.docDrag && this.hoverG.clear());
    this.input.keyboard.on('keydown-Z', (e) => (e.ctrlKey || e.metaKey) && this.undo());
    this.input.keyboard.on('keydown-ESC', () => {
      this.closeBubble();
      this.endDocDrag();
      this.rebuild();
    });
  }

  /** Cell under a game-pixel position, or null when outside the floor. */
  cellAtGame(gx, gy) {
    const col = Math.floor((gx - BOARD.x) / VIEW_CELL);
    const row = Math.floor((gy - BOARD.y) / VIEW_CELL);
    if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return null;
    return { col, row };
  }

  objectAt(cell) {
    return this.objects.find((o) => o.col === cell.col && o.row === cell.row) || null;
  }

  onDown(p) {
    if (this.docDrag || p.rightButtonDown()) return;
    const cell = this.cellAtGame(p.x, p.y);
    if (!cell) return;
    if (this.tool === 'select') {
      const hit = this.objectAt(cell);
      if (hit) this.beginObjectDrag(hit, p.event);
      else this.closeBubble();
      return;
    }
    this.closeBubble();
    const ch = TOWER_TOOLS[this.tool].char;
    if (ONE_PER_TOWER.has(ch)) return this.placeOne(ch, cell);
    ops.beginStroke();
    this.painting = { last: null, warned: false };
    this.paintAt(cell);
    return null;
  }

  onMove(p) {
    if (this.docDrag) return;
    const cell = this.cellAtGame(p.x, p.y);
    this.drawHover(cell);
    if (cell && this.painting && `${cell.col},${cell.row}` !== this.painting.last) this.paintAt(cell);
  }

  paintAt(cell) {
    this.painting.last = `${cell.col},${cell.row}`;
    const r = ops.paint(TOWER_TOOLS[this.tool].char, this.floor, cell.col, cell.row);
    if (!r.ok && !this.painting.warned) {
      this.painting.warned = true;
      toast(r.reason);
    }
  }

  /** Start / exit / boss: one in the whole tower. Placing it again moves it here. */
  placeOne(ch, cell) {
    const where = findInTower(state.tower.levels, ch);
    const r = where ? ops.move(where, { floor: this.floor, ...cell }) : ops.place(ch, this.floor, cell.col, cell.row);
    if (!r.ok) toast(r.reason);
    else if (where && where.floor !== this.floor) toast(`已把${NAMES[ch]}由第 ${where.floor} 層移到這裏`, 1600);
    return r;
  }

  okHere(ch, cell, from = null) {
    if (ch === '.') return true;
    if (ONE_PER_TOWER.has(ch) && !from) {
      const where = findInTower(state.tower.levels, ch);
      if (where) return ops.canPlace(ch, this.floor, cell.col, cell.row, where).ok;
    }
    return ops.canPlace(ch, this.floor, cell.col, cell.row, from).ok;
  }

  drawHover(cell) {
    const g = this.hoverG.clear();
    if (!cell) return;
    let good = true;
    if (this.tool === 'select') {
      if (!this.objectAt(cell)) return;
    } else good = this.okHere(TOWER_TOOLS[this.tool].char, cell);
    this.drawCellHover(cell, good);
  }

  drawCellHover(cell, good) {
    this.hoverG.clear().lineStyle(2, good ? 0x4fd1c5 : 0xff4d4f, 1).strokeRect(cell.col * CELL + 1, cell.row * CELL + 1, CELL - 2, CELL - 2);
  }

  // ---------- drag & drop (document-level pointer events, so drags can cross the HTML panels) ----------

  endDocDrag() {
    if (this.docDrag) {
      document.removeEventListener('pointermove', this.docDrag.move);
      document.removeEventListener('pointerup', this.docDrag.up);
      this.docDrag = null;
    }
    if (this.ghost) this.ghost.remove();
    this.ghost = null;
    if (this.paletteEl) this.paletteEl.classList.remove('drop-delete');
    if (this.sideEl) for (const b of this.sideEl.querySelectorAll('.tw-floor.drop')) b.classList.remove('drop');
    this.hoverG.clear();
  }

  listenDoc(move, up) {
    this.docDrag = { move, up };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  makeGhost(tex) {
    const ghost = h('img', { class: 'drag-ghost', src: this.textures.getBase64(tex), alt: '' });
    ghost.style.width = `${VIEW_CELL}px`;
    ghost.style.height = `${VIEW_CELL}px`;
    this.ghost = addToOverlay(ghost, 'TowerEdit');
  }

  onToolPointerDown(e, key) {
    if (e.button !== 0) return;
    e.preventDefault();
    const t = TOWER_TOOLS[key];
    const draggable = t.char && t.char !== '.';
    const start = { x: e.clientX, y: e.clientY };
    let dragging = false;
    const move = (ev) => {
      if (!dragging && draggable && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        dragging = true;
        this.closeBubble();
        this.makeGhost(t.tex);
      }
      if (!dragging) return;
      const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
      this.ghost.style.left = `${gx}px`;
      this.ghost.style.top = `${gy}px`;
      const cell = this.cellAtGame(gx, gy);
      if (cell) {
        const good = this.okHere(t.char, cell);
        this.drawCellHover(cell, good);
        this.ghost.classList.toggle('bad', !good);
      } else {
        this.hoverG.clear();
        this.ghost.classList.remove('bad');
      }
    };
    const up = (ev) => {
      const wasDragging = dragging;
      const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
      const cell = wasDragging ? this.cellAtGame(gx, gy) : null;
      this.endDocDrag();
      if (!wasDragging) return this.selectTool(key);
      if (!cell) return null;
      if (ONE_PER_TOWER.has(t.char)) return this.placeOne(t.char, cell);
      const r = ops.place(t.char, this.floor, cell.col, cell.row);
      if (!r.ok) toast(r.reason);
      return null;
    };
    this.listenDoc(move, up);
  }

  /** Pointer down on an object: drag → move (palette = delete, floor button = that floor); plain click → settings. */
  beginObjectDrag(obj, startEv) {
    const start = { x: startEv.clientX, y: startEv.clientY };
    const from = { floor: this.floor, col: obj.col, row: obj.row };
    let moved = false;
    let target = null;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        moved = true;
        this.closeBubble();
        obj.sprite.setAlpha(0.75).setDepth(40);
      }
      if (!moved) return;
      const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
      const overPalette = gx < BOARD.x - 6 && gy > BAR_TOP;
      const floorBtn = ev.target && ev.target.closest ? ev.target.closest('[data-floor]') : null;
      this.paletteEl.classList.toggle('drop-delete', overPalette && obj.ch !== 'P');
      for (const b of this.sideEl.querySelectorAll('.tw-floor')) b.classList.toggle('drop', b === floorBtn);
      const cell = this.cellAtGame(gx, gy);
      if (cell) {
        target = { floor: this.floor, ...cell };
        obj.sprite.setPosition(cell.col * CELL + 16, cell.row * CELL + 16);
        this.drawCellHover(cell, this.okHere(obj.ch, cell, from));
      } else {
        target = overPalette ? 'bin' : floorBtn ? { floor: Number(floorBtn.dataset.floor), col: obj.col, row: obj.row } : null;
        this.hoverG.clear();
      }
    };
    const up = () => {
      this.endDocDrag();
      if (!moved) {
        if (BUBBLE_OF[obj.ch]) this.openBubbleFor(obj);
        else toast(`拖曳可以移動${NAMES[obj.ch]}；拖到左邊物件欄可以刪除；拖到右邊的樓層可以搬到那一層`, 2200);
        return;
      }
      let r = { ok: true };
      if (target === 'bin') {
        r = ops.remove(from.floor, from.col, from.row);
        if (r.ok) toast(`已刪除${NAMES[obj.ch]}`, 1000);
      } else if (target) {
        r = ops.move(from, target);
        if (r.ok && target.floor !== from.floor) toast(`已把${NAMES[obj.ch]}搬到第 ${target.floor} 層`, 1400);
      }
      if (!r.ok) toast(r.reason);
      if (!r.ok || !target || (target !== 'bin' && target.floor === from.floor && target.col === from.col && target.row === from.row)) this.rebuild();
    };
    this.listenDoc(move, up);
  }

  selectTool(key) {
    this.tool = key;
    this.closeBubble();
    for (const b of this.paletteEl.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.tool === key);
    if (key !== 'select') toast(key === 'erase' ? '擦除：在地圖點擊或拖過要刪除的地方' : `畫筆：在地圖點擊或拖曳，放${TOWER_TOOLS[key].label}`, 1600);
    return null;
  }

  undo() {
    const r = ops.undo();
    toast(r.ok ? '已復原上一步' : r.reason, 900);
  }

  // ---------- floors ----------

  showFloor(f) {
    if (!state.tower.levels[f] || f === this.floor) return;
    this.closeBubble();
    this.floor = f;
    lastFloor = f;
    this.rebuild();
  }

  addFloor() {
    const r = ops.addFloor();
    if (!r.ok) return toast(r.reason);
    this.showFloor(floorCount(state.tower));
    toast(`加了第 ${this.floor} 層。記得用樓梯連接：第 ${this.floor - 1} 層放上樓梯，這層放下樓梯`, 2600);
    return null;
  }

  removeFloor() {
    const f = this.floor;
    const empty = this.rows.every((row, r) => (r === 0 || r === SIZE - 1 ? /^#+$/.test(row) : /^#\.+#$/.test(row)));
    const go = () => {
      const r = ops.removeFloor(f);
      if (!r.ok) toast(r.reason);
      else {
        this.floor = Math.min(f, floorCount(state.tower));
        lastFloor = this.floor;
        this.rebuild();
        toast(`已刪除第 ${f} 層（可以按「復原」）`, 1600);
      }
      return '';
    };
    if (empty) return go();
    modal({
      owner: 'TowerEdit',
      title: `刪除第 ${f} 層`,
      body: `這層的牆、怪物和物件都會刪除，上面的樓層會向下移一層。之後可以按「復原」。`,
      okText: '刪除',
      cancelText: '取消',
      onOk: go,
    });
    return null;
  }

  // ---------- settings bubbles ----------

  openBubbleFor(obj) {
    const [type, tab] = BUBBLE_OF[obj.ch];
    this.openBubble(type, tab, { col: obj.col, row: obj.row });
  }

  /** at = the cell the bubble points to on this floor, or null (opened from the side panel). */
  openBubble(type, tab = 0, at = null) {
    this.closeBubble();
    if (type === 'hero' && !state.ui.seen.towerHero) {
      state.ui.seen.towerHero = true;
      saveUi();
    }
    this.bubbleType = type;
    this.selectedPos = at;
    const bubble = buildBubble({
      type,
      defs: TOWER_DEFS,
      startTab: tab,
      getCfg: () => state.tower.config,
      onChange: (key, value) => {
        const r = ops.setVariable(key, value);
        if (!r.ok) toast(r.reason);
      },
      onClose: () => this.closeBubble(),
    });
    addToOverlay(bubble, 'TowerEdit');
    this.bubble = bubble;
    this.positionBubble();
    this.drawLabels();
    this.drawSelection();
  }

  positionBubble() {
    if (!this.bubble) return;
    const w = this.bubble.offsetWidth || 310;
    const hgt = this.bubble.offsetHeight || 220;
    let left;
    let top;
    if (this.selectedPos) {
      const sx = BOARD.x + (this.selectedPos.col + 0.5) * VIEW_CELL;
      const sy = BOARD.y + (this.selectedPos.row + 0.5) * VIEW_CELL;
      left = sx + 30 + w < 952 ? sx + 30 : Math.max(8, sx - 30 - w);
      top = sy - hgt / 2;
    } else {
      left = 720 - w - 8;
      top = BAR_TOP + 12;
    }
    this.bubble.style.left = `${left}px`;
    this.bubble.style.top = `${Math.min(Math.max(BAR_TOP + 6, top), 538 - hgt)}px`;
  }

  drawSelection() {
    const g = this.selG.clear();
    if (!this.selectedPos) return;
    const { col, row } = this.selectedPos;
    g.lineStyle(2, 0x4fd1c5, 1).strokeRect(col * CELL - 2, row * CELL - 2, CELL + 4, CELL + 4);
  }

  closeBubble() {
    if (this.bubble) this.bubble.remove();
    const had = !!this.bubbleType;
    this.bubble = null;
    this.bubbleType = null;
    this.selectedPos = null;
    this.selG.clear();
    if (had) this.drawLabels();
  }

  // ---------- HTML bars and panels ----------

  buildBars() {
    this.versionEl = h('span', { class: 'pill-badge' });
    const top = h(
      'div',
      { class: 'ed-top' },
      appTabs(this.game, 'Edit'),
      modeSwitch(this.game),
      this.versionEl,
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', title: '比較兩個版本：改了甚麼、試玩數據', onclick: () => this.toggleCompare() }, h('span', { html: icon('switch-horizontal', 16) }), '比較版本'),
      h('button', { class: 'btn', title: '復原（Ctrl+Z）', onclick: () => this.undo() }, h('span', { html: icon('arrow-back-up', 16) }), '復原'),
      h('button', { class: 'btn', onclick: () => this.playSelf() }, h('span', { html: icon('player-play', 16) }), '自己試'),
      h('button', { class: 'btn primary', onclick: () => this.playPeer() }, h('span', { html: icon('users', 16) }), '同學試玩'),
    );
    addToOverlay(top, 'TowerEdit');

    const tools = Object.entries(TOWER_TOOLS).map(([key, t]) => {
      const img = t.tex ? h('img', { src: this.textures.getBase64(t.tex), alt: '', draggable: 'false' }) : h('span', { html: icon(t.icon, 20) });
      return h(
        'button',
        {
          class: `tool${key === this.tool ? ' on' : ''}${t.char && t.char !== '.' ? ' draggable' : ''}`,
          'data-tool': key,
          title: t.char && t.char !== '.' ? `${t.label}：拖到地圖放置，或按一下作畫筆` : t.label,
          onpointerdown: (e) => this.onToolPointerDown(e, key),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && this.selectTool(key),
        },
        h('span', { class: 'tool-img' }, img),
        h('span', { class: 'tool-label' }, t.label),
      );
    });
    this.paletteEl = h(
      'div',
      { class: 'tw-palette' },
      h('div', { class: 'tw-head' }, '物件'),
      h('div', { class: 'tw-tools' }, tools),
      h('p', { class: 'tw-hint muted' }, '拖到地圖放置・拖回這裏刪除・點擊勇者、怪物、寶石或血瓶改設定・每次只改一項'),
      h('div', { class: 'drop-delete-hint', 'aria-hidden': 'true' }, h('span', { html: icon('eraser', 18) }), '放開即刪除'),
    );
    addToOverlay(this.paletteEl, 'TowerEdit');

    this.sideEl = h('div', { class: 'tw-side' });
    addToOverlay(this.sideEl, 'TowerEdit');
  }

  refreshPanels() {
    if (!this.sideEl) return;
    const t = state.tower;
    const cfg = t.config;
    const n = floorCount(t);
    const floors = [];
    for (let f = n; f >= 1; f--) {
      const has = (ch) => t.levels[f].some((row) => row.includes(ch));
      const tags = [has('P') ? '起點' : '', has('X') ? '出口' : '', has('M') ? '魔王' : ''].filter(Boolean).join('・');
      floors.push(
        h(
          'button',
          {
            class: `tw-floor${f === this.floor ? ' on' : ''}`,
            'data-floor': String(f),
            'aria-label': `${f}F${tags ? `：${tags}` : ''}`,
            'aria-pressed': String(f === this.floor),
            onclick: () => this.showFloor(f),
          },
          h('b', {}, `${f}F`),
          tags ? h('span', { class: 'muted' }, tags) : null,
        ),
      );
    }
    const issues = ops.validate();
    this.sideEl.replaceChildren(
      h('div', { class: 'tw-head' }, `樓層（${n}/${MAX_FLOORS}）`),
      h('div', { class: `tw-floors${n > 5 ? ' two' : ''}` }, floors), // two columns with many floors, so the checks stay in view
      h(
        'div',
        { class: 'tw-row' },
        h('button', { class: 'btn small', disabled: n >= MAX_FLOORS, onclick: () => this.addFloor() }, h('span', { html: icon('plus', 14) }), '加一層'),
        h('button', { class: 'btn small', disabled: n <= 1, onclick: () => this.removeFloor() }, h('span', { html: icon('trash', 14) }), `刪除 ${this.floor}F`),
      ),
      // checks right under the floors, so they stay in view with many floors
      issues.length
        ? h('ul', { class: 'tw-issues' }, issues.map((x) => h('li', {}, x)))
        : h('p', { class: 'tw-ok' }, h('span', { html: icon('circle-check', 16) }), '可以試玩'),
      // does not block play: the student may still test it and find out (owner, 2026-12-06)
      h('div', {}, ops.warnings().map((x) => h('p', { class: 'tw-warn', role: 'status' }, h('span', { html: icon('alert-triangle', 16) }), x))),
      h('div', { class: 'tw-head' }, '勇者和通關'),
      h(
        'button',
        { class: 'tw-card', 'aria-label': `勇者：HP ${cfg.hero.hp}・攻 ${cfg.hero.atk}・防 ${cfg.hero.def}`, onclick: () => this.openBubble('hero', 0) },
        h('img', { src: this.textures.getBase64('tHero'), alt: '' }),
        h('span', {}, h('b', {}, '勇者'), h('span', { class: 'muted' }, `HP ${cfg.hero.hp}・攻 ${cfg.hero.atk}・防 ${cfg.hero.def}`)),
      ),
      h(
        'button',
        {
          class: 'tw-card',
          'aria-label': `${cfg.game.goal === 'boss' ? '通關：打倒魔王' : '通關：到出口'}・預測傷害：${cfg.game.predict ? '顯示' : '不顯示'}`,
          onclick: () => this.openBubble('hero', 2),
        },
        h('span', { class: 'tw-card-ico', html: icon(cfg.game.goal === 'boss' ? 'crown' : 'door-exit', 22) }),
        h('span', {}, h('b', {}, cfg.game.goal === 'boss' ? '通關：打倒魔王' : '通關：到出口'), h('span', { class: 'muted' }, `預測傷害：${cfg.game.predict ? '顯示' : '不顯示'}`)),
      ),
    );
    if (this.versionEl) this.versionEl.textContent = `魔塔 v${t.version}`;
  }

  // ---------- compare ----------

  async toggleCompare() {
    if (this.comparePanel) {
      this.comparePanel.close();
      this.comparePanel = null;
      this.input.keyboard.enabled = true;
      return;
    }
    if (this.compareLoading) return;
    this.closeBubble();
    const me = state.design.designerId;
    let extra = [];
    let comments = [];
    if (me) {
      this.compareLoading = true;
      if (platformMode() === 'cloud') toast('正在取回試玩數據和留言…', 1500);
      try {
        const [s, c, modes] = await Promise.all([fetchSessionsFor(me), listComments(me, me), entryModes(me)]);
        extra = s;
        comments = c.filter((x) => modes.get(x.entry) === 'tower');
      } catch {
        toast('未能連接作品平台：只顯示這部電腦的試玩數據', 2600);
      }
      this.compareLoading = false;
      if (!this.sys.isActive() || this.comparePanel) return;
    }
    this.input.keyboard.enabled = false;
    this.comparePanel = createTowerComparePanel({ owner: 'TowerEdit', designerId: me, extraSessions: extra, comments, onClose: () => this.toggleCompare() });
  }

  // ---------- play ----------

  playSelf() {
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    startPlay(this.game, 'self', 'tower');
    return null;
  }

  playPeer() {
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    this.closeBubble();
    modal({
      owner: 'TowerEdit',
      title: '同學試玩（魔塔）',
      body: '請試玩的同學輸入暱稱。只玩一次、不可以重來；試玩時不要提示，留意他先去哪裏、在哪隻怪物前停下來想、哪道門用了哪條鑰匙。試完問他：「你頭先點解咁揀？」「當時覺得點？」',
      inputLabel: '試玩同學的暱稱',
      placeholder: '例如 跳跳虎',
      okText: '開始試玩',
      cancelText: '取消',
      onOk: (v) => {
        if (!v) return '請先輸入試玩同學的暱稱';
        if (!NICK_RE.test(v)) return '暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格';
        if (v.toLowerCase() === String(state.design.designerId || '').toLowerCase()) return '試玩者要是另一位同學（暱稱不可以和設計者相同）';
        state.testerId = v;
        startPlay(this.game, 'peer', 'tower');
        return '';
      },
    });
    return null;
  }

  showWelcome() {
    modal({
      owner: 'TowerEdit',
      title: '歡迎來到魔塔 Maker',
      body: '你會設計一座魔塔：勇者有 HP、攻擊力和防禦力，碰到怪物會自動戰鬥；三種顏色的門要用同色的鑰匙打開。把左邊的物件拖到地圖，點擊勇者或怪物改數值，然後請同學試玩。先為自己取一個暱稱（其他人會看到，不要用真實姓名）。',
      inputLabel: '你的暱稱',
      placeholder: '例如 跳跳虎、Pixel_7',
      okText: '開始設計',
      onOk: (v) => {
        if (!v) return '請先輸入暱稱';
        if (!NICK_RE.test(v)) return '暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格';
        state.design.designerId = v;
        saveDesignSoon();
        return '';
      },
    });
  }
}
