// 作品平台 (D-032) and sign-in (D-033, D-034).
// Publish your design, play other students' designs, like and comment on what you played; their playtests and
// comments come back to your 「比較版本」.
//
// Two back ends behind one interface:
//   'cloud' — Supabase (Postgres + Auth, via @supabase/supabase-js, loaded only in this mode). Turned on only when
//             the build has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (GitHub repository variables, see
//             docs/PLATFORM_SETUP.md and supabase/schema.sql). Students sign in with Google and choose a nickname
//             once; one open platform, no classes (D-034): everyone signed in sees every work, but only nicknames,
//             never names or e-mails. Every finished playthrough, the student's current design (draft), published
//             designs, likes and comments are stored in the cloud.
//   'local' — this browser only, no network at all, no sign-in (the default; also used for development).
// Access rules are enforced by the database (row-level security in supabase/schema.sql), not by this file.
// The nickname is the student's ID everywhere (design.designerId, session designer / tester, likes, comments).

import { loadSessions } from '../telemetry.js';
import { normalizeDesign, defaultDesign, onDesignSaved } from '../config.js';
import { normalizeTower, defaultTower, onTowerSaved } from '../tower/design.js';
import { t } from '../i18n.js';

const LOCAL_DESIGNS = 'ggedu.platform.designs'; // local mode: published designs
const LOCAL_LIKES = 'ggedu.platform.likes'; // local mode: [{ designerId, studentId, entry, at }]
const LOCAL_COMMENTS = 'ggedu.platform.comments'; // local mode: [{ id, entry, designerId, version, authorId, saw, suggest, hidden, createdAt }]
const OUTBOX = 'ggedu.platform.outbox'; // cloud mode: + '.' + account id — uploads waiting for the network
const OWNER_KEY = 'ggedu.design.owner'; // cloud mode: the account the design in this browser belongs to
// Nickname: 1–12 letters (any language), digits, _ or -. The database has the same rule (supabase/schema.sql).
export const NICK_RE = /^[\p{L}\p{N}_-]{1,12}$/u;
export const NICK_MAX = 12;
export const TITLE_MAX = 12;
export const COMMENT_MAX = 40; // each of 我玩到… / 我建議… (the database allows 60)

const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16)));

function cloudConfig() {
  let url = import.meta.env.VITE_SUPABASE_URL;
  let key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // Development only: point the app at a test project without rebuilding (never in a production build).
  if (import.meta.env.DEV) {
    const o = read('ggedu.dev.cloud', null);
    if (o && o.url && o.key) ({ url, key } = o);
  }
  return url && key ? { url: String(url).replace(/\/+$/, ''), key } : null;
}

export const platformMode = () => (cloudConfig() ? 'cloud' : 'local');
const cloud = () => platformMode() === 'cloud';

// ---------- cloud client and sign-in ----------

let sb = null;
const auth = { user: null, profile: null }; // profile = { nickname, role } (null until the nickname is chosen)

async function client() {
  if (sb) return sb;
  const c = cloudConfig();
  const { createClient } = await import('@supabase/supabase-js');
  sb = createClient(c.url, c.key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return sb;
}

/** Turn a Supabase result into data, or throw. err.permanent = the database refused it (retrying will not help). */
function check({ data, error }) {
  if (error) {
    const err = new Error(error.message || 'platform error');
    err.code = error.code || '';
    err.permanent = /^[0-9A-Z]{5}$/.test(err.code) || /^PGRST/.test(err.code);
    throw err;
  }
  return data;
}

async function fetchProfile() {
  const s = await client();
  return check(await s.from('profiles').select('nickname,role').eq('user_id', auth.user.id).maybeSingle());
}

/**
 * Cloud mode, on start: finish a Google sign-in redirect if there is one, and find the account's nickname.
 * Returns { user, profile, error } (error = a sign-in error message from the redirect, if any).
 */
export async function initAuth() {
  if (!cloud()) return { user: null, profile: null, error: '' };
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const error = url.searchParams.get('error_description') || hash.get('error_description') || '';
  const s = await client();
  const { data } = await s.auth.getSession(); // waits for the ?code= exchange after the Google redirect
  // Tidy the address bar: drop the sign-in parameters, keep ?teacher.
  if (['code', 'error', 'error_description', 'error_code', 'state'].some((k) => url.searchParams.has(k)) || hash.has('error')) {
    for (const k of ['code', 'error', 'error_description', 'error_code', 'state']) url.searchParams.delete(k);
    history.replaceState(null, '', url.pathname + url.search);
  }
  auth.user = (data && data.session && data.session.user) || null;
  auth.profile = auth.user ? await fetchProfile() : null;
  return { user: auth.user, profile: auth.profile, error };
}

export async function signInWithGoogle() {
  const s = await client();
  const redirectTo = location.origin + location.pathname;
  check(await s.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } }));
}

