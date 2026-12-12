// 魔塔 Maker editor (D-035): the 設計室 in 魔塔 mode. Same interaction as the platform editor (D-028):
//   * drag any palette item (left) onto the floor to place it; drag an object to move it; drop it on the palette
//     to delete it, or on a floor button (right) to move it to that floor;
//   * click a palette item (without dragging) to use it as a brush;
//   * click the hero, a monster, a gem or a potion to open its settings bubble.
// One floor (11 × 11) is shown at a time; floors are chosen on the right. Every change goes through src/tower/ops.js.
//
// Layout (UI v2, D-042): the game is one floor only (11 × 11 cells of 32 px = 352 × 352 game pixels). The palette (left
// column, or a scrolling row on an upright tablet and the phone) and the side panel (floors, checks, hero, goal) are
// HTML around the game (src/ui/shell.js): tabs in the top rail, actions in the dock, version in the bottom strip or the
// mode row. buildBars() builds them for the current layout and runs again when it changes (relayout). Phone: the
// settings bubble is a bottom sheet.

import Phaser from 'phaser';
import { appTabs, modeSwitch, goButton, saveState, gameReadout } from '../ui/tabs.js';
import { mount, pointIn, setGameSize, onLayout, layout, openSheet, clearShell } from '../ui/shell.js';
import { platformMode, fetchSessionsFor, listComments, entryModes, NICK_RE } from '../platform/store.js';
import { state, saveUi, saveDesignSoon, startPlay } from '../state.js';
import * as ops from '../tower/ops.js';
import { SIZE, MAX_FLOORS, BOSS, ONE_PER_TOWER, floorCount, findInTower, monsterOf, monsterChars, monsterName, nameOf } from '../tower/design.js';
import { TOWER_BUBBLES, towerRowUi, monsterBubble, bubbleOf, fightText } from '../tower/ui.js';
import { buildBubble } from '../ui/bubbles.js';
import { createTowerComparePanel } from '../ui/towerComparePanel.js';
import { TOWER_SPRITE, monsterSprite } from '../textures.js';
import { h, addToOverlay, clearOverlay, toast, modal, clientToGame, gameToClient, placeBubble, pointerClient } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { BG_COLOR } from './PlayScene.js';
import { t } from '../i18n.js';
import { askPrediction } from '../ui/predict.js';

const CELL = 32; // world px per cell
const VIEW_CELL = 32; // game px per cell (the canvas is the floor; CSS scales it)
const BOARD = { x: 0, y: 0, size: SIZE * VIEW_CELL };
// the HTML slots this scene fills (rebuilt when the layout changes; dialogs stay open)
const BAR_SLOTS = ['rail', 'railEnd', 'mode', 'tools', 'side', 'dock', 'over', 'cover', 'strip', 'sheet'];
// editor marks on the floor (UI v2 palette): hover = secondary, selected = accent, cannot place = red
const HOVER = 0xdce7f0;
const SELECTED = 0xffd21f;
const BAD = 0xff5a4e;

