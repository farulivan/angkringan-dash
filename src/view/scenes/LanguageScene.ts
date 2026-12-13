import Phaser from 'phaser';
import { Diorama } from '../diorama';
import { DEPTH, TXT, W, label } from '../theme';
import { button, dimmer, frame, goTo } from '../ui';
import { logo } from '../deco';
import { LANGS, setLang, stringsFor } from '../i18n';
import { fitPanel, fitScene } from '../screen';

/**
 * First launch: pick a language before the title screen. Nothing is chosen yet, so the card
 * asks in both languages and each button names its language in that language.
 */
export class LanguageScene extends Phaser.Scene {
  constructor() {
    super('Language');
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(450, 18, 10, 30);
    this.input.enabled = true;
    new Diorama(this);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    root.add(dimmer(this, 0.45));

    // The same logo as the title's, over the card.
    const top = 70;
    const name = logo(this, W / 2, top, stringsFor('id').brand.logo, 720);
    root.add(name);

    // Nothing is chosen yet, so the frame asks in both languages and each button names its language in itself.
    const f = frame(this, W / 2, 620, 760, 400, { title: LANGS.map((l) => stringsFor(l).language.prompt).join(' · '), titleSize: 36 });
    root.add(f.container);
    LANGS.forEach((l, i) => {
      root.add(
        button(this, W / 2, f.body + 70 + i * 100, stringsFor(l).langName, () => {
          setLang(l);
          goTo(this, 'Title');
        }, { w: 460, h: 80, size: 32, variant: i === 0 ? 'primary' : 'secondary', icon: i === 0 ? 'ui_check' : undefined }),
      );
    });
    LANGS.forEach((l, i) => {
      root.add(label(this, W / 2, f.bottom - 76 + i * 30, stringsFor(l).language.later, 20, { color: TXT.faint, weight: '500' }));
    });
    // The name over the card counts as part of the panel when it grows on a phone.
    fitPanel(this, root, { top, bottom: f.bottom, left: Math.min(f.left, W / 2 - name.logoW / 2), right: Math.max(f.right, W / 2 + name.logoW / 2) });
  }
}
