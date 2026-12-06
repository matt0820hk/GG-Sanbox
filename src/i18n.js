// Interface language (owner, 2026-12-06): 中文 (default) or English, switched in the top bar and remembered in this
// browser ('ggedu.lang'). The code keeps its Traditional Chinese text as the key: t('可以試玩') returns the English from
// src/i18n/en.js when English is on (or the Chinese if a translation is missing). Placeholders {0}, {1}, … are filled
// from the extra arguments, so a translation may put them in another order. A key may carry a context after '|'
// when one Chinese text needs two English words: t('通關|goal') shows 通關 in Chinese, "Goal" in English.
// Switching reloads the page: many labels are built once when a module loads (designs are saved first).
// Not translated: anything students write (nicknames, titles, comments, monster names) and the docs.

import EN from './i18n/en.js';

const KEY = 'ggedu.lang';
export const LANGS = { zh: '中文', en: 'EN' };

let lang = 'zh';
try {
  lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'zh';
} catch {
  // storage blocked: Chinese
}
document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';

export const currentLang = () => lang;

const missing = new Set();

/** Text in the interface language. zh = the Chinese text (also the key); args fill {0}, {1}, … */
export function t(zh, ...args) {
  let s = zh.includes('|') ? zh.slice(0, zh.indexOf('|')) : zh;
  if (lang === 'en') {
    if (Object.prototype.hasOwnProperty.call(EN, zh)) s = EN[zh];
    else if (!missing.has(zh)) {
      missing.add(zh);
      if (import.meta.env && import.meta.env.DEV) console.warn('[i18n] no English for:', zh);
    }
  }
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? String(args[i]) : m)) : s;
}

let beforeSwitch = null;
/** state.js registers a function that saves every design before the page reloads. */
export function onBeforeLangSwitch(fn) {
  beforeSwitch = fn;
}

export function setLang(next) {
  if (next === lang || !LANGS[next]) return;
  if (beforeSwitch) beforeSwitch();
  try {
    localStorage.setItem(KEY, next);
  } catch {
    return;
  }
  location.reload();
}
