import Phaser from 'phaser';
import { DEPTH, PAL, W, label, title } from './theme';
import { Meter, card, chip, fitImage, iconButton, plate, tipCard, type Chip, type TipCard } from './ui';
import { settings, updateSettings } from './settings';
import { bindLang, num, resolve, t, type Text } from './i18n';
import { TRAITS, type Trait } from '../sim/content';
import type { Run } from '../sim/run';
import type { ShiftSim } from '../sim/shift';
import { HUD_BOX, hudLayout } from '../view3d/plan';
import { onResize } from './screen';
import { safe } from './size';

/**
 * Two paper plates pinned to the top corners, inside `hudLayout` (view3d/plan.ts):
 * left, the money plate: coins, the goal meter with its stars, the tip streak and the next star;
 * right, the night plate: which night with sound and pause beside it, then its event and the
 * guests still to come. Each plate is laid out at design size in a 16:9 frame, then its
 * container moves it to its corner and scales it up on a phone.
 */
const PLATE = { w: 488, h: 112, y: 74, left: 268, right: 1652 };
/** Room inside each plate, between its edge and what's on it. */
const PAD = { x: 20, y: 11 };
/** Sound and pause: their radius, and how far apart their middles are. */
const BTN = { r: 22, apart: 80 };
const TOP = PLATE.y - PLATE.h / 2;
/** The first row is as tall as the buttons; the second as tall as a chip (`chip` at size 20). */
const ROW1 = TOP + PAD.y + BTN.r;
const ROW2 = TOP + PLATE.h - PAD.y - 35 / 2;
const BAR = { x: 250, y: ROW1, w: 240, h: 20 };
/** The honey pill the coins sit in: money is honey, as on the goal meter. */
const POCKET = { w: 194, h: 42 };

export class Hud {
  readonly coinIcon: Phaser.GameObjects.Image;
  private coinsText: Phaser.GameObjects.Text;
  private meter: Meter;
  private stars: Phaser.GameObjects.Image[] = [];
  private starOn: boolean[] = [false, false, false];
  private guests: Chip;
  private streak: Chip;
  private streakIcon: Phaser.GameObjects.Image;
  private next: Chip;
  private shownStreak = -1;
  private shownGuests = -1;
  private shownNext = -1;
  private shown = 0;
  /** Coins counted by the sim that haven't landed on the plate yet (`hold`). */
  private held = 0;
  private thresholds: [number, number, number];
  private max: number;
  private left: Phaser.GameObjects.Container;
  private right: Phaser.GameObjects.Container;

