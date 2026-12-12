// Play screens (UI v2, D-042; UI_SPEC §5.2): the HUD bar above the game and the touch controls.
// HUD bar: ✕ back and ↻ restart on the left, the values in the middle, PLAY and who is playing on the right.
// Touch controls (body.touch): pad buttons that report press / release; they never reach the game canvas, so a press
// is never also a tap on the game (= attack).

import { h } from './overlay.js';
import { icon } from './icons.js';
import { isTouch } from './shell.js';
import { t } from '../i18n.js';

/**
 * peer: a classmate's playtest (no restart). stats: the element with the values. sticker: who is playing.
 * Button labels show the keyboard key on the desktop only.
 */
export function playBar({ peer, stats, sticker, onBack, onRestart }) {
  const touch = isTouch();
  const back = peer ? (touch ? t('結束試玩') : t('結束試玩（E）')) : touch ? t('回到設計') : t('回到設計（E）');
  return h(
    'div',
    { class: 'hud-bar' },
    h('button', { class: 'btn', 'aria-label': back, onclick: onBack }, h('span', { html: icon('x', 18) }), h('span', { class: 'btn-label' }, back)),
    peer ? null : h('button', { class: 'btn', 'aria-label': t('重新開始'), onclick: onRestart }, h('span', { html: icon('refresh', 18) }), h('span', { class: 'btn-label' }, touch ? t('重新開始') : t('重新開始（R）'))),
    h('span', { class: 'flex' }),
    stats,
    h('span', { class: 'flex' }),
    h('span', { class: 'play-word', 'aria-hidden': 'true' }, 'PLAY'),
    h('span', { class: `stk${peer ? ' dk' : ''}` }, sticker),
  );
}

/**
 * A touch-control button. onDown() when a finger presses it, onUp() when it lifts or slides off. The touch is kept
 * from the game (the canvas would read it as a tap = attack).
 */
export function padButton({ cls = '', content, label, onDown, onUp = () => {} }) {
  const b = h('button', { type: 'button', class: `pad ${cls}`, 'aria-label': label }, content);
  let down = false;
  const release = () => {
    if (!down) return;
    down = false;
    b.classList.remove('down');
    onUp();
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    down = true;
    b.classList.add('down');
    onDown(e);
    try {
      b.setPointerCapture(e.pointerId); // keep the press while the finger slides a little
    } catch {
      /* no capture (old browsers): pointerup / pointercancel still release it */
    }
  });
  b.addEventListener('pointerup', release);
  b.addEventListener('pointercancel', release);
  b.addEventListener('lostpointercapture', release);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return b;
}

/** Keep touches on the controls from Phaser's window-level touch listener (it ignores handled touches). */
export function guardTouches(el) {
  el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  return el;
}
