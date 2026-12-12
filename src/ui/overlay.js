// HTML overlay drawn on top of the Phaser canvas. It is a 960 x 544 box scaled with CSS to match the
// canvas, so every overlay element is positioned in GAME pixels (same coordinates as the game).
// Each element is tagged with the scene that owns it; a scene clears its own elements on shutdown.
//
// UI v2 (D-042): only things glued to the game world stay here (labels, bubbles, drag ghosts, in-game panels).
// Labels and bubbles keep their CSS-pixel size: they are scaled back by --inv (1 / the game's scale), so text does
// not shrink with the game. Bars, dialogs and messages are in the page around the game (src/ui/shell.js).

import { t } from '../i18n.js';
import { mount, clearShell } from './shell.js';

let layer = null;
let scale = 1;
let toastTimer = null;
let theGame = null;

/** The game's current size in game pixels (960 × 544 for 2D 平台, 352 × 352 for 魔塔). */
export const gameW = () => (theGame ? theGame.scale.width : 960);
export const gameH = () => (theGame ? theGame.scale.height : 544);

export function initOverlay(game) {
  theGame = game;
  const host = document.getElementById('game');
  host.style.position = 'relative';
  layer = document.createElement('div');
  layer.id = 'ui-layer';
  host.appendChild(layer);
  const fit = () => {
    const c = game.canvas;
    if (!c) return;
    const hr = host.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    if (!cr.width) return;
    scale = cr.width / gameW();
    layer.style.width = `${gameW()}px`;
    layer.style.height = `${gameH()}px`;
    layer.style.left = `${cr.left - hr.left}px`;
    layer.style.top = `${cr.top - hr.top}px`;
    layer.style.transform = `scale(${scale})`;
    layer.style.setProperty('--s', String(scale));
    layer.style.setProperty('--inv', String(1 / scale));
  };
  game.scale.on('resize', fit);
  window.addEventListener('resize', fit);
  new ResizeObserver(fit).observe(host);
  game.events.once('ready', fit);
  setTimeout(fit, 50);
  return layer;
}

/** Game pixels per CSS pixel of the overlay (the canvas's display scale). */
export function overlayScale() {
  return scale || 1;
}

/** Convert a browser pointer position (clientX/Y) to game pixels (0–gameW, 0–gameH). */
export function clientToGame(clientX, clientY) {
  const r = layer.getBoundingClientRect();
  const s = r.width / gameW() || 1;
  return { gx: (clientX - r.left) / s, gy: (clientY - r.top) / s };
}

/** Convert game pixels to a browser position (clientX/Y). */
/**
 * Where a Phaser pointer is, in browser pixels. On touch screens Phaser's event is a TouchEvent (no clientX): use the
 * pointer's own touch. Drags compare this with later pointer events, so it must be in the same (client) pixels.
 */
export function pointerClient(p) {
  const e = p.event;
  if (e && e.changedTouches && e.changedTouches.length) {
    const touch = [...e.changedTouches].find((tc) => tc.identifier === p.identifier) || e.changedTouches[0];
    return { x: touch.clientX, y: touch.clientY };
  }
  if (e && typeof e.clientX === 'number') return { x: e.clientX, y: e.clientY };
  return gameToClient(p.x, p.y);
}

export function gameToClient(gx, gy) {
  const r = layer.getBoundingClientRect();
  const s = r.width / gameW() || 1;
  return { x: r.left + gx * s, y: r.top + gy * s };
}

/**
 * Place a settings bubble (an overlay element counter-scaled by --inv, so its CSS size is its offset size) next to an
 * anchor given in browser pixels { left, right, top, bottom }: on the right if it fits, else on the left; kept inside
 * the stage. Positions are written in game pixels (the overlay's coordinates).
 */
export function placeBubble(el, anchor, gap = 14) {
  const stage = document.getElementById('stage').getBoundingClientRect();
  const r = layer.getBoundingClientRect();
  const s = r.width / gameW() || 1;
  const w = el.offsetWidth || 320;
  const hgt = el.offsetHeight || 220;
  let x = anchor.right + gap;
  if (x + w > stage.right - 6) x = anchor.left - gap - w;
  x = Math.max(stage.left + 6, Math.min(x, stage.right - 6 - w));
  const mid = (anchor.top + anchor.bottom) / 2;
  let y = Math.max(stage.top + 6, Math.min(mid - hgt / 2, stage.bottom - 6 - hgt));
  el.style.left = `${(x - r.left) / s}px`;
  el.style.top = `${(y - r.top) / s}px`;
}

/** Tiny DOM builder: h('button', { class: 'x', onclick }, 'text', childNode) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Add an element to the overlay, owned by a scene key (e.g. 'Edit'). */
export function addToOverlay(el, owner) {
  el.dataset.owner = owner;
  layer.appendChild(el);
  return el;
}

/** Remove a scene's elements from the overlay and from the page around the game. */
export function clearOverlay(owner) {
  if (layer) for (const c of [...layer.children]) if (!owner || c.dataset.owner === owner) c.remove();
  clearShell(owner);
  // A message from the scene that is closing must not linger over the next scene.
  const el = document.querySelector('#toast-host .toast');
  if (el) el.classList.remove('show');
  clearTimeout(toastTimer);
}

/** Short message at the top of the stage. */
export function toast(text, ms = 1800) {
  const host = document.getElementById('toast-host');
  let el = host.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status' });
    host.appendChild(el); // not owned: it outlives scenes and is only hidden
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/**
 * Centered modal with an optional single text input.
 * onOk(value) may return an error string to keep the modal open.
 */
export function modal({ owner, title, body, inputLabel, placeholder, value = '', maxLength = 12, okText = t('確定'), cancelText, onOk, onCancel }) {
  const err = h('p', { class: 'modal-error', role: 'alert' });
  const input = inputLabel ? h('input', { type: 'text', maxlength: maxLength, placeholder, value }) : null;
  const close = () => box.remove();
  const ok = () => {
    const result = onOk ? onOk(input ? input.value.trim() : undefined) : undefined;
    if (typeof result === 'string' && result) {
      err.textContent = result;
      return;
    }
    close();
  };
  if (input) {
    input.addEventListener('input', () => (err.textContent = ''));
    input.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
  }
  const box = h(
    'div',
    { class: 'modal-backdrop' },
    h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', {}, title),
      body ? h('p', { class: 'modal-body' }, body) : null,
      input ? h('label', { class: 'modal-field' }, inputLabel, input) : null,
      err,
      h(
        'div',
        { class: 'modal-actions' },
        cancelText ? h('button', { class: 'btn', onclick: () => { close(); onCancel && onCancel(); } }, cancelText) : null,
        h('button', { class: 'btn primary', onclick: ok }, okText),
      ),
    ),
  );
  mount('modal', box, owner);
  if (input) setTimeout(() => input.focus(), 30);
  return box;
}