  constructor(
    private scene: Phaser.Scene,
    run: Run,
    sim: ShiftSim,
    onPause: () => void,
  ) {
    const d = DEPTH.hud;
    this.thresholds = sim.cfg.stars;
    this.max = this.thresholds[2] * 1.06;
    const L = PLATE.left - PLATE.w / 2 + PAD.x;
    const R = PLATE.right - PLATE.w / 2 + PAD.x;

    // Left: the money plate. Children draw in the order they're added.
    this.left = scene.add.container(0, 0).setDepth(d);
    this.left.add(card(scene, PLATE.left, PLATE.y, PLATE.w, PLATE.h, 'world'));
    this.left.add(plate(scene, L - 4 + POCKET.w / 2, ROW1, POCKET.w, POCKET.h, { face: PAL.honeySoft, r: POCKET.h / 2 }));
    this.coinIcon = fitImage(scene.add.image(L + 17, ROW1, 'coin'), 34);
    this.coinsText = title(scene, L + 44, ROW1 - 1, '0', 36, { align: 'left' });
    this.meter = new Meter(scene, BAR.x + BAR.w / 2, BAR.y, BAR.w, BAR.h);
    this.left.add([this.coinIcon, this.coinsText, this.meter.container]);
    this.thresholds.forEach((th, i) => {
      const x = BAR.x + (BAR.w * th) / this.max;
      this.stars.push(fitImage(scene.add.image(x, BAR.y, 'star_empty'), i === 2 ? 32 : 28));
    });
    this.left.add(this.stars);
    this.streak = chip(scene, 0, ROW2, () => t().hud.tipStreak, { tone: 'deep', size: 20, icon: 'flame' });
    this.streakIcon = this.streak.list.find((o) => o instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image;
    this.next = chip(scene, 0, ROW2, '', { tone: 'honey', size: 20, icon: 'star' });
    this.left.add([this.streak, this.next]);
    bindLang(this.streak, () => (this.shownStreak = -1));

    // Right: the night plate.
    this.right = scene.add.container(0, 0).setDepth(d);
    this.right.add(card(scene, PLATE.right, PLATE.y, PLATE.w, PLATE.h, 'world'));
    const nightLabel = title(scene, R, ROW1, '', 28, { align: 'left' });
    const ev = chip(scene, 0, ROW2, () => t().event[run.modifier.id].name, { tone: 'lilac', size: 20, icon: run.modifier.icon });
    this.guests = chip(scene, 0, ROW2, '', { tone: 'deep', size: 20, icon: 'ui_guests' });
    this.right.add([nightLabel, ev, this.guests]);
    const placeRow = () => {
      ev.x = R + ev.chipW / 2;
      this.guests.x = ev.x + ev.chipW / 2 + 10 + this.guests.chipW / 2;
    };
    bindLang(nightLabel, () => {
      nightLabel.setText(run.isTutorial ? t().hud.tutorial : run.mode === 'endless' ? t().hud.night(run.night) : t().hud.nightOf(run.night, run.nightCount));
      this.shownGuests = -1;
      placeRow();
    });
    this.guests.setData('place', placeRow);

    // Far enough apart that each takes an 80 px square of presses, a fingertip's worth on a phone.
    const pauseX = PLATE.right + PLATE.w / 2 - PAD.x - BTN.r;
    const sound = iconButton(scene, pauseX - BTN.apart, ROW1, settings().sfx > 0 || settings().music > 0 ? 'ui_sound' : 'ui_mute', () => {
      const s = settings();
      const muted = s.sfx <= 0 && s.music <= 0;
      if (muted) updateSettings({ sfx: s.sfxBeforeMute ?? 0.8, music: s.musicBeforeMute ?? 0.6 });
      else updateSettings({ sfx: 0, music: 0, sfxBeforeMute: s.sfx, musicBeforeMute: s.music });
      sound.setIcon(muted ? 'ui_sound' : 'ui_mute');
    }, { r: BTN.r, hit: 40 });
    this.right.add([sound, iconButton(scene, pauseX, ROW1, 'ui_pause', onPause, { r: BTN.r, hit: 40 })]);

    const place = () => {
      const { scale: k, rects } = hudLayout();
      // Each plate's design-size box lands on its rect: the left one's corner is (16, 10), the right one's (1400, 10).
      this.left.setScale(k).setPosition(rects[0].x0 - k * HUD_BOX.x, rects[0].y0 - k * HUD_BOX.y);
      this.right.setScale(k).setPosition(rects[1].x0 - k * (W - HUD_BOX.x - HUD_BOX.w), rects[1].y0 - k * HUD_BOX.y);
    };
    place();
    onResize(scene, place);
    this.update(sim, 0);
  }

  /** Where the coin icon is on screen, for coins flying into it. */
  coinAt(): { x: number; y: number } {
    const m = this.coinIcon.getWorldTransformMatrix();
    return { x: m.tx, y: m.ty };
  }

  /** Fade the HUD out, e.g. under the night intro and report, which repeat what it says. */
  hide(instant = false) {
    if (instant) for (const o of [this.left, this.right]) o.setAlpha(0);
    else this.scene.tweens.add({ targets: [this.left, this.right], alpha: 0, duration: 250 });
  }

  show() {
    this.scene.tweens.add({ targets: [this.left, this.right], alpha: 1, duration: 300 });
  }

  /** Fade the right plate out from under a menu panel on that side, or back in. */
  fadeRight(out: boolean) {
    this.scene.tweens.add({ targets: this.right, alpha: out ? 0 : 1, duration: 200 });
  }

  /**
   * Keep `n` coins the sim has already counted off the plate until they land: tips wait in the tip
   * box until the guest who leaves last drops them in.
   */
  hold(n: number) {
    this.held += n;
  }

  release(n: number) {
    this.held = Math.max(0, this.held - n);
  }

  update(sim: ShiftSim, dt: number) {
    const target = sim.coins - this.held;
    this.shown += (target - this.shown) * Math.min(1, dt * 8);
    if (Math.abs(target - this.shown) < 0.5) this.shown = target;
    this.coinsText.setText(num(Math.round(this.shown)));
    this.meter.set(this.shown / this.max, this.shown >= this.thresholds[0]);

    this.thresholds.forEach((th, i) => {
      const on = this.shown >= th;
      if (on && !this.starOn[i]) {
        this.starOn[i] = true;
        const s = this.stars[i];
        s.setTexture('star');
        const fit = (i === 2 ? 32 : 28) / Math.max(s.width, s.height);
        this.scene.tweens.add({ targets: s, scale: { from: fit * 1.9, to: fit }, angle: { from: -30, to: 0 }, duration: 520, ease: 'Back.easeOut' });
        const at = s.getWorldTransformMatrix();
        this.scene.events.emit('hud-star', i + 1, at.tx, at.ty);
      }
    });

    // The next star's target, on the right of the money plate's second row.
    const next = this.thresholds.find((th) => this.shown < th) ?? -1;
    if (next !== this.shownNext) {
      this.shownNext = next;
      this.next.setVisible(next >= 0);
      if (next >= 0) {
        this.next.setText(num(next));
        this.next.x = PLATE.left + PLATE.w / 2 - PAD.x - this.next.chipW / 2;
      }
    }

    const waiting = sim.spawnsLeft + sim.awayCount + [...sim.groups.values()].filter((gr) => gr.state === 'queue').length;
    if (waiting !== this.shownGuests) {
      this.shownGuests = waiting;
      this.guests.setText(t().hud.guestsLeft(num(waiting)));
      (this.guests.getData('place') as () => void)();
    }

    if (sim.streak !== this.shownStreak) {
      const grew = sim.streak > this.shownStreak;
      this.shownStreak = sim.streak;
      const active = sim.streak > 0;
      this.streak.setText(active ? t().hud.streakChip(num(sim.streakMult, 1), sim.streak) : t().hud.tipStreak);
      this.streak.x = PLATE.left - PLATE.w / 2 + PAD.x + this.streak.chipW / 2;
      this.streak.setAlpha(active ? 1 : 0.7);
      if (active && grew) {
        const base = this.streakIcon.scale;
        this.scene.tweens.add({ targets: this.streakIcon, scale: { from: base * 1.5, to: base }, duration: 300, ease: 'Back.easeOut' });
      }
    }
  }

  bump() {
    const base = 34 / Math.max(this.coinIcon.width, this.coinIcon.height);
    this.scene.tweens.add({ targets: this.coinIcon, scale: { from: base * 1.3, to: base }, duration: 220, ease: 'Back.easeOut' });
  }
}

/**
 * Where coaching tips appear, in game pixels at design size, and the card's widest and narrowest.
 * With the line of guests on the left, the card is centred on `x`, `gap` above the bottom of the
 * screen, and one drawn larger keeps its left edge, so it grows away from them. Guests who line up
 * on the right come in at the bottom, so there it hangs `under` the night's card, beside the cart.
 */
const HINT = { x: 1110, gap: 24, maxW: 820, minW: 440, under: 14 };

/** Hints already shown this session, so the same tip doesn't nag every night. */
const shownHints = new Set<string>();

/** The picture on each hint's card. */
function hintIcon(id: string): string {
  if (id.startsWith('trait-')) return TRAITS[id.slice(6) as Trait]?.icon || 'arrow';
  const icons: Record<string, string> = {
    welcome: 'arrow',
    arrive: 'ui_guests',
    grumpy: 'mood_grumpy',
    sunny: 'mood_sunny',
    order: 'menuIcon',
    ticket: 'ticket',
    ready: 'dish_sate',
    pay: 'coin',
    bus: 'dirty',
    storm: 'emote_anger',
    hands: 'emote_sweat',
    streak: 'flame',
    chain: 'ui_check',
    walkedBy: 'ui_table',
    warm: 'campfire',
    fireLow: 'campfire',
    fireOut: 'campfire',
  };
  return icons[id] ?? 'arrow';
}

/** Coaching tips: a tip card out of the way of the line of guests. */
export class HintBanner {
  private card?: TipCard;
  /** Which tip the card shows. */
  private id = '';
  private hideTimer?: Phaser.Time.TimerEvent;
  private seen = shownHints;

