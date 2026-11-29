import Phaser from 'phaser';
import { makeTextures } from '../textures.js';
import { platformMode } from '../platform/store.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    // Cloud mode: sign in with Google first (D-033). Then (and in local mode) students start in design mode.
    this.scene.start(platformMode() === 'cloud' ? 'Login' : 'Edit');
  }
}
