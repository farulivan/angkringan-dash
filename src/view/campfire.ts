import Phaser from 'phaser';
import * as THREE from 'three';
import { TUNING } from '../sim/content';
import type { Campfire } from '../sim/layout';
import type { ShiftSim } from '../sim/shift';
import { MARK, markScale, plan } from '../view3d/plan';
import type { World3D } from '../view3d/world';
import { sfx } from './audio';
import type { Fx } from './fx';
import { t } from './i18n';
import { DEPTH, FLOAT, FX } from './theme';
import { Gauge } from './ui';

/** A log's two flights, in seconds: off the woodpile into Rabbit's hands, and from there into the flames. */
const GRAB = 0.2;
const TOSS = 0.32;
/** Milliseconds between two sparks, with plenty of fire left and with little. */
const SPARKS = { high: 210, low: 620 };

/** Send a thing through the air to a point that may move, in `dur` seconds, `arc` metres over the straight line. */
export type Fly = (obj: THREE.Object3D, to: (out: THREE.Vector3) => THREE.Vector3, dur: number, arc: number, done?: () => void, round?: THREE.Vector3) => void;

/**
 * The campfire's side of a night. The sim says how much of it is left; this burns the flames down
 * to match, keeps the gauge over them, and plays it being fed and going out.
 */
