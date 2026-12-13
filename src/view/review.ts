import Phaser from 'phaser';
import { DEPTH, TXT, label } from './theme';
import { Bubble, chip, fitImage } from './ui';
import { num, t } from './i18n';
import { safe } from './size';
import { hudLayout, markScale } from '../view3d/plan';
import { TUNING, type DishId } from '../sim/content';

/**
 * Guest reviews: when a group pays, a short bubble over their table says how the night went for
 * them, with the coins they left. How happy they are follows the patience they had left, which is
 * also what their tip is made of, so the words and the tip agree. A guest who came alone speaks as
 * "I", a group as "we". The tip's breakdown is in the night report, so the bubble stays one short row.
 */

export type Mood = 'delighted' | 'happy' | 'okay' | 'weary';

const EMOTE: Record<Mood | 'stormed', string> = {
  delighted: 'emote_hearts',
  happy: 'emote_happy',
  okay: 'emote_dots',
  weary: 'emote_sweat',
  stormed: 'emote_anger',
};

export function moodFor(patience: number): Mood {
  const p = patience / TUNING.maxPatience;
  return p >= 0.8 ? 'delighted' : p >= 0.5 ? 'happy' : p >= 0.25 ? 'okay' : 'weary';
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** What a group of `size` might say: the lines anyone could, and those in their own voice. */
function lines(mood: Mood | 'stormed', size: number): string[] {
  const r = t().review;
  const own: Partial<Record<Mood | 'stormed', string[]>> = size === 1 ? r.solo : r.group;
  return [...r[mood], ...(own[mood] ?? [])];
}

export class Reviews {
  private bubble: Bubble;
  private emote: Phaser.GameObjects.Image;
  private line: Phaser.GameObjects.Text;
  private coins: ReturnType<typeof chip> | null = null;
  private busyUntil = 0;

  constructor(private scene: Phaser.Scene) {
    this.bubble = new Bubble(scene, { size: 22 });
    this.bubble.text.setVisible(false);
    this.emote = scene.add.image(0, 0, 'emote_happy');
    this.line = label(scene, 0, 0, '', 22, { color: TXT.ink, weight: '600', align: 'left' });
    this.bubble.container.add([this.emote, this.line]);
    this.bubble.container.setDepth(DEPTH.fx + 6).setVisible(false);
  }

  /** True while a review is on screen; the next one waits its turn (it's skipped). */
  get busy() {
    return this.scene.time.now < this.busyUntil;
  }

  /** A paying group's review, with the coins they left. `x, y` is where the tail points. */
  paid(x: number, y: number, patience: number, dish: DishId, total: number, size: number): boolean {
    if (this.busy) return false;
    const mood = moodFor(patience);
    const text = mood === 'delighted' && Math.random() < 0.5 ? t().review.dish[dish] : pick(lines(mood, size));
    this.show(x, y, EMOTE[mood], text, chip(this.scene, 0, 0, `+${num(total)}`, { tone: 'honey', icon: 'coin', size: 22, weight: '700' }));
    return true;
  }

  /** A group of `size` that gave up and left. */
  stormed(x: number, y: number, size: number) {
    if (this.busy) return;
    this.show(x, y, EMOTE.stormed, pick(lines('stormed', size)), null, 'bad');
  }

  /** One compact row, so it hides as little of the floor as it can: emote, what they said, coins. */
  private show(x: number, y: number, emote: string, text: string, coins: ReturnType<typeof chip> | null, tone: 'paper' | 'bad' = 'paper') {
    this.coins?.destroy();
    this.coins = coins;
    const b = this.bubble;
    fitImage(this.emote.setTexture(emote), 34);
    this.line.setText(text);
    const pad = 14;
    const w = pad + 34 + 10 + this.line.width + (coins ? 12 + coins.chipW : 0) + pad;
    const h = Math.max(56, this.line.height + 22);
    b.size(w, h, tone);
    const mid = -15 - h / 2;
    let cx = -w / 2 + pad;
    this.emote.setPosition(cx + 17, mid);
    cx += 34 + 10;
    this.line.setPosition(cx, mid);
    cx += this.line.width + 12;
    if (coins) {
      coins.setPosition(cx + coins.chipW / 2, mid);
      b.container.add(coins);
    }
    // Drawn as large as the other marks over the world, on screen and clear of the HUD.
    const k = markScale();
    const e = safe();
    const cxScreen = Phaser.Math.Clamp(x, e.left + (w / 2) * k + 12, e.right - (w / 2) * k - 12);
    const top = hudLayout().rects[0].y1 + 24 + (h + 15) * k;
    b.container.setPosition(cxScreen, Math.max(y, top)).setVisible(true).setAlpha(0).setScale(0.85 * k);
    this.scene.tweens.killTweensOf(b.container);
    this.scene.tweens.add({ targets: b.container, alpha: 1, scale: k, duration: 200, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: b.container, alpha: 0, y: b.container.y - 18 * k, duration: 300, delay: 2200, onComplete: () => b.container.setVisible(false) });
    this.busyUntil = this.scene.time.now + 2500;
  }
}
