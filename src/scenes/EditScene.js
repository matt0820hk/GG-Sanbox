// The in-game editor ("design mode") of the playtest sandbox.
//
// Interaction (D-028, owner: "everything can be dragged from the bottom onto the main screen"):
//   * drag any toolbar item onto the stage to place it;
//   * drag an object on the stage to move it; drop it on the toolbar to delete it;
//   * click the protagonist / an enemy to open its settings bubble;
//   * click a toolbar item (without dragging) to use it as a brush: click or drag on the stage to paint.
// Every change goes through the design-operations layer (src/design/ops.js), never directly into state.
//
// Layout (UI v2, D-042): the canvas shows only the stage (960 × 544 game pixels; at zoom 1 the level's full height).
// The HTML around it (src/ui/shell.js) depends on the layout: desktop = tools in a row under the game, version and hints
// in the bottom strip; tablet = tools in a column (a scrolling row when upright), mode row on top; phone = scrolling
// tool row with a fixed 復原, minimap and context card under the game, 規則卡／比較 in the top bar, settings as a bottom
// sheet. buildBars() builds the HTML for the current layout and runs again when it changes (relayout).
// Zoom: two fingers (or Ctrl + wheel / trackpad pinch); one finger or the mouse on an empty spot moves the view.
// All text over the stage is HTML (crisp), positioned from world coordinates every frame (syncLabels).

import Phaser from 'phaser';
import { appTabs, modeSwitch, goButton, saveState, gameReadout } from '../ui/tabs.js';
import { mount, pointIn, setGameSize, onLayout, layout, openSheet, clearShell } from '../ui/shell.js';
import { platformMode, fetchSessionsFor, listComments, entryModes, NICK_RE } from '../platform/store.js';
import { state, saveUi, saveDesignSoon, startPlay } from '../state.js';
import { TILE, SKELETON, parseLevel, countChar } from '../levels.js';
import * as ops from '../design/ops.js';
import { buildBubble, rowSummary } from '../ui/bubbles.js';
import { createRulesPanel } from '../ui/rulesPanel.js';
import { createComparePanel } from '../ui/comparePanel.js';
import { h, addToOverlay, clearOverlay, toast, modal, clientToGame, overlayScale, pointerClient } from '../ui/overlay.js';
import { icon } from '../ui/icons.js';
import { BG_COLOR, drawChamber } from './PlayScene.js';
import { t } from '../i18n.js';
import { askPrediction } from '../ui/predict.js';

const VIEW_W = 960;
const VIEW_H = 544;
const LEVEL = 1;
const MAX_ZOOM = 4;
const PHONE_CELL = 48; // phone: one cell ≈ 48 CSS px at the start (UI_SPEC §5.3)
// the HTML slots this scene fills (rebuilt when the layout changes; dialogs stay open)
const BAR_SLOTS = ['rail', 'railEnd', 'mode', 'tools', 'side', 'dock', 'over', 'cover', 'strip', 'sheet'];
// editor marks on the stage (UI v2 palette): hover = secondary, selected = accent, cannot place = red
const HOVER = 0xdce7f0;
const SELECTED = 0xffd21f;
const BAD = 0xff5a4e;

export const TOOLS = {
  select: { label: t('選取'), icon: 'hand-finger' },
  ground: { label: t('地面'), char: '#', tex: 'groundTop' },
  platform: { label: t('平台'), char: '=', tex: 'platform' },
  spikes: { label: t('尖刺'), char: '^', tex: 'spikes' },
  treasure: { label: t('寶物'), char: 'T', tex: 'treasure' },
  checkpoint: { label: t('檢查點'), char: 'C', tex: 'checkpointOn' },
  heart: { label: t('補血'), char: 'H', tex: 'heart' },
  flying: { label: t('飛行怪'), char: 'F', tex: 'flyer' },
  walking: { label: t('地面怪'), char: 'W', tex: 'walker' },
  // 反應物 (D-046): a button that rule cards react to (「接觸」). One tool; the dot in its corner picks the colour
  // (red / blue / yellow), so different buttons can do different things. char and tex follow the colour (setSwitchColor).
  switch: { label: t('反應物'), char: 'R', tex: 'switchR' },
  erase: { label: t('擦除'), char: '.', icon: 'eraser' },
};

const TYPE_OF = { P: 'player', F: 'flying', W: 'walking' };
const TYPE_NAME = { player: t('主角'), flying: t('飛行怪'), walking: t('地面怪') };
const SPRITE = {
  // char: [texture, animation, y offset inside the cell]
  T: ['treasure', 'treasure-shine', 16],
  '^': ['spikes', 'spikes-glint', 24],
  H: ['heart', 'heart-pulse', 16],
  C: ['checkpointOff', null, 12],
  D: ['doorLocked', 'door-locked', 0],
  F: ['flyer', 'flyer-fly', 16],
  W: ['walker', 'walker-walk', 20],
  P: ['player', 'player-idle', 17],
  R: ['switchR', null, 24],
  B: ['switchB', null, 24],
  Y: ['switchY', null, 24],
};
// number keys 1–9, 0 (UI v2 §7): the first nine tools and 擦除; the 反應物 have no key
const HOTKEYS = ['select', 'ground', 'platform', 'spikes', 'treasure', 'checkpoint', 'heart', 'flying', 'walking', 'erase'];
const SWITCH_ORDER = ['R', 'B', 'Y'];
const SWITCH_DOT = { R: '#e5484d', B: '#4c8dff', Y: '#f2c14e' };
function setSwitchColor(ch) {
  TOOLS.switch.char = ch;
  TOOLS.switch.tex = `switch${ch}`;
}
const hotkey = (key) => (HOTKEYS.includes(key) ? String((HOTKEYS.indexOf(key) + 1) % 10) : null);

export class EditScene extends Phaser.Scene {
  constructor() {
    super('Edit');
  }

  create() {
    this.tool = 'select';
    this.tileImages = [];
    this.objects = []; // { ch, col, row, sprite }
    this.wLabels = []; // { el, x, y } HTML labels anchored to world positions
    this.bubble = null;
    this.selected = null;
    this.selectedPos = null;
    this.painting = null;
    this.pan = null;
    this.docDrag = null;
    this.ghost = null;
    this.pinch = null;
    this.miniKey = '';

    setGameSize(VIEW_W, VIEW_H);
    const cam = this.cameras.main;
    cam.setViewport(0, 0, VIEW_W, VIEW_H);
    cam.setZoom(1);
    cam.setBackgroundColor(BG_COLOR);

    this.lvl = parseLevel(this.rows);
    drawChamber(this, this.lvl);
    this.previewG = this.add.graphics().setDepth(5);
    this.hoverG = this.add.graphics().setDepth(30);

    this.rebuild(true);
    this.setupInput();
    this.buildBars();
    this.applyDefaultZoom();
    const offLayout = onLayout(() => this.relayout());
    const unsub = ops.onChange((op) => this.onDesignChanged(op));
    const onAi = (cells) => this.highlightCells(cells);
    this.game.events.on('ai-highlight', onAi);
    this.events.once('shutdown', () => {
      unsub();
      offLayout();
      this.game.events.off('ai-highlight', onAi);
      this.endDocDrag();
      if (this.rulesPanel) this.rulesPanel.close();
      this.rulesPanel = null;
      if (this.comparePanel) this.comparePanel.close();
      this.comparePanel = null;
      this.input.keyboard.enabled = true;
      clearOverlay('Edit');
    });

    if (!state.design.designerId) this.showWelcome();
  }

