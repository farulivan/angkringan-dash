import Phaser from 'phaser';
import { DEPTH, FLOAT, TXT, label, title } from '../theme';
import { button, card, chip, choice, goTo, placeRight, row, tag, type Button } from '../ui';
import { ribbon } from '../deco';
import { Run, type RunMode } from '../../sim/run';
import { CLASSIC_NIGHTS, type Difficulty } from '../../sim/content';
import { loadBest, loadRun, savedRunSummary, seen } from '../save';
import { howToTab, settingsTab } from '../menuTabs';
import { MENU, MenuSheet, type MenuPill, type MenuTab } from '../menu';
import { music } from '../music';
import { num, t } from '../i18n';
import { Diorama, TITLE_VIEW } from '../diorama';
import { fitScene, onResize } from '../screen';
import { safe, textScale, visible } from '../size';

/** The credits line: its centre's distance from the bottom edge. */
const CREDITS = { y: 24 };
/** From this Text size on (phones, small tablets) the logo leaves the buttons for the space over the stall. */
const COMPACT = 1.5;
/** The logo's width when it stands on its own. */
const LOGO_W = 640;
/**
 * The home's buttons, in a column as wide as the menu panel that replaces them: the main pill,
 * the others under it, and the gaps between.
 */
const HOME = { w: MENU.w, main: { w: 460, h: 96, size: 34 }, pill: { w: 400, h: 72 }, gap: 16, logoGap: 44 };

/**
 * The title: the stall on an ordinary evening, the logo, and a short column of buttons. The main
 * one continues the saved run, or starts a new one. The others open the menu panel on one thing
 * at a time (a new run, how to play, the settings), and its close pill or Esc brings the column
 * back.
 */
export class TitleScene extends Phaser.Scene {
  private compact = false;
  private home?: Phaser.GameObjects.Container;
  private homeH = 0;
  private logo?: Phaser.GameObjects.Container;
  private credits!: Phaser.GameObjects.Text;
  private main?: Button;
  private panel?: MenuSheet;

  constructor() {
    super('Title');
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(450, 18, 10, 30);
    this.input.enabled = true;
    this.input.mouse?.disableContextMenu();
    this.panel = undefined;
    // The stall on an ordinary evening: guests eating, a group in line, Rabbit at work. On a
    // screen wider than 16:9 it keeps to the left edge as the buttons keep to the right, so the
    // extra width opens up between them instead of as empty street on the left. Only the middle
    // table has diners: the others stand under the buttons, wide or square, so they stay empty
    // and the buttons read clearly.
    new Diorama(this, { view: TITLE_VIEW, frame: (s) => ({ z: 1, tx: safe(s).left, ty: 0 }), diners: [1] });

    // When the screen wants text so much larger than it has room for (a phone, a small tablet),
    // the logo moves over the stall and leaves the column short enough to grow.
    this.compact = textScale() >= COMPACT;
    this.logo = undefined;
    if (this.compact) {
      this.logo = this.add.container(0, 0).setDepth(DEPTH.hud);
      this.buildLogo(this.logo, LOGO_W);
    }
    this.buildHome();

    // The credits sit on the bottom edge, centred on the stall left of the buttons.
    this.credits = label(this, 0, 0, () => t().title.credits, 20, { color: FLOAT.paper, weight: '500', stroke: TXT.ink, strokeW: 4 }).setDepth(DEPTH.hud);
    this.place();
    onResize(this, () => this.place());

    // Enter presses the main button. This listener is added before any panel's, so it runs
    // first: while a panel is open the panel's own Enter handles the key.
    const enter = () => {
      if (!this.panel) this.main?.press();
    };
    this.input.keyboard?.on('keydown-ENTER', enter);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input.keyboard?.off('keydown-ENTER', enter));

