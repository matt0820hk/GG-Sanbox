// The AI partner's "brain" — v0.3 offline rule-based engine.
//
// Design rules (non-negotiable, see AGENTS.md):
//   * It never designs for the student and never changes a setting. It asks, questions, lays out trade-offs.
//   * Every options answer ends by handing the decision back to the student.
//   * It speaks in friendly Hong Kong Cantonese (psychological safety for passive learners).
//
// ENGINE is 'rules' for now. A generative-AI engine (LLM via a server-side proxy) will implement the same
// functions (respond / probeFor / greeting / gapMessage) later — see docs/ROADMAP.md v0.4.

import { countChar } from '../levels.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';

export const COACH_NAME = 'GG 仔';
export const ENGINE = { id: 'rules', label: '離線示範' };

export const TOPIC_NAME = {
  'player.maxHp': '主角血量',
  'player.lives': '命數',
  'player.respawn': '重生位置',
  'player.iframes': '受傷後無敵時間',
  'player.treasureOnDeath': '死後寶物',
  'player.attack': '主角攻擊方式',
  'player.attackPower': '攻擊力',
  'player.shootCooldown': '射擊間隔',
  'flying.movement': '飛行怪的移動',
  'flying.attack': '飛行怪的攻擊',
  'flying.speed': '飛行怪的速度',
  'flying.hp': '飛行怪的血量',
  'flying.randomness': '飛行怪的隨機成份',
  'walking.movement': '地面怪的移動',
  'walking.attack': '地面怪的攻擊',
  'walking.speed': '地面怪的速度',
  'walking.hp': '地面怪的血量',
  'walking.randomness': '地面怪的隨機成份',
  'boss.hp': 'Boss 血量',
  'boss.patterns': 'Boss 攻擊模式',
  'boss.weakness': 'Boss 弱點',
  'boss.phase': 'Boss 半血後',
  'boss.mercy': '主角死後 Boss 的變化',
  map: '地圖與寶物',
};

const opt = (title, pro, con) => ({ title, pro, con });

const MOVE_WHY = '移動方式決定「可預測性」（Mechanics）。越可預測，玩家越可以計劃點樣過（Dynamics）；越難預測，越緊張，但亦越容易覺得「唔公平」（Aesthetics）。';
const RANDOM_WHY = '隨機成份令每次玩都唔同。少少隨機會令玩家保持專注；太多隨機，玩家會覺得輸贏靠運氣，唔係靠自己。';

