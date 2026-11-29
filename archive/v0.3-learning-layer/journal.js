// Learning journal: the five-step loop state per mission ("rounds") + a log of every learning event.
// This is research data (SRL / metacognition / AI-use evidence). Stored in localStorage 'ggedu.journal'
// and included in the teacher's JSON export. Schema documented in docs/DESIGN_SPEC.md §5.2.
//
// A round = one pass of Think → Ask → Check → Decide → Reflect for one mission.
// If the student decides "再改一次" after a check, the round loops back to Ask (iteration + 1).

import { state } from '../state.js';

const KEY = 'ggedu.journal';
export const STEPS = ['think', 'ask', 'check', 'decide', 'reflect'];
export const STEP_LABELS = { think: '先想', ask: '再問', check: '要驗', decide: '我定', reflect: '回看' };

function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && Array.isArray(j.rounds)) return { schema: 1, events: [], ...j };
  } catch {
    // fall through
  }
  return { schema: 1, rounds: [], events: [] };
}

export const journal = load();

export function saveJournal() {
  localStorage.setItem(KEY, JSON.stringify(journal));
}

export function clearJournal() {
  journal.rounds = [];
  journal.events = [];
  saveJournal();
}

/** Append a learning event (always tagged with designer, design version, time). */
export function logLearning(type, data = {}) {
  journal.events.push({
    at: new Date().toISOString(),
    designerId: state.design.designerId,
    designVersion: state.design.version,
    type,
    ...data,
  });
  saveJournal();
}

/** The open (not finished) round of a mission, or null. */
export function currentRound(missionId) {
  for (let i = journal.rounds.length - 1; i >= 0; i--) {
    const r = journal.rounds[i];
    if (r.mission === missionId && r.step !== 'done') return r;
  }
  return null;
}

export function roundsOf(missionId) {
  return journal.rounds.filter((r) => r.mission === missionId);
}

export function missionDone(missionId) {
  return journal.rounds.some((r) => r.mission === missionId && r.step === 'done');
}

export function startRound(missionId) {
  const r = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    mission: missionId,
    startedAt: new Date().toISOString(),
    step: 'think',
    iteration: 1,
    think: null, // { goals[], idea, prediction{deaths,tension,frustration}, confidence }
    asks: [], // { kind, topic, at }
    probes: [], // keys the coach already questioned in this round
    replies: [], // { to, reply, text, at }
    checks: [], // { iteration, sessionId, testerId, designVersion, prediction, actual, calibration }
    decisions: [], // { iteration, choice, reason, aiUse, at }
    reflect: null, // { surprise, next, at }
  };
  journal.rounds.push(r);
  logLearning('round_start', { mission: missionId, round: r.id });
  return r;
}

export function setStep(round, step) {
  if (round.step === step) return;
  round.step = step;
  logLearning('step', { mission: round.mission, round: round.id, step, iteration: round.iteration });
}

export function stepIndex(step) {
  return step === 'done' ? STEPS.length : STEPS.indexOf(step);
}

/** Is a prediction close enough to the real value to count as "accurate"? */
export function isAccurate(kind, predicted, actual) {
  if (predicted == null || actual == null) return null;
  if (kind === 'deaths') return Math.abs(predicted - actual) <= Math.max(1, Math.round(actual * 0.3));
  return Math.abs(predicted - actual) <= 1; // 1–5 feeling scales
}
