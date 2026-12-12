import Phaser from 'phaser';
import { buildTextures } from '../art';
import { queueAssets } from '../assets';
import { SFX_KEYS } from '../audio';
import { H, W, label, PAL, TXT } from '../theme';
import { chosenLang, t } from '../i18n';
import { Meter } from '../ui';
import { fitScene } from '../screen';

export class BootScene extends Phaser.Scene {
  private failed: string[] = [];

  constructor() {
    super('Boot');
  }

  preload() {
    fitScene(this);
    const text = label(this, W / 2, H / 2 - 64, t().boot.loading, 36, { color: TXT.paper });
    const bar = new Meter(this, W / 2, H / 2, 600, 26, { track: PAL.plum });
    this.load.on('progress', (p: number) => bar.set(p, false));
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      this.failed.push(file.key);
      console.warn(`[Angkringan Dash] Could not load ${file.key} (${file.src})`);
    });
    this.load.on('complete', () => {
      bar.container.destroy();
      text.destroy();
    });
    queueAssets(this);
  }

  create() {
    buildTextures(this);
    // A missing file shouldn't break the game: give it a soft placeholder instead of Phaser's green box.
    for (const key of this.failed) {
      if (this.textures.exists(key) || this.cache.audio.exists(key)) continue;
      if (!(SFX_KEYS as readonly string[]).includes(key)) {
        const g = this.make.graphics({}, false);
        g.fillStyle(PAL.well, 1);
        g.fillCircle(32, 32, 30);
        g.generateTexture(key, 64, 64);
        g.destroy();
      }
    }
    // First launch asks for a language before anything else.
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('uikit')) this.scene.start('UiKit');
    else this.scene.start(chosenLang() ? 'Title' : 'Language');
  }
}
