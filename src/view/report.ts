import Phaser from 'phaser';
import { DEPTH, FX, PAL, TXT, W, css, label, title } from './theme';
import { bake } from './paint';
import { Bubble, PLATES, button, card, chip, dimmer, divider, fitImage, frame, iconWell, tipCard, type ButtonOpts } from './ui';
import { NightRoad } from './road';
import { fitPanel } from './screen';
import { sfx } from './audio';
import { num, t, type Text } from './i18n';
import { DISHES, type DecorId, type DishId } from '../sim/content';
import type { Run } from '../sim/run';
import type { ShiftResult } from '../sim/shift';
import { nextDecor } from '../sim/stall';
import { decorTexture } from '../view3d/portraits';

/**
 * The night report, shown when a night ends: the run so far as the night road, then three cards
 * (coins over the night, the takings, the guests and tonight's best seller) and what to do next.
 */

/** What the scene records during a night for the report: no sim changes needed. */
export interface NightLog {
  /** Coins once a second of sim time. */
  trace: { t: number; coins: number }[];
  /** When groups stormed off, in sim seconds. */
  storms: number[];
  /** Plates sold and food coins, per dish. */
  sales: Map<DishId, { count: number; coins: number }>;
}

export function newNightLog(): NightLog {
  return { trace: [{ t: 0, coins: 0 }], storms: [], sales: new Map() };
}

export interface ReportAction {
  text: string;
  onClick: () => void;
  icon?: string;
  variant?: ButtonOpts['variant'];
}

export interface ReportOpts {
  run: Run;
  result: ShiftResult;
  log: NightLog;
  /** The ribbon's title. */
  heading: string;
  /** The tutorial has no road. */
  road: boolean;
  /** Stars for the night's three thresholds. */
  thresholds: [number, number, number];
  actions: ReportAction[];
  /** Advice on the choice the first button leads to, on a note beside the buttons. */
  tip?: { icon: string; text: Text };
}

const FRAME_W = 1700;
const INNER_W = 1600;
const GAP = 28;
const TIP_W = 600;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function showReport(scene: Phaser.Scene, o: ReportOpts): Phaser.GameObjects.Container {
  const root = scene.add.container(0, 0).setDepth(DEPTH.overlay);
  root.add(dimmer(scene));
  const r = o.result;
  const h = o.road ? 860 : 660;
  const cy = o.road ? 556 : 540;
  const f = frame(scene, W / 2, cy, FRAME_W, h, { title: o.heading, awning: true, sprigs: r.passed });
  root.add(f.container);
  fitPanel(scene, root, f);

  let y = f.body;
  if (o.road) {
    const wellH = 184;
    const wellY = y + wellH / 2 - 6;
    root.add(card(scene, W / 2, wellY, INNER_W, wellH, 'well'));
    // The run so far, at the well's left: its name, the stars collected and what they bring.
    const leftX = W / 2 - INNER_W / 2 + 28;
    const roadW = INNER_W - 400;
    const roadX = W / 2 + INNER_W / 2 - 20 - roadW / 2;
    const endless = o.run.mode === 'endless';
    const decor = decorNews(o);
    root.add(title(scene, leftX, wellY - (decor ? 56 : 30), endless ? t().road.endless : t().road.title(o.run.nightCount), 26, { align: 'left', wrap: 340 }));
    const maxStars = (endless ? o.run.night : o.run.nightCount) * 3;
    const starChip = chip(scene, 0, wellY + (decor ? -8 : 34), `${num(o.run.totalStars)} / ${num(maxStars)}`, { icon: 'star', tone: 'honey', size: 22 });
    starChip.x = leftX + starChip.chipW / 2;
    root.add(starChip);
    if (decor) decorRow(scene, root, leftX, wellY + 50, roadX - roadW / 2 - leftX, decor, o.result.stars);
    const road = new NightRoad(scene, roadX, wellY - wellH / 2 + 14, o.run, { width: roadW, current: o.run.night });
    root.add(road.container);
    road.setDepth(0);
    root.once('destroy', () => road.destroy());
    y = wellY + wellH / 2 + 24;
  }

  const cardW = (INNER_W - GAP * 2) / 3;
  const cardH = f.bottom - 54 - y;
  const cardY = y + cardH / 2;
  const xs = [W / 2 - cardW - GAP, W / 2, W / 2 + cardW + GAP];
  xs.forEach((x) => root.add(card(scene, x, cardY, cardW, cardH, 'card')));
  const box = (i: number) => ({ x: xs[i], top: y, bottom: y + cardH, left: xs[i] - cardW / 2, right: xs[i] + cardW / 2 });

  chartCard(scene, root, box(0), o);
  summaryCard(scene, root, box(1), o);
  guestsCard(scene, root, box(2), o);

  // What next, across the frame's bottom edge, with any tip on that choice beside it.
  const widths = o.actions.map((_, i) => (i === 0 ? 480 : 340));
  const total = widths.reduce((a, b) => a + b, 0) + (widths.length - 1) * 24 + (o.tip ? 32 + TIP_W : 0);
  let bx = W / 2 - total / 2;
  o.actions.forEach((a, i) => {
    root.add(button(scene, bx + widths[i] / 2, f.bottom, a.text, a.onClick, { w: widths[i], h: 80, icon: a.icon, variant: a.variant ?? (i === 0 ? 'primary' : 'secondary') }));
    bx += widths[i] + 24;
  });
  if (o.tip) tipNote(scene, root, bx + 8 + TIP_W / 2, f.bottom, o.tip);

  // A won night throws confetti under the awning as the panel comes up, left and right in turn.
  if (r.passed) {
    [-430, 150, -150, 430].forEach((dx, i) => scene.time.delayedCall(300 + i * 160, () => confetti(scene, root, W / 2 + dx, f.body - 20, 26)));
  }

  // Slide up into the place fitPanel gave it, which on a short screen isn't y = 0.
  const fitY = root.y;
  root.setAlpha(0).setY(fitY + 30);
  scene.tweens.add({ targets: root, alpha: 1, y: fitY, duration: 380, ease: 'Back.easeOut' });
  return root;
}

