import Phaser from 'phaser';
import { DEPTH, FLOAT, H, PAL, TXT, W, css, label, title } from '../theme';
import { bake } from '../paint';
import { button, chip, choice, goTo, iconWell, tile, type Tile } from '../ui';
import { Run, type RunMode } from '../../sim/run';
import { CLASSIC_NIGHTS, type Difficulty } from '../../sim/content';
import { loadBest, loadRun, savedRunSummary, seen } from '../save';
import { modal, openHowToPlay, openSettings } from '../overlays';
import { music } from '../music';
import { sfx } from '../audio';
import { num, t } from '../i18n';
import { Diorama, TITLE_VIEW } from '../diorama';
import { fitScene, onResize } from '../screen';
import { safe, textScale, visible } from '../size';

/** The right-hand column: the logo heads it, the menu stacks under it, the stall stays in view. */
const COL = { x: 1590, logoY: 132, menuY: 380, w: 460 };
/** The column never takes more than this share of the screen's width, so the stall stays the picture. */
const COL_SHARE = 0.4;
/** The credits line: its centre's distance from the bottom edge, and the band it keeps clear. */
const CREDITS = { y: 24, band: 48 };

export class TitleScene extends Phaser.Scene {
  /** The logo and the menu, kept as one so the column can follow the screen's right edge. */
  private col!: Phaser.GameObjects.Container;

