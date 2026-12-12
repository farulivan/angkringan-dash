import Phaser from 'phaser';
import { DEPTH, label, title } from './theme';
import { Meter, card, chip, fitImage, iconButton, tipCard, type Chip, type TipCard } from './ui';
import { settings, updateSettings } from './settings';
import { bindLang, num, resolve, t, type Text } from './i18n';
import { TRAITS, type Trait } from '../sim/content';
import type { Run } from '../sim/run';
import type { ShiftSim } from '../sim/shift';

/**
 * Two paper plates in the top corners, inside `HUD_RECTS` (view3d/plan.ts):
 * left, the money plate: coins, the goal meter with its stars, the tip streak and the next star;
 * right, the night plate: which night with sound and pause beside it, then its event and the
 * guests still to come.
 */
const PLATE = { w: 488, h: 96, y: 66, left: 268, right: 1652 };
const ROW1 = 44;
const ROW2 = 90;
const BAR = { x: 250, y: ROW1, w: 248, h: 20 };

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
  private thresholds: [number, number, number];
  private max: number;
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: Phaser.Scene,
    run: Run,
    sim: ShiftSim,
    onPause: () => void,
  ) {
    const d = DEPTH.hud;
    this.thresholds = sim.cfg.stars;
    this.max = this.thresholds[2] * 1.06;
    const L = PLATE.left - PLATE.w / 2 + 22;
    const R = PLATE.right - PLATE.w / 2 + 22;

    // Left: the money plate.
    card(scene, PLATE.left, PLATE.y, PLATE.w, PLATE.h, 'world').setDepth(d);
    this.coinIcon = fitImage(scene.add.image(L + 18, ROW1, 'coin'), 34).setDepth(d + 1);
    this.coinsText = title(scene, L + 44, ROW1, '0', 34, { align: 'left' }).setDepth(d);
    this.meter = new Meter(scene, BAR.x + BAR.w / 2, BAR.y, BAR.w, BAR.h);
    this.meter.container.setDepth(d);
    this.thresholds.forEach((th, i) => {
      const x = BAR.x + (BAR.w * th) / this.max;
      this.stars.push(fitImage(scene.add.image(x, BAR.y, 'star_empty'), i === 2 ? 32 : 28).setDepth(d + 2));
    });
    this.streak = chip(scene, 0, ROW2, () => t().hud.tipStreak, { tone: 'well', size: 20, icon: 'flame' }).setDepth(d);
    this.streakIcon = this.streak.list.find((o) => o instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image;
    this.next = chip(scene, 0, ROW2, '', { tone: 'honey', size: 20, icon: 'star' }).setDepth(d);
    bindLang(this.streak, () => (this.shownStreak = -1));

    // Right: the night plate.
    card(scene, PLATE.right, PLATE.y, PLATE.w, PLATE.h, 'world').setDepth(d);
    const nightLabel = title(scene, R, ROW1, '', 28, { align: 'left' }).setDepth(d);
    const ev = chip(scene, 0, ROW2, () => t().event[run.modifier.id].name, { tone: 'lilac', size: 20, icon: run.modifier.icon }).setDepth(d);
    this.guests = chip(scene, 0, ROW2, '', { tone: 'well', size: 20, icon: 'ui_guests' }).setDepth(d);
    const placeRow = () => {
      ev.x = R + ev.chipW / 2 - 4;
      this.guests.x = ev.x + ev.chipW / 2 + 10 + this.guests.chipW / 2;
    };
    bindLang(nightLabel, () => {
      nightLabel.setText(run.isTutorial ? t().hud.tutorial : run.mode === 'endless' ? t().hud.night(run.night) : t().hud.nightOf(run.night, run.nightCount));
      this.shownGuests = -1;
      placeRow();
    });
    this.guests.setData('place', placeRow);

    const sound = iconButton(scene, 1808, ROW1 + 2, settings().sfx > 0 || settings().music > 0 ? 'ui_sound' : 'ui_mute', () => {
      const s = settings();
      const muted = s.sfx <= 0 && s.music <= 0;
      if (muted) updateSettings({ sfx: s.sfxBeforeMute ?? 0.8, music: s.musicBeforeMute ?? 0.6 });
      else updateSettings({ sfx: 0, music: 0, sfxBeforeMute: s.sfx, musicBeforeMute: s.music });
      sound.setIcon(muted ? 'ui_sound' : 'ui_mute');
    }, { r: 25 }).setDepth(d);
    iconButton(scene, 1864, ROW1 + 2, 'ui_pause', onPause, { r: 25 }).setDepth(d);

    // Everything added above belongs to the HUD, so it can step aside for the night report.
    this.objects = scene.children.list.filter((o) => (o as unknown as { depth: number }).depth >= d && (o as unknown as { depth: number }).depth < d + 10);
    this.update(sim, 0);
  }

  /** Fade the HUD out, e.g. under the night intro and report, which repeat what it says. */
  hide(instant = false) {
    if (instant) for (const o of this.objects) (o as unknown as { setAlpha: (a: number) => void }).setAlpha(0);
    else this.scene.tweens.add({ targets: this.objects, alpha: 0, duration: 250 });
  }

  show() {
    this.scene.tweens.add({ targets: this.objects, alpha: 1, duration: 300 });
  }

  update(sim: ShiftSim, dt: number) {
    const target = sim.coins;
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
        this.scene.events.emit('hud-star', i + 1, s.x, s.y);
      }
    });

    // The next star's target, on the right of the money plate's second row.
    const next = this.thresholds.find((th) => this.shown < th) ?? -1;
    if (next !== this.shownNext) {
      this.shownNext = next;
      this.next.setVisible(next >= 0);
      if (next >= 0) {
        this.next.setText(num(next));
        this.next.x = PLATE.left + PLATE.w / 2 - 22 - this.next.chipW / 2;
      }
    }

    const waiting = sim.spawnsLeft + [...sim.groups.values()].filter((gr) => gr.state === 'queue').length;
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
      this.streak.x = PLATE.left - PLATE.w / 2 + 18 + this.streak.chipW / 2;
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