// Knowledge base: probe (unprompted question after a change), options, why (MDA explanation), example.
const KB = {
  'player.maxHp': {
    probe: (v) =>
      v === 1
        ? '一擊即死：你估第一次玩嘅人，喺第 1 關會死幾多次？佢會覺得「好刺激」，定係「好嬲」？'
        : v <= 2
          ? `得 ${v} 滴血：玩家要幾小心？你想佢喺邊一段最緊張？`
          : `${v} 滴血：玩家可以犯幾次錯。咁「緊張感」會從邊度嚟？`,
    options: [
      opt('1 滴血（一擊即死）', '每一步都好緊張', '新手可能好快放棄'),
      opt('3 滴血', '容許犯錯，邊玩邊學', '緊張感會低啲'),
      opt('1 滴血，但有好多條命', '緊張，但死咗可以即刻再嚟', '重複玩同一段可能會悶'),
    ],
    why: '血量係一種「資源」（Mechanics）。血越多，玩家越敢冒險（Dynamics），感覺輕鬆啲；血越少，每一步都要諗清楚，感覺緊張，但亦可能變成挫敗（Aesthetics）。',
    example: '有啲經典平台遊戲係一擊即死，但會配合好多條命同好近嘅重生點，等玩家死咗都唔使由頭嚟過。',
  },
  'player.lives': {
    probe: (v) =>
      v === 1
        ? '只得 1 條命：死一次就 Game Over。你估全班有幾多個同學可以玩到 Boss 房？'
        : v === -1
          ? '無限命：死咗冇代價。玩家仲會唔會怕死？咁「緊張」從邊度嚟？'
          : `${v} 條命：你估玩家要用幾多條，先過到第 1 關？`,
    options: [
      opt('1 條命', '每次死都好痛，好緊張', '好多人去唔到 Boss 房'),
      opt('3 條命', '有犯錯空間，又有代價', '技術好嘅人可能覺得太易'),
      opt('無限命', '人人都可以玩到最後', '死亡冇代價，緊張感大減'),
    ],
    why: '命數決定「失敗嘅代價」。代價越大，玩家越謹慎；冇代價，玩家會亂衝。你想玩家用咩態度去玩？',
    example: '有啲遊戲用無限命，但每次死都要由較前嘅地方重新開始；佢哋嘅代價唔係「命」，而係「時間」。',
  },
  'player.respawn': {
    probe: (v) =>
      v === 'start'
        ? '死咗要由起點再嚟：如果玩家去到好後面先死，佢會有咩感受？'
        : v === 'checkpoint'
          ? '用檢查點重生：你會將檢查點放喺最難嗰段之前，定係之後？點解？'
          : '原地重生：死亡幾乎冇代價。你想玩家「唔怕死」咁玩嗎？',
    options: [
      opt('關卡起點', '死亡代價好大，玩家會好小心', '重玩好長一段，容易悶同放棄'),
      opt('最近的檢查點', '代價適中，可以控制節奏', '檢查點放錯位置會太易或太難'),
      opt('原地', '玩家唔會因為重玩而放棄', '幾乎冇代價，緊張感好低'),
    ],
    why: '重生位置決定「死一次要重玩幾多」。重玩越多，代價越大。代價大可以製造緊張，但太大就會令人放棄。',
    example: '好多遊戲會喺難關之前放檢查點，等玩家可以專心練習最難嗰段，唔使每次都由頭行過嚟。',
  },
  'player.iframes': {
    probe: (v) =>
      v === 0
        ? '冇無敵時間：撞一下小怪，可能連扣幾滴血。玩家會唔會覺得唔公平？你有冇自己試過？'
        : v === 2
          ? '2 秒無敵：玩家受傷後可以趁機衝過小怪。你想佢咁做嗎？'
          : '1 秒無敵：夠唔夠時間俾玩家走開？',
    options: [
      opt('0 秒', '受傷好痛，玩家要好小心', '可能一下扣幾滴血，覺得唔公平'),
      opt('1 秒', '有時間反應同走開', '—'),
      opt('2 秒', '好寬鬆，新手友善', '玩家可以「硬食」一下衝過去'),
    ],
    why: '無敵時間係「緩衝」：俾玩家時間反應；但亦可以俾人利用嚟硬闖。佢會改變玩家點樣面對危險。',
    example: '好多遊戲受傷後角色會閃幾下，就係呢個「無敵時間」，等玩家唔會連續受傷。',
  },
  'player.treasureOnDeath': {
    probe: (v) =>
      v === 'drop'
        ? '死咗寶物會全部掉返原位：你估玩家會因此更小心，定係好嬲到唔想玩？'
        : '死咗保留寶物：死亡嘅代價細咗，你想咁嗎？',
    options: [
      opt('保留', '玩家唔會因為一次失誤而前功盡廢', '死亡代價細，緊張感低'),
      opt('全部掉回原位', '每次死都好痛，好緊張', '好容易令人放棄'),
    ],
    why: '呢個係「懲罰」嘅大小。懲罰太大會令人放棄，太細又冇緊張感。好嘅設計通常係「痛，但唔會痛到想放棄」。',
    example: '有啲遊戲死咗會留低一個「袋」，玩家要返去原位先攞得返啲嘢——一個有代價、但可以補救嘅設計。',
  },
  'player.attack': {
    probe: (v) =>
      ({
        stomp: '踩頭攻擊：玩家要跳得準先打到。你估新手會唔會成日撞到小怪？',
        melee: '近戰：要好近小怪先打到，危險同爽快並存。你想玩家冒幾大險？',
        shoot: '射擊：玩家可以遠距離解決問題。小怪仲有冇威脅？',
        none: '唔可以攻擊：玩家只可以避，所有小怪都係障礙，Boss 戰亦會變成生存戰。你想咁嗎？',
      })[v],
    options: [
      opt('踩頭', '要跳得準，有技巧感', '新手容易撞到怪'),
      opt('近戰', '爽快，有冒險感', '要好近敵人，好危險'),
      opt('射擊', '安全，有控制感', '小怪可能冇威脅'),
      opt('唔可以攻擊', '全部變成閃避挑戰', '冇得「反擊」，可能好被動'),
    ],
    why: '攻擊方式決定玩家同小怪之間嘅「距離」：越近越危險、越刺激；越遠越安全、越有控制感。',
    example: '有啲平台遊戲主角唔可以攻擊，成個遊戲都係關於「點樣避」，挑戰全部來自地圖同時機。',
  },
  'player.attackPower': {
    probe: (v) => (v >= 3 ? '攻擊力 3：小怪一下就死。挑戰會唔會太低？' : null),
    options: [opt('弱（1）', '小怪要打幾下，有挑戰', '可能拖慢節奏'), opt('強（3）', '爽快', '小怪冇威脅')],
    why: '攻擊力同小怪血量一齊決定「要打幾多下」。打得越耐，玩家暴露喺危險嘅時間就越長。',
    example: '好多遊戲會令主角越來越強，等玩家感受到「成長」。',
  },
  'player.shootCooldown': {
    probe: (v) => (v <= 0.3 ? '射擊好快：玩家可以一直射，小怪仲有冇威脅？' : null),
    options: [opt('慢', '每一槍都要諗', '可能覺得無力'), opt('快', '爽快', '容易變成「亂射就過」')],
    why: '射擊間隔控制「火力」。火力越強，玩家越安全，但挑戰亦越低。',
    example: '有啲射擊遊戲會限制子彈數目，逼玩家諗清楚先射。',
  },
  'flying.movement': {
    probe: (v) =>
      ({
        patrol: '飛行怪水平巡邏：玩家好易睇得出佢點飛。你想佢係「障礙」，定係「敵人」？',
        wave: '波浪飛行：高高低低，玩家要揀時機。你估第一次玩嘅人會唔會撞到佢？',
        chase: '追蹤主角：玩家好難避開。你估第一次玩嘅人會唔會即刻死？',
      })[v],
    options: [
      opt('水平巡邏', '容易預測，玩家可以計劃', '可能太易'),
      opt('波浪飛行', '要揀時機，有節奏感', '時機唔啱就會撞到'),
      opt('追蹤主角', '好有壓力', '好難避，可能覺得唔公平'),
    ],
    why: MOVE_WHY,
    example: '好多遊戲第一隻怪都好簡單、好易預測，等玩家先學識點應付，之後先出難啲嘅怪。',
  },
  'walking.movement': {
    probe: (v) =>
      ({
        patrol: '地面怪來回巡邏：玩家可以等佢行開先過。你想佢帶嚟幾多壓力？',
        charge: '見人就衝：玩家一走近就會被衝埋嚟。佢有冇足夠時間反應？',
        jump: '會跳嘅地面怪：玩家仲可唔可以安全咁踩佢個頭？',
      })[v],
    options: [
      opt('來回巡邏', '可預測，可以計劃', '可能太易'),
      opt('見人就衝', '有突然嘅壓力', '太近先發現就避唔切'),
      opt('會跳', '踩頭變難，有變化', '可能好難捉摸'),
    ],
    why: MOVE_WHY,
    example: '有啲遊戲嘅怪物衝嚟之前會先停一停、閃一閃，俾玩家一個「預告」，咁就難得嚟又公平。',
  },
  'flying.attack': {
    probe: (v) => (v === 'shoot' ? '飛行怪識射：玩家要同時留意上面同前面。會唔會太多嘢要睇？' : null),
    options: [opt('碰撞', '簡單清楚', '威脅較少'), opt('子彈', '遠距離威脅，更緊張', '畫面多嘢，新手容易亂')],
    why: '攻擊方式改變「危險範圍」：碰撞只喺身邊危險；子彈令危險範圍擴大。',
    example: '好多遊戲會用顏色或者聲音提示「我準備射喇」，等玩家有時間避。',
  },
  'walking.attack': {
    probe: (v) => (v === 'shoot' ? '地面怪識射：玩家仲可唔可以安全咁行近佢？' : null),
    options: [opt('碰撞', '簡單清楚', '威脅較少'), opt('子彈', '遠距離威脅，更緊張', '可能太難')],
    why: '攻擊方式改變「危險範圍」：碰撞只喺身邊危險；子彈令危險範圍擴大。',
    example: '有啲遊戲嘅敵人只會向一個方向射，玩家學識咗之後就可以從背後應付。',
  },
  'flying.speed': {
    probe: (v) => (v >= 130 ? '好快嘅飛行怪：玩家睇唔睇得切？' : v <= 40 ? '好慢嘅飛行怪：佢仲有冇威脅？' : null),
    options: [opt('慢', '容易應付', '冇乜威脅'), opt('快', '緊張', '睇唔切就覺得唔公平')],
    why: '速度決定玩家有幾多「反應時間」。反應時間越短，越緊張，但亦越難。',
    example: '好多遊戲會喺後段先出快啲嘅敵人，等玩家先熟手。',
  },
  'walking.speed': {
    probe: (v) => (v >= 130 ? '好快嘅地面怪：玩家仲可唔可以踩中佢？' : v <= 40 ? '好慢嘅地面怪：佢仲有冇威脅？' : null),
    options: [opt('慢', '容易應付', '冇乜威脅'), opt('快', '緊張', '可能太難')],
    why: '速度決定玩家有幾多「反應時間」。反應時間越短，越緊張，但亦越難。',
    example: '有啲遊戲會用同一款怪，但慢慢加快速度，製造難度上升嘅感覺。',
  },
  'flying.hp': {
    probe: (v) => (v >= 3 ? '飛行怪要打 3 下：玩家會唔會寧願避開佢？' : null),
    options: [opt('1 下', '爽快', '威脅較少'), opt('3 下', '有挑戰', '玩家可能只會避開')],
    why: '小怪血量決定「打」定「避」邊個著數。打得太耐，玩家會揀避。',
    example: '有啲遊戲會整一啲「打唔死」嘅怪，只可以避，令佢變成地圖嘅一部份。',
  },
  'walking.hp': {
    probe: (v) => (v >= 3 ? '地面怪要打 3 下：踩頭嗰陣會唔會反而俾佢撞到？' : null),
    options: [opt('1 下', '爽快', '威脅較少'), opt('3 下', '有挑戰', '可能拖慢節奏')],
    why: '小怪血量決定「打」定「避」邊個著數。打得太耐，玩家會揀避。',
    example: '有啲遊戲會整一啲「硬殼」嘅怪，要用特別方法先打得到。',
  },
  'flying.randomness': {
    probe: (v) => (v > 0 ? '加咗隨機：你自己試玩嗰陣，每次都一樣嗎？你點樣分辨呢個難度係「刺激」定「靠運氣」？' : null),
    options: [opt('冇隨機', '可以學、可以計劃', '玩熟咗會悶'), opt('少少隨機', '保持專注', '—'), opt('好多隨機', '每次都唔同', '輸贏似靠運氣')],
    why: RANDOM_WHY,
    example: '有啲遊戲嘅敵人行動有少少隨機，但攻擊前一定會有預告，所以玩家仍然覺得公平。',
  },
  'walking.randomness': {
    probe: (v) => (v > 0 ? '地面怪加咗隨機：玩家仲可唔可以「睇定先過」？' : null),
    options: [opt('冇隨機', '可以學、可以計劃', '玩熟咗會悶'), opt('少少隨機', '保持專注', '—'), opt('好多隨機', '每次都唔同', '輸贏似靠運氣')],
    why: RANDOM_WHY,
    example: '有啲遊戲用「看似隨機、其實有規律」嘅敵人，玩家觀察耐咗就會發現。',
  },
  'boss.hp': {
    probe: (v) => (v >= 20 ? `Boss 有 ${v} 滴血：要打好耐。玩家會覺得「史詩式」，定係「好悶」？` : v <= 9 ? `Boss 得 ${v} 滴血：好快打完，高潮會唔會太短？` : null),
    options: [opt('少', '節奏快，容易贏', '高潮太短'), opt('中', '有起伏', '—'), opt('多', '有「大戰」感', '可能太長、太悶')],
    why: 'Boss 血量決定戰鬥長度。長度要配合玩家學識 Boss 招式嘅時間：太短學唔到，太長就悶。',
    example: '好多 Boss 戰都設計成大約 2 至 3 分鐘，玩家剛剛學識所有招式就打完。',
  },
  'boss.patterns': {
    probe: () => '你揀咗兩招：兩招之間點樣配合？玩家點樣知道 Boss 下一招係咩？',
    options: [opt('衝撞', '簡單、好睇得出', '容易避'), opt('落地震', '要跳起避', '時機好重要'), opt('彈幕', '畫面好緊張', '新手可能太亂'), opt('召喚', '令戰場變複雜', '玩家可能忘記打 Boss')],
    why: 'Boss 嘅招式組合決定戰鬥嘅「節奏」。兩招要有分別，玩家先會覺得「我學識咗點應付」。',
    example: '好多 Boss 每次出招前都會有動作或者閃光預告，等玩家有機會學習同反應。',
  },
  'boss.weakness': {
    probe: (v) =>
      ({
        anytime: '隨時都打得：玩家會唔會一直狂打就贏？',
        afterAttack: '只可以喺佢停頓時打：玩家要學識「等」。佢知唔知要等？',
        head: '要打頭部：玩家點樣知道弱點喺頭？畫面有冇提示？',
      })[v],
    options: [opt('隨時', '容易明', '冇乜策略'), opt('停頓時', '要觀察同等待', '唔明規則就會好挫敗'), opt('頭部', '要技巧', '玩家可能唔知')],
    why: '弱點規則決定玩家要「學」啲咩先贏得到。有規則先有策略，但規則要睇得出。',
    example: '好多 Boss 嘅弱點會發光或者有唔同顏色，等玩家一睇就知打邊度。',
  },
  'boss.phase': {
    probe: (v) =>
      v === 'speedUp'
        ? '半血後加速：玩家快贏嗰陣突然變難。佢會覺得刺激，定係好嬲？'
        : v === 'switch'
          ? '半血後換招：玩家要重新學。你想佢喺邊一刻最緊張？'
          : null,
    options: [opt('不變', '容易掌握', '後半場可能平淡'), opt('加速', '後半場更緊張', '可能太難'), opt('換招', '有驚喜', '要重新學')],
    why: '分階段係一種「回饋循環」：Boss 越受傷越強，令快贏嗰段更緊張，製造高潮。',
    example: '好多 Boss 戰去到最後會「發狂」，畫面同音樂都會變，話俾玩家知「快完喇」。',
  },
  'boss.mercy': {
    probe: (v) =>
      ({
        none: 'Boss 回滿血：主角死一次就前功盡廢。呢個係你想要嘅代價嗎？',
        keepDamage: '保留傷害：死咗都唔使由頭打。玩家會唔會冇咗緊張感？',
        weaken: 'Boss 減血：死得越多越容易贏，係「同情」定「放水」？',
      })[v],
    options: [opt('Boss 回滿血', '每次都要真正打贏', '好容易放棄'), opt('保留傷害', '進度唔會白費', '緊張感低啲'), opt('Boss 減血', '人人最終都可以贏', '可能贏得冇成就感')],
    why: '呢個係「回饋循環」：玩家輸得越多，遊戲變得越易（負回饋），可以幫新手；但用得太多會令勝利冇意義。',
    example: '有啲遊戲會悄悄幫輸咗好多次嘅玩家，例如俾多啲補血，但唔會講出嚟。',
  },
  map: {
    probe: null,
    options: [
      opt('寶物放喺安全位', '人人都攞到，節奏順', '冇冒險，冇「回報」感'),
      opt('寶物放喺危險位（尖刺、小怪、深坑附近）', '攞到會好有成就感', '太多會令人放棄'),
      opt('一半一半', '有易有難，玩家可以揀', '要諗清楚邊件難、邊件易'),
    ],
    why: '寶物位置係「風險與回報」：越危險嘅位置，攞到嘅成就感越大。好嘅地圖會俾玩家自己揀冒唔冒險。',
    example: '好多平台遊戲會將額外寶物放喺危險或者隱藏嘅位置，獎勵肯冒險、肯探索嘅玩家。',
  },
};