  get rows() {
    return state.design.levels[LEVEL];
  }

  onDesignChanged(op) {
    this.rebuild();
    this.refreshStatus();
    if (this.selectedPos) {
      this.selected = this.objects.find((o) => o.col === this.selectedPos.col && o.row === this.selectedPos.row) || null;
      if (this.selected) this.drawSelection();
      else this.closeBubble();
    }
    this.renderCtx();
    if (op.op === 'set') this.flashType(op.key.split('.')[0]);
  }

  /** G-Bot changed these cells (D-038): outline them for a moment and scroll them into view. */
  highlightCells(cells) {
    const list = (cells || []).filter((c) => c && Number.isInteger(c.col) && Number.isInteger(c.row));
    if (!list.length) return;
    const cam = this.cameras.main;
    cam.preRender();
    const view = cam.worldView;
    const left = Math.min(...list.map((c) => c.col)) * TILE;
    const right = (Math.max(...list.map((c) => c.col)) + 1) * TILE;
    if (left < view.x || right > view.right) cam.setScroll((left + right) / 2 - view.width / 2, cam.scrollY);
    if (this.aiMark) this.aiMark.destroy();
    const g = (this.aiMark = this.add.graphics().setDepth(40));
    g.lineStyle(3, 0xf2c14e, 1);
    for (const c of list) g.strokeRect(c.col * TILE + 1, c.row * TILE + 1, TILE - 2, TILE - 2);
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

  // ---------- drawing the stage ----------

  rebuild(first = false) {
    for (const o of this.tileImages) o.destroy();
    for (const o of this.objects) o.sprite.destroy();
    this.tileImages = [];
    this.objects = [];
    const lvl = parseLevel(this.rows);
    this.lvl = lvl;
    const cam = this.cameras.main;
    cam.setBounds(0, 0, lvl.width * TILE, lvl.height * TILE);
    if (first) cam.setScroll(0, 0);
    this.miniKey = ''; // the minimap draws the new design
    this.miniBase = null;

    for (let r = 0; r < lvl.height; r++) {
      for (let c = 0; c < lvl.width; c++) {
        const t = lvl.grid[r][c];
        if (t === '#') this.tileImages.push(this.add.image(c * TILE + 16, r * TILE + 16, lvl.tileAt(c, r - 1) !== '#' ? 'groundTop' : 'ground').setDepth(2));
        else if (t === '=') this.tileImages.push(this.add.image(c * TILE + 16, r * TILE + 6, 'platform').setDepth(2));
        else if (SPRITE[t]) this.addObjectSprite(t, c, r);
      }
    }
    this.drawPreviews();
  }

  addObjectSprite(ch, c, r) {
    const [tex, anim, oy] = SPRITE[ch];
    const x = c * TILE + 16;
    let y = r * TILE + oy;
    if (ch === 'D') y = (r + 1) * TILE - 32;
    const s = this.add.sprite(x, y, tex).setDepth(ch === 'P' ? 8 : 6);
    if (anim) s.play({ key: anim, startFrame: Phaser.Math.Between(0, 1) });
    if (ch === 'C' && state.design.config.player.respawn !== 'checkpoint') s.setAlpha(0.35);
    this.objects.push({ ch, col: c, row: r, sprite: s });
  }

  worldLabel(x, y, text, cls = '') {
    const el = h('div', { class: `world-label ${cls}` }, text);
    addToOverlay(el, 'Edit');
    this.wLabels.push({ el, x, y });
    return el;
  }

  /** Keep HTML labels glued to their world positions (called every frame). */
  syncLabels() {
    if (!this.wLabels.length) return;
    const cam = this.cameras.main;
    for (const l of this.wLabels) {
      const sx = cam.x + (l.x - cam.worldView.x) * cam.zoom;
      const sy = cam.y + (l.y - cam.worldView.y) * cam.zoom;
      const visible = sx > 0 && sx < VIEW_W && sy > 10 && sy < VIEW_H;
      l.el.style.display = visible ? '' : 'none';
      l.el.style.left = `${sx}px`;
      l.el.style.top = `${sy}px`;
    }
  }

  /** Visualise mechanics in the editor so students can predict Dynamics before playing. */
  drawPreviews() {
    const g = this.previewG.clear();
    for (const l of this.wLabels) l.el.remove();
    this.wLabels = [];
    const cfg = state.design.config;
    const lives = cfg.player.lives === -1 ? '∞' : cfg.player.lives;
    for (const o of this.objects) {
      const { x, y } = o.sprite;
      if (o.ch === 'F') {
        const c = cfg.flying;
        g.lineStyle(2, 0x9d7cf6, 0.8);
        if (c.movement === 'patrol') {
          g.lineBetween(x - 96, y, x + 96, y);
          g.fillStyle(0x9d7cf6, 0.8).fillTriangle(x - 104, y, x - 92, y - 6, x - 92, y + 6).fillTriangle(x + 104, y, x + 92, y - 6, x + 92, y + 6);
        } else if (c.movement === 'wave') {
          g.beginPath();
          for (let dx = -96; dx <= 96; dx += 4) {
            const yy = y + Math.sin(dx / 30) * 40;
            if (dx === -96) g.moveTo(x + dx, yy);
            else g.lineTo(x + dx, yy);
          }
          g.strokePath();
        } else {
          g.fillStyle(0x9d7cf6, 0.06).fillCircle(x, y, 320);
          g.lineStyle(2, 0x9d7cf6, 0.45).strokeCircle(x, y, 320);
        }
        this.drawAttackAndRandom(g, x, y, c);
      } else if (o.ch === 'W') {
        const c = cfg.walking;
        if (c.movement === 'charge') {
          g.fillStyle(0xff6b6b, 0.1).fillRect(x - 260, y - 36, 520, 48);
          g.lineStyle(2, 0xff6b6b, 0.45).strokeRect(x - 260, y - 36, 520, 48);
        } else if (c.movement === 'jump') {
          g.lineStyle(2, 0xff6b6b, 0.75);
          g.beginPath();
          g.arc(x, y + 4, 34, Math.PI, 0, false);
          g.strokePath();
        } else {
          g.lineStyle(2, 0xff6b6b, 0.75).lineBetween(x - 44, y + 14, x + 44, y + 14);
          g.fillStyle(0xff6b6b, 0.75).fillTriangle(x - 52, y + 14, x - 42, y + 9, x - 42, y + 19).fillTriangle(x + 52, y + 14, x + 42, y + 9, x + 42, y + 19);
        }
        this.drawAttackAndRandom(g, x, y, c);
      } else if (o.ch === 'P') {
        this.worldLabel(x, y - 20, t('HP {0}・命 {1}', cfg.player.maxHp, lives));
      } else if (o.ch === 'C' && cfg.player.respawn !== 'checkpoint') {
        this.worldLabel(x, y - 24, t('未啟用'), 'muted');
      }
    }
    // Rule cards tied to a map column: show where they trigger / spawn.
    (state.design.rules || []).forEach((rule, i) => {
      if (!rule.enabled) return;
      const H = this.lvl.height * TILE;
      let labelY = 64;
      for (const c of rule.if) {
        if (c.id !== 'reach' && c.id !== 'where') continue;
        const rx = c.col * TILE;
        g.fillStyle(0x4fd1c5, 0.7);
        for (let yy = 0; yy < H; yy += 24) g.fillRect(rx - 1, yy, 3, 12);
        const what = c.id === 'reach' ? t('走到這裏') : c.side === 'right' ? t('這裏或以右') : t('這裏以左');
        this.worldLabel(rx, labelY, t('規則 {0}：{1}', i + 1, what), 'rule');
        labelY += 26;
      }
      for (const e of rule.then) {
        if (e.id === 'spawn' && e.where === 'col') {
          const sx = e.col * TILE + 16;
          const sy = e.what === 'F' ? 6 * TILE : 13 * TILE;
          g.lineStyle(2, 0xff8a3d, 0.9).strokeCircle(sx, sy, 18);
          this.worldLabel(sx, sy - 22, t('規則 {0}：生成', i + 1), 'rule spawn');
        } else if (e.id === 'teleport' && e.to === 'col') {
          const tx = e.col * TILE + 16;
          g.lineStyle(2, 0x9d7cf6, 0.9).strokeCircle(tx, 12 * TILE, 18);
          this.worldLabel(tx, 12 * TILE - 22, t('規則 {0}：傳送到這裏', i + 1), 'rule teleport');
        }
      }
    });
    // "Click me" invitations, until the student has opened that object's bubble once.
    for (const type of ['player', 'flying', 'walking']) {
      if (state.ui.seen[type]) continue;
      const o = this.objects.filter((ob) => TYPE_OF[ob.ch] === type).sort((a, b) => a.col - b.col)[0];
      if (o) this.worldLabel(o.sprite.x, o.sprite.y - (type === 'player' ? 44 : 30), t('點我設定{0}', TYPE_NAME[type]), 'invite');
    }
    this.syncLabels();
  }

  drawAttackAndRandom(g, x, y, c) {
    if (c.attack === 'shoot') g.fillStyle(0xff8a3d, 1).fillRect(x + 16, y - 18, 6, 6).fillRect(x + 28, y - 22, 4, 4);
    if (c.randomness > 0) this.worldLabel(x - 18, y - 14, '?'.repeat(Math.max(1, Math.round(c.randomness / 34))), 'random');
  }

  // ---------- input on the stage (canvas) ----------

  setupInput() {
    this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', (p) => this.onDown(p));
    this.input.on('pointermove', (p) => this.onMove(p));
    this.input.on('pointerup', (p) => this.onUp(p));
    this.input.on('gameout', () => {
      if (this.docDrag) return;
      this.hoverG.clear();
      if (this.readout) this.readout.cell(null);
    });
    this.input.on('wheel', (p, over, dx, dy) => {
      // Ctrl + wheel (and a trackpad pinch, which the browser reports the same way) zooms at the pointer
      if (p.event && p.event.ctrlKey) {
        p.event.preventDefault();
        this.setZoomAt(this.cameras.main.zoom * (dy > 0 ? 0.9 : 1.1), p.x, p.y);
      } else this.scrollBy((dx + dy) * 0.8);
    });
    this.keys = this.input.keyboard.addKeys({ left: 'LEFT', right: 'RIGHT', a: 'A', d: 'D' }, false);
    this.input.keyboard.on('keydown-Z', (e) => (e.ctrlKey || e.metaKey) && this.undo());
    // number keys 1–9, 0 (UI v2 §7, HOTKEYS)
    this.input.keyboard.on('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = '1234567890'.indexOf(e.key);
      if (i >= 0 && HOTKEYS[i]) this.selectTool(HOTKEYS[i]);
    });
    this.input.keyboard.on('keydown-ESC', () => {
      this.closeBubble();
      this.endDocDrag();
      this.rebuild();
    });
  }

