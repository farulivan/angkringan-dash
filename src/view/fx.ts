import Phaser from 'phaser';
import { DEPTH, TXT, FX, title } from './theme';
import { settings } from './settings';

/** Small, reusable juice: floating text, emotes, puffs, coin showers, bursts, shake. */
export class Fx {
  private burstEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private crumbs: Phaser.GameObjects.Particles.ParticleEmitter;

  /** `scale` says how much larger than design size text and emotes over the world are drawn. */
  constructor(
    private scene: Phaser.Scene,
    private scale: () => number = () => 1,
  ) {
    this.burstEmitter = scene.add.particles(0, 0, 'spark', {
      speed: { min: 140, max: 340 },
      angle: { min: 200, max: 340 },
      lifespan: 750,
      gravityY: 520,
      scale: { start: 1, end: 0 },
      tint: FX.burst,
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    }).setDepth(DEPTH.fx);
    this.crumbs = scene.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 110 },
      angle: { min: 220, max: 320 },
      gravityY: 400,
      lifespan: 500,
      scale: { start: 0.45, end: 0.1 },
      tint: FX.crumbs,
      emitting: false,
    }).setDepth(DEPTH.fx - 1);
  }

  floatText(x: number, y: number, text: string, color: string, size: number, delay = 0, rise = 70) {
    const k = this.scale();
    size *= k;
    rise *= k;
    const t = title(this.scene, x, y, text, size, { color, stroke: TXT.ink, strokeW: Math.max(5, size / 6) })
      .setDepth(DEPTH.fx + 5)
      .setAlpha(0)
      .setScale(0.6);
    this.scene.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 180, delay, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      y: y - rise,
      duration: 1300,
      delay,
      ease: 'Cubic.easeOut',
      onComplete: () => this.scene.tweens.add({ targets: t, alpha: 0, duration: 250, onComplete: () => t.destroy() }),
    });
    return t;
  }

  emote(x: number, y: number, key: string, size = 54) {
    const k = this.scale();
    const e = this.scene.add.image(x, y, key).setDepth(DEPTH.fx);
    const s = (size * k) / Math.max(e.width, e.height);
    e.setScale(0);
    this.scene.tweens.add({ targets: e, scale: s, y: y - 30 * k, duration: 280, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: e, alpha: 0, y: y - 46 * k, duration: 320, delay: 1000, onComplete: () => e.destroy() });
    return e;
  }

  puff(x: number, y: number, count = 6, tint: number = FX.steam) {
    for (let i = 0; i < count; i++) {
      const p = this.scene.add.image(x, y, 'puff').setScale(0.4).setAlpha(0.8).setTint(tint).setDepth(DEPTH.fx);
      this.scene.tweens.add({
        targets: p,
        x: x + (Math.random() - 0.5) * 90,
        y: y - 20 - Math.random() * 40,
        scale: 1.1,
        alpha: 0,
        duration: 520,
        onComplete: () => p.destroy(),
      });
    }
  }

  burst(x: number, y: number, count = 24) {
    this.burstEmitter.explode(count, x, y);
  }

  crumbsAt(x: number, y: number, count = 5) {
    this.crumbs.explode(count, x, y);
  }

  /** Coins pop out, then fly to the HUD counter. `onArrive` runs once per coin. */
  flyCoins(x: number, y: number, count: number, target: { x: number; y: number }, onArrive: () => void) {
    for (let i = 0; i < count; i++) {
      const c = this.scene.add.image(x, y, 'coin').setScale(0.7).setDepth(DEPTH.hud + 2);
      const sx = x + (Math.random() - 0.5) * 130;
      const sy = y - 40 - Math.random() * 70;
      this.scene.tweens.add({
        targets: c,
        x: sx,
        y: sy,
        duration: 280,
        ease: 'Quad.easeOut',
        delay: i * 45,
        onComplete: () => {
          this.scene.tweens.add({
            targets: c,
            x: target.x,
            y: target.y,
            scale: 0.5,
            duration: 560,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              c.destroy();
              onArrive();
            },
          });
        },
      });
    }
  }

  /** One coin in an arc from a hand to where it goes in. */
  tossCoin(from: { x: number; y: number }, to: { x: number; y: number }, done: () => void) {
    const k = this.scale();
    const coin = this.scene.add.image(from.x, from.y, 'coin').setScale(0.42 * k).setDepth(DEPTH.groupUi - 20);
    const arc = { t: 0 };
    this.scene.tweens.add({
      targets: arc,
      t: 1,
      duration: 360,
      ease: 'Sine.easeIn',
      onUpdate: () => coin.setPosition(from.x + (to.x - from.x) * arc.t, from.y + (to.y - from.y) * arc.t - Math.sin(arc.t * Math.PI) * 70 * k),
      onComplete: () => {
        coin.destroy();
        done();
      },
    });
  }

  /** A camera's flash, `size` across: white over everything near it, gone in a blink. */
  flash(x: number, y: number, size: number) {
    const s = (size * this.scale()) / 256;
    const g = this.scene.add.image(x, y, 'glow').setScale(s * 0.5).setDepth(DEPTH.fx + 1);
    this.scene.tweens.add({ targets: g, scale: s, duration: 90, ease: 'Quad.easeOut' });
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 300, delay: 70, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
  }

  /** Light catching something shiny: a glint that opens, turns a little and closes. */
  glint(x: number, y: number, size = 30) {
    const s = (size * this.scale()) / 48;
    const g = this.scene.add.image(x, y, 'glint').setScale(0).setTint(FX.glint).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.fx);
    this.scene.tweens.add({ targets: g, scale: s, angle: 45, duration: 260, ease: 'Sine.easeOut', yoyo: true, onComplete: () => g.destroy() });
  }

  /** Music notes drifting up off something, swaying as they go, `every` milliseconds apart. */
  notes(every: number): Phaser.GameObjects.Particles.ParticleEmitter {
    return this.scene.add
      .particles(0, 0, 'note', {
        x: { min: -10, max: 10 },
        speedY: { min: -30, max: -20 },
        speedX: { min: -12, max: 12 },
        lifespan: 2600,
        scale: { start: 0.7, end: 0.95 },
        alpha: { values: [0, 1, 1, 0] },
        rotate: { min: -20, max: 20 },
        tint: FX.notes,
        frequency: every,
      })
      .setDepth(DEPTH.groupUi - 20);
  }

  /** A fan of notes thrown up off a musician, each its own colour. */
  noteFlourish(x: number, y: number) {
    const k = this.scale();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42;
      const n = this.scene.add.image(x, y, 'note').setTint(FX.notes[i]).setScale(0).setAngle((i - 2) * 12).setDepth(DEPTH.groupUi - 20);
      this.scene.tweens.add({ targets: n, x: x + Math.cos(a) * 74 * k, y: y + Math.sin(a) * 74 * k, scale: 0.95 * k, duration: 520, delay: i * 40, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: n, alpha: 0, y: y + Math.sin(a) * 74 * k - 26 * k, duration: 380, delay: 900 + i * 40, onComplete: () => n.destroy() });
    }
  }

  /** A ring that expands from a click, so every tap feels acknowledged. */
  ripple(x: number, y: number, color: number = FX.steam) {
    const g = this.scene.add.graphics().setDepth(DEPTH.markers - 1);
    const state = { r: 8, a: 0.8 };
    this.scene.tweens.add({
      targets: state,
      r: 46,
      a: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        g.clear();
        g.lineStyle(4, color, state.a);
        g.strokeEllipse(x, y, state.r * 2, state.r * 1.1);
      },
      onComplete: () => g.destroy(),
    });
  }

  shake(duration = 180, intensity = 0.004) {
    if (!settings().shake) return;
    this.scene.cameras.main.shake(duration, intensity);
  }
}