/**
 * A tip pinned across the frame's bottom edge like the buttons, in a deeper tan than the paper it
 * half covers. It comes up after the coins have counted, so it's the last thing read before
 * choosing.
 */
function tipNote(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, tip: NonNullable<ReportOpts['tip']>) {
  const note = tipCard(scene, x, y, tip.icon, tip.text, { width: TIP_W, role: 'sheet', size: 22, mark: false });
  root.add(note);
  note.setAlpha(0).setY(y + 18);
  scene.tweens.add({ targets: note, alpha: 1, y, duration: 320, delay: 1400, ease: 'Back.easeOut' });
}

/** The decor tonight's stars brought, or else the next piece and how many stars it takes. */
type DecorNews = { id: DecorId; fresh: true } | { id: DecorId; fresh: false; stars: number };

function decorNews(o: ReportOpts): DecorNews | null {
  const [fresh] = o.run.decorFrom(o.run.night);
  if (fresh) return { id: fresh, fresh: true };
  const next = nextDecor(o.run.place, o.run.totalStars);
  return next ? { id: next.id, fresh: false, stars: next.stars - o.run.totalStars } : null;
}

/**
 * What the run's stars bring the stall, under the star count, in the `w` the road leaves: a
 * picture of the piece of decor on a paper disc, and two lines beside it. A piece tonight's stars
 * brought pops in with a little confetti once the night's stars have; the next piece waits
 * faded, with the stars it still takes.
 */
function decorRow(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, w: number, news: DecorNews, stars: number) {
  const d = 70;
  const disc = scene.add.circle(x + d / 2, y, d / 2, PAL.paper);
  const pic = fitImage(scene.add.image(x + d / 2, y, decorTexture(scene, news.id)), d * 1.02);
  const textX = x + d + 12;
  const lines = [
    label(scene, textX, y - 15, news.fresh ? t().report.decorNew : t().report.decorNext(news.stars), 20, { color: TXT.soft, weight: '500', align: 'left' }),
    title(scene, textX, y + 14, t().decor[news.id].name, 24, { align: 'left' }),
  ];
  // Long names, in either language, shrink to the room the road leaves.
  for (const l of lines) if (l.width > w - (textX - x)) l.setScale((w - (textX - x)) / l.width);
  root.add([disc, pic, ...lines]);
  if (!news.fresh) {
    pic.setAlpha(0.5);
    return;
  }
  const picScale = pic.scale;
  disc.setScale(0);
  pic.setScale(0);
  for (const l of lines) l.setAlpha(0).setX(textX - 16);
  // The night's stars pop in from 500 ms, one every 380 ms; the decor follows the last of them.
  scene.time.delayedCall(500 + Math.max(0, stars - 1) * 380 + 620, () => {
    scene.tweens.add({ targets: disc, scale: 1, duration: 380, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: pic, scale: picScale, angle: { from: -25, to: 0 }, duration: 460, delay: 60, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: lines, alpha: 1, x: textX, duration: 300, delay: 160, ease: 'Cubic.easeOut' });
    sfx(scene, 'ding', { rate: 1.6, volume: 0.8 });
    confetti(scene, root, x + d / 2, y);
  });
}