  update(time, delta) {
    this.edgePan(time, delta);
    const k = this.keys;
    const sp = 0.7 * delta;
    if (k.left.isDown || k.a.isDown) this.scrollBy(-sp);
    if (k.right.isDown || k.d.isDown) this.scrollBy(sp);
    this.syncLabels();
    const cam = this.cameras.main;
    const key = `${Math.round(cam.scrollX)},${Math.round(cam.scrollY)},${cam.zoom.toFixed(3)}`;
    if (key !== this.miniKey) {
      this.miniKey = key;
      this.drawMinimap();
      this.showZoom();
      if (this.bubble && this.bubble.isConnected && layout() !== 'phone') this.positionBubble();
    }
  }

  scrollBy(dx) {
    this.cameras.main.scrollX += dx / this.cameras.main.zoom;
    if (this.bubble) this.closeBubble();
  }

  // ---------- zoom ----------

  /** Smallest zoom: the whole level fits the stage. */
  minZoom() {
    return Math.min(1, VIEW_W / (this.lvl.width * TILE), VIEW_H / (this.lvl.height * TILE));
  }

  /** Zoom to z, keeping the world point under game pixel (gx, gy) where it is. */
  setZoomAt(z, gx = VIEW_W / 2, gy = VIEW_H / 2, anchor = null) {
    const cam = this.cameras.main;
    const zoom = Math.max(this.minZoom(), Math.min(MAX_ZOOM, z));
    // Phaser zooms around the view's centre: world x = scrollX + W/2 + (screen x − W/2) / zoom
    const w = anchor || { x: cam.scrollX + VIEW_W / 2 + (gx - VIEW_W / 2) / cam.zoom, y: cam.scrollY + VIEW_H / 2 + (gy - VIEW_H / 2) / cam.zoom };
    cam.setZoom(zoom);
    cam.setScroll(w.x - VIEW_W / 2 - (gx - VIEW_W / 2) / zoom, w.y - VIEW_H / 2 - (gy - VIEW_H / 2) / zoom);
  }

