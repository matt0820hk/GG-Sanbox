// Shared mutable state between the HTML overlay UI and Phaser scenes.
// design:    the student's current 2D platform design (persisted in localStorage 'ggedu.design').
// tower:     the student's current 魔塔 design (D-035, 'ggedu.tower'; src/tower/design.js). Same nickname as design.
// ui:        editor UI state — which "click me" hints were seen, and which mode the 設計室 shows (ui.gameMode:
//            'platform' | 'tower') — 'ggedu.ui'.
// run:       per-playthrough state. run.gameMode says which game; run.design = the design being played: the student's
//            own, or a classmate's published design from the 作品平台 (run.platformEntry set; own design untouched).
// telemetry: the current playthrough's logger.

import { loadDesign, saveDesign, designSnapshot } from './config.js';
import { loadTower, saveTower, normalizeTower } from './tower/design.js';
import { Telemetry } from './telemetry.js';
import { onBeforeLangSwitch } from './i18n.js';

const UI_KEY = 'ggedu.ui';

function loadUi() {
  const base = { seen: {} };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(UI_KEY)) };
  } catch {
    return base;
  }
}

export const state = {
  design: loadDesign(),
  tower: loadTower(),
  ui: loadUi(),
  testerId: '',
  run: null,
  telemetry: null,
};

export function saveUi() {
  localStorage.setItem(UI_KEY, JSON.stringify(state.ui));
}

/** Which game the 設計室 shows: 'platform' (2D 平台) | 'tower' (魔塔). */
export const currentGameMode = () => (state.ui.gameMode === 'tower' ? 'tower' : 'platform');
/** The editor scene of the current mode. */
export const editorKey = () => (currentGameMode() === 'tower' ? 'TowerEdit' : 'Edit');
/** Game mode of a published 作品平台 entry. */
export const entryGameMode = (entry) => (entry && entry.design && entry.design.gameMode === 'tower' ? 'tower' : 'platform');

const EDITORS = ['Edit', 'TowerEdit'];
const PLAYS = ['Play', 'TowerPlay'];

// 「已儲存」 (UI v2 §7): the designs are saved automatically; the editors show whether the last change is saved.
const saveListeners = new Set();
let saveStatus = 'saved'; // 'saving' | 'saved' | 'failed'
/** Call fn(status) when the save status changes ('saving' | 'saved' | 'failed'). Returns a function that stops it. */
export function onSaveStatus(fn) {
  saveListeners.add(fn);
  return () => saveListeners.delete(fn);
}
export const currentSaveStatus = () => saveStatus;
function setSaveStatus(v) {
  saveStatus = v;
  for (const fn of [...saveListeners]) fn(v);
}
function saveNow(fn) {
  try {
    fn();
    setSaveStatus(saveTimer || towerTimer ? 'saving' : 'saved');
  } catch {
    setSaveStatus('failed'); // e.g. the browser's storage is full or turned off
  }
}

let saveTimer = null;
/** Debounced save of the design (the editor calls this on every change). */
export function saveDesignSoon() {
  clearTimeout(saveTimer);
  setSaveStatus('saving');
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow(() => saveDesign(state.design));
  }, 250);
}

let towerTimer = null;
/** Debounced save of the tower (src/tower/ops.js calls this on every change). */
export function saveTowerSoon() {
  clearTimeout(towerTimer);
  setSaveStatus('saving');
  towerTimer = setTimeout(() => {
    towerTimer = null;
    saveNow(() => saveTower(state.tower));
  }, 250);
}

function saveAllNow() {
  clearTimeout(saveTimer);
  clearTimeout(towerTimer);
  saveTimer = null;
  towerTimer = null;
  saveNow(() => {
    saveDesign(state.design);
    saveTower(state.tower);
  });
}
onBeforeLangSwitch(saveAllNow); // the language switch reloads the page (src/i18n.js)

/**
 * mode: 'self' (designer quick test) | 'peer' (formal playtest by a classmate).
 * entry (optional): a published design from the 作品平台 — played by the current student as a peer.
 */