/** Development only (npm run dev): an anonymous test account, for testing without Google. Needs "anonymous sign-ins" on in Supabase. */
export const devSignInAnonymously = import.meta.env.DEV
  ? async () => {
      const s = await client();
      const data = check(await s.auth.signInAnonymously());
      auth.user = data.user;
      auth.profile = await fetchProfile();
      return { user: auth.user, profile: auth.profile };
    }
  : null;

/** Sign out and remove this account's work from this browser (it is all in the cloud). */
export async function signOut() {
  if (auth.user) localStorage.removeItem(`${OUTBOX}.${auth.user.id}`);
  for (const k of ['ggedu.design', 'ggedu.tower', 'ggedu.ui', 'ggedu.sessions', 'ggedu.ai', 'ggedu.ai.chat', OWNER_KEY]) localStorage.removeItem(k);
  const s = await client();
  await s.auth.signOut();
  auth.user = null;
  auth.profile = null;
}

const NAME_ERRORS = {
  bad_name: t('暱稱只可以用中文、日文、英文字母、數字、_ 和 -，最多 12 個字，不可以有空格。'),
  name_taken: t('這個暱稱已經有人用了，請換一個。'),
  no_such_name: t('找不到這個暱稱。'),
  not_teacher: t('只有老師帳戶可以改暱稱。'),
  not_signed_in: t('請先登入。'),
};
const nameError = (error, fallback) => {
  const key = Object.keys(NAME_ERRORS).find((k) => (error.message || '').includes(k));
  return new Error(key ? NAME_ERRORS[key] : fallback);
};

/** First sign-in: choose a nickname (once; only a teacher can rename it). Throws an Error whose message is ready to show. */
export async function chooseNickname(name) {
  const s = await client();
  const { data, error } = await s.rpc('set_nickname', { p_name: name.trim() });
  if (error) throw nameError(error, t('未能儲存暱稱（網絡問題？），請再試。'));
  auth.profile = { nickname: data.nickname, role: data.role };
  return auth.profile;
}

/** Teacher (cloud): rename someone's nickname; their works, playtests, likes and comments follow. */
export async function renameNickname(oldName, newName) {
  const s = await client();
  const { data, error } = await s.rpc('rename_nickname', { p_old: oldName.trim(), p_new: newName.trim() });
  if (error) throw nameError(error, t('未能改名（網絡問題？），請再試。'));
  if (auth.profile && data.user_id === auth.user.id) {
    auth.profile.nickname = data.nickname;
    // the design in this browser carries the old name; take the new one
    try {
      const d = JSON.parse(localStorage.getItem('ggedu.design'));
      if (d) localStorage.setItem('ggedu.design', JSON.stringify({ ...d, designerId: data.nickname }));
    } catch {
      // keep it
    }
  }
  return data.nickname;
}

/** Signed-in account, for display: { email, nickname, role, anonymous } (null when not signed in). */
export function account() {
  if (!auth.user) return null;
  return {
    email: auth.user.email || '',
    anonymous: !!auth.user.is_anonymous,
    nickname: auth.profile ? auth.profile.nickname : '',
    role: auth.profile ? auth.profile.role : '',
  };
}

/** Teacher: cloud = the account's role; local = the teacher panel is open. Teachers can hide comments. */
export function isTeacher() {
  if (cloud()) return !!(auth.profile && auth.profile.role === 'teacher');
  return document.body.classList.contains('teacher');
}