  /** Desktop and tablet: zoom 1 (the level's full height). Phone: one cell ≈ 48 CSS px (UI_SPEC §5.3). */
  applyDefaultZoom() {
    const phone = layout() === 'phone';
    // the canvas has its final size one frame later
    requestAnimationFrame(() => {
      if (!this.sys.isActive()) return;
      const cam = this.cameras.main;
      const z = phone ? PHONE_CELL / (TILE * overlayScale()) : 1;
      const p = this.objects.find((o) => o.ch === 'P');
      if (phone && p) this.setZoomAt(z, VIEW_W / 2, VIEW_H / 2, { x: p.sprite.x + VIEW_W / (4 * z), y: p.sprite.y - VIEW_H / (6 * z) });
      else this.setZoomAt(z, VIEW_W / 2, VIEW_H / 2, { x: cam.scrollX + VIEW_W / 2, y: VIEW_H / 2 });
    });
  }

  showZoom() {
    if (!this.readout) return;
    const z = this.cameras.main.zoom;
    this.readout.left(layout() === 'phone' ? `LV 01${t('・')}×${z.toFixed(1)}` : t('LV 01・{0} × {1} 格', this.lvl.width, this.lvl.height) + (Math.abs(z - 1) > 0.01 ? `${t('・')}×${z.toFixed(1)}` : ''));
  }

  /** Touch pointers that are down on the canvas. */
  touches() {
    return this.input.manager.pointers.filter((q) => q.isDown && q.wasTouch && q.downElement === this.game.canvas);
  }

  /** Stage cell under a game-pixel position, or null when outside the stage view. */
  cellAtGame(gx, gy) {
    if (gy < 0 || gy > VIEW_H || gx < 0 || gx > VIEW_W) return null;
    const wp = this.cameras.main.getWorldPoint(gx, gy);
    const col = Math.floor(wp.x / TILE);
    const row = Math.floor(wp.y / TILE);
    if (col < 0 || row < 0 || col >= this.lvl.width || row >= this.lvl.height) return null;
    return { col, row, wx: wp.x, wy: wp.y };
  }

  objectAt(wx, wy) {
    const order = [...this.objects].sort((a, b) => b.sprite.depth - a.sprite.depth);
    return order.find((o) => o.sprite.getBounds().contains(wx, wy)) || null;
  }

