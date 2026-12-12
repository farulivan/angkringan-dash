import Phaser from 'phaser';
import { Diorama } from '../diorama';
import { DEPTH, H, TXT, W, label, title } from '../theme';
import { PLATES, badge, button, card, chip, dimmer, fitImage, frame, goTo, iconWell, tile, type Tile } from '../ui';
import { NightRoad } from '../road';
import { fitPanel, fitScene } from '../screen';
import { sfx } from '../audio';
import { music } from '../music';
import { saveRun } from '../save';
import type { Run } from '../../sim/run';
import { UPGRADES, type UpgradeDef } from '../../sim/content';
import { num, t } from '../i18n';

/**
 * Between nights: the night just cleared, the road with tomorrow's unlocks lit up, and three perks
 * to choose from (click one, or press 1 to 3).
 */
export class UpgradeScene extends Phaser.Scene {
  private run!: Run;
  private picked = false;
  private tiles: { perk: UpgradeDef; tile: Tile }[] = [];

  constructor() {
    super('Upgrade');
  }

  init(data: { run: Run }) {
    this.run = data.run;
    this.picked = false;
    this.tiles = [];
  }

  create() {
    fitScene(this);
    this.cameras.main.fadeIn(350, 18, 10, 30);
    this.input.enabled = true;
    // The stall carries on behind the perk choice, dimmed.
    new Diorama(this);
    music(this)?.setIntensity(0.2);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    root.add(dimmer(this, 0.5));

    const run = this.run;
    const result = run.results[run.night];
    const f = frame(this, W / 2, H / 2 + 14, 1700, 930, { title: t().upgrade.cleared(run.night), sprigs: true });
    root.add(f.container);
    fitPanel(this, root, f);

    // The night's stars, then the run so far.
    const stars = result?.stars ?? 1;
    const sy = f.body + 18;
    for (let i = 0; i < 3; i++) {
      const s = fitImage(this.add.image(W / 2 + (i - 1) * 60, sy - (i === 1 ? 6 : 0), i < stars ? 'star' : 'star_empty'), i === 1 ? 56 : 48);
      root.add(s);
      if (i < stars) {
        const sc = s.scale;
        s.setScale(0);
        this.tweens.add({ targets: s, scale: sc, duration: 380, delay: 200 + i * 160, ease: 'Back.easeOut' });
      }
    }

    // The road, with tomorrow's unlocks drawn larger.
    const wellH = 184;
    const wellY = sy + 46 + wellH / 2;
    const innerW = 1600;
    root.add(card(this, W / 2, wellY, innerW, wellH, 'well'));
    const leftX = W / 2 - innerW / 2 + 28;
    const coins = chip(this, 0, wellY - 26, t().upgrade.totalCoins(num(run.totalCoins)), { icon: 'coin', tone: 'honey', size: 20 });
    const starsChip = chip(this, 0, wellY + 26, t().upgrade.totalStars(run.totalStars), { icon: 'star', tone: 'honey', size: 20 });
    coins.x = leftX + coins.chipW / 2;
    starsChip.x = leftX + starsChip.chipW / 2;
    root.add([coins, starsChip]);
    const roadW = innerW - 300;
    const road = new NightRoad(this, W / 2 + innerW / 2 - 20 - roadW / 2, wellY - wellH / 2 + 14, run, { width: roadW, current: run.night, focus: run.night + 1 });
    root.add(road.container);

    // Three perks.
    const offer = run.offerPerks(3);
    root.add(label(this, W / 2, wellY + wellH / 2 + 40, t().upgrade.pick, 26, { color: TXT.soft }));
    const tileY = wellY + wellH / 2 + 68 + 200;
    offer.forEach((perk, i) => this.card(root, W / 2 + (i - (offer.length - 1) / 2) * 500, tileY, perk, i));
    if (!offer.length) {
      // Every perk is maxed out (only possible deep into endless).
      root.add(title(this, W / 2, tileY - 40, t().upgrade.maxed, 40));
      root.add(label(this, W / 2, tileY + 20, t().upgrade.maxedSub, 26, { color: TXT.soft, weight: '500' }));
      root.add(button(this, W / 2, f.bottom, t().upgrade.nextNight, () => this.continueRun(), { w: 420, icon: 'ui_next' }));
    }
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < offer.length) this.pick(offer[i]);
    });

    // The perks already taken, as a tray of chips along the bottom edge.
    if (run.perks.length) {
      const counts = new Map<string, number>();
      for (const id of run.perks) counts.set(id, (counts.get(id) ?? 0) + 1);
      const tray = this.add.container(0, 0);
      const name = label(this, 0, f.bottom - 46, t().upgrade.yourPerks, 22, { color: TXT.soft, align: 'left' });
      tray.add(name);
      const chips = [...counts.entries()].flatMap(([id, n]) => {
        const u = UPGRADES.find((p) => p.id === id);
        if (!u) return [];
        return [chip(this, 0, f.bottom - 46, n > 1 ? `${t().perk[u.id].name} ×${n}` : t().perk[u.id].name, { icon: u.icon, tone: 'well', size: 20 })];
      });
      const total = name.width + 16 + chips.reduce((s, c) => s + c.chipW + 10, 0);
      let x = W / 2 - total / 2;
      name.x = x;
      x += name.width + 16;
      for (const c of chips) {
        c.x = x + c.chipW / 2;
        x += c.chipW + 10;
        tray.add(c);
      }
      root.add(tray);
    }
  }

  private card(root: Phaser.GameObjects.Container, x: number, y: number, perk: UpgradeDef, index: number) {
    const w = 460;
    const h = 400;
    const c = tile(this, x, y + 50, w, h, { role: 'card', onClick: () => this.pick(perk) });
    c.setAlpha(0);
    const icon = iconWell(this, 0, -h / 2 + 96, perk.icon, 136, { face: PLATES.inset.face, fill: 0.78 });
    const text = t().perk[perk.id];
    const name = title(this, 0, -h / 2 + 196, text.name, 34, { wrap: w - 60 });
    const desc = label(this, 0, -h / 2 + 266, text.desc, 24, { color: TXT.soft, weight: '500', wrap: w - 70 });
    const stacks = this.run.stacksOf(perk.id);
    const status = stacks ? chip(this, 0, h / 2 - 40, t().upgrade.owned(stacks, perk.max), { tone: 'lilac', size: 20 }) : chip(this, 0, h / 2 - 40, t().upgrade.fresh, { tone: 'mint', size: 20, weight: '700' });
    const key = badge(this, -w / 2 + 30, -h / 2 + 30, `${index + 1}`, { tone: 'plum', r: 18 });
    c.add([icon, name, desc, status, key]);
    root.add(c);
    this.tiles.push({ perk, tile: c });
    this.tweens.add({ targets: c, alpha: 1, y, duration: 420, delay: 160 + index * 120, ease: 'Back.easeOut' });
    this.tweens.add({ targets: icon, y: -h / 2 + 88, duration: 1400 + index * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.on('pointerover', () => !this.picked && sfx(this, 'hover'));
  }

  private pick(perk: UpgradeDef) {
    if (this.picked) return;
    sfx(this, 'cheer');
    this.run.takePerk(perk);
    const chosen = this.tiles.find((x) => x.perk.id === perk.id)?.tile;
    if (chosen) {
      chosen.setSelected(true);
      this.tweens.add({ targets: chosen, scale: 1.06, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    }
    for (const x of this.tiles) if (x.tile !== chosen) this.tweens.add({ targets: x.tile, alpha: 0.45, duration: 200 });
    this.continueRun(700);
  }

  private continueRun(delay = 0) {
    if (this.picked) return;
    this.picked = true;
    this.run.advance();
    saveRun(this.run);
    this.time.delayedCall(delay, () => goTo(this, 'Shift', { run: this.run }));
  }
}

