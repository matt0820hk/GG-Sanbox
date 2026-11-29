// Shared mutable state between the HTML overlay UI and Phaser scenes.
// design:    the student's current design (persisted in localStorage 'ggedu.design').
// ui:        editor UI state (which "click me" hints were seen) — 'ggedu.ui'.
// run:       per-playthrough state (lives, treasures, key...). run.design = the design being played: the student's own,
//            or a classmate's published design from the 作品平台 (run.platformEntry set; own design untouched).
// telemetry: the current playthrough's logger.

import { loadDesign, saveDesign, designSnapshot } from './config.js';
import { Telemetry } from './telemetry.js';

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
  ui: loadUi(),
  testerId: '',
  run: null,
  telemetry: null,
};

export function saveUi() {
  localStorage.setItem(UI_KEY, JSON.stringify(state.ui));
}

let saveTimer = null;
/** Debounced save of the design (the editor calls this on every change). */
export function saveDesignSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveDesign(state.design), 250);
}

/**
 * mode: 'self' (designer quick test) | 'peer' (formal playtest by a classmate).
 * entry (optional): a published design from the 作品平台 — played by the current student as a peer.
 */
function newRun(mode, entry = null) {
  const d = entry ? entry.design : state.design;
  const cfg = d.config;
  state.run = {
    mode,
    design: { config: cfg, levels: d.levels, rules: d.rules || [] },
    platformEntry: entry ? entry.id : null,
    platformTitle: entry ? entry.title : '',
    platformLiked: !!(entry && entry.liked), // v0.11: the player already likes this work (result screen shows the like as on)
    lives: cfg.player.lives, // -1 = infinite
    hp: cfg.player.maxHp,
    collected: new Set(), // treasure ids collected
    hasKey: false,
  };
  state.telemetry = new Telemetry({
    designVersion: entry ? entry.version : d.version,
    designerId: entry ? entry.designerId : d.designerId,
    testerId: entry ? state.design.designerId : mode === 'peer' ? state.testerId : d.designerId,
    mode,
    startLevel: 1,
    config: cfg,
    levels: d.levels,
    rules: d.rules || [],
    platformEntry: entry ? entry.id : null,
  });
  state.telemetry.log('run_start', { mode });
}

/**
 * Give the current design a version number if it changed since it was last played or published.
 * "v3" always means the third design state that somebody actually played (or that was published).
 */
export function commitVersion() {
  clearTimeout(saveTimer);
  const snap = designSnapshot(state.design);
  if (state.design.lastPlayed && state.design.lastPlayed !== snap) state.design.version += 1;
  state.design.lastPlayed = snap;
  saveDesign(state.design);
  return state.design.version;
}

/** End the current playthrough's telemetry if it is still open. outcome: 'restart' | 'quit' */
export function endCurrentRun(game, outcome) {
  if (state.telemetry && !state.telemetry.ended) {
    state.telemetry.end(outcome);
    game.events.emit('run-ended', state.telemetry.session);
  }
}

/** Start a playthrough of the current design. Bumps the design version if the design changed since the last play. */
export function startPlay(game, mode = 'self') {
  commitVersion();
  newRun(mode);
  game.scene.stop('Edit');
  game.scene.stop('End');
  game.scene.start('Play', { level: 1 });
}

/** Play a classmate's published design from the 作品平台 (one attempt, counted as a peer playtest). */
export function startPlatformPlay(game, entry) {
  newRun('peer', entry);
  game.scene.stop('Platform');
  game.scene.stop('End');
  game.scene.start('Play', { level: 1 });
}

/** Same mode, fresh playthrough (R key / "再玩一次"). Not offered in peer mode. */
export function restartRun(game) {
  const { mode } = state.run;
  endCurrentRun(game, 'restart');
  startPlay(game, mode);
}

/** Leave play mode (E key / button): back to the editor, or to the 作品平台 after playing a classmate's design. */
export function backToEdit(game) {
  const fromPlatform = !!(state.run && state.run.platformEntry);
  endCurrentRun(game, 'quit');
  game.scene.stop('Play');
  game.scene.stop('End');
  game.scene.start(fromPlatform ? 'Platform' : 'Edit');
}

/** Switch between the two tabs: 'Edit' (設計室) and 'Platform' (作品平台). */
export function switchTab(game, key) {
  clearTimeout(saveTimer);
  saveDesign(state.design);
  for (const k of ['Edit', 'Platform']) if (k !== key) game.scene.stop(k);
  game.scene.start(key);
}
