// 作品平台 (classmates' platform, D-032): publish your design, play classmates' designs; their playtest data
// (and one optional sentence of feedback) comes back to your 「比較版本」.
//
// Two back ends behind one interface:
//   'cloud' — Supabase (Postgres + its REST API, called with fetch; no SDK dependency). Turned on only when the
//             build has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (GitHub repository variables, see
//             docs/PLATFORM_SETUP.md and supabase/schema.sql). Do not set them before ethics approval (AGENTS rule 8).
//   'local' — this browser only, no network at all (the default; also used for development).
// What is sent in cloud mode: class code, anonymous IDs (e.g. S01), the design (config + map + rule cards),
// playtest sessions and the optional feedback sentence. Nothing else.

import { loadSessions, setSessionFeedback } from '../telemetry.js';

const LOCAL_DESIGNS = 'ggedu.platform.designs'; // local mode: published designs
const OUTBOX = 'ggedu.platform.outbox'; // cloud mode: sessions waiting to be uploaded (survives a closed tab)
const CLASS_KEY = 'ggedu.platform.class';
export const CLASS_RE = /^[A-Za-z0-9-]{1,20}$/;
export const TITLE_MAX = 12;
export const FEEDBACK_MAX = 40;

const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function cloudConfig() {
  let url = import.meta.env.VITE_SUPABASE_URL;
  let key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // Development only: point the app at a test server without rebuilding (never in a production build).
  if (import.meta.env.DEV) {
    const o = read('ggedu.dev.cloud', null);
    if (o && o.url && o.key) ({ url, key } = o);
  }
  return url && key ? { url: String(url).replace(/\/+$/, ''), key } : null;
}

export const platformMode = () => (cloudConfig() ? 'cloud' : 'local');

// ---------- class code: the teacher's link carries ?class=XXXX; it is remembered on this computer ----------

(function readClassFromUrl() {
  try {
    const c = new URLSearchParams(location.search).get('class');
    if (c && CLASS_RE.test(c)) localStorage.setItem(CLASS_KEY, c);
  } catch {
    // no location (tests)
  }
})();

export function classCode() {
  const c = localStorage.getItem(CLASS_KEY);
  return c && CLASS_RE.test(c) ? c : 'demo';
}

export function setClassCode(c) {
  if (!CLASS_RE.test(c)) return false;
  localStorage.setItem(CLASS_KEY, c);
  return true;
}

// ---------- cloud REST helper ----------