export const PROBE_REPLIES = ['我諗過，係刻意咁設計', '未諗過，我再試吓', '我自己答'];
export const GAP_REPLIES = ['我太熟自己個地圖', '試玩同學未熟操作', '我嘅設計同我諗嘅唔同', '我自己答'];

const GOAL_QUESTION = {
  1: '血量、命數同重生位置，邊一樣最影響呢種感覺？',
  2: '小怪點樣郁、主角點樣攻擊，會令玩家有呢種感覺？',
  3: '寶物放喺邊，會令玩家有呢種感覺？',
  4: 'Boss 嘅邊一招，最能夠帶出呢種感覺？',
  0: '邊一個設定最影響呢種感覺？',
};

export function greeting(mission, think) {
  const goals = think && think.goals.length ? `你想玩家覺得「${think.goals.join('、')}」。` : '';
  return {
    text: `${goals}${GOAL_QUESTION[mission.id] || ''}\n用下面嘅卡問我。我唔會幫你設計，但會同你一齊諗、會質疑你。`,
  };
}

/** Unprompted question after the student changes a setting (null = nothing to ask). */
export function probeFor(key, value) {
  const k = KB[key];
  if (!k || !k.probe) return null;
  const text = k.probe(value);
  return text ? { text, replies: PROBE_REPLIES, topic: key } : null;
}