/**
 * A pop of confetti inside a panel, drawn with it: the world's effects layer is under the
 * overlay, and added light would wash out to white on paper.
 */
function confetti(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, count = 18) {
  const bits = scene.add.particles(0, 0, 'confetti', {
    speed: { min: 160, max: 340 },
    angle: { min: 200, max: 340 },
    rotate: { min: 0, max: 360 },
    lifespan: 800,
    gravityY: 700,
    scale: { start: 0.75, end: 0.45 },
    alpha: { start: 1, end: 0 },
    tint: FX.confetti,
    emitting: false,
  });
  root.add(bits);
  bits.explode(count, x, y);
  scene.time.delayedCall(1000, () => bits.destroy());
}

/** Little stars thrown out round a star as it lands, drawn inside the panel like the confetti. */
function starBurst(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number) {
  const k = 22 / scene.textures.getFrame('star').width;
  const bits = scene.add.particles(0, 0, 'star', {
    speed: { min: 170, max: 290 },
    angle: { min: 0, max: 360 },
    rotate: { min: -30, max: 30 },
    lifespan: 650,
    gravityY: 320,
    scale: { start: k, end: k * 0.4 },
    alpha: { start: 1, end: 0 },
    emitting: false,
  });
  root.add(bits);
  bits.explode(9, x, y);
  scene.time.delayedCall(800, () => bits.destroy());
}

type Box = { x: number; top: number; bottom: number; left: number; right: number };

/** A row inside a card: a soft label on the left, a value on the right. */
function row(scene: Phaser.Scene, root: Phaser.GameObjects.Container, b: Box, y: number, key: string, value: string, color: string = TXT.ink) {
  root.add(label(scene, b.left + 34, y, key, 24, { color: TXT.soft, weight: '500', align: 'left' }));
  root.add(label(scene, b.right - 34, y, value, 24, { color, weight: '700', align: 'right' }));
}

function cardTitle(scene: Phaser.Scene, root: Phaser.GameObjects.Container, b: Box, text: string) {
  root.add(title(scene, b.x, b.top + 42, text, 30));
}

// ---------------------------------------------------------------------------
// Card 1: coins over the night
// ---------------------------------------------------------------------------

