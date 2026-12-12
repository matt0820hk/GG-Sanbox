import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { EditScene } from './scenes/EditScene.js';
import { PlayScene, BG_COLOR } from './scenes/PlayScene.js';
import { EndScene } from './scenes/EndScene.js';
import { PlatformScene } from './scenes/PlatformScene.js';
import { LoginScene } from './scenes/LoginScene.js';
import { TowerEditScene } from './scenes/TowerEditScene.js';
import { TowerPlayScene } from './scenes/TowerPlayScene.js';
import { queueSession, flushOutbox } from './platform/store.js';
import { initOverlay, h } from './ui/overlay.js';
import { initShell, setScreen, setAiOpen, onAiOpen, setTouch, layout } from './ui/shell.js';
import { icon } from './ui/icons.js';
import { buildTeacherPanel } from './ui/teacherPanel.js';
import { state, startPlay, backToEdit, restartRun, switchTab } from './state.js';
import * as levels from './levels.js';
import * as design from './design/ops.js';
import * as tower from './tower/ops.js';
import { t } from './i18n.js';
import { langSwitch } from './ui/tabs.js';
import { buildAiPanel, GG_FACE } from './ai/panel.js';

function boot() {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 960,
    height: 544,
    backgroundColor: BG_COLOR,
    pixelArt: true, // hard pixel edges for the pixel-art sprites
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 1200 }, debug: false },
    },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // touch screens: ◀ / ▶ / 跳 held while another finger taps the game (attack) or two fingers zoom the editor
    input: { activePointers: 4 },
    scene: [BootScene, LoginScene, EditScene, PlayScene, EndScene, PlatformScene, TowerEditScene, TowerPlayScene],
  });

  initShell(game);
  initOverlay(game);
  document.title = t('GGEdu 測試室');
  document.getElementById('panel')?.setAttribute('aria-label', t('設計面板'));
  // The controls line in the bottom strip follows the screen: 2D 平台 or 魔塔 (D-035), designing or playing.
  const HINT = {
    Edit: t('滾輪或 ← → 捲動・Ctrl+Z 復原・Esc 取消'),
    Play: t('← → / A D 移動・↑ / W / 空白鍵 跳・滑鼠左鍵 向準星攻擊・R 重新開始・E 回到設計'),
    TowerEdit: t('把物件拖到地圖・Ctrl+Z 復原・Esc 取消'),
    TowerPlay: t('方向鍵或 W A S D 移動・碰到怪物自動戰鬥・R 重新開始・E 回到設計'),
  };
  const hintEl = document.querySelector('.controls-hint');
  // 中文｜EN at the right end of the top rail, on every screen; off while a game is being played (switching reloads).
  const lang = langSwitch();
  document.getElementById('rail').append(lang);
  const PLAYING = new Set(['Play', 'TowerPlay']);
  // The mode word of each screen (UI v2, D-042): English in both languages, decoration only; name = for screen readers.
  const SCREEN = {
    Edit: () => ({ word: 'BUILD', name: t('設計室') }),
    TowerEdit: () => ({ word: 'BUILD', name: t('設計室') }),
    Play: () => ({ word: 'PLAY', name: playName() }),
    TowerPlay: () => ({ word: 'PLAY', name: playName() }),
    End: () => ({ word: 'REPORT', name: t('結果'), game: false }),
    Platform: () => ({ word: 'GAMES', name: t('作品平台'), game: false }),
    Login: () => ({ word: 'LOGIN', name: t('登入'), game: false }),
  };
  const playName = () => (state.run && state.run.platformEntry ? t('作品平台') : state.run && state.run.mode === 'peer' ? t('同學試玩') : t('自己試'));
  // G-Bot (D-038): the AI partner, in its own column right of the game (desktop), a drawer opened from the top rail
  // (tablet) or a page of its own from the tab bar (phone).
  const ai = buildAiPanel(document.getElementById('ai'), game);
  const aiBtn = h('button', { class: 'gg-btn', 'aria-label': t('打開 G-Bot'), onclick: () => setAiOpen(true) }, h('span', { class: 'ai-ico', html: GG_FACE(32) }), 'G-Bot');
  document.getElementById('rail').append(aiBtn);
  // phone tab bar (UI_SPEC §5.3): 設計 / 作品 / G-Bot; hidden while playing
  const tab = (key, ic, label, onclick) => h('button', { class: 'tab', 'data-tab': key, onclick }, h('span', { class: 'tab-ico', html: ic }), h('span', {}, label));
  const goTab = (key) => {
    setAiOpen(false);
    const k = document.body.dataset.screen;
    if (key === 'Edit' && (k === 'Edit' || k === 'TowerEdit')) return;
    if (key === 'Platform' && k === 'Platform') return;
    if (k === 'End') game.scene.stop('End');
    switchTab(game, key);
  };
  const tabbar = document.getElementById('tabbar');
  tabbar.setAttribute('aria-label', t('分頁'));
  tabbar.append(
    tab('Edit', icon('pencil', 26), t('設計'), () => goTab('Edit')),
    tab('Platform', icon('layout-grid', 26), t('作品'), () => goTab('Platform')),
    tab('ai', GG_FACE(32), 'G-Bot', () => setAiOpen(!document.body.classList.contains('ai-open'))),
  );
  const markTab = () => {
    const k = document.body.dataset.screen;
    const open = document.body.classList.contains('ai-open');
    for (const b of tabbar.children) {
      const on = open ? b.dataset.tab === 'ai' : b.dataset.tab === (k === 'Platform' ? 'Platform' : 'Edit');
      b.classList.toggle('on', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    }
  };
  onAiOpen(markTab);
  game.events.once('ready', () => {
    for (const sc of game.scene.scenes) {
      sc.sys.events.on('start', () => {
        const k = sc.scene.key;
        ai.setScreen(k);
        if (SCREEN[k]) setScreen(SCREEN[k]());
        document.body.dataset.screen = k;
        if (PLAYING.has(k) || k === 'Login') setAiOpen(false);
        markTab();
        lang.classList.toggle('off', PLAYING.has(k));
        for (const b of lang.querySelectorAll('button')) b.disabled = PLAYING.has(k);
        if (hintEl) hintEl.textContent = HINT[k] || '';
      });
    }
  });
  // Cloud mode (D-033): every finished playthrough is queued and sent to the cloud, so the 「比較版本」 works on any
  // computer the student signs in to (local mode: no-op). Left-over uploads are sent after sign-in (LoginScene).
  // A run that ends on the result screen (opts.toResult) waits there before upload: the player may still answer
  // 「玩起來覺得」 (D-044; released by EndScene).
  game.events.on('run-ended', (session, opts) => {
    queueSession(session, { hold: !!(opts && opts.toResult) });
    flushOutbox();
  });
  // Re-fit the canvas whenever its container changes size (window resize, teacher panel or G-Bot toggle, zoom).
  // (deferred one frame to avoid the benign "ResizeObserver loop" warning)
  new ResizeObserver(() => requestAnimationFrame(() => game.scale.refresh())).observe(document.getElementById('game'));

  // Teacher / research panel: hidden from students. Open with ?teacher or Ctrl+Shift+T.
  buildTeacherPanel(document.getElementById('panel'), game);
  const setTeacher = (on) => {
    document.body.classList.toggle('teacher', on);
    setTimeout(() => game.scale.refresh(), 0);
  };
  setTeacher(new URLSearchParams(location.search).has('teacher'));
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'T' || e.key === 't')) {
      e.preventDefault();
      setTeacher(!document.body.classList.contains('teacher'));
    }
  });

  // Keyboard focus guard:
  // - while typing in a text field, the game ignores keys (so "A"/"D"/"R"/"E" type normally);
  // - outside text fields, Space/arrows never scroll the page or re-click a focused button.
  const isTextField = (el) => el && ((el.tagName === 'INPUT' && el.type === 'text') || el.tagName === 'TEXTAREA');
  document.addEventListener('focusin', (e) => {
    if (isTextField(e.target)) game.input.keyboard.enabled = false;
  });
  document.addEventListener('focusout', (e) => {
    if (isTextField(e.target)) game.input.keyboard.enabled = true;
  });
  window.addEventListener('keydown', (e) => {
    if (isTextField(document.activeElement)) return;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    }
  });

  // Debug/inspection handle (used for automated checks in the browser). Not part of the product UI.
  // Use these instead of dynamic import(): after a Vite hot reload, import('/src/state.js') returns a
  // second module instance with its own `state`, which silently breaks tests.
  // `design` = the design-operations layer (src/design/ops.js), the future MCP / block-system surface;
  // `tower` = the same for the 魔塔 mode (src/tower/ops.js, D-035).
  // shell: setTouch(true) shows the touch controls in a desktop browser (layout tests); layout() = the current layout.
  window.__ggedu = { game, state, startPlay, backToEdit, restartRun, levels, design, tower, shell: { setTouch, layout } };
}

boot();
