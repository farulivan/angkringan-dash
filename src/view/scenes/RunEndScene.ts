import Phaser from 'phaser';
import { Diorama } from '../diorama';
import { DEPTH, FX, H, PAL, TXT, W, css, label, title } from '../theme';
import { bake } from '../paint';
import { Bubble, PLATES, button, card, chip, dimmer, divider, fitImage, frame, goTo, iconWell, tag } from '../ui';
import { NightRoad } from '../road';
import { fitPanel, fitScene } from '../screen';
import { visible } from '../size';
import { music } from '../music';
import { Run } from '../../sim/run';
import { UPGRADES } from '../../sim/content';
import type { ShiftResult } from '../../sim/shift';
import { num, t } from '../i18n';

const INNER_W = 1600;
const GAP = 28;

/** The end of a run: the whole road, coins night by night, and the run's totals. */
export class RunEndScene extends Phaser.Scene {
  constructor() {
    super('RunEnd');
  }

  create(data: { run: Run; won: boolean; record?: boolean }) {
    const { run, won } = data;
    fitScene(this);
    this.cameras.main.fadeIn(400, 18, 10, 30);
    this.input.enabled = true;
    new Diorama(this, { place: run.place, build: run.stall() });
    const m = music(this);
    m?.play(run.place.id);
    m?.setIntensity(won ? 0.45 : 0.15);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    root.add(dimmer(this, 0.5));

    const endless = run.mode === 'endless';
    const s = t().runEnd;
    const heading = endless ? s.endlessOver : won ? s.won : s.lost;
    const f = frame(this, W / 2, H / 2 + 14, 1700, 940, { title: heading, awning: true, sprigs: won });
    root.add(f.container);
    fitPanel(this, root, f);
    const sub = endless ? s.keptBurning(run.nightsCleared) : won ? s.allCleared(run.nightCount, run.difficulty === 'relaxed') : s.cleared(run.nightsCleared, run.nightCount);
    const subY = f.body + 4;
    const subText = label(this, W / 2, subY, sub, 26, { color: TXT.soft, weight: '500' });
    root.add(subText);
    if (data.record) {
      const best = tag(this, 0, subY, s.newBest, { icon: 'star', size: 24 });
      best.x = W / 2 + subText.width / 2 + 24 + best.tagW / 2;
      root.add(best);
      this.tweens.add({ targets: best, scale: { from: 1, to: 1.06 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // The whole road.
    const wellH = 184;
    const wellY = subY + 36 + wellH / 2;
    root.add(card(this, W / 2, wellY, INNER_W, wellH, 'well'));
    const leftX = W / 2 - INNER_W / 2 + 28;
    root.add(title(this, leftX, wellY - 30, endless ? t().road.endless : t().road.title(run.nightCount), 26, { align: 'left', wrap: 200 }));
    const maxStars = (endless ? run.nightsCleared : run.nightCount) * 3;
    const starChip = chip(this, 0, wellY + 34, `${num(run.totalStars)} / ${num(maxStars)}`, { icon: 'star', tone: 'honey', size: 22 });
    starChip.x = leftX + starChip.chipW / 2;
    root.add(starChip);
    const roadW = INNER_W - 290;
    const road = new NightRoad(this, W / 2 + INNER_W / 2 - 20 - roadW / 2, wellY - wellH / 2 + 14, run, { width: roadW, current: run.night });
    root.add(road.container);

    // Two cards: coins night by night, and the run's totals.
    const top = wellY + wellH / 2 + 24;
    const cardH = f.bottom - 54 - top;
    const chartW = 960;
    const sumW = INNER_W - chartW - GAP;
    const chartX = W / 2 - INNER_W / 2 + chartW / 2;
    const sumX = W / 2 + INNER_W / 2 - sumW / 2;
    root.add(card(this, chartX, top + cardH / 2, chartW, cardH, 'card'));
    root.add(card(this, sumX, top + cardH / 2, sumW, cardH, 'card'));
    this.chart(root, { left: chartX - chartW / 2, right: chartX + chartW / 2, top, bottom: top + cardH }, run);
    this.summary(root, { left: sumX - sumW / 2, right: sumX + sumW / 2, top, bottom: top + cardH, x: sumX }, run, maxStars);

    root.add(button(this, W / 2 - 200, f.bottom, s.playAgain, () => goTo(this, 'Shift', { run: new Run({ place: run.place.id, mode: run.mode, difficulty: run.difficulty }) }), { w: 380, icon: 'ui_retry' }));
    root.add(button(this, W / 2 + 200, f.bottom, s.title, () => goTo(this, 'Title'), { w: 340, variant: 'secondary', icon: 'ui_home' }));

    if (won || data.record) {
      const confetti = this.add
        .particles(0, visible().top - 20, 'confetti', {
          x: { min: visible().left, max: visible().right },
          speedY: { min: 140, max: 280 },
          speedX: { min: -60, max: 60 },
          rotate: { min: 0, max: 360 },
          lifespan: 5000,
          scale: { min: 0.8, max: 1.3 },
          tint: FX.confetti,
          frequency: 30,
        })
        .setDepth(DEPTH.overlay + 20);
      this.time.delayedCall(3000, () => (confetti.emitting = false));
    }
  }

  /** Coins per night as columns, each with a tick at that night's goal. */
  private chart(root: Phaser.GameObjects.Container, b: { left: number; right: number; top: number; bottom: number }, run: Run) {
    root.add(title(this, (b.left + b.right) / 2, b.top + 42, t().runEnd.chart, 30));
    const nights: { n: number; r: ShiftResult }[] = [];
    run.results.forEach((r, n) => {
      if (n > 0 && r) nights.push({ n, r });
    });
    if (!nights.length) return;
    // A key for the goal tick, top right.
    const keyY = b.top + 42;
    root.add(this.add.rectangle(b.right - 120, keyY, 22, 3, PAL.ink));
    root.add(label(this, b.right - 102, keyY, t().runEnd.goalKey, 20, { color: TXT.soft, weight: '600', align: 'left' }));

    const plot = { x0: b.left + 90, x1: b.right - 34, y0: b.top + 96, y1: b.bottom - 58 };
    const pw = plot.x1 - plot.x0;
    const ph = plot.y1 - plot.y0;
    const maxV = Math.max(...nights.map(({ r }) => Math.max(r.coins, r.goal)));
    const stepV = maxV > 1500 ? 500 : maxV > 600 ? 250 : 100;
    const topV = Math.ceil((maxV * 1.08) / stepV) * stepV;
    const step = pw / nights.length;
    const bw = Math.min(24, step * 0.55);
    const X = (i: number) => plot.x0 + step * (i + 0.5);
    const Y = (v: number) => plot.y1 - (v / topV) * ph;

    const key = `runend:chart:${this.time.now}`;
    const ox = b.left;
    const oy = b.top;
    bake(this, key, b.right - b.left, b.bottom - b.top, (ctx) => {
      ctx.lineCap = 'round';
      // Gridlines at clean values: recessive hairlines.
      ctx.strokeStyle = css(PAL.keyline);
      ctx.lineWidth = 2;
      for (let v = stepV; v <= topV; v += stepV) {
        ctx.beginPath();
        ctx.moveTo(plot.x0 - ox, Y(v) - oy);
        ctx.lineTo(plot.x1 - ox, Y(v) - oy);
        ctx.stroke();
      }
      ctx.strokeStyle = css(PAL.inkFaint);
      ctx.beginPath();
      ctx.moveTo(plot.x0 - ox, plot.y1 - oy);
      ctx.lineTo(plot.x1 - ox, plot.y1 - oy);
      ctx.stroke();
      nights.forEach(({ r }, i) => {
        const x = X(i) - ox;
        const y = Y(r.coins) - oy;
        const h = plot.y1 - oy - y;
        const r4 = Math.min(4, h / 2);
        ctx.beginPath();
        ctx.moveTo(x - bw / 2, plot.y1 - oy);
        ctx.lineTo(x - bw / 2, y + r4);
        ctx.quadraticCurveTo(x - bw / 2, y, x - bw / 2 + r4, y);
        ctx.lineTo(x + bw / 2 - r4, y);
        ctx.quadraticCurveTo(x + bw / 2, y, x + bw / 2, y + r4);
        ctx.lineTo(x + bw / 2, plot.y1 - oy);
        ctx.closePath();
        ctx.fillStyle = css(r.passed ? PAL.honeyDeep : PAL.coralDeep);
        ctx.fill();
        if (!r.passed) {
          // A missed night also carries a hatch, so it never relies on colour alone.
          ctx.save();
          ctx.clip();
          ctx.strokeStyle = css(PAL.paper);
          ctx.lineWidth = 2;
          for (let k = -h; k < h + bw; k += 8) {
            ctx.beginPath();
            ctx.moveTo(x - bw / 2, plot.y1 - oy - k);
            ctx.lineTo(x + bw / 2, plot.y1 - oy - k - bw);
            ctx.stroke();
          }
          ctx.restore();
        }
        // The night's goal: a short ink tick across the column.
        ctx.strokeStyle = css(PAL.ink);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - bw / 2 - 6, Y(r.goal) - oy);
        ctx.lineTo(x + bw / 2 + 6, Y(r.goal) - oy);
        ctx.stroke();
      });
    });
    root.add(this.add.image(ox, oy, key).setOrigin(0, 0));
    root.once('destroy', () => this.textures.remove(key));

    for (let v = 0; v <= topV; v += stepV) root.add(label(this, plot.x0 - 12, Y(v), num(v), 20, { color: TXT.faint, weight: '600', align: 'right' }));
    const every = nights.length > 16 ? 2 : 1;
    nights.forEach(({ n }, i) => {
      if (i % every === 0 || i === nights.length - 1) root.add(label(this, X(i), plot.y1 + 22, `${n}`, 20, { color: TXT.faint, weight: '600' }));
    });
    // Label only the best night.
    const best = nights.reduce((a, b2, i) => (b2.r.coins > nights[a].r.coins ? i : a), 0);
    root.add(title(this, X(best), Y(nights[best].r.coins) - 18, num(nights[best].r.coins), 22));

    // Hover: what each column is.
    const tip = new Bubble(this, { size: 22 });
    tip.container.setVisible(false).setDepth(DEPTH.overlay + 20);
    const zone = this.add.zone((plot.x0 + plot.x1) / 2, (plot.y0 + plot.y1) / 2, pw, ph + 30).setInteractive();
    root.add(zone);
    zone.on('pointermove', (p: Phaser.Input.Pointer) => {
      const i = Phaser.Math.Clamp(Math.floor((p.x - plot.x0) / step), 0, nights.length - 1);
      const { n, r } = nights[i];
      tip.set(t().runEnd.chartAt(n, num(r.coins), num(r.goal)), r.passed ? 'paper' : 'bad');
      tip.container.setPosition(Phaser.Math.Clamp(X(i), tip.w / 2 + 12, W - tip.w / 2 - 12), Math.min(Y(r.coins), Y(r.goal)) - 10).setVisible(true);
    });
    zone.on('pointerout', () => tip.container.setVisible(false));
    root.once('destroy', () => tip.container.destroy());
  }

  /** Stars and coins as two figures, then the stats and the perks collected. */
  private summary(root: Phaser.GameObjects.Container, b: { left: number; right: number; top: number; bottom: number; x: number }, run: Run, maxStars: number) {
    const s = t().runEnd;
    root.add(title(this, b.x, b.top + 42, s.yourRun, 30));
    const tileW = (b.right - b.left - 68 - 20) / 2;
    const figY = b.top + 120;
    const figure = (x: number, icon: string, value: string, caption: string) => {
      root.add(card(this, x, figY, tileW, 104, 'inset'));
      const v = title(this, 0, figY - 14, value, 40, { align: 'left' });
      const img = fitImage(this.add.image(0, figY - 14, icon), 36);
      const w = 36 + 10 + v.width;
      img.x = x - w / 2 + 18;
      v.x = img.x + 18 + 10;
      root.add([img, v, label(this, x, figY + 28, caption, 20, { color: TXT.soft, weight: '500' })]);
    };
    figure(b.left + 34 + tileW / 2, 'star', num(run.totalStars), s.ofStars(maxStars));
    figure(b.right - 34 - tileW / 2, 'coin', num(run.totalCoins), s.coinsEarned);

    const rows: [string, string, string][] = [
      [s.served, num(run.totalServed), TXT.ink],
      [s.cheered, num(run.totalCheered), TXT.ink],
      [s.stormed, num(run.totalLost), run.totalLost > 0 ? TXT.coral : TXT.ink],
      [s.bestStreak, num(run.bestStreak), TXT.ink],
    ];
    rows.forEach(([k, v, c], i) => {
      const y = b.top + 208 + i * 40;
      root.add(label(this, b.left + 34, y, k, 22, { color: TXT.soft, weight: '500', align: 'left' }));
      root.add(label(this, b.right - 34, y, v, 22, { color: c, weight: '700', align: 'right' }));
    });
    const dy = b.top + 208 + rows.length * 40;
    root.add(divider(this, b.x, dy - 4, b.right - b.left - 68));

    root.add(label(this, b.left + 34, dy + 30, s.perks, 22, { color: TXT.soft, weight: '600', align: 'left' }));
    if (!run.perks.length) {
      root.add(label(this, b.right - 34, dy + 30, '—', 22, { align: 'right' }));
      return;
    }
    const d = 44;
    const room = b.right - b.left - 68;
    const perRow = Math.max(1, Math.floor((room + 6) / (d + 6)));
    run.perks.forEach((id, i) => {
      const u = UPGRADES[id];
      const col = i % perRow;
      const r = Math.floor(i / perRow);
      root.add(iconWell(this, b.left + 34 + d / 2 + col * (d + 6), dy + 70 + r * (d + 6), u.icon, d, { face: PLATES.inset.face, fill: 0.8 }));
    });
  }
}