function newRun(mode, entry = null, gameMode = currentGameMode()) {
  const gm = entry ? entryGameMode(entry) : gameMode;
  const own = gm === 'tower' ? state.tower : state.design;
  // a classmate's published tower may be in an older format (e.g. before monster kinds): normalise it
  const d = entry ? (gm === 'tower' && normalizeTower(entry.design)) || entry.design : own;
  const cfg = d.config;
  state.run = {
    mode,
    gameMode: gm,
    design: { config: cfg, levels: d.levels, rules: gm === 'tower' ? [] : d.rules || [] },
    platformEntry: entry ? entry.id : null,
    platformTitle: entry ? entry.title : '',
    platformLiked: !!(entry && entry.liked), // v0.11: the player already likes this work (result screen shows the like as on)
    lives: gm === 'tower' ? 1 : cfg.player.lives, // -1 = infinite
    hp: gm === 'tower' ? cfg.hero.hp : cfg.player.maxHp,
    collected: new Set(), // treasure ids collected
    hasKey: false,
  };
  const me = state.design.designerId; // the nickname (shared by both modes)
  state.telemetry = new Telemetry({
    gameMode: gm,
    designVersion: entry ? entry.version : d.version,
    designerId: entry ? entry.designerId : me,
    testerId: entry ? me : mode === 'peer' ? state.testerId : me,
    mode,
    startLevel: 1,
    config: cfg,
    levels: d.levels,
    rules: state.run.design.rules,
    platformEntry: entry ? entry.id : null,
    // UI v2 (D-042): the screen layout at the start of the run; the play scenes set input to 'touch' when the
    // on-screen controls (or a tap on the game) are used
    layout: (typeof document !== 'undefined' && document.body.dataset.layout) || 'desktop',
    // D-044: the designer's predictions (every version, with verdicts so far) — own game only, not 作品平台 plays
    predictions: entry ? null : own.predictions || {},
  });
  state.telemetry.log('run_start', { mode });
}

/**
 * Give the current design a version number if it changed since it was last played or published.
 * "v3" always means the third design state that somebody actually played (or that was published).
 */
export function commitVersion(gameMode = currentGameMode()) {
  const tower = gameMode === 'tower';
  const d = tower ? state.tower : state.design;
  clearTimeout(tower ? towerTimer : saveTimer);
  const snap = designSnapshot(d);
  if (d.lastPlayed && d.lastPlayed !== snap) d.version += 1;
  d.lastPlayed = snap;
  if (tower) saveTower(d);
  else saveDesign(d);
  return d.version;
}

/** End the current playthrough's telemetry if it is still open. outcome: 'restart' | 'quit' */
export function endCurrentRun(game, outcome) {
  if (state.telemetry && !state.telemetry.ended) {
    state.telemetry.end(outcome);
    game.events.emit('run-ended', state.telemetry.session);
  }
}

function startPlayScene(game, gameMode) {
  const target = gameMode === 'tower' ? 'TowerPlay' : 'Play';
  for (const k of [...EDITORS, 'Platform', 'End', ...PLAYS]) if (k !== target) game.scene.stop(k);
  game.scene.start(target, { level: 1 }); // restarts it if it is running (R / 再玩一次)
}

/** Start a playthrough of the current design. Bumps the design version if the design changed since the last play. */
export function startPlay(game, mode = 'self', gameMode = currentGameMode()) {
  commitVersion(gameMode);
  newRun(mode, null, gameMode);
  startPlayScene(game, gameMode);
}

/** Play a classmate's published design from the 作品平台 (one attempt, counted as a peer playtest). */
export function startPlatformPlay(game, entry) {
  newRun('peer', entry);
  startPlayScene(game, entryGameMode(entry));
}

/** Same mode, fresh playthrough (R key / "再玩一次"). Not offered in peer mode. */
export function restartRun(game) {
  const { mode, gameMode } = state.run;
  endCurrentRun(game, 'restart');
  startPlay(game, mode, gameMode);
}

/** Leave play mode (E key / button): back to the editor, or to the 作品平台 after playing a classmate's design. */
export function backToEdit(game) {
  const fromPlatform = !!(state.run && state.run.platformEntry);
  const gm = state.run ? state.run.gameMode : currentGameMode();
  endCurrentRun(game, 'quit');
  for (const k of [...PLAYS, 'End']) game.scene.stop(k);
  if (fromPlatform) game.scene.start('Platform');
  else game.scene.start(gm === 'tower' ? 'TowerEdit' : 'Edit');
}

/** Switch between the two tabs: 'Edit' (設計室, the editor of the current mode) and 'Platform' (作品平台). */
export function switchTab(game, key) {
  saveAllNow();
  const target = key === 'Edit' ? editorKey() : key;
  for (const k of [...EDITORS, 'Platform']) if (k !== target) game.scene.stop(k);
  game.scene.start(target);
}

/** 設計室 top switch: 2D 平台 ↔ 魔塔. Each mode keeps its own design. */
export function switchGameMode(game, gameMode) {
  if (currentGameMode() === gameMode) return;
  state.ui.gameMode = gameMode;
  saveUi();
  switchTab(game, 'Edit');
}
