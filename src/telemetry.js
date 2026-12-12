// Playtest telemetry (the "Dynamics" evidence in MDA terms).
// One session = one playthrough of one design version by one tester.
// Schema is documented in docs/DESIGN_SPEC.md ("Telemetry schema"). Keep it backward compatible:
// research data exported in the workshop depends on these field names.

import { clone } from './config.js';
import { routeStats, findStops } from './route.js';
import { currentLang } from './i18n.js';

const SESSIONS_KEY = 'ggedu.sessions';

// Route recording (v0.7). A point is stored at most every ROUTE_INTERVAL s, only if the player moved, but at least
// once per ROUTE_HEARTBEAT s so that standing still is visible in the data (needed to find "stops").
const ROUTE_INTERVAL = 0.2;
const ROUTE_MIN_MOVE = 3; // px
const ROUTE_HEARTBEAT = 1; // s
const ROUTE_MAX_POINTS = 3000; // ≈ 10 minutes of movement; afterwards route.truncated = true

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export class Telemetry {
  constructor({ gameMode, designVersion, designerId, testerId, mode, startLevel, config, levels, rules, platformEntry, layout, predictions }) {
    this.session = {
      // v2 (2026-11-28): mode, startLevel, levels, outcome 'quit'. v3 (2026-11-29): rules in card format v2 (D-031).
      // v4 (2026-12-05): gameMode. 'tower' (魔塔, D-035): config = tower settings, levels = floors {1..n}, no rules,
      // tower events, route segments carry `floor`. Sessions without gameMode are 'platform'.
      // v5 (2026-12-06): 魔塔 config.monsters (the student's monster kinds: name, look, color, hp, atk, def) replaces
      // the groups jelly / bat / golem / boss; tower fight events: kind = the monster's map character (before: the
      // group), plus name; lang = interface language ('zh' | 'en').
      schema: 5,
      gameMode: gameMode || 'platform',
      lang: currentLang(),
      id: makeId(),
      designerId: designerId || '',
      testerId: testerId || '',
      mode: mode || 'self', // 'self' = designer quick test, 'peer' = formal playtest by a classmate
      startLevel: startLevel || 1,
      designVersion,
      config: clone(config),
      levels: clone(levels), // the map actually played (needed for death maps / heatmaps)
      rules: clone(rules || []), // rule cards in this playthrough (v0.6; format v2 from schema 3, see src/rules/vocab.js)
      startedAt: new Date().toISOString(),
      endedAt: null,
      outcome: null,
      summary: null,
      events: [],
      route: { interval: ROUTE_INTERVAL, segments: [], truncated: false }, // v0.7: see src/route.js
      platformEntry: platformEntry || null, // v0.10: id of the 作品平台 design that was played (null = played on the designer's computer)
      // Added 2026-12-12 (UI v2 phases B/C, D-042; additions only, still schema 5 — records before this date have neither):
      // layout = the screen layout when the run started ('desktop' | 'tablet' | 'phone');
      // input = 'touch' if the on-screen controls or a tap on the game were used in this run, else 'keyboard'
      // (keyboard and mouse). See docs/DESIGN_SPEC.md §5.
      layout: layout || 'desktop',
      input: 'keyboard',
    };
    // Added 2026-12-12 (D-044; additions only, still schema 5). predictions = the designer's predictions when this run
    // started ({ [version]: { text, source, at, skipped?, verdict?, verdictAt? } }; src/ui/predict.js), own game only.
    // feel = the player's answer on the result screen: 'hard' | 'ok' | 'easy' (太難 / 剛好 / 太易); absent = not answered.
    if (predictions) this.session.predictions = clone(predictions);
    this.t0 = performance.now();
    this.ended = false;
    this.routeSeg = null;
    this.routePoints = 0;
  }

  /** The player used the on-screen touch controls (or tapped the game) in this run. */
  usedTouch() {
    if (!this.ended) this.session.input = 'touch';
  }

  // ---------- route (one segment per life) ----------

  /** from: 'start' | 'respawn' (魔塔: 'start' | 'up' | 'down'). extra: more fields for the segment (魔塔: { floor }). */
  routeStart(from, x, y, extra = null) {
    if (this.ended) return;
    this.routeSeg = { from, end: null, points: [], ...(extra || {}) };
    this.session.route.segments.push(this.routeSeg);
    this.sample(x, y, true);
  }

  /** Call every frame while the player is alive; throttled here. force = always store this point. */
  sample(x, y, force = false) {
    if (this.ended || !this.routeSeg) return;
    const pts = this.routeSeg.points;
    const last = pts[pts.length - 1];
    const t = this.now();
    if (!force && last) {
      const dt = t - last[0];
      if (dt < ROUTE_INTERVAL) return;
      if (Math.hypot(x - last[1], y - last[2]) < ROUTE_MIN_MOVE && dt < ROUTE_HEARTBEAT) return;
    }
    if (this.routePoints >= ROUTE_MAX_POINTS) {
      this.session.route.truncated = true;
      return;
    }
    pts.push([t, Math.round(x), Math.round(y)]);
    this.routePoints += 1;
  }

  /** reason: 'death' or a run outcome. x / y (optional) = last position. */
  routeEnd(reason, x, y) {
    if (!this.routeSeg) return;
    if (typeof x === 'number') this.sample(x, y, true);
    this.routeSeg.end = reason;
    this.routeSeg = null;
  }

  /** Seconds since the run started, rounded to 0.01 s. */
  now() {
    return Math.round((performance.now() - this.t0) / 10) / 100;
  }

  log(type, data = {}) {
    if (this.ended) return;
    const e = { t: this.now(), type, ...data };
    if (typeof e.x === 'number') e.x = Math.round(e.x);
    if (typeof e.y === 'number') e.y = Math.round(e.y);
    this.session.events.push(e);
  }

  /** outcome: 'clear' | 'gameover' | 'restart' (R / play again) | 'quit' (back to the editor) */
  end(outcome) {
    if (this.ended) return this.session.summary;
    if (outcome === 'clear') this.log('game_clear');
    else if (outcome === 'gameover') this.log('game_over');
    else this.log('run_abandoned', { reason: outcome });
    this.routeEnd(outcome);
    this.ended = true;
    this.session.outcome = outcome;
    this.session.endedAt = new Date().toISOString();
    this.session.summary = summarize(this.session);
    const all = loadSessions();
    all.push(this.session);
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
    return this.session.summary;
  }
}

