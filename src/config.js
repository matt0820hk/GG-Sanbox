// Design = the student's mechanic choices (config) + their edited maps (levels) for the fixed AT4 skeleton.
// DEFAULT_CONFIG is the single source of truth for variable keys.
// The student-facing controls for each key live in src/ui/bubbles.js (ROW_UI).
// If you add a variable: add it here, add a ROW_UI entry (and put it in a bubble), read it in the game,
// and document it in docs/DESIGN_SPEC.md §4.1.

import { DEFAULT_LEVELS } from './levels.js';
import { validateRule, migrateRule } from './rules/vocab.js';
import { cleanPredictions } from './predictions.js';

export const DEFAULT_CONFIG = {
  player: {
    maxHp: 3, // 1 = one-hit death
    lives: 3, // -1 = infinite
    respawn: 'checkpoint', // 'start' | 'checkpoint' | 'inplace'
    iframes: 1, // seconds of invincibility after being hurt
    treasureOnDeath: 'keep', // 'keep' | 'drop' (all collected treasures + key go back)
    attack: 'stomp', // 'stomp' | 'melee' | 'shoot' | 'none'
    attackPower: 1,
    shootCooldown: 0.5, // seconds
    moveSpeed: 200, // advanced
    jumpPower: 520, // advanced
  },
  flying: {
    movement: 'patrol', // 'patrol' | 'wave' | 'chase'
    attack: 'contact', // 'contact' | 'shoot'
    hp: 1,
    speed: 70,
    randomness: 0, // 0-100: chance per second of a random direction/speed change
  },
  walking: {
    movement: 'patrol', // 'patrol' | 'charge' | 'jump'
    attack: 'contact', // 'contact' | 'shoot'
    hp: 1,
    speed: 70,
    randomness: 0,
  },
};

export function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}

// Fill any keys missing from a saved config with defaults (keeps old saves working).
function withDefaults(saved, defaults) {
  const out = clone(defaults);
  if (!saved || typeof saved !== 'object') return out;
  for (const k of Object.keys(defaults)) {
    if (saved[k] === undefined) continue;
    const d = defaults[k];
    out[k] = d && typeof d === 'object' && !Array.isArray(d) ? withDefaults(saved[k], d) : saved[k];
  }
  return out;
}

// Older saves had a level 2 (boss room); only level 1 is used now.
const validLevels = (l) => l && Array.isArray(l[1]);
const onlyLevel1 = (l) => ({ 1: l[1] });

const DESIGN_KEY = 'ggedu.design';

/**
 * design = { version, designerId, config, levels: {1: rows[]}, rules: [], lastPlayed }
 * rules = advanced rule cards (src/rules/vocab.js, format v2); v1 cards are converted and invalid ones dropped on load.
 * version increases by 1 each time a CHANGED design is play-tested (see startPlay in state.js),
 * so "v3" always means "the third design state that somebody actually played".
 */
export function defaultDesign() {
  return { version: 1, designerId: '', config: clone(DEFAULT_CONFIG), levels: clone(DEFAULT_LEVELS), rules: [], lastPlayed: null, savedAt: null };
}

/** Any saved design object (this browser, or a cloud draft) → a valid design; null if it is not one. */
export function normalizeDesign(s) {
  if (!s || !s.config) return null;
  return {
    version: s.version || 1,
    designerId: s.designerId || '',
    config: withDefaults(s.config, DEFAULT_CONFIG),
    levels: validLevels(s.levels) ? onlyLevel1(s.levels) : clone(DEFAULT_LEVELS),
    rules: Array.isArray(s.rules) ? s.rules.map(migrateRule).filter((r) => !validateRule(r)) : [], // v1 cards are converted (D-031)
    lastPlayed: s.lastPlayed ?? null,
    predictions: cleanPredictions(s.predictions), // D-044: the designer's prediction for each version (src/ui/predict.js)
    savedAt: s.savedAt || null, // v0.11: when it was last saved (decides between this browser and the cloud draft)
  };
}

export function loadDesign() {
  try {
    const d = normalizeDesign(JSON.parse(localStorage.getItem(DESIGN_KEY)));
    if (d) return d;
  } catch {
    // ignore corrupt storage and fall back to defaults
  }
  return defaultDesign();
}

// Called after every save (cloud mode: src/platform/store.js keeps the student's draft in the cloud, D-033).
let saveHook = null;
export function onDesignSaved(fn) {
  saveHook = fn;
}

export function saveDesign(design) {
  design.savedAt = new Date().toISOString();
  localStorage.setItem(DESIGN_KEY, JSON.stringify(design));
  if (saveHook) saveHook(design);
}

// Same design → same string, whatever the key order. Postgres jsonb reorders object keys, so a design that went
// through Supabase must still match the copy in this browser (platform "changed since publish", compare groups).
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = sortKeys(v[k]);
    return out;
  }
  return v;
}

export function designSnapshot(design) {
  return JSON.stringify(sortKeys({ config: design.config, levels: design.levels, rules: design.rules || [] }));
}