  /** `beside` says where the room beside the cart starts, in a place whose guests line up on the right. */
  constructor(
    private scene: Phaser.Scene,
    private beside?: () => number,
  ) {}

  /** Show a message once per id (unless `force`). False when it was shown before, or tips are off. */
  show(id: string, message: Text, ms = 7000, force = false): boolean {
    if (!settings().hints && !force) return false;
    if (this.seen.has(id) && !force) return false;
    this.seen.add(id);
    this.id = id;
    this.card?.destroy();
    // As wide as the text needs on one line, up to a limit; longer tips wrap.
    const probe = label(this.scene, 0, 0, resolve(message), 24, { weight: '500' });
    const want = probe.width + 150;
    probe.destroy();
    const e = safe();
    const { scale, rects } = hudLayout();
    const { beside } = this;
    const most = beside ? (e.right - HINT.gap - beside()) / scale : HINT.maxW;
    const width = Phaser.Math.Clamp(want, HINT.minW, Math.max(HINT.minW, most));
    // The same size as the HUD's text, and never wider than the screen.
    const k = Math.min(scale, (e.right - e.left - 2 * HINT.gap) / width);
    const half = (k * width) / 2;
    const c = tipCard(this.scene, beside ? e.right - HINT.gap - half : HINT.x - width / 2 + half, 0, hintIcon(id), message, { width, role: 'world' });
    c.setDepth(DEPTH.hud).setScale(k);
    const tall = (k * c.cardH) / 2;
    const restY = beside ? rects[1].y1 + HINT.under + tall : e.bottom - HINT.gap - tall;
    c.setY(restY + (beside ? -26 : 26)).setAlpha(0);
    this.scene.tweens.add({ targets: c, alpha: 1, y: restY, duration: 280, ease: 'Back.easeOut' });
    this.card = c;
    this.hideTimer?.remove();
    this.hideTimer = this.scene.time.delayedCall(ms, () => this.hide());
    return true;
  }

  /** Hide these tips early, once what they say is no longer so. */
  settle(...ids: string[]) {
    if (ids.includes(this.id)) this.hide();
  }

  hide() {
    this.hideTimer?.remove();
    const c = this.card;
    if (!c) return;
    this.card = undefined;
    this.scene.tweens.add({ targets: c, alpha: 0, y: c.y + (this.beside ? -16 : 16), duration: 260, onComplete: () => c.destroy() });
  }
}