// ---------- the student's own designs (draft) follow the account ----------
// One draft row per student: the 2D platform design, with the 魔塔 design inside it as design.tower (D-035; no schema
// change, older versions of the app simply ignore it). Each part keeps its own savedAt.

let draftTimer = null;
let draftDesign = null; // latest platform design to upload
let draftTower = null; // latest tower to upload
let draftDirty = false;

const towerPart = (t) => (t ? { version: t.version, config: t.config, levels: t.levels, lastPlayed: t.lastPlayed, savedAt: t.savedAt } : undefined);

async function saveDraftNow() {
  if (!draftDirty || !auth.user || !draftDesign) return;
  draftDirty = false;
  const d = draftDesign;
  const t = draftTower;
  try {
    const s = await client();
    const design = { version: d.version, config: d.config, levels: d.levels, rules: d.rules || [], lastPlayed: d.lastPlayed, savedAt: d.savedAt, tower: towerPart(t) };
    const times = [d.savedAt, t && t.savedAt].filter(Boolean).sort();
    check(await s.from('drafts').upsert({ user_id: auth.user.id, design, updated_at: times[times.length - 1] || new Date().toISOString() }));
  } catch {
    draftDirty = true; // offline: the next save tries again (the designs are safe in this browser)
  }
}

function scheduleDraftSave() {
  draftDirty = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraftNow, 1500);
}

/**
 * Cloud mode, after sign-in: choose the designs to work on — for each mode, the cloud draft, or this browser's copy if
 * it belongs to this account and is newer — and keep the cloud draft up to date from now on.
 * Returns { design, tower }.
 */
export async function loadMyDesign(local, localTower) {
  const uid = auth.user.id;
  const owner = localStorage.getItem(OWNER_KEY);
  const mine = owner === uid;
  if (owner && !mine) localStorage.removeItem('ggedu.sessions'); // another student's playtests (already uploaded)
  let row = null;
  try {
    const s = await client();
    row = check(await s.from('drafts').select('design,updated_at').eq('user_id', uid).maybeSingle());
  } catch {
    row = null; // offline: work on this browser's copy
  }
  const ms = (x) => (x ? Date.parse(x) || 0 : 0);
  const cloudD = row ? row.design : null;
  const cloudT = cloudD && cloudD.tower ? cloudD.tower : null;
  let d;
  if (cloudD && (!mine || ms(local.savedAt) < ms(cloudD.savedAt || row.updated_at))) d = normalizeDesign(cloudD) || defaultDesign();
  else d = mine ? local : defaultDesign();
  let tw;
  if (cloudT && (!mine || ms(localTower.savedAt) < ms(cloudT.savedAt))) tw = normalizeTower(cloudT) || defaultTower();
  else tw = mine ? localTower : defaultTower();
  d.designerId = auth.profile.nickname;
  localStorage.setItem('ggedu.design', JSON.stringify(d)); // keep savedAt as it is (not config.saveDesign)
  localStorage.setItem('ggedu.tower', JSON.stringify(tw));
  localStorage.setItem(OWNER_KEY, uid);
  draftDesign = d;
  draftTower = tw;
  onDesignSaved((x) => {
    draftDesign = x;
    scheduleDraftSave();
  });
  onTowerSaved((x) => {
    draftTower = x;
    scheduleDraftSave();
  });
  if (!cloudD || ms(d.savedAt) > ms(cloudD.savedAt || row.updated_at) || (tw.savedAt && ms(tw.savedAt) > ms(cloudT && cloudT.savedAt))) scheduleDraftSave();
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && draftDirty && saveDraftNow());
  return { design: d, tower: tw };
}

// ---------- published designs ----------

/**
 * Normalised entry: { id, designerId, version, title, design, gameMode, createdAt }.
 * design = { config, levels, rules } (2D 平台) or { gameMode: 'tower', config, levels } (魔塔, D-035).
 */
const modeOf = (design) => (design && design.gameMode === 'tower' ? 'tower' : 'platform');
const fromRow = (r) => ({ id: r.id, designerId: r.designer_id, version: r.version, title: r.title || '', design: r.design, gameMode: modeOf(r.design), createdAt: r.created_at });