export const TOWER_TOOLS = {
  select: { label: t('選取'), icon: 'hand-finger' },
  erase: { label: t('擦除'), char: '.', icon: 'eraser' },
  wall: { label: t('牆'), char: '#', tex: 'tWall' },
  start: { label: t('起點'), char: 'P', tex: 'tHero' },
  up: { label: t('上樓梯'), char: '>', tex: 'tUp' },
  down: { label: t('下樓梯'), char: '<', tex: 'tDown' },
  exit: { label: t('出口'), char: 'X', tex: 'tExit' },
  doorY: { label: t('黃門'), char: 'Y', tex: 'tDoor_Y' },
  doorB: { label: t('藍門'), char: 'B', tex: 'tDoor_B' },
  doorR: { label: t('紅門'), char: 'R', tex: 'tDoor_R' },
  potion: { label: t('血瓶'), char: 'H', tex: 'tPotion' },
  keyY: { label: t('黃鑰匙'), char: 'y', tex: 'tKey_y' },
  keyB: { label: t('藍鑰匙'), char: 'b', tex: 'tKey_b' },
  keyR: { label: t('紅鑰匙'), char: 'r', tex: 'tKey_r' },
  gemA: { label: t('紅寶石'), char: 'A', tex: 'tGem_A' },
  gemD: { label: t('藍寶石'), char: 'D', tex: 'tGem_D' },
};
// Monster kinds are tools too ('mon:J'), listed in their own part of the palette (the student can add more).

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

    setGameSize(BOARD.size, BOARD.size);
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
    const offLayout = onLayout(() => this.relayout());
    const unsub = ops.onChange(() => this.onDesignChanged());
    const onAi = (cells) => this.highlightCells(cells);
    this.game.events.on('ai-highlight', onAi);
    this.events.once('shutdown', () => {
      unsub();
      offLayout();
      this.game.events.off('ai-highlight', onAi);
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

  /** Tool definition of a palette key: a fixed tool, or a monster kind 'mon:<ch>'. */
  toolOf(key) {
    if (key.startsWith('mon:')) {
      const ch = key.slice(4);
      const cfg = state.tower.config;
      return monsterOf(cfg, ch) ? { label: monsterName(cfg, ch), char: ch, tex: this.spriteOf(ch)[0] } : TOWER_TOOLS.select;
    }
    return TOWER_TOOLS[key];
  }

  /** [texture, animation] of a map character (monsters in their own look and colour). */
  spriteOf(ch) {
    const m = monsterOf(state.tower.config, ch);
    return m ? monsterSprite(this, m.look, m.color) : TOWER_SPRITE[ch];
  }

  spriteSrc(look, color) {
    return this.textures.getBase64(monsterSprite(this, look, color)[0]);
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
        const spr = this.spriteOf(ch);
        if (spr) {
          const [tex, anim] = spr;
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
      if (o.ch === '>') this.worldLabel(o.col, o.row, t('往 {0}F', this.floor + 1), '', o.row < SIZE - 1);
      if (o.ch === '<') this.worldLabel(o.col, o.row, t('往 {0}F', this.floor - 1), '', o.row < SIZE - 1);
      if (this.bubbleType === `mon:${o.ch}`) {
        const f = fightText(cfg.hero, cfg.monsters[o.ch]);
        this.worldLabel(o.col, o.row, f.text, f.bad ? 'tw-bad' : 'tw-dmg', true);
      }
    }
    if (!state.ui.seen.towerHero) {
      const p = this.objects.find((o) => o.ch === 'P');
      if (p) this.worldLabel(p.col, p.row, t('點我設定勇者'), 'invite tw-above');
    }
  }

  // ---------- input on the floor ----------

  setupInput() {
    this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', (p) => this.onDown(p));
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', () => (this.painting = null));
    this.input.on('gameout', () => {
      if (this.docDrag) return;
      this.hoverG.clear();
      if (this.readout) this.readout.cell(null);
    });
    this.input.keyboard.on('keydown-Z', (e) => (e.ctrlKey || e.metaKey) && this.undo());
    // number keys 1–9, 0: the first ten palette tools (UI v2 §7)
    const order = Object.keys(TOWER_TOOLS).slice(0, 10);
    this.input.keyboard.on('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = '1234567890'.indexOf(e.key);
      if (i >= 0 && order[i]) this.selectTool(order[i]);
    });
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
    if (this.docDrag || p.rightButtonDown() || p.downElement !== this.game.canvas) return;
    const cell = this.cellAtGame(p.x, p.y);
    if (!cell) return;
    if (this.tool === 'select') {
      const hit = this.objectAt(cell);
      if (hit) this.beginObjectDrag(hit, pointerClient(p));
      else this.closeBubble();
      return;
    }
    this.closeBubble();
    const ch = this.toolOf(this.tool).char;
    if (ONE_PER_TOWER.has(ch)) return this.placeOne(ch, cell);
    ops.beginStroke();
    this.painting = { last: null, warned: false };
    this.paintAt(cell);
    return null;
  }

  onMove(p) {
    if (this.docDrag) return;
    const cell = this.cellAtGame(p.x, p.y);
    if (this.readout) this.readout.cell(cell);
    this.drawHover(cell);
    if (cell && this.painting && `${cell.col},${cell.row}` !== this.painting.last) this.paintAt(cell);
  }

  paintAt(cell) {
    this.painting.last = `${cell.col},${cell.row}`;
    const r = ops.paint(this.toolOf(this.tool).char, this.floor, cell.col, cell.row);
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
    else if (where && where.floor !== this.floor) toast(t('已把{0}由第 {1} 層移到這裏', nameOf(state.tower.config, ch), where.floor), 1600);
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
    } else good = this.okHere(this.toolOf(this.tool).char, cell);
    this.drawCellHover(cell, good);
  }

  drawCellHover(cell, good) {
    this.hoverG.clear().lineStyle(2, good ? HOVER : BAD, 1).strokeRect(cell.col * CELL + 1, cell.row * CELL + 1, CELL - 2, CELL - 2);
  }

  // ---------- drag & drop (document-level pointer events, so drags can cross the HTML panels) ----------

  endDocDrag() {
    if (this.docDrag) {
      document.removeEventListener('pointermove', this.docDrag.move);
      document.removeEventListener('pointerup', this.docDrag.up);
      document.removeEventListener('pointercancel', this.docDrag.cancel);
      this.docDrag = null;
    }
    if (this.ghost) this.ghost.remove();
    this.ghost = null;
    if (this.paletteEl) this.paletteEl.classList.remove('drop-delete');
    if (this.sideEl) for (const b of this.sideEl.querySelectorAll('.tw-floor.drop')) b.classList.remove('drop');
    this.hoverG.clear();
  }

  /** cancel: the browser took the pointer (e.g. the phone's palette row started scrolling): drop the drag. */
  listenDoc(move, up, cancel = () => this.endDocDrag()) {
    this.docDrag = { move, up, cancel };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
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
    const t = this.toolOf(key);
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
      if (this.readout) this.readout.cell(cell);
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
  beginObjectDrag(obj, start) {
    // start: browser pixels (pointerClient); a touch's Phaser event has no clientX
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
      const overPalette = pointIn(this.paletteEl, ev.clientX, ev.clientY);
      // (a touch keeps sending its events to where it started: look up what is under the finger)
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const floorBtn = under && under.closest ? under.closest('[data-floor]') : null;
      this.paletteEl.classList.toggle('drop-delete', overPalette && obj.ch !== 'P');
      for (const b of this.sideEl.querySelectorAll('.tw-floor')) b.classList.toggle('drop', b === floorBtn);
      const cell = this.cellAtGame(gx, gy);
      if (this.readout) this.readout.cell(cell);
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
      const name = nameOf(state.tower.config, obj.ch);
      if (!moved) {
        if (bubbleOf(state.tower.config, obj.ch)) this.openBubbleFor(obj);
        else toast(t('拖曳可以移動{0}；拖到物件欄可以刪除；拖到樓層可以搬到那一層', name), 2200);
        return;
      }
      let r = { ok: true };
      if (target === 'bin') {
        r = ops.remove(from.floor, from.col, from.row);
        if (r.ok) toast(t('已刪除{0}', name), 1000);
      } else if (target) {
        r = ops.move(from, target);
        if (r.ok && target.floor !== from.floor) toast(t('已把{0}搬到第 {1} 層', name, target.floor), 1400);
      }
      if (!r.ok) toast(r.reason);
      if (!r.ok || !target || (target !== 'bin' && target.floor === from.floor && target.col === from.col && target.row === from.row)) this.rebuild();
    };
    const cancel = () => {
      this.endDocDrag();
      this.rebuild();
    };
    this.listenDoc(move, up, cancel);
  }

  selectTool(key) {
    this.tool = key;
    this.closeBubble();
    for (const b of this.paletteEl.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.tool === key);
    if (key !== 'select') toast(key === 'erase' ? t('擦除：在地圖點擊或拖過要刪除的地方') : t('畫筆：在地圖點擊或拖曳，放{0}', this.toolOf(key).label), 1600);
    return null;
  }

  undo() {
    const r = ops.undo();
    toast(r.ok ? t('已復原上一步') : r.reason, 900);
  }

  /** G-Bot changed these cells (D-038): show their floor and outline them for a moment. */
  highlightCells(cells) {
    const list = (cells || []).filter((c) => c && Number.isInteger(c.floor) && Number.isInteger(c.col) && Number.isInteger(c.row));
    if (!list.length) return;
    if (!list.some((c) => c.floor === this.floor) && state.tower.levels[list[0].floor]) this.showFloor(list[0].floor);
    if (this.aiMark) this.aiMark.destroy();
    const g = (this.aiMark = this.add.graphics().setDepth(40));
    g.lineStyle(3, 0xf2c14e, 1);
    for (const c of list) if (c.floor === this.floor) g.strokeRect(c.col * CELL + 1, c.row * CELL + 1, CELL - 2, CELL - 2);
    this.tweens.add({
      targets: g,
      alpha: { from: 1, to: 0.2 },
      yoyo: true,
      repeat: 2,
      duration: 380,
      onComplete: () => {
        g.destroy();
        if (this.aiMark === g) this.aiMark = null;
      },
    });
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
    toast(t('加了第 {0} 層。記得用樓梯連接：第 {1} 層放上樓梯，這層放下樓梯', this.floor, this.floor - 1), 2600);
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
        toast(t('已刪除第 {0} 層（可以按「復原」）', f), 1600);
      }
      return '';
    };
    if (empty) return go();
    modal({
      owner: 'TowerEdit',
      title: t('刪除第 {0} 層', f),
      body: t('這層的牆、怪物和物件都會刪除，上面的樓層會向下移一層。之後可以按「復原」。'),
      okText: t('刪除'),
      cancelText: t('取消'),
      onOk: go,
    });
    return null;
  }

  // ---------- settings bubbles ----------

  openBubbleFor(obj) {
    const [type, tab] = bubbleOf(state.tower.config, obj.ch);
    this.openBubble(type, tab, { col: obj.col, row: obj.row });
  }

  /** at = the cell the bubble points to on this floor, 'palette' (next to the palette) or null (from the side panel). */
  openBubble(type, tab = 0, at = null) {
    this.closeBubble();
    if (type === 'hero' && !state.ui.seen.towerHero) {
      state.ui.seen.towerHero = true;
      saveUi();
    }
    this.bubbleType = type;
    this.selectedPos = at && at !== 'palette' ? at : null;
    this.bubbleAt = at;
    const ch = type.startsWith('mon:') ? type.slice(4) : null;
    const bubble = buildBubble({
      type,
      defs: { bubbles: TOWER_BUBBLES, rows: (key) => towerRowUi(key, (look, color) => this.spriteSrc(look, color)) },
      def: ch ? monsterBubble(ch) : null,
      footer: ch && ch !== BOSS ? () => this.monsterFooter(ch) : null,
      startTab: tab,
      getCfg: () => state.tower.config,
      onChange: (key, value) => {
        const r = ops.setVariable(key, value);
        if (!r.ok) toast(r.reason);
      },
      onClose: () => this.closeBubble(),
    });
    this.bubble = bubble;
    if (layout() === 'phone') {
      openSheet(bubble, 'TowerEdit', () => this.closeBubble()); // phone: a bottom sheet
      this.drawLabels();
      this.drawSelection();
      return;
    }
    addToOverlay(bubble, 'TowerEdit');
    this.positionBubble();
    // re-place when it changes size (switching tabs, longer English rows) so it stays inside the stage
    this.bubbleSize = new ResizeObserver(() => this.positionBubble());
    this.bubbleSize.observe(this.bubble);
    this.drawLabels();
    this.drawSelection();
  }

  /** Next to the cell, the palette's monster part, or the side panel (whichever opened it); kept inside the stage. */
  positionBubble() {
    if (!this.bubble || this.bubble.classList.contains('sheet')) return;
    let anchor;
    if (this.bubbleAt === 'palette' && this.monToolsEl && this.monToolsEl.isConnected) anchor = this.monToolsEl.getBoundingClientRect();
    else if (this.selectedPos) {
      const a = gameToClient(BOARD.x + this.selectedPos.col * VIEW_CELL, BOARD.y + this.selectedPos.row * VIEW_CELL);
      const b = gameToClient(BOARD.x + (this.selectedPos.col + 1) * VIEW_CELL, BOARD.y + (this.selectedPos.row + 1) * VIEW_CELL);
      anchor = { left: a.x, top: a.y, right: b.x, bottom: b.y };
    } else if (this.sideEl && this.sideEl.isConnected) {
      const r = this.sideEl.getBoundingClientRect();
      anchor = { left: r.left, right: r.left, top: r.top, bottom: r.top + 200 }; // left of the side panel, near its top
    } else anchor = document.getElementById('game').getBoundingClientRect();
    placeBubble(this.bubble, anchor);
  }

  drawSelection() {
    const g = this.selG.clear();
    if (!this.selectedPos) return;
    const { col, row } = this.selectedPos;
    g.lineStyle(2, SELECTED, 1).strokeRect(col * CELL - 2, row * CELL - 2, CELL + 4, CELL + 4);
  }

  /** Bottom of a monster bubble: how many are on the map, and delete the kind. */
  monsterFooter(ch) {
    const n = ops.countOnMap(ch);
    return h(
      'div',
      { class: 'b-foot' },
      h('span', { class: 'muted' }, n ? t('地圖上有 {0} 隻', n) : t('未放在地圖上')),
      h('button', { class: 'btn small danger', onclick: () => this.deleteMonster(ch) }, h('span', { html: icon('trash', 14) }), t('刪除這種怪物')),
    );
  }

  deleteMonster(ch) {
    const cfg = state.tower.config;
    const name = monsterName(cfg, ch);
    const n = ops.countOnMap(ch);
    const go = () => {
      const r = ops.removeMonster(ch);
      if (!r.ok) return toast(r.reason);
      this.closeBubble();
      if (this.tool === `mon:${ch}`) this.tool = 'select';
      this.refreshMonsterTools();
      toast(t('已刪除{0}{1}，可以按「復原」', name, n ? t('（地圖上 {0} 隻）', n) : ''), 1800);
      return '';
    };
    if (!n) return go();
    modal({
      owner: 'TowerEdit',
      title: t('刪除{0}', name),
      body: t('地圖上的 {0} 隻{1}會一齊刪除。之後可以按「復原」。', n, name),
      okText: t('刪除'),
      cancelText: t('取消'),
      onOk: go,
    });
    return null;
  }

  addMonster() {
    const r = ops.addMonster('jelly');
    if (!r.ok) return toast(r.reason);
    this.refreshMonsterTools();
    this.openBubble(`mon:${r.ch}`, 1, 'palette');
    toast(t('加了一種新怪物：揀造型、顏色和名字，再在「數值」改 HP、攻擊力、防禦力'), 2600);
    return null;
  }

  closeBubble() {
    if (this.bubbleSize) this.bubbleSize.disconnect();
    this.bubbleSize = null;
    if (this.bubble) this.bubble.remove();
    const had = !!this.bubbleType;
    this.bubble = null;
    this.bubbleType = null;
    this.bubbleAt = null;
    this.selectedPos = null;
    this.selG.clear();
    if (had) this.drawLabels();
  }

  // ---------- HTML bars and panels ----------

  /** The layout changed (window size, rotation, touch): rebuild the HTML around the game. Dialogs stay open. */
  relayout() {
    if (!this.sys.isActive()) return;
    this.endDocDrag();
    this.closeBubble();
    if (this.comparePanel) this.comparePanel.close();
    this.comparePanel = null;
    this.input.keyboard.enabled = true;
    clearShell('TowerEdit', BAR_SLOTS);
    this.buildBars();
    this.rebuild();
  }

  buildBars() {
    const L = layout();
    const phone = L === 'phone';
    // UI v2 (D-042): tabs in the top rail, actions in the dock, version in the bottom strip (desktop) or the mode row
    mount('rail', h('div', { class: 'rail-group' }, appTabs(this.game, 'Edit'), modeSwitch(this.game)), 'TowerEdit');
    const undoBtn = () => h('button', { class: 'btn', title: t('復原（Ctrl+Z）'), onclick: () => this.undo() }, h('span', { html: icon('arrow-back-up', 18) }), h('span', { class: 'btn-label' }, t('復原')));
    const compareBtn = h('button', { class: 'btn', title: t('比較兩個版本：改了甚麼、試玩數據'), onclick: () => this.toggleCompare() }, h('span', { html: icon('switch-horizontal', 18) }), phone ? t('比較') : t('比較版本'));
    const play = [h('button', { class: 'btn', onclick: () => this.playSelf() }, h('span', { html: icon('player-play', 18) }), t('自己試')), goButton(t('同學試玩'), () => this.playPeer(), 'users')];
    if (phone) {
      mount('railEnd', h('div', { class: 'rail-group' }, compareBtn), 'TowerEdit');
      mount('dock', h('div', { class: 'ed-acts phone-acts' }, play), 'TowerEdit');
    } else {
      mount('dock', h('div', { class: 'ed-acts' }, undoBtn(), compareBtn, h('span', { class: 'flex' }), play), 'TowerEdit');
    }
    this.versionEl = h('span', { class: L === 'desktop' ? 'strip-item' : 'stk' });
    if (L === 'desktop') mount('strip', h('div', { class: 'strip-group' }, this.versionEl, saveState(), h('span', { class: 'strip-hint' }, t('拖到地圖放置・拖回物件欄刪除・拖到樓層搬到那一層'))), 'TowerEdit');
    else mount('mode', h('div', { class: 'mode-items' }, this.versionEl, phone ? modeSwitch(this.game) : null, saveState()), 'TowerEdit');
    this.readout = gameReadout();
    mount('over', this.readout.el, 'TowerEdit');

    const tools = Object.keys(TOWER_TOOLS).map((key, i) => this.toolButton(key, i < 10 ? String((i + 1) % 10) : null));
    this.monToolsEl = h('div', { class: 'tw-tools tw-mon-tools' });
    this.paletteEl = h(
      'div',
      { class: 'tw-palette' },
      h('div', { class: 'tw-head' }, t('物件')),
      h('div', { class: 'tw-tools' }, tools),
      h('div', { class: 'tw-head' }, t('怪物')),
      this.monToolsEl,
      h('p', { class: 'tw-hint muted' }, t('拖到地圖放置・拖回這裏刪除・點擊地圖上的勇者、怪物、寶石或血瓶改設定；怪物也可以按它的齒輪')),
      h('div', { class: 'drop-delete-hint', 'aria-hidden': 'true' }, h('span', { html: icon('eraser', 18) }), t('放開即刪除')),
    );
    // phone: 復原 stays at the left of the scrolling palette row
    mount('tools', h('div', { class: `tool-strip tw-strip${phone ? ' has-undo' : ''}` }, phone ? undoBtn() : null, this.paletteEl), 'TowerEdit');
    // phone: the palette's own hint is hidden (the palette is one scrolling row); say how to place and move here
    if (phone) mount('tools', h('p', { class: 'tool-hint' }, t('放置：把物件向上拖到地圖・移動：按住地圖上的物件拖動・拖回物件列＝刪除・點一下＝設定')), 'TowerEdit');

    this.sideEl = h('div', { class: 'tw-side' });
    mount('side', this.sideEl, 'TowerEdit');
    this.refreshMonsterTools();
  }

  /** hotkey: '1'…'0' for the first ten tools (shown on the desktop), or null. */
  toolButton(key, hotkey = null) {
    const tool = this.toolOf(key);
    const img = tool.tex ? h('img', { src: this.textures.getBase64(tool.tex), alt: '', draggable: 'false' }) : h('span', { html: icon(tool.icon, 20) });
    return h(
      'button',
      {
        class: `tool${key === this.tool ? ' on' : ''}${tool.char && tool.char !== '.' ? ' draggable' : ''}`,
        'data-tool': key,
        title: tool.char && tool.char !== '.' ? t('{0}：拖到地圖放置，或按一下作畫筆', tool.label) : tool.label,
        onpointerdown: (e) => this.onToolPointerDown(e, key),
        onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && this.selectTool(key),
        'aria-keyshortcuts': hotkey,
      },
      hotkey ? h('kbd', { class: 'hk', 'aria-hidden': 'true' }, hotkey) : null,
      h('span', { class: 'tool-img' }, img),
      h('span', { class: 'tool-label' }, tool.label),
    );
  }

  /** The palette's monster part: every kind (with a gear for its settings), then 「新怪物」. */
  refreshMonsterTools() {
    if (!this.monToolsEl) return;
    const cfg = state.tower.config;
    if (this.tool.startsWith('mon:') && !monsterOf(cfg, this.tool.slice(4))) this.tool = 'select';
    const kinds = monsterChars(cfg).map((ch) =>
      h(
        'div',
        { class: 'tool-wrap' },
        this.toolButton(`mon:${ch}`),
        h('button', {
          class: 'tool-edit',
          title: t('{0}：設定', monsterName(cfg, ch)),
          'aria-label': t('{0}：設定', monsterName(cfg, ch)),
          html: icon('settings', 13),
          onclick: () => this.openBubble(`mon:${ch}`, 0, 'palette'),
        }),
      ),
    );
    this.monToolsEl.replaceChildren(
      ...kinds,
      h('button', { class: 'tool tw-add-mon', title: t('新怪物：揀造型、顏色、名字和數值'), onclick: () => this.addMonster() }, h('span', { class: 'tool-img', html: icon('plus', 20) }), h('span', { class: 'tool-label' }, t('新怪物'))),
    );
  }

  refreshPanels() {
    if (!this.sideEl) return;
    this.refreshMonsterTools();
    const tw = state.tower;
    const cfg = tw.config;
    const n = floorCount(tw);
    const floors = [];
    for (let f = n; f >= 1; f--) {
      const has = (ch) => tw.levels[f].some((row) => row.includes(ch));
      const tags = [has('P') ? t('起點') : '', has('X') ? t('出口') : '', has('M') ? t('魔王') : ''].filter(Boolean).join(t('・'));
      floors.push(
        h(
          'button',
          {
            class: `tw-floor${f === this.floor ? ' on' : ''}`,
            'data-floor': String(f),
            'aria-label': `${f}F${tags ? t('：{0}', tags) : ''}`,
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
      h('div', { class: 'tw-head' }, t('樓層（{0}/{1}）', n, MAX_FLOORS)),
      h('div', { class: `tw-floors${n > 5 ? ' two' : ''}` }, floors), // two columns with many floors, so the checks stay in view
      h(
        'div',
        { class: 'tw-row' },
        h('button', { class: 'btn small', disabled: n >= MAX_FLOORS, onclick: () => this.addFloor() }, h('span', { html: icon('plus', 14) }), t('加一層')),
        h('button', { class: 'btn small', disabled: n <= 1, onclick: () => this.removeFloor() }, h('span', { html: icon('trash', 14) }), t('刪除 {0}F', this.floor)),
      ),
      // checks right under the floors, so they stay in view with many floors
      issues.length
        ? h('ul', { class: 'tw-issues' }, issues.map((x) => h('li', {}, x)))
        : h('p', { class: 'tw-ok' }, h('span', { html: icon('circle-check', 16) }), t('可以試玩')),
      // does not block play: the student may still test it and find out (owner, 2026-12-06)
      h('div', {}, ops.warnings().map((x) => h('p', { class: 'tw-warn', role: 'status' }, h('span', { html: icon('alert-triangle', 16) }), x))),
      h('div', { class: 'tw-head' }, t('勇者和通關')),
      h(
        'button',
        { class: 'tw-card', 'aria-label': t('勇者：HP {0}・攻 {1}・防 {2}', cfg.hero.hp, cfg.hero.atk, cfg.hero.def), onclick: () => this.openBubble('hero', 0) },
        h('img', { src: this.textures.getBase64('tHero'), alt: '' }),
        h('span', {}, h('b', {}, t('勇者')), h('span', { class: 'muted' }, t('HP {0}・攻 {1}・防 {2}', cfg.hero.hp, cfg.hero.atk, cfg.hero.def))),
      ),
      h(
        'button',
        {
          class: 'tw-card',
          'aria-label': t('{0}・預測傷害：{1}', cfg.game.goal === 'boss' ? t('通關：打倒魔王') : t('通關：到出口'), cfg.game.predict ? t('顯示') : t('不顯示')),
          onclick: () => this.openBubble('hero', 2),
        },
        h('span', { class: 'tw-card-ico', html: icon(cfg.game.goal === 'boss' ? 'crown' : 'door-exit', 22) }),
        h('span', {}, h('b', {}, cfg.game.goal === 'boss' ? t('通關：打倒魔王') : t('通關：到出口')), h('span', { class: 'muted' }, t('預測傷害：{0}', cfg.game.predict ? t('顯示') : t('不顯示')))),
      ),
    );
    if (this.versionEl) this.versionEl.textContent = layout() === 'desktop' ? `${t('魔塔')}・${t('設計 v{0}', tw.version)}` : t('設計 v{0}', tw.version);
    if (this.readout) this.readout.left(t('{0}F・{1} × {1} 格', this.floor, SIZE));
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
      if (platformMode() === 'cloud') toast(t('正在取回試玩數據和留言…'), 1500);
      try {
        const [s, c, modes] = await Promise.all([fetchSessionsFor(me), listComments(me, me), entryModes(me)]);
        extra = s;
        comments = c.filter((x) => modes.get(x.entry) === 'tower');
      } catch {
        toast(t('未能連接作品平台：只顯示這部電腦的試玩數據'), 2600);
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
    this.closeBubble();
    // D-044: a new version's first playtest starts with the designer's prediction
    askPrediction({ gameMode: 'tower', owner: 'TowerEdit', then: () => startPlay(this.game, 'self', 'tower') });
    return null;
  }

  playPeer() {
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    this.closeBubble();
    askPrediction({ gameMode: 'tower', owner: 'TowerEdit', then: () => this.askTester() });
    return null;
  }

  /** 同學試玩: the classmate types their nickname, then plays once. */
  askTester() {
    modal({
      owner: 'TowerEdit',
      title: t('同學試玩（魔塔）'),
      body: t('請試玩的同學輸入暱稱。只玩一次、不可以重來；試玩時不要提示，留意他先去哪裏、在哪隻怪物前停下來想、哪道門用了哪條鑰匙。試完問他：「你頭先點解咁揀？」「當時覺得點？」'),
      inputLabel: t('試玩同學的暱稱'),
      placeholder: t('例如 跳跳虎'),
      okText: t('開始試玩'),
      cancelText: t('取消'),
      onOk: (v) => {
        if (!v) return t('請先輸入試玩同學的暱稱');
        if (!NICK_RE.test(v)) return t('暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格');
        if (v.toLowerCase() === String(state.design.designerId || '').toLowerCase()) return t('試玩者要是另一位同學（暱稱不可以和設計者相同）');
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
      title: t('歡迎來到魔塔 Maker'),
      body: t('你會設計一座魔塔：勇者有 HP、攻擊力和防禦力，碰到怪物會自動戰鬥；三種顏色的門要用同色的鑰匙打開。把左邊的物件拖到地圖，點擊勇者或怪物改數值，然後請同學試玩。先為自己取一個暱稱（其他人會看到，不要用真實姓名）。'),
      inputLabel: t('你的暱稱'),
      placeholder: t('例如 跳跳虎、Pixel_7'),
      okText: t('開始設計'),
      onOk: (v) => {
        if (!v) return t('請先輸入暱稱');
        if (!NICK_RE.test(v)) return t('暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格');
        state.design.designerId = v;
        saveDesignSoon();
        return '';
      },
    });
  }
}
