// Workshop missions. Each mission unlocks only the objects/tools it is about (progressive disclosure),
// so students never face every variable at once. id 0 = free design (everything unlocked).
//
// clickable: object types whose settings bubble can be opened ('player' | 'flying' | 'walking' | 'boss')
// tools:     editor tools available in the bottom toolbar (see TOOLS in src/scenes/EditScene.js)
// canMove:   whether objects can be dragged to another cell
// level:     which level the mission works on (null = student can switch)
// scaffold:  how much the AI partner questions unprompted — 'high' (after every new setting) → 'low' (only when asked).
//            This is the fading schedule of the scaffold (Wood et al., 1976).
// focusLevel: which level's deaths the student predicts and the playtest measures.
// idea:      placeholder for the student's own first idea in the Think step.
// defaultTopic: the variable the AI partner talks about before the student has touched anything.

export const MISSIONS = [
  {
    id: 1,
    scaffold: 'high',
    focusLevel: 1,
    idea: '例如：主角只有 1 滴血，但有 5 條命，死了在檢查點重生',
    defaultTopic: 'player.maxHp',
    name: '任務 1・生存系統',
    lens: '資源',
    goal: '令第一次玩的人感到緊張，但不會想放棄。',
    level: 1,
    clickable: ['player'],
    tools: ['select'],
    canMove: false,
  },
  {
    id: 2,
    scaffold: 'high',
    focusLevel: 1,
    idea: '例如：飛行怪會追蹤主角，所以主角要可以射擊',
    defaultTopic: 'flying.movement',
    name: '任務 2・小怪與攻擊',
    lens: '機率／可預測性',
    goal: '小怪要帶來壓力，但玩家看得出怎樣應付。',
    level: 1,
    clickable: ['player', 'flying', 'walking'],
    tools: ['select'],
    canMove: false,
  },
  {
    id: 3,
    scaffold: 'mid',
    focusLevel: 1,
    idea: '例如：把 3 件寶物放在尖刺上面，要冒險才拿到',
    defaultTopic: 'map',
    name: '任務 3・地圖與寶物',
    lens: '風險與回報',
    goal: '擺放 8 件寶物：有些容易拿，有些要冒一點險。',
    level: 1,
    clickable: [],
    tools: ['select', 'ground', 'platform', 'spikes', 'treasure', 'checkpoint', 'heart', 'flying', 'walking', 'erase'],
    canMove: true,
  },
  {
    id: 4,
    scaffold: 'low',
    focusLevel: 2,
    idea: '例如：Boss 半血後加速，但只可以在牠停頓時打',
    defaultTopic: 'boss.patterns',
    name: '任務 4・Boss',
    lens: '回饋循環',
    goal: '設計一場有高潮、輸了也想再打的 Boss 戰。',
    level: 2,
    clickable: ['boss'],
    tools: ['select'],
    canMove: false,
  },
  {
    id: 0,
    scaffold: 'low',
    focusLevel: 1,
    idea: '寫下你想試的設計',
    defaultTopic: 'player.maxHp',
    name: '自由設計',
    lens: '',
    goal: '所有工具都已開放，包括主角的移動手感。',
    level: null,
    clickable: ['player', 'flying', 'walking', 'boss'],
    tools: ['select', 'ground', 'platform', 'spikes', 'treasure', 'checkpoint', 'heart', 'flying', 'walking', 'erase'],
    canMove: true,
    advanced: true,
  },
];

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

/** Which mission first unlocks a given object type's bubble (for "locked" hints). */
export function missionUnlocking(type) {
  return MISSIONS.find((m) => m.id !== 0 && m.clickable.includes(type));
}