export async function publishDesign({ designerId, version, title, design }) {
  const entry = { designerId, version, title: (title || '').slice(0, TITLE_MAX), design };
  if (!cloud()) {
    const all = read(LOCAL_DESIGNS, []);
    const e = { ...entry, id: makeId(), createdAt: new Date().toISOString() };
    all.push(e);
    write(LOCAL_DESIGNS, all);
    return { ...e, gameMode: modeOf(design) };
  }
  const s = await client();
  const row = check(
    await s
      .from('designs')
      .insert({ designer_id: designerId, version, title: entry.title, design })
      .select('id,designer_id,version,title,design,created_at')
      .single(),
  );
  return fromRow(row);
}

/**
 * The latest published version of every designer in each game mode (2D 平台 / 魔塔), newest first:
 * [{ ...entry, entryIds: Set(every version of this work), plays, clears, playedBy: Set(tester) — this version,
 *    playedWork: Set(tester) — any version, likes, likedBy: Set(student), comments }]
 * Likes are per designer (the likes table allows one like per designer and student), so a designer's two works
 * show the same likes. Comments are counted per work.
 */
export async function listDesigns() {
  let entries;
  let sessions; // [{ entry, tester, outcome }]
  let likes; // [{ designerId, studentId }]
  let comments; // [{ designerId, entry }] — the ones this student can see
  if (!cloud()) {
    entries = read(LOCAL_DESIGNS, []).map((e) => ({ ...e, gameMode: modeOf(e.design) }));
    sessions = loadSessions()
      .filter((s) => s.platformEntry)
      .map((s) => ({ entry: s.platformEntry, tester: s.testerId, outcome: s.outcome }));
    likes = read(LOCAL_LIKES, []);
    comments = read(LOCAL_COMMENTS, []).filter((c) => !c.hidden || isTeacher());
  } else {
    const s = await client();
    const [d, ss, ll, cc] = await Promise.all([
      s.from('designs').select('id,designer_id,version,title,design,created_at').order('created_at', { ascending: false }).limit(500),
      s.from('sessions').select('design_row,tester_id,outcome').not('design_row', 'is', null).limit(10000),
      s.from('likes').select('designer_id,student_id').limit(5000),
      s.from('comments').select('designer_id,design_row').limit(10000),
    ]);
    entries = check(d).map(fromRow);
    sessions = check(ss).map((r) => ({ entry: r.design_row, tester: r.tester_id, outcome: r.outcome }));
    likes = check(ll).map((r) => ({ designerId: r.designer_id, studentId: r.student_id }));
    comments = check(cc).map((r) => ({ designerId: r.designer_id, entry: r.design_row }));
  }
  entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const work = (e) => `${e.designerId}|${e.gameMode}`;
  const versionsOf = new Map(); // designer + mode → Set(entry ids)
  for (const e of entries) {
    if (!versionsOf.has(work(e))) versionsOf.set(work(e), new Set());
    versionsOf.get(work(e)).add(e.id);
  }
  const latest = new Map();
  for (const e of entries) if (!latest.has(work(e))) latest.set(work(e), e);
  // A 魔塔 hero never dies: a classmate who gets stuck ends the playtest ('quit'), and that play counts (D-035).
  const finished = (x, e) => x.outcome === 'clear' || x.outcome === 'gameover' || (e.gameMode === 'tower' && x.outcome === 'quit');
  return [...latest.values()].map((e) => {
    const mine = sessions.filter((x) => x.entry === e.id && finished(x, e));
    const ids = versionsOf.get(work(e));
    const myLikes = likes.filter((l) => l.designerId === e.designerId);
    return {
      ...e,
      entryIds: ids,
      plays: mine.length,
      clears: mine.filter((x) => x.outcome === 'clear').length,
      playedBy: new Set(mine.map((x) => x.tester)),
      playedWork: new Set(sessions.filter((x) => ids.has(x.entry)).map((x) => x.tester)),
      likes: myLikes.length,
      likedBy: new Set(myLikes.map((l) => l.studentId)),
      comments: comments.filter((c) => ids.has(c.entry)).length,
    };
  });
}

