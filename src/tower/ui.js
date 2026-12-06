// 魔塔 settings bubbles (D-035): click the hero, a monster, a gem or a potion in the editor.
// Same bubble component as the platform mode (src/ui/bubbles.js); these are the tower's rows and bubbles.
// Keys match DEFAULT_TOWER_CONFIG in src/tower/design.js.

import { fight, BOSS, LOOKS, LOOK_NAME, MONSTER_COLORS, NAME_MAX, monsterName, monsterOf } from './design.js';
import { t } from '../i18n.js';

const stat = (label, small, big, hint) => ({ label, kind: 'number', steps: [small, big], hint });

export const TOWER_ROW_UI = {
  'hero.hp': stat('HP', 10, 100),
  'hero.atk': stat(t('攻擊力'), 1, 10),
  'hero.def': stat(t('防禦力'), 1, 10),
  'item.atk': stat(t('紅寶石'), 1, 5, () => t('每粒 攻擊力 +')),
  'item.def': stat(t('藍寶石'), 1, 5, () => t('每粒 防禦力 +')),
  'item.hp': stat(t('血瓶'), 10, 100, () => t('每個 HP +')),
  'game.goal': { label: t('通關|goal'), kind: 'choice', options: [['exit', 'door-exit', t('到出口')], ['boss', 'crown', t('打倒魔王')]] },
  'game.predict': {
    label: t('預測傷害'),
    kind: 'choice',
    options: [[true, 'eye', t('顯示')], [false, 'eye-off', t('不顯示')]],
    hint: (v) => (v ? t('試玩時每隻怪物下面顯示會扣多少 HP') : t('試玩時要自己計算')),
  },
};

const MONSTER_STAT = { hp: stat('HP', 10, 100), atk: stat(t('攻擊力'), 1, 10), def: stat(t('防禦力'), 1, 10) };

/**
 * Row UI of any tower setting. Monster rows ('monsters.<ch>.<field>') are made on the fly; spriteSrc(look, color) gives
 * the picture of a look in a colour (the editor passes it, so the look buttons show the monster's own colour).
 */
export function towerRowUi(key, spriteSrc = null) {
  if (TOWER_ROW_UI[key]) return TOWER_ROW_UI[key];
  const m = /^monsters\.(.)\.(\w+)$/.exec(key);
  if (!m) return null;
  const [, ch, field] = m;
  if (MONSTER_STAT[field]) return MONSTER_STAT[field];
  if (field === 'name')
    return {
      label: t('名字'),
      kind: 'text',
      max: NAME_MAX,
      placeholder: (cfg) => monsterName({ monsters: { [ch]: { ...monsterOf(cfg, ch), name: '' } } }, ch),
      hint: (v) => (v ? '' : t('留空＝用預設名字（最多 {0} 個字）', NAME_MAX)),
    };
  if (field === 'look') return { label: t('造型'), kind: 'pick', options: (cfg) => LOOKS.map((l) => [l, spriteSrc ? spriteSrc(l, monsterOf(cfg, ch).color) : '', LOOK_NAME[l]]) };
  if (field === 'color') return { label: t('顏色'), kind: 'color', options: MONSTER_COLORS, customLabel: t('自訂') };
  return null;
}

/** Settings bubble of one monster kind: numbers, and its name / look / colour. */
export function monsterBubble(ch) {
  return {
    title: (cfg) => monsterName(cfg, ch),
    sub: (cfg) => (ch === BOSS ? t('魔王：整座塔只有一個') : t('改動會套用到全部{0}', monsterName(cfg, ch))),
    tabs: [
      { name: t('數值|stats'), rows: [`monsters.${ch}.hp`, `monsters.${ch}.atk`, `monsters.${ch}.def`] },
      { name: t('外型'), rows: [`monsters.${ch}.name`, `monsters.${ch}.look`, `monsters.${ch}.color`] },
    ],
  };
}

export const TOWER_BUBBLES = {
  hero: {
    title: t('勇者'),
    sub: '',
    tabs: [
      { name: t('勇者'), rows: ['hero.hp', 'hero.atk', 'hero.def'] },
      { name: t('寶物'), rows: ['item.atk', 'item.def', 'item.hp'] },
      { name: t('通關|goal'), rows: ['game.goal', 'game.predict'] },
    ],
  },
};

/** Map character → [bubble type, tab] for the objects that open a bubble when clicked ('mon:J' = monster kind J). */
export function bubbleOf(cfg, ch) {
  if (ch === 'P') return ['hero', 0];
  if (ch === 'A' || ch === 'D' || ch === 'H') return ['hero', 1];
  if (monsterOf(cfg, ch)) return [`mon:${ch}`, 0];
  return null;
}

/** Short student-facing result of fighting a monster with the hero's starting stats (editor preview, play labels). */
export function fightText(hero, mon) {
  const r = fight(hero, mon);
  if (!r.canHurt) return { text: t('打不過'), bad: true, r }; // ATK not above its DEF: cannot hurt it
  if (!r.win) return { text: t('−{0}　打不過', r.loss), bad: true, r };
  return { text: `−${r.loss}`, bad: false, r };
}
