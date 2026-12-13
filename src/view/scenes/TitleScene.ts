import Phaser from 'phaser';
import { DEPTH, FLOAT, TXT, label, title } from '../theme';
import { card, chip, choice, goTo, row, tag } from '../ui';
import { ribbon } from '../deco';
import { Run, type RunMode } from '../../sim/run';
import { CLASSIC_NIGHTS, type Difficulty } from '../../sim/content';
import { loadBest, loadRun, savedRunSummary, seen } from '../save';
import { howToTab, settingsTab } from '../overlays';
import { MENU, MenuSheet, type MenuTab } from '../menu';
import { music } from '../music';
import { num, t } from '../i18n';
import { Diorama, TITLE_VIEW } from '../diorama';
import { fitScene, onResize } from '../screen';
import { safe, textScale, visible } from '../size';

/** The credits line: its centre's distance from the bottom edge. */
const CREDITS = { y: 24 };
/** From this Text size on (phones, small tablets) the logo leaves the sheet for the space over the stall. */
const COMPACT = 1.5;
/** The logo's width when it stands on its own. */
const LOGO_W = 640;

type Pick = 'continue' | RunMode;

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(450, 18, 10, 30);
    this.input.enabled = true;
    this.input.mouse?.disableContextMenu();
    // The stall on an ordinary evening: guests eating, a group in line, Rabbit at work. On a
    // screen wider than 16:9 it keeps to the left edge as the sheet keeps to the right, so the
    // extra width opens up between them instead of as empty street on the left.
    new Diorama(this, { view: TITLE_VIEW, frame: (s) => ({ z: 1, tx: safe(s).left, ty: 0 }) });

    // The menu: a sheet down the right edge with three tabs. The logo heads it, unless the screen
    // wants text so much larger than it has room for (a phone, a small tablet) that the logo moves
    // over the stall and leaves the sheet short enough to grow.
    const compact = textScale() >= COMPACT;
    const menu = new MenuSheet(this, {
      tabs: [this.playTab(), howToTab(this), settingsTab(this)],
      header: compact ? undefined : (c, w) => this.buildLogo(c, w),
      depth: DEPTH.hud,
    });
    const logo = compact ? this.add.container(0, 0).setDepth(DEPTH.hud) : null;
    if (logo) this.buildLogo(logo, LOGO_W, true);

    // The credits sit on the bottom edge, centred on the stall left of the sheet.
    const credits = label(this, 0, 0, () => t().title.credits, 20, { color: FLOAT.paper, weight: '500', stroke: TXT.ink, strokeW: 4 }).setDepth(DEPTH.hud);
    const place = () => {
      // A change of size or Text size that crosses the line lays the screen out again.
      if (textScale() >= COMPACT !== compact) {
        this.scene.restart();
        return;
      }
      const v = visible();
      const e = safe();
      const room = menu.sheet.left - v.left - 2 * CREDITS.y;
      const k = Math.min(menu.sheet.scale, room / (credits.width || 1));
      credits.setScale(k).setPosition((v.left + menu.sheet.left) / 2, e.bottom - CREDITS.y * k);
      if (logo) {
        // Over the stall, centred left of the sheet along the top edge.
        const kl = Math.min(menu.sheet.scale, (menu.sheet.left - e.left - 48) / LOGO_W);
        logo.setScale(kl).setPosition((e.left + menu.sheet.left) / 2 - (kl * LOGO_W) / 2, e.top + 8 * kl);
      }
    };
    place();
    menu.sheet.onPlace(place);
    onResize(this, place);

    const m = music(this);
    m?.start();
    m?.setIntensity(0.18);
  }

  /**
   * The kettle and the two words of the name, flat honey with an ink edge, and the tagline, centred
   * in `w`. Returns where it ends. Over the stall the tagline gets the world's shadow.
   */
  private buildLogo(c: Phaser.GameObjects.Container, w: number, overWorld = false): number {
    const y = 128;
    const cx = w / 2;
    // The kettle bobs as if the water is on the boil, with steam curling off the spout.
    const kettle = this.add.image(0, y, 'logo').setScale(0.5);
    this.tweens.add({ targets: kettle, y: y - 6, angle: { from: -2, to: 2 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const words = t().brand.logo.map((word, i) => title(this, 0, y - 42 + i * 84, word, 84, { align: 'left', color: FLOAT.honey, stroke: TXT.ink, strokeW: 10 }));
    // Kettle and words centred together on the sheet, shrunk if a long name would run off it.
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
    const tagline = chip(this, cx, y + 106, () => t().brand.tagline, overWorld ? { tone: 'paper', size: 22, outline: true } : { tone: 'deep', size: 22 });
    // Steam first, so it curls up behind the kettle.
    c.add([steam, kettle, ...words, tagline]);
    return y + 106 + tagline.chipH / 2;
  }

  /**
   * Play: the saved run and the two kinds of run as rows. The picked row's card sits below them,
   * with what it is, the difficulty for a new run, and the record so far; the main pill starts it.
   */
  private playTab(): MenuTab {
    const summary = savedRunSummary();
    const best = loadBest();
    const saved = summary ? loadRun() : null;
    // A won night that hasn't picked its perk yet continues with the next night.
    const night = summary ? summary.night + (summary.pickPerk ? 1 : 0) : 0;
    let pick: Pick = summary ? 'continue' : 'classic';
    let difficulty: Difficulty = 'normal';
    const nightName = () => (night === 0 ? t().hud.tutorial : summary?.mode === 'endless' ? t().hud.night(night) : t().hud.nightOf(night, CLASSIC_NIGHTS));
    const continueText = () =>
      night === 0 ? t().title.continueTutorial : summary?.mode === 'endless' ? t().title.continueEndless(night) : t().title.continueClassic(night, CLASSIC_NIGHTS);
    // Each row: its icon, its name, its record (as the row's value and the card's tag), its card.
    const rows: Record<Pick, { icon: string; text: () => string; name: () => string; desc: () => string; value?: string; valueIcon?: string }> = {
      continue: { icon: 'ui_play', text: continueText, name: nightName, desc: () => t().pause.saved, value: saved ? num(saved.totalCoins) : undefined, valueIcon: 'coin' },
      classic: {
        icon: 'logo',
        text: () => t().newRun.classic,
        name: () => t().newRun.classic,
        desc: () => t().newRun.classicDesc(CLASSIC_NIGHTS),
        value: best.nights > 0 ? num(best.stars) : undefined,
        valueIcon: 'star',
      },
      endless: {
        icon: 'event_rush',
        text: () => t().newRun.endless,
        name: () => t().newRun.endless,
        desc: () => t().newRun.endlessDesc,
        value: best.endless > 0 ? num(best.endless) : undefined,
        valueIcon: 'event_moon',
      },
    };
    const start = () => {
      if (pick === 'continue') {
        const run = loadRun();
        // A won night that hasn't picked its perk yet resumes at the perk choice.
        if (run) goTo(this, run.results[run.night]?.passed ? 'Upgrade' : 'Shift', { run });
        return;
      }
      // A classic run opens with the tutorial until the player has been through it once.
      goTo(this, 'Shift', { run: new Run({ mode: pick, difficulty, tutorial: !seen('tutorial') }) });
    };
    return {
      id: 'play',
      icon: 'ui_play',
      head: () => t().title.pitch(CLASSIC_NIGHTS),
      build: (b) => {
        const ids: Pick[] = summary ? ['continue', 'classic', 'endless'] : ['classic', 'endless'];
        const rowH = 62;
        let y = b.top;
        for (const id of ids) {
          const r = rows[id];
          const rw = row(this, MENU.w / 2, y + rowH / 2, r.text(), {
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
          });
          b.c.add(rw);
          y += rowH + 8;
        }

        // The picked row's card, its ribbon on the top edge.
        const r = rows[pick];
        const top = y + 34;
        const fresh = pick !== 'continue';
        const record = pick === 'classic' ? (best.nights > 0 ? t().title.bestRun(num(best.nights), CLASSIC_NIGHTS, num(best.stars), num(best.coins)) : t().title.noRecords) : pick === 'endless' && best.endless > 0 ? t().title.endlessRecord(best.endless, num(best.endless)) : null;
        const inner = b.w - 64;
        const parts: Phaser.GameObjects.GameObject[] = [];
        let cy = top + 46;
        const desc = label(this, MENU.w / 2, 0, r.desc(), 22, { weight: '500', wrap: inner, lineSpacing: 2 });
        desc.setY(cy + desc.height / 2);
        parts.push(desc);
        cy += desc.height + 14;
        if (fresh) {
          const diffDesc = label(this, MENU.w / 2, cy + 50 + 10 + 12, t().difficulty[difficulty].desc, 20, { color: TXT.soft, weight: '500', wrap: inner });
          const pickDiff = choice(this, MENU.w / 2, cy + 25, (['relaxed', 'normal'] as Difficulty[]).map((id) => ({ id, text: () => t().difficulty[id].name })), difficulty, (id) => {
            difficulty = id;
            diffDesc.setText(t().difficulty[difficulty].desc);
          }, { w: 220, h: 50, gap: 12, size: 24 });
          parts.push(pickDiff, diffDesc);
          cy += 50 + 10 + 24 + 10;
        }
        if (record) {
          const rec = label(this, MENU.w / 2, 0, record, 20, { color: TXT.soft, weight: '600', wrap: inner });
          rec.setY(cy + rec.height / 2);
          parts.push(rec);
          cy += rec.height;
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
        b.pills(undefined, { text: () => (pick === 'continue' ? t().pause.resume : t().newRun.start), icon: 'ui_play', onClick: start, w: 300 });
      },
    };
  }
}