// ---------- critique ("質疑我的設計") ----------

function analyzeMap(rows) {
  const at = (c, r) => (rows[r] && rows[r][c]) || '.';
  const solid = (ch) => ch === '#' || ch === '=';
  let risky = 0;
  const total = countChar(rows, 'T');
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] !== 'T') continue;
      let danger = false;
      for (let dr = -3; dr <= 3 && !danger; dr++) {
        for (let dc = -3; dc <= 3 && !danger; dc++) {
          const ch = at(c + dc, r + dr);
          if ((ch === '^' && Math.abs(dc) <= 2 && Math.abs(dr) <= 2) || ch === 'F' || ch === 'W') danger = true;
        }
      }
      let floor = false;
      for (let rr = r + 1; rr < rows.length; rr++) if (solid(at(c, rr))) floor = true;
      if (!floor || r <= 8) danger = true; // above a pit, or high up
      if (danger) risky += 1;
    }
  }
  return { risky, total, spikes: countChar(rows, '^'), checkpoints: countChar(rows, 'C') };
}

function critiques(missionId, cfg, levels) {
  const p = cfg.player;
  const out = [];
  const add = (cond, text) => cond && out.push(text);
  if (missionId === 1 || missionId === 0) {
    add(p.maxHp === 1 && p.lives === 1, '一擊即死又只得 1 條命：第一次玩嘅人好可能喺第一隻小怪度就 Game Over。你想佢有咩感受？');
    add(p.treasureOnDeath === 'drop' && p.respawn === 'start', '死咗寶物掉返原位、又要由起點再嚟：雙重懲罰。玩家會覺得「有挑戰」，定係「好唔公平」？');
    add(p.lives === -1 && p.maxHp >= 4, '無限命加好多血：仲有冇「緊張」？你嘅目標體驗係咩？');
    add(p.iframes === 0 && p.maxHp <= 2, '冇無敵時間、血又少：撞一下可能連扣幾滴。你有冇自己試過撞小怪？');
    add(p.respawn === 'inplace' && p.lives === -1, '原地重生又無限命：死亡完全冇代價，玩家會唔會亂衝？');
    add(missionId === 1, '你嘅生存系統裏面，玩家「最驚失去」嘅係咩？血、命、寶物，定係時間？');
  }
  if (missionId === 2 || missionId === 0) {
    add(cfg.flying.movement === 'chase' && cfg.flying.attack === 'shoot', '飛行怪又追又射：玩家仲有冇空間諗？你自己試玩時死咗幾多次？');
    add(cfg.flying.randomness >= 75 || cfg.walking.randomness >= 75, '隨機成份好高：玩家輸咗會覺得係自己錯，定係運氣差？');
    add(p.attack === 'none', '主角唔可以攻擊：每隻小怪都只可以避。你有冇留足夠空間俾玩家避開？');
    add(p.attack === 'shoot' && cfg.flying.movement === 'patrol' && cfg.walking.movement === 'patrol', '主角可以遠距離射擊，小怪又只係巡邏：小怪仲有冇威脅？');
    add(p.attack === 'stomp' && cfg.walking.movement === 'jump', '地面怪會跳，主角又要踩頭先打到：你估新手會唔會成日撞到佢？');
    add(cfg.flying.speed >= 130 && cfg.walking.speed >= 130, '兩款小怪都好快：第一次玩嘅人睇唔睇得切？');
    add(missionId === 2, '玩家第一次見到每一款小怪時，睇唔睇得出點樣應付？佢點樣知道？');
  }
  if (missionId === 3 || missionId === 0) {
    const m = analyzeMap(levels[1]);
    add(m.risky === 0, '8 件寶物都好易攞：「回報」喺邊？玩家需唔需要冒險？');
    add(m.risky >= 7, `8 件寶物有 ${m.risky} 件喺危險位：玩家會唔會未攞夠就放棄？`);
    add(p.respawn === 'checkpoint' && m.checkpoints === 0, '你用「檢查點重生」，但地圖冇檢查點：死咗會返去邊？');
    add(m.spikes >= 10, '好多尖刺：玩家會覺得「要小心」，定係「好煩」？');
    add(missionId === 3, `你有 ${m.risky} 件寶物喺危險位。邊件最難攞？點解要咁難？攞到嗰陣玩家會有咩感覺？`);
  }
  if (missionId === 4 || missionId === 0) {
    const b = cfg.boss;
    add(b.hp >= 25 && b.mercy === 'none', 'Boss 好多血、主角死咗又要由頭打：一場要打好耐。玩家會覺得「史詩」，定係「好悶」？');
    add(b.weakness === 'afterAttack' && b.phase === 'speedUp', '只可以喺停頓時打，半血後又加速：停頓時間會變短，玩家仲有冇機會？');
    add(b.weakness === 'head' && (p.attack === 'shoot' || p.attack === 'melee'), '要打頭部，但主角用近戰或者射擊：玩家點樣打到個頭？佢知唔知要咁做？');
    add(b.patterns.includes('summon') && cfg.walking.hp >= 3, '召喚出嚟嘅小怪有 3 滴血：玩家會唔會忙住打小怪，忘記咗 Boss？');
    add(b.mercy === 'weaken', '死得越多 Boss 越弱：係「同情」定「放水」？你想玩家點樣贏？');
    add(missionId === 4, 'Boss 戰嘅「高潮」喺邊一刻？你點樣令玩家知道自己快贏？');
  }
  return out;
}