  onDown(p) {
    if (p.downElement !== this.game.canvas) return; // a touch on the HTML around the game
    const cam = this.cameras.main;
    // two fingers: pinch to zoom (and move); whatever the first finger started is cancelled
    const touches = this.touches();
    if (touches.length >= 2) {
      const [a, b] = touches;
      if (this.docDrag) {
        this.endDocDrag();
        this.rebuild();
      }
      this.painting = null;
      this.pan = null;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: cam.zoom, w: { x: cam.scrollX + VIEW_W / 2 + (mx - VIEW_W / 2) / cam.zoom, y: cam.scrollY + VIEW_H / 2 + (my - VIEW_H / 2) / cam.zoom } };
      return;
    }
    if (this.docDrag) return;
    const startPan = () => (this.pan = { x: p.x, y: p.y, sx: cam.scrollX, sy: cam.scrollY });
    if (p.rightButtonDown() || p.middleButtonDown()) return startPan();
    const cell = this.cellAtGame(p.x, p.y);
    if (!cell) return null;
    if (this.tool === 'select') {
      const hit = this.objectAt(cell.wx, cell.wy);
      if (hit) this.beginObjectDrag(hit, pointerClient(p));
      else {
        // an empty spot: drag moves the view (one finger, or the mouse)
        this.closeBubble();
        startPan();
      }
      return null;
    }
    // brush mode
    this.closeBubble();
    ops.beginStroke();
    this.painting = { last: null, warned: false };
    this.paintAt(cell);
  }

  onMove(p) {
    if (this.pinch) {
      const t2 = this.touches();
      if (t2.length >= 2) {
        const [a, b] = t2;
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        this.setZoomAt(this.pinch.z0 * (d / this.pinch.d0), (a.x + b.x) / 2, (a.y + b.y) / 2, this.pinch.w);
      }
      return;
    }
    if (this.docDrag) return;
    if (this.pan) {
      const cam = this.cameras.main;
      cam.setScroll(this.pan.sx - (p.x - this.pan.x) / cam.zoom, this.pan.sy - (p.y - this.pan.y) / cam.zoom);
      return;
    }
    const cell = this.cellAtGame(p.x, p.y);
    if (this.readout) this.readout.cell(cell);
    this.drawHover(cell);
    if (cell && this.painting) {
      const key = `${cell.col},${cell.row}`;
      if (key !== this.painting.last) this.paintAt(cell);
    }
  }

  onUp() {
    if (this.pinch && this.touches().length < 2) this.pinch = null;
    this.pan = null;
    this.painting = null;
  }

  paintAt(cell) {
    this.painting.last = `${cell.col},${cell.row}`;
    const r = ops.paint(TOOLS[this.tool].char, cell.col, cell.row);
    if (!r.ok && !this.painting.warned) {
      this.painting.warned = true;
      toast(r.reason);
    }
  }

  drawHover(cell) {
    const g = this.hoverG.clear();
    if (!cell) return;
    if (this.tool === 'select') {
      const o = this.objectAt(cell.wx, cell.wy);
      if (o) {
        const b = o.sprite.getBounds();
        g.lineStyle(2, HOVER, 1).strokeRect(b.x - 4, b.y - 4, b.width + 8, b.height + 8);
      }
      return;
    }
    const ch = TOOLS[this.tool].char;
    this.drawCellHover(cell, ch === '.' ? true : ops.canPlace(ch, cell.col, cell.row).ok);
  }

  drawCellHover(cell, okToPlace) {
    this.hoverG.clear().lineStyle(2, okToPlace ? HOVER : BAD, 1).strokeRect(cell.col * TILE, cell.row * TILE, TILE, TILE);
  }

  // ---------- drag & drop (document-level pointer events, so drags can cross the HTML bars) ----------

  endDocDrag() {
    if (this.docDrag) {
      document.removeEventListener('pointermove', this.docDrag.move);
      document.removeEventListener('pointerup', this.docDrag.up);
      document.removeEventListener('pointercancel', this.docDrag.cancel);
      this.docDrag = null;
    }
    if (this.ghost) this.ghost.remove();
    this.ghost = null;
    if (this.binEl) this.binEl.classList.remove('drop-delete');
    this.hoverG.clear();
    this.edge = null;
  }

  /** The last drag point, so update() can move the view when it rests near the edge of the game (edgePan). */
  noteDrag(ev, move) {
    if (!this.edge) this.edge = { since: 0 };
    this.edge.ev = ev;
    this.edge.move = move;
  }

  /**
   * While dragging (a tool or an object), a finger or the mouse resting near an edge of the game moves the view that
   * way, so things can be moved further than the view (the phone shows about 7 × 4 cells). Passing through the edge
   * quickly (e.g. coming up from the tool row) does not scroll.
   */
  edgePan(time, delta) {
    const e = this.edge;
    if (!this.docDrag || !e || !e.ev) return;
    const r = this.game.canvas.getBoundingClientRect();
    const x = e.ev.clientX;
    const y = e.ev.clientY;
    const band = Math.min(44, r.width * 0.12, r.height * 0.2);
    const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    const near = (v, lo, hi) => (v < lo + band ? -(1 - (v - lo) / band) : v > hi - band ? 1 - (hi - v) / band : 0);
    const vx = inside ? near(x, r.left, r.right) : 0;
    const vy = inside ? near(y, r.top, r.bottom) : 0;
    if (!vx && !vy) {
      e.since = 0;
      return;
    }
    if (!e.since) e.since = time;
    if (time - e.since < 250) return;
    const cam = this.cameras.main;
    const sp = (0.6 * delta) / cam.zoom;
    const sx = cam.scrollX;
    const sy = cam.scrollY;
    cam.setScroll(cam.clampX(sx + vx * sp), cam.clampY(sy + vy * sp)); // stays inside the level
    if (cam.scrollX !== sx || cam.scrollY !== sy) e.move(e.ev); // the dragged thing follows the view
  }

  /** cancel: the browser took the pointer (e.g. the phone's tool row started scrolling): drop the drag. */
  listenDoc(move, up, cancel = () => this.endDocDrag()) {
    this.docDrag = { move, up, cancel };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
  }

  /** Pointer down on a toolbar item: drag → place on the stage; plain click → choose it as the brush. */
  onToolPointerDown(e, key) {
    if (e.button !== 0) return;
    e.preventDefault();
    const t = TOOLS[key];
    const draggable = t.char && t.char !== '.';
    const start = { x: e.clientX, y: e.clientY };
    let dragging = false;
    const move = (ev) => {
      if (!dragging && draggable && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        dragging = true;
        this.closeBubble();
        const ghost = h('img', { class: 'drag-ghost', src: this.textures.getBase64(t.tex), alt: '' });
        const src = this.textures.get(t.tex).getSourceImage();
        ghost.style.width = `${src.width}px`;
        ghost.style.height = `${src.height}px`;
        this.ghost = addToOverlay(ghost, 'Edit');
      }
      if (!dragging) return;
      this.noteDrag(ev, move);
      const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
      this.ghost.style.left = `${gx}px`;
      this.ghost.style.top = `${gy}px`;
      const cell = this.cellAtGame(gx, gy);
      if (this.readout) this.readout.cell(cell);
      if (cell) {
        const v = ops.canPlace(t.char, cell.col, cell.row);
        this.drawCellHover(cell, v.ok);
        this.ghost.classList.toggle('bad', !v.ok);
      } else {
        this.hoverG.clear();
        this.ghost.classList.remove('bad');
      }
    };
    const up = (ev) => {
      const wasDragging = dragging;
      let cell = null;
      if (wasDragging) {
        const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
        cell = this.cellAtGame(gx, gy);
      }
      this.endDocDrag();
      if (!wasDragging) {
        this.selectTool(key);
        return;
      }
      if (!cell) return;
      const r = ops.place(t.char, cell.col, cell.row);
      if (!r.ok) toast(r.reason);
    };
    this.listenDoc(move, up);
  }

  /** Pointer down on a stage object: drag → move (or drop on the toolbar to delete); plain click → settings. */
  beginObjectDrag(obj, start) {
    // start: browser pixels (pointerClient); a touch's Phaser event has no clientX
    let moved = false;
    let target = null;
    const deletable = !SKELETON.has(obj.ch);
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
        moved = true;
        this.closeBubble();
        obj.sprite.setAlpha(0.75).setDepth(40);
      }
      if (!moved) return;
      this.noteDrag(ev, move);
      const { gx, gy } = clientToGame(ev.clientX, ev.clientY);
      const overBin = pointIn(this.binEl, ev.clientX, ev.clientY); // the tool row (or column) is the bin
      this.binEl.classList.toggle('drop-delete', overBin && deletable);
      const cell = this.cellAtGame(gx, gy);
      if (this.readout) this.readout.cell(cell);
      if (cell) {
        target = cell;
        obj.sprite.setPosition(cell.col * TILE + 16, cell.row * TILE + 16);
        this.drawCellHover(cell, true);
      } else {
        target = overBin ? 'bin' : null;
        this.hoverG.clear();
      }
    };
    const up = () => {
      this.endDocDrag();
      if (!moved) {
        if (layout() === 'phone') this.selectObject(obj); // phone: the context card first (UI_SPEC §5.3)
        else if (TYPE_OF[obj.ch]) this.openBubbleFor(obj);
        else toast(t('拖曳可以移動{0}；拖到工具列可以刪除', ops.NAMES[obj.ch]), 1800);
        return;
      }
      let r = { ok: true };
      if (target === 'bin') {
        r = ops.remove(obj.col, obj.row);
        if (r.ok) toast(t('已刪除{0}', ops.NAMES[obj.ch]), 1000);
      } else if (target) {
        r = ops.move({ col: obj.col, row: obj.row }, { col: target.col, row: target.row });
      }
      if (!r.ok) toast(r.reason);
      if (!r.ok || !target || (target !== 'bin' && target.col === obj.col && target.row === obj.row)) this.rebuild(); // snap back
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
    for (const b of this.toolsEl.querySelectorAll('.tool')) {
      b.classList.toggle('on', b.dataset.tool === key);
      b.setAttribute('aria-pressed', String(b.dataset.tool === key));
    }
    if (key !== 'select' && layout() !== 'phone') toast(key === 'erase' ? t('擦除：在畫面點擊或拖過要刪除的地方') : t('畫筆：在畫面點擊或拖曳，畫出{0}', TOOLS[key].label), 1600);
    this.renderCtx();
  }

  undo() {
    const r = ops.undo();
    toast(r.ok ? t('已復原上一步') : r.reason, 900);
  }

  // ---------- settings bubbles ----------

  openBubbleFor(obj) {
    const type = TYPE_OF[obj.ch];
    if (!type) return;
    const phone = layout() === 'phone';
    this.closeBubble();
    if (!state.ui.seen[type]) {
      state.ui.seen[type] = true;
      saveUi();
      this.drawPreviews();
    }
    this.selected = obj;
    this.selectedPos = { col: obj.col, row: obj.row };
    const bubble = buildBubble({
      type,
      getCfg: () => state.design.config,
      onChange: (key, value) => {
        const r = ops.setVariable(key, value);
        if (!r.ok) toast(r.reason);
      },
      onClose: () => this.closeBubble(phone),
    });
    this.bubble = bubble;
    if (phone) {
      // phone: a bottom sheet; closing it keeps the object selected (context card)
      openSheet(bubble, 'Edit', () => this.closeBubble(true));
      this.drawSelection();
      this.renderCtx();
      return;
    }
    addToOverlay(bubble, 'Edit');
    this.positionBubble();
    // re-place when it changes size (switching tabs, longer English rows) so it stays inside the stage
    this.bubbleSize = new ResizeObserver(() => this.positionBubble());
    this.bubbleSize.observe(this.bubble);
    this.drawSelection();
  }

  positionBubble() {
    if (!this.bubble || !this.selected || this.bubble.classList.contains('sheet')) return;
    const cam = this.cameras.main;
    cam.preRender(); // make sure worldView is current
    const s = this.selected.sprite;
    const sx = cam.x + (s.x - cam.worldView.x) * cam.zoom;
    const sy = cam.y + (s.y - cam.worldView.y) * cam.zoom;
    // the bubble keeps its CSS-pixel size (scaled back by --inv), so its size in game pixels is offset size / scale
    const k = 1 / overlayScale();
    const w = (this.bubble.offsetWidth || 300) * k;
    const hgt = (this.bubble.offsetHeight || 200) * k;
    const maxRight = this.rulesPanel ? VIEW_W - 450 : VIEW_W - 10; // keep clear of the rule-card drawer
    const left = sx + 40 + w < maxRight ? sx + 40 : Math.max(8, sx - 40 - w);
    const top = Math.min(Math.max(6, sy - hgt / 2), VIEW_H - hgt - 6);
    this.bubble.style.left = `${left}px`;
    this.bubble.style.top = `${Math.max(6, top)}px`;
  }

  drawSelection() {
    if (this.selRing) this.selRing.destroy();
    this.selRing = null;
    if (!this.selected) return;
    const b = this.selected.sprite.getBounds();
    this.selRing = this.add.graphics().setDepth(29);
    this.selRing.lineStyle(2, SELECTED, 1).strokeRect(b.x - 6, b.y - 6, b.width + 12, b.height + 12);
  }

  /** keepSelection: the phone's sheet closed, the object stays selected (context card). */
  closeBubble(keepSelection = false) {
    if (this.bubbleSize) this.bubbleSize.disconnect();
    this.bubbleSize = null;
    if (this.bubble) this.bubble.remove();
    this.bubble = null;
    if (!keepSelection) {
      this.selected = null;
      this.selectedPos = null;
      if (this.selRing) this.selRing.destroy();
      this.selRing = null;
    }
    this.renderCtx();
  }

  /** Phone: a tap on an object selects it and fills the context card (its settings open from there). */
  selectObject(obj) {
    this.closeBubble();
    this.selected = obj;
    this.selectedPos = { col: obj.col, row: obj.row };
    this.drawSelection();
    this.renderCtx();
  }

  flashType(type) {
    const targets = this.objects.filter((o) => TYPE_OF[o.ch] === type).map((o) => o.sprite);
    if (targets.length > 1) this.tweens.add({ targets, alpha: 0.25, yoyo: true, duration: 140, repeat: 1 });
  }

  // ---------- HTML around the game (UI v2, D-042) ----------

  /** The layout changed (window size, rotation, touch): rebuild the HTML around the game. Dialogs stay open. */
  relayout() {
    if (!this.sys.isActive()) return;
    this.endDocDrag();
    this.closeBubble();
    if (this.rulesPanel) this.rulesPanel.close();
    this.rulesPanel = null;
    if (this.comparePanel) this.comparePanel.close();
    this.comparePanel = null;
    this.input.keyboard.enabled = true;
    clearShell('Edit', BAR_SLOTS);
    this.buildBars();
    this.applyDefaultZoom();
  }

  buildBars() {
    const L = layout();
    const phone = L === 'phone';
    // top rail: the two app tabs and the game type (the phone has its tab bar and the game type in the mode row)
    mount('rail', h('div', { class: 'rail-group' }, appTabs(this.game, 'Edit'), modeSwitch(this.game)), 'Edit');

    // the tools: drag onto the stage; drop an object back here to delete it; click = brush; keys 1–9, 0 (desktop)
    this.treasureBadge = h('span', { class: 'tool-badge' });
    const tools = Object.entries(TOOLS).map(([key, tool]) => {
      const img = tool.tex ? h('img', { src: this.textures.getBase64(tool.tex), alt: '', draggable: 'false' }) : h('span', { html: icon(tool.icon, 24) });
      const btn = h(
        'button',
        {
          class: `tool${key === this.tool ? ' on' : ''}${tool.char && tool.char !== '.' ? ' draggable' : ''}${key === 'erase' ? ' erase' : ''}`,
          'data-tool': key,
          'data-sel': t('選中'),
          'aria-pressed': String(key === this.tool),
          'aria-keyshortcuts': hotkey(key),
          title: tool.char && tool.char !== '.' ? t('{0}：拖到畫面放置，或按一下作畫筆', tool.label) : tool.label,
          onpointerdown: (e) => this.onToolPointerDown(e, key),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && this.selectTool(key),
        },
        hotkey(key) ? h('kbd', { class: 'hk', 'aria-hidden': 'true' }, hotkey(key)) : null,
        h('span', { class: 'tool-img' }, img, key === 'treasure' ? this.treasureBadge : null),
        h('span', { class: 'tool-label' }, tool.label),
      );
      return key === 'switch' ? this.switchTool(btn, img) : btn;
    });
    this.toolsEl = h('div', { class: 'ed-tools', role: 'toolbar', 'aria-label': t('物件') }, tools);
    const undoBtn = () => h('button', { class: 'btn', title: t('復原（Ctrl+Z）'), onclick: () => this.undo() }, h('span', { html: icon('arrow-back-up', 18) }), h('span', { class: 'btn-label' }, t('復原')));
    // phone: 復原 stays at the left of the scrolling tool row
    this.binEl = h(
      'div',
      { class: `tool-strip${phone ? ' has-undo' : ''}` },
      phone ? undoBtn() : null,
      this.toolsEl,
      h('div', { class: 'drop-delete-hint', 'aria-hidden': 'true' }, h('span', { html: icon('eraser', 22) }), t('放開即刪除')),
    );
    mount('tools', this.binEl, 'Edit');

    this.rulesBtn = h(
      'button',
      { class: 'btn', title: t('規則卡（進階）：如果…就…'), 'aria-pressed': 'false', onclick: () => this.toggleRules() },
      h('span', { html: icon('list-details', 18) }),
      t('規則卡'),
      (this.rulesCount = h('span', { class: 'count' })),
    );
    const compareBtn = h('button', { class: 'btn', title: t('比較兩個版本：改了甚麼、試玩數據'), onclick: () => this.toggleCompare() }, h('span', { html: icon('switch-horizontal', 18) }), phone ? t('比較') : t('比較版本'));
    const play = [h('button', { class: 'btn', onclick: () => this.playSelf() }, h('span', { html: icon('player-play', 18) }), t('自己試')), goButton(t('同學試玩'), () => this.playPeer(), 'users')];
    if (phone) {
      mount('railEnd', h('div', { class: 'rail-group' }, this.rulesBtn, compareBtn), 'Edit');
      mount('dock', h('div', { class: 'ed-acts phone-acts' }, play), 'Edit');
    } else {
      mount('dock', h('div', { class: 'ed-acts' }, undoBtn(), this.rulesBtn, compareBtn, h('span', { class: 'flex' }), play), 'Edit');
    }

    // version and saved state: the bottom strip (desktop) or the mode row (tablet, phone)
    this.versionEl = h('span', { class: L === 'desktop' ? 'strip-item' : 'stk' });
    if (L === 'desktop') {
      this.statusEl = h('span', { class: 'strip-hint' });
      mount('strip', h('div', { class: 'strip-group' }, this.versionEl, saveState(), this.statusEl), 'Edit');
    } else {
      this.statusEl = null;
      mount('mode', h('div', { class: 'mode-items' }, this.versionEl, phone ? modeSwitch(this.game) : null, saveState()), 'Edit');
    }

    // readouts on the game frame: what is shown (zoom on the phone), and the cell under the pointer
    this.readout = gameReadout();
    mount('over', this.readout.el, 'Edit');
    this.showZoom();

    // phone: minimap and context card under the game
    this.miniEl = null;
    this.ctxEl = null;
    if (phone) {
      this.miniEl = h('canvas', { class: 'minimap', role: 'img', 'aria-label': t('小地圖：拖動可以移動畫面') });
      this.miniEl.addEventListener('pointerdown', (e) => this.onMiniDown(e));
      this.ctxEl = h('div', { class: 'ctx-card', 'aria-live': 'polite' });
      mount('side', h('div', { class: 'ed-side' }, this.miniEl, this.ctxEl), 'Edit');
      this.miniBase = null;
      this.miniKey = '';
    }
    this.renderCtx();
    this.refreshStatus();
  }

  refreshStatus() {
    if (!this.versionEl) return;
    const n = countChar(this.rows, 'T');
    this.treasureBadge.textContent = `${n}/8`;
    this.treasureBadge.classList.toggle('bad', n !== 8);
    if (this.statusEl) this.statusEl.textContent = t('拖到畫面放置・拖回這裏刪除・點擊主角或小怪改設定・每次只改一項');
    this.versionEl.textContent = layout() === 'desktop' ? `${t('2D 平台')}・${t('設計 v{0}', state.design.version)}` : t('設計 v{0}', state.design.version);
    if (this.rulesCount) {
      const r = (state.design.rules || []).length;
      this.rulesCount.textContent = r ? String(r) : '';
      this.rulesCount.style.display = r ? '' : 'none';
    }
    this.renderCtx();
  }

  /** Phone context card: the selected object (picture, name, two main settings, 設定 ▸), or what to do. */
  /** The 反應物 tool with a colour dot in its corner: tap the dot = next colour (紅 → 藍 → 黃). */
  switchTool(btn, img) {
    const names = { R: t('紅色'), B: t('藍色'), Y: t('黃色') };
    const dot = h('button', { class: 'tool-edit sw-dot', type: 'button' });
    const paint = () => {
      const ch = TOOLS.switch.char;
      img.src = this.textures.getBase64(TOOLS.switch.tex);
      dot.style.background = SWITCH_DOT[ch];
      const label = t('換顏色（現在：{0}）', names[ch]);
      dot.title = label;
      dot.setAttribute('aria-label', label);
      btn.title = t('{0}：拖到畫面放置，或按一下作畫筆', ops.NAMES[ch]);
    };
    dot.addEventListener('click', () => {
      setSwitchColor(SWITCH_ORDER[(SWITCH_ORDER.indexOf(TOOLS.switch.char) + 1) % SWITCH_ORDER.length]);
      paint();
      if (this.tool === 'switch') this.renderCtx();
    });
    paint();
    return h('div', { class: 'tool-wrap sw-wrap' }, btn, dot);
  }

  renderCtx() {
    const el = this.ctxEl;
    if (!el) return;
    const o = this.selected && this.objects.includes(this.selected) ? this.selected : null;
    el.classList.toggle('on', !!o);
    if (!o && this.tool !== 'select') {
      // a brush: say what a tap does, and how to get back to moving things
      const tool = TOOLS[this.tool];
      el.replaceChildren(
        h('span', { class: 'ctx-ico' }, tool.tex ? h('img', { src: this.textures.getBase64(tool.tex), alt: '' }) : h('span', { html: icon(tool.icon, 24) })),
        h('span', { class: 'ctx-text' }, h('b', {}, this.tool === 'switch' ? ops.NAMES[tool.char] : tool.label), h('span', {}, this.tool === 'erase' ? t('點畫面或拖過＝刪除') : t('點畫面＝放置・拖過＝連續放'))),
        h('button', { class: 'btn small', onclick: () => this.selectTool('select') }, t('完成')),
      );
      return;
    }
    if (!o) {
      el.replaceChildren(
        h(
          'span',
          { class: 'ctx-hint' },
          h('span', {}, t('放置：把工具向上拖到畫面，或點工具再點畫面')),
          h('span', {}, t('移動：按住物件拖動・拖回工具列＝刪除')),
        ),
      );
      return;
    }
    const type = TYPE_OF[o.ch];
    const tex = SPRITE[o.ch][0];
    const frame = this.textures.get(tex).has(0) ? 0 : undefined;
    const sub = type ? rowSummary(type, state.design.config).join(t('・')) : t('拖曳移動・拖回工具列刪除');
    el.replaceChildren(
      h('span', { class: 'ctx-ico' }, h('img', { src: this.textures.getBase64(tex, frame), alt: '' })),
      h('span', { class: 'ctx-text' }, h('b', {}, type ? TYPE_NAME[type] : ops.NAMES[o.ch]), h('span', {}, `x ${o.col}${t('・')}y ${o.row}${t('・')}${sub}`)),
      ...(type ? [h('button', { class: 'btn small', onclick: () => this.openBubbleFor(o) }, t('設定'), h('span', { html: icon('chevron-right', 14) }))] : []),
    );
  }

  // ---------- phone minimap: the whole level; the accent frame is the view; drag it to move ----------

  drawMinimap() {
    const c = this.miniEl;
    if (!c || !c.isConnected) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1;
    const lvl = this.lvl;
    if (!this.miniBase || this.miniBase.width !== Math.round(W * dpr) || this.miniBase.height !== Math.round(H * dpr) || this.miniBase.rows !== this.rows) {
      // the level picture is drawn once per design change
      const base = document.createElement('canvas');
      base.width = Math.round(W * dpr);
      base.height = Math.round(H * dpr);
      base.rows = this.rows;
      const g = base.getContext('2d');
      const sx = base.width / lvl.width;
      const sy = base.height / lvl.height;
      g.fillStyle = '#0e131d';
      g.fillRect(0, 0, base.width, base.height);
      const COL = { '#': '#5b6b7a', '=': '#93a4b3', '^': '#dce7f0', T: '#ffd21f', H: '#ff5a4e', C: '#4fd1c5', D: '#3ccf91', F: '#b48cff', W: '#ff8a3d', P: '#ffffff' };
      for (let r = 0; r < lvl.height; r++) {
        for (let col = 0; col < lvl.width; col++) {
          const ch = lvl.grid[r][col];
          if (!COL[ch]) continue;
          g.fillStyle = COL[ch];
          const solid = ch === '#' || ch === '=';
          g.fillRect(Math.floor(col * sx), Math.floor(r * sy), Math.ceil(sx) - (solid ? 0 : 1), Math.max(1, Math.ceil(sy) - (solid ? 0 : 1)));
        }
      }
      this.miniBase = base;
    }
    if (c.width !== this.miniBase.width) c.width = this.miniBase.width;
    if (c.height !== this.miniBase.height) c.height = this.miniBase.height;
    const g = c.getContext('2d');
    g.drawImage(this.miniBase, 0, 0);
    const v = this.cameras.main.worldView;
    const kx = c.width / (lvl.width * TILE);
    const ky = c.height / (lvl.height * TILE);
    const lw = 2 * dpr;
    g.fillStyle = 'rgba(255, 210, 31, 0.16)';
    g.fillRect(v.x * kx, v.y * ky, v.width * kx, v.height * ky);
    g.strokeStyle = '#ffd21f';
    g.lineWidth = lw;
    g.strokeRect(Math.max(lw / 2, v.x * kx), Math.max(lw / 2, v.y * ky), Math.min(c.width - lw, v.width * kx), Math.min(c.height - lw, v.height * ky));
  }

  onMiniDown(e) {
    e.preventDefault();
    const c = this.miniEl;
    c.setPointerCapture(e.pointerId);
    const go = (ev) => {
      const r = c.getBoundingClientRect();
      const cam = this.cameras.main;
      const wx = ((ev.clientX - r.left) / r.width) * this.lvl.width * TILE;
      const wy = ((ev.clientY - r.top) / r.height) * this.lvl.height * TILE;
      cam.centerOn(wx, wy);
    };
    go(e);
    const up = () => {
      c.removeEventListener('pointermove', go);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
    c.addEventListener('pointermove', go);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }

  toggleRules() {
    if (this.rulesPanel) {
      this.rulesPanel.close();
      this.rulesPanel = null;
    } else {
      this.closeBubble();
      this.rulesPanel = createRulesPanel({ owner: 'Edit', onClose: () => this.toggleRules() });
    }
    this.rulesBtn.classList.toggle('on', !!this.rulesPanel);
    this.rulesBtn.setAttribute('aria-pressed', String(!!this.rulesPanel));
  }

  /** Version comparison covers the editor; editor keys (scroll, Ctrl+Z) are off while it is open. */
  async toggleCompare() {
    if (this.comparePanel) {
      this.comparePanel.close();
      this.comparePanel = null;
      this.input.keyboard.enabled = true;
      return;
    }
    if (this.compareLoading) return;
    this.closeBubble();
    if (this.rulesPanel) this.toggleRules();
    // Cloud: all of this student's playtests (any computer, incl. other students' 作品平台 playtests) and the comments
    // on their work are fetched first. Local: comments are in this browser.
    const me = state.design.designerId;
    let extra = [];
    let comments = [];
    if (me) {
      const cloud = platformMode() === 'cloud';
      this.compareLoading = true;
      if (cloud) toast(t('正在取回試玩數據和留言…'), 1500);
      try {
        const [s, c, modes] = await Promise.all([fetchSessionsFor(me), listComments(me, me), entryModes(me)]);
        extra = s;
        comments = c.filter((x) => modes.get(x.entry) !== 'tower'); // comments on this student's 魔塔 are not about this stage
      } catch {
        toast(t('未能連接作品平台：只顯示這部電腦的試玩數據'), 2600);
      }
      this.compareLoading = false;
      if (!this.sys.isActive() || this.comparePanel) return;
    }
    this.input.keyboard.enabled = false;
    this.comparePanel = createComparePanel({ owner: 'Edit', designerId: me, extraSessions: extra, comments, onClose: () => this.toggleCompare() });
  }

  // ---------- play ----------

  playSelf() {
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    this.closeBubble();
    // D-044: a new version's first playtest starts with the designer's prediction
    askPrediction({ gameMode: 'platform', owner: 'Edit', then: () => startPlay(this.game, 'self') });
  }

  playPeer() {
    const issues = ops.validate();
    if (issues.length) return toast(issues[0], 2600);
    this.closeBubble();
    askPrediction({ gameMode: 'platform', owner: 'Edit', then: () => this.askTester() });
  }

  /** 同學試玩: the classmate types their nickname, then plays once. */
  askTester() {
    modal({
      owner: 'Edit',
      title: t('同學試玩'),
      body: t('請試玩的同學輸入暱稱。只玩一次、不可以重來；試玩時不要提示，留意他去了哪裏、在哪裏停下或死亡。試完問他：「你頭先點解咁做？」「當時覺得點？」'),
      inputLabel: t('試玩同學的暱稱'),
      placeholder: t('例如 跳跳虎'),
      okText: t('開始試玩'),
      cancelText: t('取消'),
      onOk: (v) => {
        if (!v) return t('請先輸入試玩同學的暱稱');
        if (!NICK_RE.test(v)) return t('暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格');
        if (v.toLowerCase() === String(state.design.designerId || '').toLowerCase()) return t('試玩者要是另一位同學（暱稱不可以和設計者相同）');
        state.testerId = v;
        startPlay(this.game, 'peer');
        return '';
      },
    });
  }

  showWelcome() {
    modal({
      owner: 'Edit',
      title: t('歡迎來到 GGEdu 測試室'),
      body: t('你會設計一個單關平台遊戲：集齊 8 個寶物換取 KEY，再到出口門通關。把下方的物件拖到畫面，點擊主角或小怪改規則，然後請同學試玩，用證據判斷你的設計。先為自己取一個暱稱（其他人會看到，不要用真實姓名）。'),
      inputLabel: t('你的暱稱'),
      placeholder: t('例如 跳跳虎、Pixel_7'),
      okText: t('開始設計'),
      onOk: (v) => {
        if (!v) return t('請先輸入暱稱');
        if (!NICK_RE.test(v)) return t('暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格');
        state.design.designerId = v;
        saveDesignSoon();
        this.refreshStatus();
        return '';
      },
    });
  }
}