export function summarize(session) {
  if (session.gameMode === 'tower') return summarizeTower(session);
  const ev = session.events;
  const levelStart = {};
  const levelTimes = {};
  const deathsByLevel = {};
  const deathCauses = {};
  let treasures = 0;
  let enemiesDefeated = 0;
  for (const e of ev) {
    if (e.type === 'level_start') levelStart[e.level] = e.t;
    if (e.type === 'level_complete') levelTimes[e.level] = +(e.t - (levelStart[e.level] ?? 0)).toFixed(2);
    if (e.type === 'death') {
      deathsByLevel[e.level] = (deathsByLevel[e.level] || 0) + 1;
      deathCauses[e.cause] = (deathCauses[e.cause] || 0) + 1;
    }
    if (e.type === 'treasure') treasures = Math.max(treasures, e.count);
    if (e.type === 'enemy_defeated') enemiesDefeated += 1;
  }
  const last = ev.length ? ev[ev.length - 1].t : 0;
  const route = routeStats(session);
  return {
    outcome: session.outcome,
    totalTime: last,
    levelTimes,
    deaths: Object.values(deathsByLevel).reduce((a, b) => a + b, 0),
    deathsByLevel,
    deathCauses,
    maxTreasures: treasures,
    enemiesDefeated,
    // v0.7 (route): null when the session has no route
    furthestCol: route.furthestCol,
    highestRow: route.highestRow,
    stops: route.stops.length,
  };
}

/**
 * 魔塔 (D-035). Platform-only fields are kept with neutral values (deaths 0, …) so older readers do not break.
 * hero = the hero's last HP / ATK / DEF / keys (every fight, door and item event carries them).
 */
function summarizeTower(session) {
  const ev = session.events;
  let fights = 0;
  let refused = 0;
  let doors = 0;
  let locked = 0;
  let items = 0;
  let boss = false;
  let topFloor = 1;
  let hero = null;
  const refusedBy = {};
  for (const e of ev) {
    if (e.type === 'fight') fights += 1;
    if (e.type === 'fight_refused') {
      refused += 1;
      refusedBy[e.kind] = (refusedBy[e.kind] || 0) + 1;
    }
    if (e.type === 'door') doors += 1;
    if (e.type === 'door_locked') locked += 1;
    if (e.type === 'item') items += 1;
    if (e.type === 'boss_defeated') boss = true;
    if (e.type === 'floor_enter') topFloor = Math.max(topFloor, e.floor);
    if (typeof e.hp === 'number' && typeof e.atk === 'number') hero = { hp: e.hp, atk: e.atk, def: e.def, keys: e.keys || null };
  }
  let steps = 0;
  const stops = [];
  for (const seg of (session.route && session.route.segments) || []) {
    for (let i = 1; i < seg.points.length; i++) if (seg.points[i][1] !== seg.points[i - 1][1] || seg.points[i][2] !== seg.points[i - 1][2]) steps += 1;
    stops.push(...findStops(seg.points));
  }
  const last = ev.length ? ev[ev.length - 1].t : 0;
  return {
    outcome: session.outcome,
    gameMode: 'tower',
    totalTime: last,
    topFloor,
    fights,
    refused,
    refusedBy, // monster kind (map character; before schema 5 the group) → times the hero bumped into it but could not win
    doors,
    lockedTries: locked,
    items,
    bossDefeated: boss,
    hero,
    steps,
    stops: stops.length,
    // platform fields
    levelTimes: {},
    deaths: 0,
    deathsByLevel: {},
    deathCauses: {},
    maxTreasures: 0,
    enemiesDefeated: fights,
    furthestCol: null,
    highestRow: null,
  };
}

export function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(SESSIONS_KEY)) || [];
  } catch {
    return [];
  }
}

/** Change a stored session (the result screen's 「玩起來覺得」 answer, D-044). */
export function updateSession(id, patch) {
  const all = loadSessions();
  const s = all.find((x) => x.id === id);
  if (!s) return;
  Object.assign(s, patch);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
  } catch {
    // storage full: the answer is still in the cloud upload (cloud mode)
  }
}

export function clearSessions() {
  localStorage.removeItem(SESSIONS_KEY);
}

/** Download all stored sessions plus the current design as one JSON file. */
export function exportSessions(design, tower = null) {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'GGEdu',
    appVersion: '0.12.0',
    currentDesign: design,
    currentTower: tower, // 魔塔 (D-035)
    sessions: loadSessions(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ggedu-data-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
