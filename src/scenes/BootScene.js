import Phaser from 'phaser';
import { makeTextures } from '../textures.js';
import { platformMode } from '../platform/store.js';
import { editorKey } from '../state.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    // Cloud mode: sign in with Google first (D-033). Then (and in local mode) students start in design mode
    // (the editor of the mode they used last: 2D 平台 or 魔塔, D-035).
    this.scene.start(platformMode() === 'cloud' ? 'Login' : editorKey());
  }
}
