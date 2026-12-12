import Phaser from 'phaser';
import { PAL, SHAPE, TXT, css, label } from './theme';
import { bake } from './paint';
import { Bubble, fitImage, iconWell } from './ui';
import { t } from './i18n';
import { CLASSIC_NIGHTS, DISHES, TRAITS, nightDef, type Trait } from '../sim/content';
import type { Run } from '../sim/run';

/**
 * The night road: the run's nights as a string of bulbs, like the ones over the deck. A cleared
 * night's bulb is lit with its stars underneath, tonight's is bigger and pulses, the nights ahead
 * are dark. What each night brings (a dish, a table, a kind of guest) hangs from the wire above it.
 */

export interface Unlock {
  icon: string;
  text: string;
}

/** What night `n` adds to the stall, compared with the night before. */
export function unlocksFor(n: number): Unlock[] {
  if (n <= 1) return [];
  const cur = nightDef(n);
  const prev = nightDef(n - 1);
  const out: Unlock[] = [];
  const dishes = cur.menu.filter((m) => !prev.menu.includes(m));
  for (const d of dishes) out.push({ icon: DISHES[d].icon, text: t().upgrade.newDish([t().dish[d]]) });
  if (cur.tables.length > prev.tables.length) out.push({ icon: 'ui_table', text: t().upgrade.newTable });
  if (cur.moods.grumpy > 0 && prev.moods.grumpy === 0) out.push({ icon: 'mood_grumpy', text: t().road.grumpy });
  const traits = (Object.keys(cur.traits) as Trait[]).filter((tr) => !(tr in prev.traits));
  for (const tr of traits) if (TRAITS[tr].icon) out.push({ icon: TRAITS[tr].icon, text: t().upgrade.newGuests([t().trait[tr].name]) });
  return out;
}

export interface RoadOpts {
  width: number;
  /** The night to mark as "tonight": bigger bulb, pulsing ring. */
  current: number;
  /** A night whose unlocks are drawn larger, e.g. tomorrow's on the perk screen. */
  focus?: number;
  /** Draw unlock tags. Off for a thin road. */
  tags?: boolean;
}

/** Wire height inside the road, from its top edge. */
const WIRE_Y = 62;
const BULB_R = 14;

export class NightRoad {
  readonly container: Phaser.GameObjects.Container;
  readonly height: number;
  private tip: Bubble;

