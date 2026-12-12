// Prediction data (D-044): pure helpers with no imports, so config.js and tower/design.js can use them.
// The interface and the rest are in src/ui/predict.js.

export const PREDICTION_MAX = 100; // characters
export const VERDICT_KEYS = ['yes', 'partly', 'no']; // 一樣 / 部分一樣 / 不一樣

/** design.predictions with only well-formed entries: { [version]: { text, source, at, skipped?, verdict?, verdictAt? } } */
export function cleanPredictions(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  for (const [k, v] of Object.entries(p)) {
    if (!/^\d+$/.test(k) || !v || typeof v !== 'object') continue;
    const e = { text: String(v.text || '').slice(0, PREDICTION_MAX), source: ['ai', 'ai-edited'].includes(v.source) ? v.source : 'student', at: v.at || null };
    if (v.skipped) e.skipped = true;
    if (VERDICT_KEYS.includes(v.verdict)) {
      e.verdict = v.verdict;
      e.verdictAt = v.verdictAt || null;
    }
    out[k] = e;
  }
  return out;
}