async function rest(method, path, { body, prefer } = {}) {
  const c = cloudConfig();
  const headers = {
    apikey: c.key,
    Authorization: `Bearer ${c.key}`,
    'Content-Type': 'application/json',
    'x-ggedu-class': classCode(), // row-level security only shows / accepts this class's rows (supabase/schema.sql)
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${c.url}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`platform ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const q = encodeURIComponent;

/** Normalised entry: { id, designerId, version, title, design: { config, levels, rules }, createdAt }. */
const fromRow = (r) => ({ id: r.id, designerId: r.designer_id, version: r.version, title: r.title || '', design: r.design, createdAt: r.created_at });

// ---------- publish / list ----------

export async function publishDesign({ designerId, version, title, design }) {
  const entry = { designerId, version, title: (title || '').slice(0, TITLE_MAX), design };
  if (platformMode() === 'local') {
    const all = read(LOCAL_DESIGNS, []);
    const e = { ...entry, id: makeId(), createdAt: new Date().toISOString(), classCode: classCode() };
    all.push(e);
    write(LOCAL_DESIGNS, all);
    return e;
  }
  const rows = await rest('POST', 'designs', {
    body: { class_code: classCode(), designer_id: designerId, version, title: entry.title, design },
    prefer: 'return=representation',
  });
  return fromRow(rows[0]);
}

/**
 * The latest published version of every designer in this class, with play counts:
 * [{ ...entry, plays, clears, playedBy: Set(testerId) }], newest first.
 */
export async function listDesigns() {
  let entries;
  let sessions; // [{ entry, tester, outcome }]
  if (platformMode() === 'local') {
    entries = read(LOCAL_DESIGNS, []).filter((e) => (e.classCode || 'demo') === classCode());
    sessions = loadSessions()
      .filter((s) => s.platformEntry)
      .map((s) => ({ entry: s.platformEntry, tester: s.testerId, outcome: s.outcome }));
  } else {
    const rows = await rest('GET', `designs?class_code=eq.${q(classCode())}&select=id,designer_id,version,title,design,created_at&order=created_at.desc&limit=500`);
    entries = rows.map(fromRow);
    const srows = await rest('GET', `sessions?class_code=eq.${q(classCode())}&select=design_row,tester_id,outcome&limit=10000`);
    sessions = srows.map((r) => ({ entry: r.design_row, tester: r.tester_id, outcome: r.outcome }));
  }
  entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const latest = new Map();
  for (const e of entries) if (!latest.has(e.designerId)) latest.set(e.designerId, e);
  return [...latest.values()].map((e) => {
    const mine = sessions.filter((s) => s.entry === e.id && (s.outcome === 'clear' || s.outcome === 'gameover'));
    return { ...e, plays: mine.length, clears: mine.filter((s) => s.outcome === 'clear').length, playedBy: new Set(mine.map((s) => s.tester)) };
  });
}

// ---------- sessions from platform plays ----------

/** Called when a platform playthrough ends: keep it in the outbox until it is sent (cloud mode). */
export function queueSession(session) {
  if (platformMode() === 'local') return;
  const box = read(OUTBOX, []);
  if (!box.some((s) => s.id === session.id)) box.push(session);
  write(OUTBOX, box);
}

/** Attach the player's one-sentence feedback to a session (before it is sent / in local storage). */
export function attachFeedback(sessionId, text) {
  const t = (text || '').trim().slice(0, FEEDBACK_MAX);
  if (!t) return;
  setSessionFeedback(sessionId, t); // the copy in this browser
  const box = read(OUTBOX, []);
  const s = box.find((x) => x.id === sessionId);
  if (s) {
    s.feedback = t;
    write(OUTBOX, box);
  }
}

let flushing = null;
/** Send every queued session. Safe to call often; failures stay in the outbox for the next try. */
export function flushOutbox() {
  if (platformMode() === 'local') return Promise.resolve({ sent: 0, left: 0 });
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const s of read(OUTBOX, [])) {
      try {
        await rest('POST', 'sessions?on_conflict=id', {
          body: {
            id: s.id,
            class_code: classCode(),
            design_row: s.platformEntry,
            designer_id: s.designerId,
            tester_id: s.testerId,
            design_version: s.designVersion,
            outcome: s.outcome,
            feedback: s.feedback || null,
            data: s,
          },
          prefer: 'resolution=ignore-duplicates,return=minimal',
        });
        write(OUTBOX, read(OUTBOX, []).filter((x) => x.id !== s.id));
        sent += 1;
      } catch {
        break; // offline: try again later
      }
    }
    return { sent, left: read(OUTBOX, []).length };
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export const outboxCount = () => read(OUTBOX, []).length;

/** Classmates' playtests of this designer's published designs (cloud). Local mode: they are already in this browser. */
export async function fetchSessionsFor(designerId) {
  if (platformMode() === 'local' || !designerId) return [];
  const rows = await rest('GET', `sessions?class_code=eq.${q(classCode())}&designer_id=eq.${q(designerId)}&select=data,feedback&limit=2000`);
  return rows.map((r) => ({ ...r.data, feedback: r.feedback || r.data.feedback }));
}

/** Teacher export: every design and session of this class (cloud). */
export async function exportClass() {
  const designs = await rest('GET', `designs?class_code=eq.${q(classCode())}&select=*&order=created_at.asc&limit=5000`);
  const sessions = await rest('GET', `sessions?class_code=eq.${q(classCode())}&select=*&order=created_at.asc&limit=20000`);
  return { exportedAt: new Date().toISOString(), app: 'GGEdu', classCode: classCode(), designs, sessions };
}