export class FireView {
  /** Where Rabbit faces while taking a log off the pile, until it's time to turn back to the fire. */
  turned: number | null = null;
  private readonly at: Campfire;
  private readonly gauge: Gauge;
  /** How high the gauge floats, in cm. */
  private readonly high: number;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  /** How much of the fire the flames and the gauge show. */
  private shown = 1;
  private onGauge = 1;
  /** Logs on their way. The sim has the fire full again as Rabbit reaches for one; here it waits for the log to land. */
  private flying = 0;
  private band: keyof typeof SPARKS | 'out' = 'high';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sim: ShiftSim,
    private readonly world: World3D,
    private readonly fx: Fx,
    private readonly fly: Fly,
    /** Tonight's wood is damp, so the fire smokes even while it burns. */
    private readonly damp: boolean,
  ) {
    this.at = plan().fire!;
    this.high = world.camp?.kettle ? MARK.fire.h.kettle : MARK.fire.h.flames;
    this.sparks = scene.add
      .particles(0, 0, 'spark', {
        x: { min: -16, max: 16 },
        y: { min: -30, max: 14 },
        speedY: { min: -150, max: -55 },
        speedX: { min: -20, max: 20 },
        lifespan: { min: 800, max: 1500 },
        scale: { start: 0.42, end: 0 },
        alpha: { start: 1, end: 0.2 },
        tint: FX.sparks,
        frequency: SPARKS.high,
        blendMode: Phaser.BlendModes.ADD,
      })
      .setDepth(DEPTH.groupUi - 20);
    // A wisp off the embers once it's out, or off damp wood all night.
    this.smoke = scene.add
      .particles(0, 0, 'curl', {
        x: { min: -9, max: 9 },
        speedY: { min: -36, max: -24 },
        speedX: { min: -6, max: 8 },
        lifespan: 2100,
        scale: { start: 0.7, end: 1.15 },
        alpha: { values: [0, 0.85, 0.6, 0] },
        rotate: { min: -14, max: 14 },
        tint: FX.stoveSmoke,
        frequency: 420,
        emitting: damp,
      })
      .setDepth(DEPTH.groupUi - 20);
    this.gauge = new Gauge(scene, 0, 0, 'campfire', MARK.fire.r);
    this.gauge.container.setDepth(DEPTH.groupUi - 10).setAlpha(0);
  }

  show() {
    this.scene.tweens.add({ targets: this.gauge.container, alpha: 1, duration: 300 });
  }

  hide() {
    this.scene.tweens.add({ targets: this.gauge.container, alpha: 0, duration: 250 });
  }

  /** Where the gauge floats, on screen. */
  get over(): { x: number; y: number } {
    return this.world.project(this.at.x, this.at.y, this.high);
  }

  /** Whether a press at this pixel, `r` px round the gauge's middle at design size, is on the gauge. */
  pressed(x: number, y: number, r: number): boolean {
    const c = this.gauge.container;
    return c.alpha > 0 && Math.hypot(x - c.x, y - c.y) < r * markScale();
  }

  update(dt: number) {
    const { at, world } = this;
    if (!this.flying) this.shown = this.sim.fuel;
    world.fire?.burn(this.shown);
    // Down with the fire, and up in one quick sweep when a log lands.
    const up = this.shown - this.onGauge;
    this.onGauge = up > 0 ? this.onGauge + Math.min(up, Math.max(up * 9, 0.6) * dt) : this.shown;

    const band = this.shown <= 0 ? 'out' : this.shown < TUNING.lowFire ? 'low' : 'high';
    if (band !== this.band) {
      this.band = band;
      if (band === 'out') this.sparks.stop();
      else this.sparks.start().setFrequency(SPARKS[band]);
      if (band === 'out' || this.damp) this.smoke.start();
      else this.smoke.stop(true);
    }
    const flames = world.project(at.x, at.y, 40);
    this.sparks.setPosition(flames.x, flames.y);
    const top = world.project(at.x, at.y, band === 'out' ? 24 : 58);
    this.smoke.setPosition(top.x, top.y);

    const now = this.scene.time.now;
    const beat = band === 'high' ? 0 : band === 'low' ? Math.sin(now / 150) * 0.06 : Math.sin(now / 110) * 0.09;
    const { over } = this;
    this.gauge.set(this.onGauge, band !== 'high');
    this.gauge.container.setPosition(over.x, over.y).setScale(markScale() * (1 + beat));
  }

  /** Under a third left. */
  low() {
    sfx(this.scene, 'pop', { rate: 0.7, volume: 0.8 });
  }

  out() {
    sfx(this.scene, 'storm', { rate: 1.3, volume: 0.6 });
    const { x, y } = this.gauge.container;
    this.fx.floatText(x, y - 44 * markScale(), t().float.fireOut, FLOAT.coral, 32);
  }

  /**
   * Rabbit turns to the woodpile, takes a log, turns back and tosses it in. The flames leap as
   * it lands, with more sparks and a cheer if the fire was out. The sim keeps Rabbit here until
   * the log is on its way (`TUNING.feedPause`).
   */
  fed(relit: boolean) {
    const { scene, world, at } = this;
    const { wood, spot } = at;
    const hands = world.hero.char;
    const log = world.log();
    // Lying the way the others do, then across the hands.
    log.rotation.y = wood.face - Math.PI / 2;
    this.flying++;
    this.turned = Math.atan2(wood.x - spot.x, wood.y - spot.y);
    scene.tweens.killTweensOf(hands);
    hands.reach = 1;
    scene.tweens.add({ targets: log.rotation, y: wood.face, duration: GRAB * 1000 });
    sfx(scene, 'pickup', { rate: 0.75 });
    this.fly(log, (out) => hands.handsPoint(out), GRAB, 0.08, () => {
      this.turned = null;
      // End over end on the way.
      scene.tweens.add({ targets: log.rotation, z: Math.PI, duration: TOSS * 1000 });
      scene.tweens.add({ targets: hands, reach: 0, duration: 200, delay: 120 });
      this.fly(log, (out) => out.set(at.x / 100, 0.2, at.y / 100), TOSS, 0.42, () => {
        world.drop(log);
        this.flying--;
        world.fire?.flare();
        this.sparks.emitParticle(relit ? 40 : 16);
        sfx(scene, 'seat', { rate: 0.7 });
        if (relit) sfx(scene, 'cheer', { volume: 0.6 });
      });
    });
  }
}