  constructor(
    private scene: Phaser.Scene,
    x: number,
    y: number,
    run: Run,
    opts: RoadOpts,
  ) {
    const c = (this.container = scene.add.container(x, y));
    const w = opts.width;
    const endless = run.mode === 'endless';
    const first = endless ? Math.max(1, opts.current - 5) : 1;
    const last = endless ? first + 8 : CLASSIC_NIGHTS;
    const nights: number[] = [];
    for (let n = first; n <= last; n++) nights.push(n);
    const step = w / nights.length;
    const xs = nights.map((_, i) => -w / 2 + step * (i + 0.5));
    const tags = opts.tags !== false;
    const top = tags ? 0 : -46;
    this.height = tags ? 160 : 112;

    // The wire and every bulb in one baked image; only tonight's pulse moves.
    const state = nights.map((n) => {
      const r = run.results[n];
      return n === opts.current ? (r ? (r.passed ? 'tonight' : 'failed') : 'tonight') : r?.passed ? 'lit' : 'dark';
    });
    const key = bake(scene, `road:${w}:${first}:${state.join(',')}`, w + 8, 60, (ctx) => {
      const ox = w / 2 + 4;
      const wy = 10;
      ctx.beginPath();
      let px = -w / 2;
      ctx.moveTo(ox + px, wy);
      for (const nx of [...xs, w / 2]) {
        ctx.quadraticCurveTo(ox + (px + nx) / 2, wy + 14, ox + nx, wy);
        px = nx;
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = css(PAL.ink);
      ctx.stroke();
      xs.forEach((bx, i) => {
        const s = state[i];
        const r = s === 'tonight' || s === 'failed' ? BULB_R + 3 : BULB_R;
        ctx.fillStyle = css(PAL.plumDeep);
        ctx.fillRect(ox + bx - 5, wy - 3, 10, 7);
        ctx.beginPath();
        ctx.arc(ox + bx, wy + 4 + r, r, 0, Math.PI * 2);
        ctx.fillStyle = css(s === 'lit' || s === 'tonight' ? PAL.honey : s === 'failed' ? PAL.coral : PAL.keyline);
        ctx.fill();
        ctx.lineWidth = s === 'dark' ? 2 : SHAPE.outline;
        ctx.strokeStyle = css(s === 'dark' ? PAL.inkFaint : PAL.ink);
        ctx.stroke();
      });
    });
    c.add(scene.add.image(0, top + WIRE_Y - 10, key).setOrigin(0.5, 0));

    nights.forEach((n, i) => {
      const bx = xs[i];
      const s = state[i];
      const r = s === 'tonight' || s === 'failed' ? BULB_R + 3 : BULB_R;
      const by = top + WIRE_Y + 4 + r;
      // Tonight's bulb glows: a soft ring that breathes.
      if (s === 'tonight' || s === 'failed') {
        const ring = scene.add.image(bx, by, ringKey(scene, s === 'failed' ? PAL.coral : PAL.honey)).setAlpha(0.7);
        c.addAt(ring, 0);
        scene.tweens.add({ targets: ring, scale: { from: 0.8, to: 1.25 }, alpha: { from: 0.7, to: 0 }, duration: 1300, repeat: -1, ease: 'Sine.easeOut' });
      }
      const num = label(scene, bx, by + r + 18, `${n}`, 20, { color: s === 'dark' ? TXT.faint : TXT.ink, weight: s === 'dark' ? '600' : '700' });
      c.add(num);
      const res = run.results[n];
      if (res && (s === 'lit' || s === 'tonight')) {
        for (let k = 0; k < 3; k++) {
          c.add(fitImage(scene.add.image(bx + (k - 1) * 18, by + r + 42, k < res.stars ? 'star' : 'star_empty'), 18));
        }
      }
      if (!tags) return;
      const unlocks = unlocksFor(n);
      if (!unlocks.length || (endless && n > CLASSIC_NIGHTS)) return;
      const big = opts.focus === n;
      const d = big ? 46 : 36;
      const gap = 4;
      const total = unlocks.length * d + (unlocks.length - 1) * gap;
      const ty = top + WIRE_Y - 30 - d / 2 - (big ? 4 : 0);
      // A string from the wire up to the tags.
      const string = scene.add.rectangle(bx, top + WIRE_Y - 18, 2, 22, PAL.ink).setOrigin(0.5, 0.5);
      c.add(string);
      unlocks.forEach((u, k) => {
        const tx = bx - total / 2 + d / 2 + k * (d + gap);
        const well = iconWell(scene, tx, ty, u.icon, d, { face: big ? PAL.honeySoft : PAL.paper, fill: 0.74 });
        const ring = scene.add.image(tx, ty, ringOutline(scene, d, big ? PAL.honey : PAL.keyline));
        c.add([ring, well]);
        well.setSize(d, d).setInteractive({ useHandCursor: false });
        well.on('pointerover', () => this.showTip(c.x + tx, c.y + ty - d / 2 - 8, t().road.tag(n, unlocks.map((x) => x.text))));
        well.on('pointerout', () => this.tip.container.setVisible(false));
      });
    });

    this.tip = new Bubble(scene, { size: 22 });
    this.tip.container.setVisible(false);
  }

  setDepth(d: number) {
    this.container.setDepth(d);
    this.tip.container.setDepth(d + 5);
    return this;
  }

  private showTip(x: number, y: number, text: string) {
    this.tip.set(text);
    const w = this.scene.scale.gameSize.width;
    const cx = Phaser.Math.Clamp(x, this.tip.w / 2 + 12, w - this.tip.w / 2 - 12);
    this.tip.container.setPosition(cx, y).setVisible(true);
  }

  destroy() {
    this.tip.container.destroy();
    this.container.destroy();
  }
}

/** A soft filled ring for the pulse round tonight's bulb. */
function ringKey(scene: Phaser.Scene, color: number) {
  return bake(scene, `road:ring:${color}`, 64, 64, (ctx) => {
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = css(color);
    ctx.stroke();
  });
}

/** The thin rim round an unlock tag's well. */
function ringOutline(scene: Phaser.Scene, d: number, color: number) {
  return bake(scene, `road:tag:${d}:${color}`, d + 6, d + 6, (ctx) => {
    ctx.beginPath();
    ctx.arc(d / 2 + 3, d / 2 + 3, d / 2 + 1, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = css(color === PAL.keyline ? PAL.ink : color);
    ctx.stroke();
  });
}