function chartCard(scene: Phaser.Scene, root: Phaser.GameObjects.Container, b: Box, o: ReportOpts) {
  cardTitle(scene, root, b, t().report.tonight);
  const trace = o.log.trace;
  const end = Math.max(1, trace[trace.length - 1]?.t ?? 1);
  const stormy = o.log.storms.length > 0;
  const plot = { x0: b.left + 116, x1: b.right - 40, y0: b.top + 104, y1: b.bottom - (stormy ? 92 : 62) };
  const pw = plot.x1 - plot.x0;
  const ph = plot.y1 - plot.y0;
  const top = Math.max(o.result.coins, o.thresholds[2]) * 1.08;
  const px = (s: number) => plot.x0 + (s / end) * pw;
  const py = (c: number) => plot.y1 - (c / top) * ph;
  const coinsAt = (s: number) => {
    let c = 0;
    for (const p of trace) {
      if (p.t > s) break;
      c = p.coins;
    }
    return c;
  };

  // The marks, baked once: star lines as the only gridlines, the area wash, the line, the dots.
  const key = `report:chart:${scene.time.now}`;
  const ox = b.left;
  const oy = b.top;
  const tw = b.right - b.left;
  const th = b.bottom - b.top;
  bake(scene, key, tw, th, (ctx) => {
    const X = (s: number) => px(s) - ox;
    const Y = (c: number) => py(c) - oy;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = css(PAL.keyline);
    ctx.lineWidth = 2;
    for (const th_ of o.thresholds) {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(th_));
      ctx.lineTo(X(end), Y(th_));
      ctx.stroke();
    }
    ctx.strokeStyle = css(PAL.inkFaint);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    ctx.lineTo(X(end), Y(0));
    ctx.stroke();
    const path = () => {
      ctx.beginPath();
      // A step line: coins arrive in lumps when a table pays.
      ctx.moveTo(X(trace[0].t), Y(trace[0].coins));
      for (let i = 1; i < trace.length; i++) {
        ctx.lineTo(X(trace[i].t), Y(trace[i - 1].coins));
        ctx.lineTo(X(trace[i].t), Y(trace[i].coins));
      }
    };
    path();
    ctx.lineTo(X(end), Y(0));
    ctx.lineTo(X(0), Y(0));
    ctx.closePath();
    ctx.fillStyle = css(PAL.honey);
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;
    path();
    ctx.strokeStyle = css(PAL.honeyDeep);
    ctx.lineWidth = 3;
    ctx.stroke();
    const dot = (s: number, c: number, fill: number) => {
      ctx.beginPath();
      ctx.arc(X(s), Y(c), 7, 0, Math.PI * 2);
      ctx.fillStyle = css(fill);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = css(PAL.paper);
      ctx.stroke();
    };
    for (const s of o.log.storms) dot(s, coinsAt(s), PAL.coralDeep);
    dot(end, trace[trace.length - 1].coins, PAL.honeyDeep);
  });
  const img = scene.add.image(ox, oy, key).setOrigin(0, 0);
  root.add(img);
  root.once('destroy', () => scene.textures.remove(key));

  // Axis text: the star targets on the left, the clock along the bottom, the total at the end.
  o.thresholds.forEach((th_, i) => {
    const yy = py(th_);
    for (let k = 0; k <= i; k++) root.add(fitImage(scene.add.image(b.left + 30 + k * 14, yy, 'star'), 16));
    root.add(label(scene, plot.x0 - 10, yy, num(th_), 20, { color: TXT.faint, weight: '600', align: 'right' }));
  });
  root.add(label(scene, plot.x0, plot.y1 + 22, '0:00', 20, { color: TXT.faint, weight: '600', align: 'left' }));
  root.add(label(scene, plot.x1, plot.y1 + 22, mmss(end), 20, { color: TXT.faint, weight: '600', align: 'right' }));
  const last = trace[trace.length - 1].coins;
  root.add(title(scene, px(end) - 12, py(last) - 26, num(last), 26, { align: 'right' }));
  if (stormy) {
    const ky = b.bottom - 34;
    root.add(scene.add.circle(plot.x0 + 7, ky, 7, PAL.coralDeep));
    root.add(label(scene, plot.x0 + 22, ky, t().report.stormKey, 20, { color: TXT.soft, weight: '500', align: 'left' }));
  }

  // Hover: a crosshair and the coins at that moment.
  const tip = new Bubble(scene, { size: 22 });
  tip.container.setVisible(false).setDepth(DEPTH.overlay + 20);
  const cross = scene.add.rectangle(0, (plot.y0 + plot.y1) / 2, 2, ph, PAL.inkFaint).setVisible(false);
  const marker = scene.add.circle(0, 0, 7, PAL.honeyDeep).setStrokeStyle(2.5, PAL.paper).setVisible(false);
  root.add([cross, marker]);
  const zone = scene.add.zone((plot.x0 + plot.x1) / 2, (plot.y0 + plot.y1) / 2, pw + 20, ph + 30).setInteractive();
  root.add(zone);
  zone.on('pointermove', (p: Phaser.Input.Pointer) => {
    const s = Phaser.Math.Clamp(((p.x - plot.x0) / pw) * end, 0, end);
    const c = coinsAt(s);
    const storm = o.log.storms.find((st) => Math.abs(px(st) - p.x) < 10);
    cross.setX(px(s)).setVisible(true);
    marker.setPosition(px(s), py(c)).setFillStyle(storm !== undefined ? PAL.coralDeep : PAL.honeyDeep).setVisible(true);
    tip.set(storm !== undefined ? t().report.stormAt(mmss(storm)) : t().report.at(mmss(s), num(c)), storm !== undefined ? 'bad' : 'paper');
    tip.container.setPosition(Phaser.Math.Clamp(px(s), tip.w / 2 + 12, W - tip.w / 2 - 12), py(c) - 12).setVisible(true);
  });
  zone.on('pointerout', () => {
    cross.setVisible(false);
    marker.setVisible(false);
    tip.container.setVisible(false);
  });
  root.once('destroy', () => tip.container.destroy());
}

// ---------------------------------------------------------------------------
// Card 2: stars, coins and where they came from
// ---------------------------------------------------------------------------