/**
 * Answer a question card. kind: 'options' | 'critique' | 'why' | 'example'.
 * ctx: { mission, topic, cfg, levels, seen } — seen = Set of critique texts already given this round.
 */
export function respond(kind, ctx) {
  const topic = ctx.topic && KB[ctx.topic] ? ctx.topic : ctx.mission.defaultTopic;
  const k = KB[topic];
  const name = TOPIC_NAME[topic] || '呢個設定';
  if (kind === 'options') {
    return {
      text: `關於「${name}」，有幾個方向，各有好處同代價：`,
      list: k.options,
      after: '你會揀邊個？點解？我唔會幫你揀，決定喺你手。',
      topic,
    };
  }
  if (kind === 'why') return { text: `「${name}」點解重要？\n${k.why}`, topic };
  if (kind === 'example') return { text: `其他遊戲點樣做「${name}」？\n${k.example}\n你嘅設計同佢哋有咩唔同？`, topic };
  // critique
  const all = critiques(ctx.mission.id, ctx.cfg, ctx.levels);
  const fresh = all.filter((t) => !ctx.seen || !ctx.seen.has(t));
  const pick = (fresh.length ? fresh : all).slice(0, 2);
  return { text: pick.length ? pick.join('\n\n') : '我暫時搵唔到明顯問題。你可以自己諗：第一次玩嘅人最可能喺邊度卡住？', critiques: pick, replies: PROBE_REPLIES };
}

