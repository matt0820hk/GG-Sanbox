// Playtest telemetry (the "Dynamics" evidence in MDA terms).
// One session = one playthrough of one design version by one tester.
// Schema is documented in docs/DESIGN_SPEC.md ("Telemetry schema"). Keep it backward compatible:
// research data exported in the workshop depends on these field names.

import { clone } from './config.js';
import { routeStats } from './route.js';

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
  constructor({ designVersion, designerId, testerId, mode, startLevel, config, levels, rules, platformEntry }) {
    this.session = {
      schema: 3, // v2 (2026-11-28): mode, startLevel, levels, outcome 'quit'. v3 (2026-11-29): rules in card format v2 (D-031)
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
    };
    this.t0 = performance.now();
    this.ended = false;
    this.routeSeg = null;
    this.routePoints = 0;
  }

  // ---------- route (one segment per life) ----------

  /** from: 'start' | 'respawn' */
  routeStart(from, x, y) {
    if (this.ended) return;
    this.routeSeg = { from, end: null, points: [] };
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

export function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(SESSIONS_KEY)) || [];
  } catch {
    return [];
  }
}

/** v0.10: the player's optional one-sentence feedback after a 作品平台 playtest (stored with the session). */
export function setSessionFeedback(id, text) {
  const all = loadSessions();
  const s = all.find((x) => x.id === id);
  if (!s) return;
  s.feedback = text;
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
}

export function clearSessions() {
  localStorage.removeItem(SESSIONS_KEY);
}

/** Download all stored sessions plus the current design as one JSON file. */
export function exportSessions(design) {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'GGEdu',
    appVersion: '0.10.0',
    currentDesign: design,
    sessions: loadSessions(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ggedu-data-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