/** Game mode of every published version of one designer: Map(entry id → 'platform' | 'tower'). */
export async function entryModes(designerId) {
  if (!cloud()) return new Map(read(LOCAL_DESIGNS, []).filter((e) => e.designerId === designerId).map((e) => [e.id, modeOf(e.design)]));
  const s = await client();
  const rows = check(await s.from('designs').select('id,mode:design->>gameMode').eq('designer_id', designerId).limit(2000));
  return new Map(rows.map((r) => [r.id, r.mode === 'tower' ? 'tower' : 'platform']));
}

// ---------- outbox (cloud): playtests, likes and comments wait here until they are sent ----------

const outboxKey = () => (auth.user ? `${OUTBOX}.${auth.user.id}` : null);

function enqueue(item) {
  const k = outboxKey();
  if (!k) return;
  const box = read(k, []);
  if (item.kind === 'session' && box.some((x) => x.kind === 'session' && x.session.id === item.session.id)) return;
  box.push(item);
  write(k, box);
}

/** G-Bot research log (D-038, cloud mode): one record per conversation turn or undo (src/ai/client.js). */
export function queueAi(record) {
  if (!cloud() || !record.designerId) return;
  enqueue({ kind: 'ai', record });
}

// Runs that end on the result screen wait there before upload (D-044): the player may still answer 「玩起來覺得」,
// and a session cannot be changed in the cloud once sent. The wait ends when the result screen closes
// (releaseSession) or the page is reloaded (this set is in memory only; the outbox itself is kept).
const held = new Set();

/** Every finished playthrough (cloud mode): own tests, seat-swap playtests and 作品平台 playtests. hold: see above. */
export function queueSession(session, { hold = false } = {}) {
  if (!cloud() || !session.designerId || !session.testerId) return;
  held.clear(); // an older result screen has closed by now
  if (hold) held.add(session.id);
  enqueue({ kind: 'session', session });
}

/** Change a session that is still waiting in the outbox (cloud mode). */
export function updateQueuedSession(id, patch) {
  const k = outboxKey();
  if (!k) return;
  const box = read(k, []);
  const item = box.find((x) => x.kind === 'session' && x.session.id === id);
  if (!item) return;
  Object.assign(item.session, patch);
  write(k, box);
}

/** The result screen closed: upload the session (and anything queued after it). */
export function releaseSession(id) {
  if (held.delete(id)) flushOutbox();
}

/**
 * After a 作品平台 playtest (result screen): like / unlike and an optional guided comment, sent after the playtest
 * itself (the database only accepts likes and comments from students who have played the work).
 * entry = { id, designerId, version }. Local mode: stored at once.
 */
export function afterPlatformPlay({ entry, me, like, saw, suggest }) {
  const clean = (x) => (x || '').trim().slice(0, COMMENT_MAX);
  const c = { saw: clean(saw), suggest: clean(suggest) };
  if (!cloud()) {
    if (like != null) localLike(entry, me, like);
    if (c.saw || c.suggest) localComment(entry, me, c);
    return;
  }
  if (like != null) enqueue({ kind: 'like', on: like, entry });
  if (c.saw || c.suggest) enqueue({ kind: 'comment', id: uuid(), entry, ...c });
}