function summaryCard(scene: Phaser.Scene, root: Phaser.GameObjects.Container, b: Box, o: ReportOpts) {
  const r = o.result;
  cardTitle(scene, root, b, t().report.summary);
  // Stars pop in one by one.
  for (let i = 0; i < 3; i++) {
    const x = b.x + (i - 1) * 84;
    const y = b.top + 118 - (i === 1 ? 10 : 0);
    const size = i === 1 ? 78 : 64;
    root.add(fitImage(scene.add.image(x, y, 'star_empty'), size));
    if (i < r.stars) {
      const st = fitImage(scene.add.image(x, y, 'star'), size);
      const sc = st.scale;
      st.setScale(0);
      root.add(st);
      scene.time.delayedCall(500 + i * 380, () => {
        scene.tweens.add({ targets: st, scale: sc, angle: { from: -40, to: 0 }, duration: 420, ease: 'Back.easeOut' });
        sfx(scene, 'ding', { rate: 1 + i * 0.18 });
        starBurst(scene, root, x, y);
      });
    }
  }
  // Coins count up.
  const coinY = b.top + 204;
  const coins = title(scene, 0, coinY, num(r.coins), 56, { align: 'left' });
  const coin = fitImage(scene.add.image(0, coinY, 'coin'), 48);
  const rowW = 48 + 14 + coins.width;
  coin.x = b.x - rowW / 2 + 24;
  coins.x = coin.x + 24 + 14;
  root.add([coin, coins]);
  const counter = { v: 0 };
  coins.setText('0');
  scene.tweens.add({ targets: counter, v: r.coins, duration: 900, delay: 250, ease: 'Cubic.easeOut', onUpdate: () => coins.setText(num(Math.round(counter.v))) });
  const goal = r.passed
    ? chip(scene, b.x, b.top + 262, t().report.passed(num(r.goal)), { tone: 'mint', icon: 'ui_check', size: 20 })
    : chip(scene, b.x, b.top + 262, t().report.missed(num(r.goal - r.coins), num(r.goal)), { tone: 'coral', size: 20 });
  root.add(goal);
  root.add(divider(scene, b.x, b.top + 304, b.right - b.left - 68));
  const s = t().results;
  const rows: [string, number][] = [
    [s.food, r.earned.food],
    [s.tips, r.earned.tips],
    [s.streakBonus, r.earned.streak],
    [s.cheerBonus, r.earned.cheer],
    ...(r.earned.snacks ? [[s.snacks, r.earned.snacks] as [string, number]] : []),
  ];
  const step = Math.min(44, (b.bottom - 30 - (b.top + 344)) / (rows.length - 1));
  rows.forEach(([k, v], i) => row(scene, root, b, b.top + 344 + i * step, k, `+${num(v)}`, v > 0 ? TXT.mint : TXT.faint));
}

// ---------------------------------------------------------------------------
// Card 3: the guests and tonight's best seller
// ---------------------------------------------------------------------------

function guestsCard(scene: Phaser.Scene, root: Phaser.GameObjects.Container, b: Box, o: ReportOpts) {
  const r = o.result;
  cardTitle(scene, root, b, t().report.guests);
  const s = t().results;
  const rows: [string, string, string][] = [
    [s.served, num(r.served), TXT.ink],
    [s.cheered, num(r.cheered), TXT.ink],
    [s.stormed, num(r.lost), r.lost > 0 ? TXT.coral : TXT.ink],
    [s.bestStreak, num(r.bestStreak), TXT.ink],
  ];
  rows.forEach(([k, v, c], i) => row(scene, root, b, b.top + 104 + i * 44, k, v, c));
  const dy = b.top + 104 + rows.length * 44 - 6;
  root.add(divider(scene, b.x, dy, b.right - b.left - 68));

  root.add(label(scene, b.left + 34, dy + 40, t().report.bestSeller, 22, { color: TXT.soft, weight: '600', align: 'left' }));
  let best: [DishId, { count: number; coins: number }] | null = null;
  for (const e of o.log.sales) if (!best || e[1].count > best[1].count || (e[1].count === best[1].count && e[1].coins > best[1].coins)) best = e;
  const by = Math.min(dy + 120, b.bottom - 62);
  if (!best) {
    root.add(label(scene, b.x, by, t().report.noSales, 22, { color: TXT.faint, weight: '500' }));
    return;
  }
  const [dish, sold] = best;
  const d = 92;
  const wellX = b.left + 34 + d / 2;
  root.add(iconWell(scene, wellX, by, DISHES[dish].icon, d, { face: PLATES.inset.face, shape: 'square', fill: 0.8 }));
  const tx = wellX + d / 2 + 22;
  root.add(title(scene, tx, by - 20, t().dish[dish], 30, { align: 'left' }));
  const sale = chip(scene, 0, by + 24, t().report.sold(sold.count), { tone: 'lilac', size: 20 });
  sale.x = tx + sale.chipW / 2;
  const money = chip(scene, 0, by + 24, `+${num(sold.coins)}`, { tone: 'honey', size: 20, icon: 'coin' });
  money.x = sale.x + sale.chipW / 2 + 10 + money.chipW / 2;
  root.add([sale, money]);
}

