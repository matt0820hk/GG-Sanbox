// HTML overlay drawn on top of the Phaser canvas. It is a 960 x 544 box scaled with CSS to match the
// canvas, so every overlay element is positioned in GAME pixels (same coordinates as the game).
// Each element is tagged with the scene that owns it; a scene clears its own elements on shutdown.

import { t } from '../i18n.js';

let layer = null;
let toastTimer = null;

export const GAME_W = 960;
export const GAME_H = 544;

export function initOverlay(game) {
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
    layer.style.left = `${cr.left - hr.left}px`;
    layer.style.top = `${cr.top - hr.top}px`;
    layer.style.transform = `scale(${cr.width / GAME_W})`;
  };
  game.scale.on('resize', fit);
  window.addEventListener('resize', fit);
  new ResizeObserver(fit).observe(host);
  game.events.once('ready', fit);
  setTimeout(fit, 50);
  return layer;
}

/** Convert a browser pointer position (clientX/Y) to game pixels (0–960, 0–544). */
export function clientToGame(clientX, clientY) {
  const r = layer.getBoundingClientRect();
  const s = r.width / GAME_W;
  return { gx: (clientX - r.left) / s, gy: (clientY - r.top) / s };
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

export function clearOverlay(owner) {
  if (!layer) return;
  for (const c of [...layer.children]) if (!owner || c.dataset.owner === owner) c.remove();
  // A message from the scene that is closing must not linger over the next scene.
  const t = layer.querySelector('.toast');
  if (t) t.classList.remove('show');
  clearTimeout(toastTimer);
}

/** Short message at the top of the play area. */
export function toast(text, ms = 1800) {
  let el = layer.querySelector('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status' });
    layer.appendChild(el);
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
      { class: 'modal', role: 'dialog', 'aria-label': title },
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
  addToOverlay(box, owner);
  if (input) setTimeout(() => input.focus(), 30);
  return box;
}
