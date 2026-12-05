// 魔塔 settings bubbles (D-035): click the hero, a monster, a gem or a potion in the editor.
// Same bubble component as the platform mode (src/ui/bubbles.js); these are the tower's rows and bubbles.
// Keys match DEFAULT_TOWER_CONFIG in src/tower/design.js.

import { fight } from './design.js';

const stat = (label, small, big, hint) => ({ label, kind: 'number', steps: [small, big], hint });

export const TOWER_ROW_UI = {
  'hero.hp': stat('HP', 10, 100),
  'hero.atk': stat('攻擊力', 1, 10),
  'hero.def': stat('防禦力', 1, 10),
  'item.atk': stat('紅寶石', 1, 5, () => '每粒 攻擊力 +'),
  'item.def': stat('藍寶石', 1, 5, () => '每粒 防禦力 +'),
  'item.hp': stat('血瓶', 10, 100, () => '每個 HP +'),
  'game.goal': { label: '通關', kind: 'choice', options: [['exit', 'door-exit', '到出口'], ['boss', 'crown', '打倒魔王']] },
  'game.predict': {
    label: '預測傷害',
    kind: 'choice',
    options: [[true, 'eye', '顯示'], [false, 'eye-off', '不顯示']],
    hint: (v) => (v ? '試玩時每隻怪物下面顯示會扣多少 HP' : '試玩時要自己計算'),
  },
};
for (const m of ['jelly', 'bat', 'golem', 'boss']) {
  TOWER_ROW_UI[`${m}.hp`] = stat('HP', 10, 100);
  TOWER_ROW_UI[`${m}.atk`] = stat('攻擊力', 1, 10);
  TOWER_ROW_UI[`${m}.def`] = stat('防禦力', 1, 10);
}

const MONSTER_TITLE = { jelly: '果凍怪', bat: '蝙蝠', golem: '石像兵', boss: '魔王' };

export const TOWER_BUBBLES = {
  hero: {
    title: '勇者',
    sub: '',
    tabs: [
      { name: '勇者', rows: ['hero.hp', 'hero.atk', 'hero.def'] },
      { name: '寶物', rows: ['item.atk', 'item.def', 'item.hp'] },
      { name: '通關', rows: ['game.goal', 'game.predict'] },
    ],
  },
};
for (const [m, title] of Object.entries(MONSTER_TITLE)) {
  TOWER_BUBBLES[m] = { title, sub: m === 'boss' ? '' : `改動會套用到全部${title}`, tabs: [{ name: '', rows: [`${m}.hp`, `${m}.atk`, `${m}.def`] }] };
}

export const TOWER_DEFS = { bubbles: TOWER_BUBBLES, rows: TOWER_ROW_UI };

/** Map character → [bubble type, tab] for the objects that open a bubble when clicked. */
export const BUBBLE_OF = { P: ['hero', 0], A: ['hero', 1], D: ['hero', 1], H: ['hero', 1], J: ['jelly', 0], V: ['bat', 0], G: ['golem', 0], M: ['boss', 0] };

/** Short student-facing result of fighting a monster with the hero's starting stats (editor preview, play labels). */
export function fightText(hero, mon) {
  const r = fight(hero, mon);
  if (!r.canHurt) return { text: '打不過', bad: true, r }; // ATK not above its DEF: cannot hurt it
  if (!r.win) return { text: `−${r.loss}　打不過`, bad: true, r };
  return { text: `−${r.loss}`, bad: false, r };
}