async function sendItem(s, item) {
  if (item.kind === 'session') {
    const x = item.session;
    check(
      await s.from('sessions').upsert(
        {
          id: x.id,
          design_row: x.platformEntry || null,
          designer_id: x.designerId,
          tester_id: x.testerId,
          mode: x.mode === 'peer' ? 'peer' : 'self',
          design_version: x.designVersion,
          outcome: x.outcome,
          data: x,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      ),
    );
  } else if (item.kind === 'ai') {
    const r = item.record;
    check(await s.from('ai_log').upsert({ id: r.id, designer_id: r.designerId, kind: r.kind, data: r }, { onConflict: 'id', ignoreDuplicates: true }));
  } else if (item.kind === 'like') {
    await cloudLike(s, item.entry, item.on);
  } else if (item.kind === 'comment') {
    await cloudComment(s, item.entry, item, item.id);
  }
}

let flushing = null;
/** Send everything queued. Safe to call often; network failures stay queued, refused items are dropped. */
export function flushOutbox() {
  const k = outboxKey();
  if (!cloud() || !k || !auth.profile) return Promise.resolve({ sent: 0, left: 0 });
  if (flushing) return flushing;
  flushing = (async () => {
    const s = await client();
    let sent = 0;
    // One item at a time, oldest first (a playtest before the like / comment that needs it); items queued while
    // this runs are sent in the same run. enqueue() only appends, so the item sent is always box[0].
    for (let guard = 0; guard < 1000; guard++) {
      const box = read(k, []);
      if (!box.length) break;
      const item = box[0].kind ? box[0] : { kind: 'session', session: box[0] };
      if (item.kind === 'session' && held.has(item.session.id)) break; // still on the result screen
      try {
        await sendItem(s, item);
        sent += 1;
      } catch (err) {
        if (!err.permanent) break; // offline: try again later
        console.warn('[GGEdu] the platform refused an upload; dropped', item.kind, err.message);
      }
      write(k, read(k, []).slice(1));
    }
    return { sent, left: read(k, []).length };
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export const outboxCount = () => {
  const k = outboxKey();
  return k ? read(k, []).length : 0;
};

/** All playtests of this designer's designs from the cloud (any computer). Local mode: they are already in this browser. */
export async function fetchSessionsFor(designerId) {
  if (!cloud() || !designerId) return [];
  const s = await client();
  return check(await s.from('sessions').select('data').eq('designer_id', designerId).limit(3000)).map((r) => r.data);
}

// ---------- likes ----------

function localLike(entry, me, on) {
  const all = read(LOCAL_LIKES, []).filter((l) => !(l.designerId === entry.designerId && l.studentId === me));
  if (on) all.push({ designerId: entry.designerId, studentId: me, entry: entry.id, at: new Date().toISOString() });
  write(LOCAL_LIKES, all);
}

async function cloudLike(s, entry, on) {
  if (on) {
    check(
      await s
        .from('likes')
        .upsert(
          { designer_id: entry.designerId, student_id: auth.profile.nickname, design_row: entry.id },
          { onConflict: 'designer_id,user_id', ignoreDuplicates: true },
        ),
    );
  } else {
    check(await s.from('likes').delete().eq('designer_id', entry.designerId).eq('user_id', auth.user.id));
  }
}

/** Like / unlike a classmate's work (only after playing it). */
export async function setLike(entry, me, on) {
  if (!cloud()) return localLike(entry, me, on);
  await cloudLike(await client(), entry, on);
}

// ---------- comments (「我玩到… / 我建議…」) ----------

function localComment(entry, me, { saw, suggest }) {
  const all = read(LOCAL_COMMENTS, []);
  all.push({ id: makeId(), entry: entry.id, designerId: entry.designerId, version: entry.version, authorId: me, saw, suggest, hidden: false, createdAt: new Date().toISOString() });
  write(LOCAL_COMMENTS, all);
}

async function cloudComment(s, entry, { saw, suggest }, id) {
  check(
    await s.from('comments').upsert(
      {
        id: id || uuid(),
        design_row: entry.id,
        designer_id: entry.designerId,
        design_version: entry.version,
        author_id: auth.profile.nickname,
        saw,
        suggest,
      },
      { onConflict: 'id', ignoreDuplicates: true },
    ),
  );
}

export async function addComment(entry, me, { saw, suggest }) {
  const c = { saw: (saw || '').trim().slice(0, COMMENT_MAX), suggest: (suggest || '').trim().slice(0, COMMENT_MAX) };
  if (!c.saw && !c.suggest) return;
  if (!cloud()) return localComment(entry, me, c);
  await cloudComment(await client(), entry, c);
}

/**
 * Comments on one designer's work (all versions), newest first:
 * [{ id, entry, designerId, version, authorId, saw, suggest, hidden, createdAt, mine }]. Hidden ones: teacher (and author) only.
 */
export async function listComments(designerId, me) {
  if (!cloud()) {
    return read(LOCAL_COMMENTS, [])
      .filter((c) => c.designerId === designerId && (!c.hidden || isTeacher() || c.authorId === me))
      .map((c) => ({ ...c, mine: c.authorId === me }))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  const s = await client();
  const rows = check(
    await s
      .from('comments')
      .select('id,design_row,designer_id,design_version,author_id,saw,suggest,hidden,created_at,user_id')
      .eq('designer_id', designerId)
      .order('created_at', { ascending: false })
      .limit(1000),
  );
  return rows.map((r) => ({
    id: r.id,
    entry: r.design_row,
    designerId: r.designer_id,
    version: r.design_version,
    authorId: r.author_id,
    saw: r.saw,
    suggest: r.suggest,
    hidden: r.hidden,
    createdAt: r.created_at,
    mine: r.user_id === auth.user.id,
  }));
}

export async function deleteComment(id) {
  if (!cloud()) return write(LOCAL_COMMENTS, read(LOCAL_COMMENTS, []).filter((c) => c.id !== id));
  const s = await client();
  check(await s.from('comments').delete().eq('id', id));
}

/** Teacher only: hide / show a comment. */
export async function setCommentHidden(id, hidden) {
  if (!cloud()) {
    const all = read(LOCAL_COMMENTS, []);
    const c = all.find((x) => x.id === id);
    if (c) c.hidden = hidden;
    return write(LOCAL_COMMENTS, all);
  }
  const s = await client();
  check(await s.from('comments').update({ hidden }).eq('id', id));
}

// ---------- teacher export ----------

/** Teacher export (cloud): every design, session, like and comment, and every nickname (no e-mails). */
export async function exportPlatform() {
  const s = await client();
  const all = async (table, order = 'created_at') => check(await s.from(table).select('*').order(order, { ascending: true }).limit(20000));
  const [designs, sessions, likes, comments, profiles, aiLog, aiUsage, settings] = await Promise.all([
    all('designs'),
    all('sessions'),
    all('likes'),
    all('comments'),
    s.from('profiles').select('nickname,role,created_at').order('created_at').then(check),
    all('ai_log'),
    s.from('ai_usage').select('nickname,day,requests').order('day').then(check),
    s.from('app_settings').select('key,value,updated_at').then(check),
  ]);
  return { exportedAt: new Date().toISOString(), app: 'GGEdu', profiles, designs, sessions, likes, comments, aiLog, aiUsage, settings };
}

// ---------- G-Bot (D-038) ----------

/**
 * Where G-Bot's requests go: the development server during `npm run dev` (vite.config.js; the AI key stays in
 * .env.local), otherwise the Supabase Edge Function 'ggzai' with the student's sign-in (the key is a Supabase secret).
 * Returns { url, headers }, or null when this site has no AI (a build without Supabase).
 * Development: localStorage ggedu.dev.ai = "cloud" sends requests to the Edge Function instead.
 */
export async function aiEndpoint() {
  if (import.meta.env.DEV && read('ggedu.dev.ai', '') !== 'cloud') return { url: '/api/ggzai', headers: {} };
  if (!cloud()) return null;
  const c = cloudConfig();
  const s = await client();
  const { data } = await s.auth.getSession();
  const token = data && data.session && data.session.access_token;
  return { url: `${c.url}/functions/v1/ggzai`, headers: { apikey: c.key, ...(token ? { authorization: `Bearer ${token}` } : {}) } };
}

/** Does this site have G-Bot at all? (development server, or cloud mode) */
export const aiAvailable = () => !!import.meta.env.DEV || cloud();

const LOCAL_SETTINGS = 'ggedu.settings'; // local mode: the teacher's switches, this browser only

/** A teacher switch (e.g. 'ai_build' = 「幫我改」 allowed). Cloud: app_settings (everyone); local: this browser. */
export async function getAppSetting(key, fallback) {
  if (!cloud()) {
    const v = read(LOCAL_SETTINGS, {})[key];
    return v === undefined ? fallback : v;
  }
  if (!auth.user) return fallback;
  try {
    const s = await client();
    const row = check(await s.from('app_settings').select('value').eq('key', key).maybeSingle());
    return row ? row.value : fallback;
  } catch {
    return fallback;
  }
}

/** Teacher only in cloud mode (the database refuses anyone else). */
export async function setAppSetting(key, value) {
  if (!cloud()) {
    write(LOCAL_SETTINGS, { ...read(LOCAL_SETTINGS, {}), [key]: value });
    return;
  }
  const s = await client();
  check(await s.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() }));
}
