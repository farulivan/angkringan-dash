import Phaser from 'phaser';
import { Diorama } from '../diorama';
import { DEPTH, TXT, label, title } from '../theme';
import { PLATES, card, chip, dimmer, fitImage, goTo, iconWell, row, tag } from '../ui';
import { ribbon } from '../deco';
import { MENU, MenuSheet, type TabBody } from '../menu';
import { NightRoad } from '../road';
import { fitScene, onResize } from '../screen';
import { safe } from '../size';
import { sfx } from '../audio';
import { music } from '../music';
import { saveRun } from '../save';
import type { Run } from '../../sim/run';
import { UPGRADES, type PerkId, type UpgradeDef } from '../../sim/content';
import { num, t } from '../i18n';

/**
 * The card over the stall on the left: its width at design size (narrower where the panel leaves
 * little room, as on a tablet), its padding, and its gap from the panel and the screen's edges.
 */
const NIGHT = { w: 1040, narrow: 620, pad: 40, margin: 36 };

/**
 * Between nights. On the left, over the stall: the night just cleared, the run so far, the road
 * with tomorrow's unlocks lit up (where there's room) and the perks already taken. On the right, the menu panel with
 * three perks as rows and the picked one's card under them; Next night takes it. Pressing 1 to 3
 * takes a perk at once.
 */
export class UpgradeScene extends Phaser.Scene {
  private run!: Run;
  private picked = false;
  private offer: UpgradeDef[] = [];
  private sel = 0;
  private rebuild?: () => void;

  constructor() {
    super('Upgrade');
  }

