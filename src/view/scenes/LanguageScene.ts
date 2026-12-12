import Phaser from 'phaser';
import { Diorama } from '../diorama';
import { DEPTH, FLOAT, TXT, W, label, title } from '../theme';
import { button, dimmer, frame, goTo } from '../ui';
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

    const brand = stringsFor('id').brand;
    // The kettle and the name are centred together, whatever the name's length.
    const kettle = this.add.image(0, 210, 'logo').setScale(0.5);
    const name = title(this, 0, 210, brand.name, 92, { align: 'left', color: FLOAT.honey, stroke: TXT.ink, strokeW: 10 });
    const gap = 26;
    const left = W / 2 - (kettle.displayWidth + gap + name.width) / 2;
    kettle.x = left + kettle.displayWidth / 2;
    name.x = left + kettle.displayWidth + gap;
    root.add([kettle, name]);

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
    fitPanel(this, root, { top: 210 - kettle.displayHeight / 2, bottom: f.bottom, left: Math.min(f.left, left), right: Math.max(f.right, name.x + name.width) });
  }
}
