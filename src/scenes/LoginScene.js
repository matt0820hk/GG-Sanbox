// Sign-in (cloud mode only, D-033, D-034): Google account → choose a nickname once → the student's design (cloud
// draft) is loaded → 設計室. Local mode skips this scene (BootScene).
// Other users and research data only ever show the nickname; the Google e-mail stays in Supabase Auth.

import Phaser from 'phaser';
import { state, editorKey } from '../state.js';
import { UI_BG } from './PlayScene.js';
import { h, clearOverlay } from '../ui/overlay.js';
import { mount } from '../ui/shell.js';
import { icon } from '../ui/icons.js';
import {
  initAuth,
  signInWithGoogle,
  devSignInAnonymously,
  chooseNickname,
  loadMyDesign,
  flushOutbox,
  signOut,
  account,
  NICK_RE,
  NICK_MAX,
} from '../platform/store.js';
import { t } from '../i18n.js';

const INTRO = t('你會設計一個單關平台遊戲：集齊 8 個寶物換取 KEY，再到出口門通關。把下方的物件拖到畫面，點擊主角或小怪改規則，然後請同學試玩，用證據判斷你的設計。');

export class LoginScene extends Phaser.Scene {
  constructor() {
    super('Login');
  }

  create() {
    this.cameras.main.setBackgroundColor(UI_BG);
    this.events.once('shutdown', () => clearOverlay('Login'));
    this.box = h('div', { class: 'modal login-card', role: 'dialog', 'aria-label': t('登入') });
    mount('page', h('div', { class: 'login-page' }, this.box), 'Login'); // UI v2: the sign-in card is the page
    this.show(h('p', { class: 'muted' }, t('載入中…')));
    this.begin();
  }

  show(...children) {
    this.box.replaceChildren(h('h2', {}, t('歡迎來到 GGEdu 測試室')), ...children);
  }

  async begin() {
    let r;
    try {
      r = await initAuth();
    } catch {
      this.show(h('p', { class: 'modal-error' }, t('未能連接（網絡問題？）。請重新載入網頁再試。')));
      return;
    }
    if (!r.user) this.showSignIn(r.error);
    else if (!r.profile) this.showNickname();
    else this.enter();
  }

  showSignIn(error) {
    const err = h('p', { class: 'modal-error', role: 'alert' }, error ? t('登入失敗：{0}', error) : '');
    const google = h(
      'button',
      {
        class: 'btn primary',
        onclick: async () => {
          google.disabled = true;
          try {
            await signInWithGoogle(); // leaves the page; comes back here signed in
          } catch {
            google.disabled = false;
            err.textContent = t('未能打開 Google 登入，請再試。');
          }
        },
      },
      h('span', { html: icon('brand-google', 18) }),
      t('用 Google 登入'),
    );
    const dev = devSignInAnonymously
      ? h(
          'button',
          {
            class: 'btn small',
            onclick: async () => {
              try {
                const r = await devSignInAnonymously();
                if (r.profile) this.enter();
                else this.showNickname();
              } catch (e) {
                err.textContent = t('匿名登入失敗：{0}', e.message);
              }
            },
          },
          t('開發測試：匿名登入'),
        )
      : null;
    this.show(
      h('p', { class: 'modal-body' }, INTRO),
      h('p', { class: 'modal-body' }, t('請用 Google 帳戶登入。其他人只會看到你自己取的暱稱，看不到你的名字或電郵。')),
      err,
      h('div', { class: 'modal-actions' }, dev, google),
    );
  }

  showNickname() {
    const acct = account() || {};
    const name = h('input', { type: 'text', maxlength: NICK_MAX, placeholder: t('例如 跳跳虎、Pixel_7') });
    const err = h('p', { class: 'modal-error', role: 'alert' });
    const ok = async () => {
      const v = name.value.trim();
      if (!NICK_RE.test(v)) return (err.textContent = t('暱稱要 1–12 個字：中文、日文、英文字母、數字、_ 或 -，不可以有空格。'));
      btn.disabled = true;
      try {
        await chooseNickname(v);
        this.enter();
      } catch (e) {
        err.textContent = e.message;
        btn.disabled = false;
      }
      return null;
    };
    const btn = h('button', { class: 'btn primary', onclick: ok }, t('開始'));
    name.addEventListener('input', () => (err.textContent = ''));
    name.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
    this.show(
      h(
        'p',
        { class: 'modal-body' },
        t('已登入：{0}。第一次使用，請為自己取一個暱稱。所有人的作品都在同一個平台，其他人只會看到這個暱稱。', acct.email || t('測試帳戶')),
      ),
      h('p', { class: 'modal-body' }, t('不要用真實姓名。暱稱之後不可以自己改（要改請找老師）。')),
      h('label', { class: 'modal-field login-gap' }, t('你的暱稱'), name),
      err,
      h(
        'div',
        { class: 'modal-actions' },
        h('button', { class: 'btn', onclick: () => this.switchAccount() }, t('轉用其他帳戶')),
        btn,
      ),
    );
    setTimeout(() => name.focus(), 30);
  }

  async enter() {
    this.show(h('p', { class: 'muted' }, t('正在載入你的設計…')));
    try {
      const mine = await loadMyDesign(state.design, state.tower);
      state.design = mine.design;
      state.tower = mine.tower; // 魔塔 (D-035)
    } catch {
      // keep the designs in this browser
    }
    flushOutbox(); // uploads left over from last time
    this.game.events.emit('signed-in');
    this.scene.start(editorKey());
  }

  async switchAccount() {
    try {
      await signOut();
    } finally {
      location.reload();
    }
  }
}