/**
 * After a peer playtest: compare prediction with the result and ask the student to explain the gap.
 * calibration = { deaths, tension, frustration } booleans (true = close enough).
 */
export function gapMessage(pred, actual, focusLevel, calibration) {
  const where = focusLevel === 2 ? '喺 Boss 房' : '喺第 1 關';
  const lines = [];
  if (pred && pred.deaths != null) lines.push(`你估第一次玩嘅人${where}會死 ${pred.deaths} 次，實際係 ${actual.deaths} 次。`);
  if (pred && actual.tension != null) lines.push(`緊張感：你估 ${pred.tension} 分，同學俾 ${actual.tension} 分；挫敗感：你估 ${pred.frustration} 分，同學俾 ${actual.frustration} 分。`);
  if (actual.topCause) lines.push(`最多死喺「${CAUSE_LABELS[actual.topCause] || actual.topCause}」。`);
  const names = { deaths: '死亡次數', tension: '緊張感', frustration: '挫敗感' };
  const misses = Object.keys(names).filter((k) => calibration && calibration[k] === false).map((k) => names[k]);
  lines.push(misses.length ? `「${misses.join('、')}」同你估嘅唔同。你覺得原因係咩？` : '你全部都估得幾準！你係點樣估到嘅？');
  return { text: lines.join('\n'), replies: GAP_REPLIES };
}