    const m = music(this);
    m?.start();
    m?.setIntensity(0.18);
  }

  /** The column: the logo (unless it stands over the stall), the main pill, then the rest. */
  private buildHome() {
    const c = this.add.container(0, 0).setDepth(DEPTH.hud);
    this.home = c;
    const summary = savedRunSummary();
    const x = HOME.w / 2;
    let y = this.compact ? 0 : this.buildLogo(c, HOME.w) + HOME.logoGap;

    // A saved run continues where it was left: a won night that hasn't picked its perk yet
    // resumes at the perk choice, and its chip names the night after it.
    const night = summary ? summary.night + (summary.pickPerk ? 1 : 0) : 0;
    const resume = () => {
      const run = loadRun();
      if (run) goTo(this, run.results[run.night]?.passed ? 'Upgrade' : 'Shift', { run });
    };
    this.main = button(this, x, y + HOME.main.h / 2, () => (summary ? t().title.continue : t().title.play), summary ? resume : () => this.open('newRun'), {
      w: HOME.main.w,
      h: HOME.main.h,
      size: HOME.main.size,
      icon: 'ui_play',
      world: true,
    });
    c.add(this.main);
    y += HOME.main.h;
    if (summary) {
      const name = () => (night === 0 ? t().hud.tutorial : summary.mode === 'endless' ? t().intro.nightEndless(night) : t().hud.nightOf(night, CLASSIC_NIGHTS));
      const saved = chip(this, x, 0, name, { tone: 'paper', size: 22, world: true });
      saved.y = y + 14 + saved.chipH / 2;
      c.add(saved);
      y += 14 + saved.chipH;
    }
    y += HOME.gap + 12;

    // The rest, each named, under the main pill. A new run only needs its own button when
    // there's a saved one to continue; otherwise the main pill is it.
    const rest: [() => string, string, () => void][] = [
      ...(summary ? [[() => t().title.newRun, 'ui_retry', () => this.open('newRun')] as [() => string, string, () => void]] : []),
      [() => t().title.howToPlay, 'ui_help', () => this.open('howto')],
      [() => t().title.settings, 'ui_settings', () => this.open('settings')],
    ];
    for (const [text, icon, onClick] of rest) {
      // Paper, like the HUD's plates: plum would sink into the evening behind them.
      c.add(button(this, x, y + HOME.pill.h / 2, text, onClick, { w: HOME.pill.w, h: HOME.pill.h, icon, variant: 'paper', world: true }));
      y += HOME.pill.h + HOME.gap;
    }
    this.homeH = y - HOME.gap;
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 260 });
  }

  /** Lay the column, the logo over the stall and the credits out for this screen. */
  private place() {
    // A change of size or Text size that crosses the line lays the screen out again.
    if (textScale() >= COMPACT !== this.compact) {
      this.scene.restart();
      return;
    }
    const { k, x, y } = placeRight(HOME.w, this.homeH);
    this.home?.setScale(k).setPosition(x, y);
    const v = visible();
    const e = safe();
    const room = x - v.left - 2 * CREDITS.y;
    const kc = Math.min(k, room / (this.credits.width || 1));
    this.credits.setScale(kc).setPosition((v.left + x) / 2, e.bottom - CREDITS.y * kc);
    if (this.logo) {
      // Over the stall, centred left of the column along the top edge.
      const kl = Math.min(k, (x - e.left - 48) / LOGO_W);
      this.logo.setScale(kl).setPosition((e.left + x) / 2 - (kl * LOGO_W) / 2, e.top + 8 * kl);
    }
  }

  /** Swap the column for the menu panel on one tab. */
  private open(id: 'newRun' | 'howto' | 'settings') {
    if (this.panel) return;
    const close: MenuPill = { text: () => (id === 'howto' ? t().howTo.gotIt : t().settings.done), icon: 'ui_check', w: 260, onClick: () => this.close() };
    const tab = id === 'newRun' ? this.newRunTab() : id === 'howto' ? howToTab(this) : settingsTab(this);
    this.panel = new MenuSheet(this, { tabs: [tab], main: id === 'newRun' ? undefined : close, onBack: () => this.close(), depth: DEPTH.hud });
    const home = this.home;
    this.home = undefined;
    this.main = undefined;
    if (home) {
      home.each((o: Phaser.GameObjects.GameObject) => o.disableInteractive());
      this.tweens.add({ targets: home, alpha: 0, duration: 160, onComplete: () => home.destroy() });
    }
  }

  /** Back to the column. */
  private close() {
    if (!this.panel) return;
    this.panel.destroy();
    this.panel = undefined;
    this.buildHome();
    this.place();
  }

  /**
   * The kettle and the two words of the name, flat honey with an ink edge, and the tagline, centred
   * in `w`. Returns where it ends. It stands over the stall, so the tagline gets the world's shadow.
   */
  private buildLogo(c: Phaser.GameObjects.Container, w: number): number {
    const y = 128;
    const cx = w / 2;
    // The kettle bobs as if the water is on the boil, with steam curling off the spout.
    const kettle = this.add.image(0, y, 'logo').setScale(0.5);
    this.tweens.add({ targets: kettle, y: y - 6, angle: { from: -2, to: 2 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const words = t().brand.logo.map((word, i) => title(this, 0, y - 42 + i * 84, word, 84, { align: 'left', color: FLOAT.honey, stroke: TXT.ink, strokeW: 10 }));
    // Kettle and words centred together, shrunk if a long name would run past the column.
    const wordsW = Math.max(...words.map((wd) => wd.width));
    const fit = Math.min(1, (w - 60 - kettle.displayWidth - 18) / wordsW);
    words.forEach((wd) => wd.setScale(fit));
    const total = kettle.displayWidth + 18 + wordsW * fit;
    kettle.x = cx - total / 2 + kettle.displayWidth / 2;
    words.forEach((wd) => (wd.x = kettle.x + kettle.displayWidth / 2 + 18));
    const steam = this.add.particles(kettle.x + 30, y - 54, 'puff', {
      x: { min: -6, max: 6 },
      speedY: { min: -40, max: -24 },
      speedX: { min: 4, max: 14 },
      lifespan: 1500,
      scale: { start: 0.26, end: 0.7 },
      alpha: { start: 0.45, end: 0 },
      frequency: 260,
    });
    const tagline = chip(this, cx, y + 106, () => t().brand.tagline, { tone: 'paper', size: 22, world: true });
    // Steam first, so it curls up behind the kettle.
    c.add([steam, kettle, ...words, tagline]);
    return y + 106 + tagline.chipH / 2;
  }

  /**
   * A new run: the two kinds of run as rows. The picked row's card sits below them, with what it
   * is, the difficulty, the record so far and, when a run is saved, that this one replaces it.
   * Back returns to the column and Start begins the run.
   */
  private newRunTab(): MenuTab {
    const best = loadBest();
    const saved = savedRunSummary() !== null;
    let pick: RunMode = 'classic';
    let difficulty: Difficulty = 'normal';
    // Each row: its icon, its name, its record (as the row's value and the card's tag), its card.
    const rows: Record<RunMode, { icon: string; name: () => string; desc: () => string; value?: string; valueIcon: string }> = {
      classic: {
        icon: 'logo',
        name: () => t().newRun.classic,
        desc: () => t().newRun.classicDesc(CLASSIC_NIGHTS),
        value: best.nights > 0 ? num(best.stars) : undefined,
        valueIcon: 'star',
      },
      endless: {
        icon: 'event_rush',
        name: () => t().newRun.endless,
        desc: () => t().newRun.endlessDesc,
        value: best.endless > 0 ? num(best.endless) : undefined,
        valueIcon: 'event_moon',
      },
    };
    // A classic run opens with the tutorial until the player has been through it once.
    const start = () => goTo(this, 'Shift', { run: new Run({ mode: pick, difficulty, tutorial: !seen('tutorial') }) });
    return {
      id: 'newRun',
      icon: 'ui_play',
      head: () => t().newRun.title,
      build: (b) => {
        const rowH = 62;
        let y = b.top;
        for (const id of ['classic', 'endless'] as RunMode[]) {
          const r = rows[id];
          b.c.add(
            row(this, MENU.w / 2, y + rowH / 2, r.name(), {
              w: b.w,
              h: rowH,
              icon: r.icon,
              value: r.value,
              valueIcon: r.value ? r.valueIcon : undefined,
              selected: id === pick,
              onClick: () => {
                if (pick === id) return;
                pick = id;
                b.rebuild();
              },
            }),
          );
          y += rowH + 8;
        }

        // The picked row's card, its ribbon on the top edge.
        const r = rows[pick];
        const top = y + 34;
        const record = pick === 'classic' ? (best.nights > 0 ? t().title.bestRun(num(best.nights), CLASSIC_NIGHTS, num(best.stars), num(best.coins)) : t().title.noRecords) : best.endless > 0 ? t().title.endlessRecord(best.endless, num(best.endless)) : null;
        const inner = b.w - 64;
        const parts: Phaser.GameObjects.GameObject[] = [];
        let cy = top + 46;
        const desc = label(this, MENU.w / 2, 0, r.desc(), 22, { weight: '500', wrap: inner, lineSpacing: 2 });
        desc.setY(cy + desc.height / 2);
        parts.push(desc);
        cy += desc.height + 14;
        const diffDesc = label(this, MENU.w / 2, cy + 50 + 10 + 12, t().difficulty[difficulty].desc, 20, { color: TXT.soft, weight: '500', wrap: inner });
        const pickDiff = choice(this, MENU.w / 2, cy + 25, (['relaxed', 'normal'] as Difficulty[]).map((id) => ({ id, text: () => t().difficulty[id].name })), difficulty, (id) => {
          difficulty = id;
          diffDesc.setText(t().difficulty[difficulty].desc);
        }, { w: 220, h: 50, gap: 12, size: 24 });
        parts.push(pickDiff, diffDesc);
        cy += 50 + 10 + 24 + 10;
        if (record) {
          const rec = label(this, MENU.w / 2, 0, record, 20, { color: TXT.soft, weight: '600', wrap: inner });
          rec.setY(cy + rec.height / 2);
          parts.push(rec);
          cy += rec.height;
        }
        if (saved) {
          const note = label(this, MENU.w / 2, 0, t().newRun.replaces, 20, { color: TXT.coral, weight: '600', wrap: inner });
          note.setY(cy + 12 + note.height / 2);
          parts.push(note);
          cy += 12 + note.height;
        }
        const bottom = Math.min(b.bottom + 4, cy + 26);
        b.c.add(card(this, MENU.w / 2, (top + bottom) / 2, b.w, bottom - top, 'card'));
        b.c.add(ribbon(this, MENU.w / 2, top, r.name(), { size: 30, minW: 180 }));
        b.c.add(parts);
        if (r.value) {
          // On the card's corner, kept inside the panel's stitch.
          const tg = tag(this, 0, top - 4, r.value, { icon: r.valueIcon, size: 26 });
          tg.x = b.right - 10 - tg.tagW / 2;
          b.c.add(tg);
        }
        b.pills({ text: () => t().title.back, icon: 'ui_home', onClick: () => this.close() }, { text: () => t().newRun.start, icon: 'ui_play', onClick: start, w: 300 });
      },
    };
  }
}