  constructor() {
    super('Title');
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(450, 18, 10, 30);
    this.input.enabled = true;
    this.input.mouse?.disableContextMenu();
    // The stall on an ordinary evening: guests eating, a group in line, Rabbit at work. On a
    // screen wider than 16:9 it keeps to the left edge as the column keeps to the right, so the
    // extra width opens up between them instead of as empty street on the left.
    new Diorama(this, { view: TITLE_VIEW, frame: (s) => ({ z: 1, tx: safe(s).left, ty: 0 }) });
    // A soft night shade on the right, so the column reads over the busy stall.
    const shade = bake(this, 'title:shade', 760, 8, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 760, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, css(PAL.night));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 760, 8);
    });
    const shadeImg = this.add.image(W, H / 2, shade).setOrigin(1, 0.5).setAlpha(0.55).setDepth(DEPTH.hud - 5);

    this.col = this.add.container(0, 0).setDepth(DEPTH.hud);
    this.buildLogo();
    this.buildMenu();

    const credits = label(this, W / 2, H - CREDITS.y, () => t().title.credits, 20, { color: FLOAT.paper, weight: '500', stroke: TXT.ink, strokeW: 4 }).setDepth(DEPTH.hud);

    // The column grows with the screen's text size as far as the height allows, keeps to the top
    // right corner clear of a notch, and the shade follows its left edge. The credits grow with it
    // on the bottom edge.
    const box = this.colBox();
    const margin = { top: box.top, right: W - box.right };
    const place = () => {
      const v = visible();
      const e = safe();
      const fitH = (e.bottom - e.top - margin.top) / (box.height + CREDITS.band);
      const fitW = Math.max(1, (COL_SHARE * (v.right - v.left)) / box.width);
      const k = Math.min(textScale(), fitH, fitW);
      this.col.setScale(k).setPosition(e.right - margin.right - k * box.right, e.top + margin.top - k * box.top);
      const left = this.col.x + k * box.left;
      shadeImg.setPosition(v.right, (v.top + v.bottom) / 2).setDisplaySize(v.right - left + 160, v.bottom - v.top);
      const kc = Math.min(k, (v.right - v.left - 2 * CREDITS.y) / (credits.width || 1));
      credits.setScale(kc).setY(e.bottom - CREDITS.y * kc);
    };
    place();
    onResize(this, place);

    const m = music(this);
    m?.start();
    m?.setIntensity(0.18);
  }

  /** The column's extent at design size, steam left out: the box `place` fits to the screen. */
  private colBox(): Phaser.Geom.Rectangle {
    const parts = this.col.list.filter((o) => !(o instanceof Phaser.GameObjects.Particles.ParticleEmitter));
    const boxes = parts.map((o) => (o as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.GetBounds).getBounds());
    return boxes.reduce((a, b) => Phaser.Geom.Rectangle.Union(a, b, a), Phaser.Geom.Rectangle.Clone(boxes[0]));
  }

  /** The kettle and the two words of the name, flat honey with an ink edge, and the tagline. */
  private buildLogo() {
    const y = COL.logoY;
    // The kettle bobs as if the water is on the boil, with steam curling off the spout.
    const kettle = this.add.image(0, y, 'logo').setScale(0.5);
    this.tweens.add({ targets: kettle, y: y - 6, angle: { from: -2, to: 2 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const words = t().brand.logo.map((word, i) => title(this, 0, y - 42 + i * 84, word, 84, { align: 'left', color: FLOAT.honey, stroke: TXT.ink, strokeW: 10 }));
    // Kettle and words centred together on the column, shrunk if a long name would leave the screen.
    const wordsW = Math.max(...words.map((w) => w.width));
    const fit = Math.min(1, (W - 40 - (COL.x - COL.w / 2 + kettle.displayWidth + 18)) / wordsW);
    words.forEach((w) => w.setScale(fit));
    const total = kettle.displayWidth + 18 + wordsW * fit;
    kettle.x = COL.x - total / 2 + kettle.displayWidth / 2;
    words.forEach((w) => (w.x = kettle.x + kettle.displayWidth / 2 + 18));
    const steam = this.add.particles(kettle.x + 30, y - 54, 'puff', {
      x: { min: -6, max: 6 },
      speedY: { min: -40, max: -24 },
      speedX: { min: 4, max: 14 },
      lifespan: 1500,
      scale: { start: 0.26, end: 0.7 },
      alpha: { start: 0.45, end: 0 },
      frequency: 260,
    });
    const tagline = chip(this, COL.x, y + 104, () => t().brand.tagline, { tone: 'paper', outline: true, size: 22 });
    // Steam first, so it curls up behind the kettle.
    this.col.add([steam, kettle, ...words, tagline]);
  }

  /** The menu: stacked buttons with nothing behind them, the main action in honey. */
  private buildMenu() {
    const best = loadBest();
    const summary = savedRunSummary();
    const items: { text: () => string; icon?: string; variant?: 'primary' | 'secondary'; onClick: () => void }[] = [];
    if (summary) {
      // A won night that hasn't picked its perk yet continues with the next night.
      const night = summary.night + (summary.pickPerk ? 1 : 0);
      items.push({
        text: () =>
          night === 0 ? t().title.continueTutorial : summary.mode === 'endless' ? t().title.continueEndless(night) : t().title.continueClassic(night, CLASSIC_NIGHTS),
        icon: 'ui_play',
        onClick: () => {
          const run = loadRun();
          // A won night that hasn't picked its perk yet resumes at the perk choice.
          if (run) goTo(this, run.results[run.night]?.passed ? 'Upgrade' : 'Shift', { run });
        },
      });
    }
    items.push({
      text: () => (summary ? t().title.newRun : t().title.open),
      icon: summary ? undefined : 'ui_play',
      variant: summary ? 'secondary' : 'primary',
      onClick: () => this.newRun(),
    });
    items.push({ text: () => t().title.howToPlay, variant: 'secondary', onClick: () => openHowToPlay(this) });
    items.push({ text: () => t().title.settings, icon: 'ui_settings', variant: 'secondary', onClick: () => openSettings(this) });

    this.col.add(chip(this, COL.x, COL.menuY - 64, () => t().title.pitch(CLASSIC_NIGHTS), { tone: 'lilac', size: 22, icon: 'logo' }));
    items.forEach((it, i) => {
      this.col.add(button(this, COL.x, COL.menuY + i * 100, it.text, it.onClick, { w: COL.w, h: 80, variant: it.variant ?? 'primary', icon: it.icon }));
    });
    const records: (() => string)[] = [];
    if (best.nights > 0) records.push(() => t().title.bestRun(num(best.nights), CLASSIC_NIGHTS, num(best.stars), num(best.coins)));
    if (best.endless > 0) records.push(() => t().title.endlessRecord(best.endless, num(best.endless)));
    const ry = COL.menuY + items.length * 100 + 10;
    if (records.length) {
      records.forEach((r, i) => this.col.add(chip(this, COL.x, ry + i * 52, r, { tone: 'honey', icon: 'star', size: 20, outline: true })));
    } else {
      this.col.add(chip(this, COL.x, ry, () => t().title.noRecords, { tone: 'paper', size: 20, outline: true }));
    }
  }

  /** Classic or endless, relaxed or normal, then start. */
  private newRun() {
    const m = modal(this, 1060, 620, () => t().newRun.title);
    const c = m.container;
    let mode: RunMode = 'classic';
    let difficulty: Difficulty = 'normal';
    const tiles: { id: RunMode; t: Tile }[] = [];
    const modes: [RunMode, () => string, () => string, string][] = [
      ['classic', () => t().newRun.classic, () => t().newRun.classicDesc(CLASSIC_NIGHTS), 'logo'],
      ['endless', () => t().newRun.endless, () => t().newRun.endlessDesc, 'event_rush'],
    ];
    const tileW = 440;
    const tileH = 260;
    const ty = m.body + 10 + tileH / 2;
    modes.forEach(([id, name, desc, icon], i) => {
      const x = W / 2 + (i === 0 ? -1 : 1) * (tileW / 2 + 16);
      const tl = tile(this, x, ty, tileW, tileH, {
        selected: id === mode,
        onClick: () => {
          mode = id;
          sfx(this, 'click');
          tiles.forEach((o) => o.t.setSelected(o.id === mode));
        },
      });
      tl.add(iconWell(this, 0, -tileH / 2 + 62, icon, 84));
      tl.add(title(this, 0, -tileH / 2 + 136, name, 36));
      tl.add(label(this, 0, -tileH / 2 + 196, desc, 22, { color: TXT.soft, weight: '500', wrap: tileW - 60 }));
      tiles.push({ id, t: tl });
      c.add(tl);
    });

    const dy = ty + tileH / 2 + 44;
    c.add(label(this, W / 2, dy, () => t().newRun.difficulty, 24, { color: TXT.soft }));
    const diffDesc = label(this, W / 2, dy + 128, () => t().difficulty[difficulty].desc, 22, { color: TXT.soft, weight: '500', wrap: 800 });
    c.add(
      choice(this, W / 2, dy + 62, (['relaxed', 'normal'] as Difficulty[]).map((id) => ({ id, text: () => t().difficulty[id].name })), difficulty, (id) => {
        difficulty = id;
        diffDesc.setText(t().difficulty[difficulty].desc);
      }, { w: 260, h: 70 }),
    );
    c.add(diffDesc);
    c.add(
      button(this, W / 2, m.bottom, () => t().newRun.start, () => {
        // A classic run opens with the tutorial until the player has been through it once.
        goTo(this, 'Shift', { run: new Run({ mode, difficulty, tutorial: !seen('tutorial') }) });
      }, { w: 380, icon: 'ui_play' }),
    );
  }
}