/** Where coaching tips appear: centre, bottom edge and widest card, in game pixels. */
const HINT = { x: 1110, bottom: 1056, maxW: 820, minW: 440 };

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
  };
  return icons[id] ?? 'arrow';
}

/** Coaching tips: a tip card at the bottom of the screen, right of the line of guests. */
export class HintBanner {
  private card?: TipCard;
  private hideTimer?: Phaser.Time.TimerEvent;
  private seen = shownHints;

  constructor(private scene: Phaser.Scene) {}

  /** Show a message once per id (unless `force`). */
  show(id: string, message: Text, ms = 7000, force = false) {
    if (!settings().hints && !force) return;
    if (this.seen.has(id) && !force) return;
    this.seen.add(id);
    this.card?.destroy();
    // As wide as the text needs on one line, up to a limit; longer tips wrap.
    const probe = label(this.scene, 0, 0, resolve(message), 24, { weight: '500' });
    const want = probe.width + 150;
    probe.destroy();
    const width = Phaser.Math.Clamp(want, HINT.minW, HINT.maxW);
    const c = tipCard(this.scene, HINT.x, 0, hintIcon(id), message, { width, role: 'world' });
    c.setDepth(DEPTH.hud);
    const restY = HINT.bottom - c.cardH / 2;
    c.setY(restY + 26).setAlpha(0);
    this.scene.tweens.add({ targets: c, alpha: 1, y: restY, duration: 280, ease: 'Back.easeOut' });
    this.card = c;
    this.hideTimer?.remove();
    this.hideTimer = this.scene.time.delayedCall(ms, () => this.hide());
  }

  hide() {
    this.hideTimer?.remove();
    const c = this.card;
    if (!c) return;
    this.card = undefined;
    this.scene.tweens.add({ targets: c, alpha: 0, y: c.y + 16, duration: 260, onComplete: () => c.destroy() });
  }
}

