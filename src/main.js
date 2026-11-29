import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { EditScene } from './scenes/EditScene.js';
import { PlayScene, BG_COLOR } from './scenes/PlayScene.js';
import { EndScene } from './scenes/EndScene.js';
import { PlatformScene } from './scenes/PlatformScene.js';
import { LoginScene } from './scenes/LoginScene.js';
import { queueSession, flushOutbox } from './platform/store.js';
import { initOverlay } from './ui/overlay.js';
import { buildTeacherPanel } from './ui/teacherPanel.js';
import { state, startPlay, backToEdit, restartRun } from './state.js';
import * as levels from './levels.js';
import * as design from './design/ops.js';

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
    scene: [BootScene, LoginScene, EditScene, PlayScene, EndScene, PlatformScene],
  });

  initOverlay(game);
  // Cloud mode (D-033): every finished playthrough is queued and sent to the cloud, so the 「比較版本」 works on any
  // computer the student signs in to (local mode: no-op). Left-over uploads are sent after sign-in (LoginScene).
  game.events.on('run-ended', (session) => {
    queueSession(session);
    flushOutbox();
  });
  // Re-fit the canvas whenever its container changes size (window resize, teacher panel toggle, zoom).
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
  const isTextField = (el) => el && el.tagName === 'INPUT' && el.type === 'text';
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
  // `design` = the design-operations layer (src/design/ops.js), the future MCP / block-system surface.
  window.__ggedu = { game, state, startPlay, backToEdit, restartRun, levels, design };
}

boot();