  init(data: { run: Run }) {
    this.run = data.run;
    this.picked = false;
    this.offer = [];
    this.sel = 0;
    this.rebuild = undefined;
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(350, 18, 10, 30);
    this.input.enabled = true;
    // The run's own stall carries on behind the perk choice, dimmed.
    new Diorama(this, { place: this.run.place, build: this.run.stall() });
    const m = music(this);
    m?.play(this.run.place.id);
    m?.setIntensity(0.2);
    this.add.container(0, 0).setDepth(DEPTH.overlay).add(dimmer(this, 0.4));

    this.offer = this.run.offerPerks(3);
    const menu = new MenuSheet(this, {
      tabs: [{ id: 'pick', icon: 'ui_next', head: () => t().upgrade.pick, build: (b) => this.buildPick(b) }],
      depth: DEPTH.overlay,
      bodyH: 470,
    });

    // The full card when it can be drawn near the panel's scale; otherwise the narrow one without
    // the road (the report just before showed it), so its text stays as readable as the panel's.
    let night: { c: Phaser.GameObjects.Container; w: number; h: number } | undefined;
    const place = () => {
      const e = safe();
      const room = menu.sheet.left - e.left - NIGHT.margin * 2;
      const narrow = room / NIGHT.w < menu.sheet.scale * 0.8;
      if (!night || (night.w === NIGHT.narrow) !== narrow) {
        night?.c.destroy();
        night = this.buildNight(narrow);
      }
      const k = Math.min(menu.sheet.scale, room / night.w, (e.bottom - e.top - NIGHT.margin * 2) / night.h);
      night.c.setScale(k).setPosition((e.left + menu.sheet.left) / 2 - (night.w * k) / 2, (e.top + e.bottom) / 2 - (night.h * k) / 2);
    };
    place();
    menu.sheet.onPlace(place);
    onResize(this, place);
    if (night) {
      night.c.setAlpha(0);
      this.tweens.add({ targets: night.c, alpha: 1, duration: 300 });
    }

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < this.offer.length) this.pick(i);
    });
  }

  /** The night's card, laid out from (0, 0) at design size. */
  private buildNight(narrow: boolean) {
    const run = this.run;
    const c = this.add.container(0, 0).setDepth(DEPTH.overlay + 2);
    const W = narrow ? NIGHT.narrow : NIGHT.w;
    const inner = W - NIGHT.pad * 2;
    const parts: Phaser.GameObjects.GameObject[] = [];

    // The night's stars, the middle one larger.
    const stars = run.results[run.night]?.stars ?? 1;
    let y = 84;
    for (let i = 0; i < 3; i++) {
      const s = fitImage(this.add.image(W / 2 + (i - 1) * 64, y - (i === 1 ? 6 : 0), i < stars ? 'star' : 'star_empty'), i === 1 ? 60 : 50);
      parts.push(s);
      if (i < stars) {
        const sc = s.scale;
        s.setScale(0);
        this.tweens.add({ targets: s, scale: sc, duration: 380, delay: 200 + i * 160, ease: 'Back.easeOut' });
      }
    }

    // The run so far.
    y += 66;
    const coins = chip(this, 0, y, t().upgrade.totalCoins(num(run.totalCoins)), { icon: 'coin', tone: 'honey', size: 22 });
    const starsChip = chip(this, 0, y, t().upgrade.totalStars(run.totalStars), { icon: 'star', tone: 'honey', size: 22 });
    const both = coins.chipW + 14 + starsChip.chipW;
    coins.x = W / 2 - both / 2 + coins.chipW / 2;
    starsChip.x = coins.x + coins.chipW / 2 + 14 + starsChip.chipW / 2;
    parts.push(coins, starsChip);

    // The road in a well, tomorrow's unlocks drawn larger.
    y += 40;
    let road: NightRoad | undefined;
    if (!narrow) {
      road = new NightRoad(this, W / 2, y + 16, run, { width: inner - 40, current: run.night, focus: run.night + 1 });
      const wellH = road.height + 28;
      parts.push(card(this, W / 2, y + wellH / 2, inner, wellH, 'well'), road.container);
      y += wellH;
    }
    y += 34;

    // The perks already taken, as chips that wrap onto more lines when there are many.
    if (run.perks.length) {
      const counts = new Map<PerkId, number>();
      for (const id of run.perks) counts.set(id, (counts.get(id) ?? 0) + 1);
      parts.push(label(this, NIGHT.pad, y, t().upgrade.yourPerks, 22, { color: TXT.soft, align: 'left' }));
      y += 40;
      let x = NIGHT.pad;
      for (const [id, n] of counts) {
        const u = UPGRADES[id];
        const ch = chip(this, 0, y, n > 1 ? `${t().perk[u.id].name} ×${n}` : t().perk[u.id].name, { icon: u.icon, tone: 'well', size: 20 });
        if (x + ch.chipW > W - NIGHT.pad && x > NIGHT.pad) {
          x = NIGHT.pad;
          y += 46;
          ch.y = y;
        }
        ch.x = x + ch.chipW / 2;
        x += ch.chipW + 10;
        parts.push(ch);
      }
      y += 18;
    }
    const h = y + NIGHT.pad;
    c.add(card(this, W / 2, h / 2, W, h, 'world'));
    c.add(parts);
    c.add(ribbon(this, W / 2, 0, t().upgrade.cleared(run.night), { size: 34, minW: 260 }));
    c.once('destroy', () => road?.destroy());
    return { c, w: W, h };
  }

  /** The panel's body: the perks as rows, then the picked one's card. */
  private buildPick(b: TabBody) {
    this.rebuild = b.rebuild;
    if (!this.offer.length) {
      // Every perk is maxed out (only possible deep into endless).
      const mid = (b.top + b.bottom) / 2;
      b.c.add(title(this, MENU.w / 2, mid - 40, t().upgrade.maxed, 34, { wrap: b.w }));
      b.c.add(label(this, MENU.w / 2, mid + 30, t().upgrade.maxedSub, 22, { color: TXT.soft, weight: '500', wrap: b.w - 40 }));
      b.pills(undefined, { text: () => t().upgrade.nextNight, icon: 'ui_next', onClick: () => this.continueRun() });
      return;
    }
    const rowH = 72;
    let y = b.top;
    this.offer.forEach((perk, i) => {
      const stacks = this.run.stacksOf(perk.id);
      const r = row(this, MENU.w / 2, y + rowH / 2, () => t().perk[perk.id].name, {
        w: b.w,
        h: rowH,
        icon: perk.icon,
        count: stacks ? `×${stacks}` : undefined,
        key: `${i + 1}`,
        size: 26,
        selected: i === this.sel,
        onClick: () => {
          if (this.picked || this.sel === i) return;
          this.sel = i;
          b.rebuild();
        },
      });
      b.c.add(r);
      y += rowH + 10;
    });

    // The picked perk's card: its name on the ribbon, its picture, what it does.
    const perk = this.offer[this.sel];
    const text = t().perk[perk.id];
    const stacks = this.run.stacksOf(perk.id);
    const top = y + 30;
    const bottom = b.bottom + 4;
    const well = 116;
    const textX = b.left + 28 + well + 24;
    const wrap = b.right - 28 - textX;
    const desc = label(this, textX, 0, text.desc, 23, { weight: '500', wrap, align: 'left', lineSpacing: 2 });
    const status = stacks ? chip(this, 0, 0, t().upgrade.owned(stacks, perk.max), { tone: 'lilac', size: 20 }) : null;
    const textH = desc.height + (status ? 14 + status.chipH : 0);
    const cy = (top + 20 + bottom) / 2;
    desc.setY(cy - textH / 2 + desc.height / 2);
    b.c.add(card(this, MENU.w / 2, (top + bottom) / 2, b.w, bottom - top, 'card'));
    const icon = iconWell(this, b.left + 28 + well / 2, cy, perk.icon, well, { face: PLATES.inset.face, fill: 0.78 });
    b.c.add([icon, desc]);
    if (status) {
      status.setPosition(textX + status.chipW / 2, cy + textH / 2 - status.chipH / 2);
      b.c.add(status);
    } else {
      // A perk not taken yet carries a "New!" sticker on the card's corner, inside the panel's stitch.
      const fresh = tag(this, 0, top - 2, t().upgrade.fresh, { tone: 'mint', size: 24 });
      fresh.x = b.right - 10 - fresh.tagW / 2;
      b.c.add(fresh);
    }
    b.c.add(ribbon(this, MENU.w / 2, top, text.name, { size: 30, minW: 180 }));
    this.tweens.add({ targets: icon, y: cy - 6, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    b.pills(undefined, { text: () => t().upgrade.nextNight, icon: 'ui_next', onClick: () => this.pick(this.sel) });
  }

  private pick(i: number) {
    if (this.picked) return;
    const perk = this.offer[i];
    if (!perk) return;
    sfx(this, 'cheer');
    this.run.takePerk(perk);
    if (this.sel !== i) {
      this.sel = i;
      this.rebuild?.();
    }
    this.continueRun(600);
  }

  private continueRun(delay = 0) {
    if (this.picked) return;
    this.picked = true;
    this.run.advance();
    saveRun(this.run);
    this.time.delayedCall(delay, () => goTo(this, 'Shift', { run: this.run }));
  }
}
