import Phaser from 'phaser';
import * as THREE from 'three';
import { mugSpots } from '../sim/layout';
import type { PerkId } from '../sim/content';
import type { ShiftSim } from '../sim/shift';
import type { CampThings, Sarong } from '../view3d/env/campPerks';
import { plan } from '../view3d/plan';
import { HEIGHT } from '../view3d/site';
import { NECK, STOWED, STROKES } from '../view3d/env/campPerks';
import type { Actor, World3D } from '../view3d/world';
import { sfx } from './audio';
import type { Fly } from './campfire';
import type { Fx } from './fx';
import { music } from './music';
import { DEPTH, FX } from './theme';

/** One guest's ginger drink. */
interface Cup {
  mug: THREE.Object3D;
  drinker: Actor;
  /** Where it stands on the table, in world metres. */
  home: THREE.Vector3;
  /** On the table, not in the air or in a guest's hands. */
  down: boolean;
}

/** The ginger drinks at one table, from the moment the group sits down until the table is cleared. */
interface Round {
  members: Actor[];
  poured: boolean;
  cups: Cup[];
  /** Seconds until somebody takes a sip. */
  sip: number;
}

/** A guest with a sarong round them, or on its way to them. */
interface Wrap {
  actor: Actor;
  sarong: Sarong;
  on: boolean;
  /** Walking out, and the nearest they've come to the railing so far, in cm. */
  leaving: boolean;
  near: number;
}

/** The pitch of each stroke on the bamboo drum, next to the A it's made as: that A twice, then up to a D. */
const BEATS = [1, 1, 1.335];
/** Milliseconds between two mugs of a round, and between two guests wrapping up. */
const NEXT_MUG = 150;
const NEXT_WRAP = 150;
/** Milliseconds between two curls of steam off one mug. */
const MUG_STEAM = 850;
/** Seconds a dirty plate takes round Rabbit's side, into the basket or out of it. */
const STOW_S = 0.4;
/** How far a guest can toss a sarong back over the railing, in cm. */
const TOSS_FROM = 300;

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * The Pine Forest's perks at work through a night. The sim says what they're worth; this plays
 * them: who gets a ginger drink, who wraps up in a sarong, and what becomes of both.
 */
export class CampPerks {
  private readonly camp: CampThings;
  /** Who sits at each table. */
  private readonly seats = new Map<number, Actor[]>();
  private readonly rounds = new Map<number, Round>();
  private readonly wraps: Wrap[] = [];
  private readonly mugSteam?: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly boil?: Phaser.GameObjects.Particles.ParticleEmitter;
  private boiling = false;
  private nextCurl = 0;
  private readonly tune?: Phaser.GameObjects.Particles.ParticleEmitter;
  private singing = false;
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sim: ShiftSim,
    private readonly world: World3D,
    private readonly fx: Fx,
    private readonly fly: Fly,
    /** Whether a perk's things are in the clearing yet, on the night they pop in. */
    private readonly shown: (id: PerkId) => boolean,
  ) {
    this.camp = world.camp!;
    if (this.camp.kettle) {
      const curls = { speedY: { min: -24, max: -17 }, speedX: { min: -3, max: 5 }, lifespan: 1800, alpha: { values: [0, 0.95, 0.8, 0] }, rotate: { min: -12, max: 12 }, emitting: false };
      this.mugSteam = scene.add.particles(0, 0, 'curl', { ...curls, scale: { start: 0.42, end: 0.66 } }).setDepth(DEPTH.groupUi - 20);
      this.boil = scene.add.particles(0, 0, 'curl', { ...curls, speedX: { min: 4, max: 14 }, scale: { start: 0.55, end: 0.95 }, frequency: 520 }).setDepth(DEPTH.groupUi - 20);
    }
    if (this.camp.singer) this.tune = fx.notes(900).stop();
  }

  /** A group has a table, and its members are hopping into their seats. */
  seated(members: Actor[], tableId: number) {
    this.seats.set(tableId, members);
    if (this.camp.kettle) this.rounds.set(tableId, { members, poured: false, cups: [], sip: 2.5 });
  }

  /** Down to their last heart: everyone in the group wraps up, one after another. */
  wrapped(members: Actor[]) {
    members.forEach((m, i) => this.scene.time.delayedCall(i * NEXT_WRAP, () => this.wrapUp(m)));
  }

  /** A group gets up to go. They keep their sarongs on as far as the railing. */
  leaving(members: Actor[]) {
    for (const w of this.wraps) if (members.includes(w.actor)) w.leaving = true;
    for (const [tableId, at] of this.seats) if (at === members) this.seats.delete(tableId);
    for (const m of members) m.char.lean = 0;
  }

  /** A dish is up, and Panda lets everyone know. */
  dishReady() {
    const { drum } = this.camp;
    if (!drum) return;
    drum.beat();
    const p = this.world.iso.projectWorld(drum.object.position);
    STROKES.forEach((at, i) =>
      this.scene.time.delayedCall(at * 1000, () => {
        sfx(this.scene, 'drum', { rate: BEATS[i] });
        this.fx.ripple(p.x, p.y, FX.notes[1]);
      }),
    );
  }

  /** A grumpy guest won over: the singer hops and plays a flourish. */
  cheered() {
    if (!this.singing) return;
    this.camp.singer!.cheer();
    const p = this.world.iso.projectWorld(this.camp.songFrom!);
    this.fx.noteFlourish(p.x, p.y);
  }

  /** Guests about to be taken out of the world. Whatever they still have on goes home without them. */
  gone(members: Actor[]) {
    for (const w of this.wraps.filter((w) => members.includes(w.actor))) this.giveBack(w);
  }

  /** Rabbit clears a table, the mugs with it. */
  bussed(tableId: number) {
    const round = this.rounds.get(tableId);
    if (!round) return;
    this.rounds.delete(tableId);
    const { basket, hero } = this.world;
    for (const { mug } of round.cups) {
      const gone = () => this.camp.mugs!.remove(mug);
      if (basket) this.fly(mug, (out) => basket.mouth(out), STOW_S, 0.1, gone, this.roundRabbit());
      else this.fly(mug, (out) => hero.char.handsPoint(out), 0.24, 0.12, gone);
    }
  }

  // ---------------------------------------------------------------------------
  // Back basket
  // ---------------------------------------------------------------------------

  /** A dirty plate goes round Rabbit's side into the basket, turning on edge as it goes. */
  stow(plate: THREE.Object3D, landed: () => void) {
    const { basket, hero } = this.world;
    const { tweens } = this.scene;
    const land = () => {
      tweens.killTweensOf([plate.rotation, plate.scale]);
      landed();
    };
    this.fly(plate, (out) => basket!.mouth(out), STOW_S, 0.16, land, this.roundRabbit());
    plate.rotation.set(0, hero.rest ?? hero.face, 0, 'YXZ');
    tweens.add({ targets: plate.rotation, x: -1.2, duration: STOW_S * 1000 });
    tweens.add({ targets: plate.scale, x: STOWED, y: STOWED, z: STOWED, duration: STOW_S * 1000 });
  }

  /** And back round into the wash, the `i`th of them a moment after the one before. */
  unstow(plate: THREE.Object3D, i: number, basin: THREE.Vector3, done: () => void) {
    this.scene.time.delayedCall(i * 90, () => {
      this.fly(plate, (out) => out.copy(basin), STOW_S, 0.3, done, this.roundRabbit());
      plate.scale.setScalar(STOWED);
    });
  }

  /** Out past Rabbit's elbow, on the side nearer the camera. */
  private roundRabbit(): THREE.Vector3 {
    const { rest, face } = this.world.hero;
    const [x, z] = [Math.cos(rest ?? face), -Math.sin(rest ?? face)];
    return new THREE.Vector3(x, 0, z).multiplyScalar(x + z > 0 ? 0.42 : -0.42);
  }

  update(dt: number, live: boolean) {
    this.updateGinger(dt, live);
    this.updateSong(dt);
    for (const w of [...this.wraps]) {
      if (!w.leaving || !w.on) continue;
      const { home } = w.sarong;
      const far = Math.hypot(w.actor.x - home.x * 100, w.actor.y - home.z * 100);
      // Back over the railing from as near as their way out takes them.
      if (far > w.near + 1 && far < TOSS_FROM) this.giveBack(w);
      w.near = Math.min(w.near, far);
    }
  }

  // ---------------------------------------------------------------------------
  // Ginger drink
  // ---------------------------------------------------------------------------

  private updateGinger(dt: number, live: boolean) {
    const { kettle, mugs } = this.camp;
    if (!kettle || !mugs) return;
    const boiling = this.sim.fuel > 0 && this.shown('ginger');
    if (boiling !== this.boiling) {
      this.boiling = boiling;
      if (boiling) this.boil!.start();
      else this.boil!.stop();
    }
    const tip = this.world.iso.projectWorld(kettle.spout(this.tmp));
    this.boil!.setPosition(tip.x, tip.y);

    const steaming: Cup[] = [];
    for (const [tableId, round] of this.rounds) {
      const g = this.sim.groupAtTable(tableId);
      if (!g) {
        // They left without eating, so nobody comes to clear the table.
        if (!this.sim.tables[tableId].dirty) this.leaveMugs(tableId, round);
        continue;
      }
      if (!round.poured) {
        round.poured = round.members.every((m) => m.seat && !m.moving);
        if (round.poured) this.pour(round, tableId);
        continue;
      }
      // It warms them until Rabbit has their order.
      if (g.state !== 'browsing' && g.state !== 'ordering') continue;
      const down = round.cups.filter((c) => c.down);
      steaming.push(...down);
      if (live) round.sip -= dt;
      if (round.sip > 0) continue;
      round.sip = 1.8 + Math.random() * 2.2;
      const free = down.filter((c) => c.drinker.char.wrapped === 0);
      if (free.length) this.takeSip(pick(free));
    }
    this.nextCurl -= dt * 1000 * steaming.length;
    if (this.nextCurl <= 0 && steaming.length) {
      this.nextCurl += MUG_STEAM;
      const { x, y, z } = pick(steaming).home;
      const p = this.world.iso.projectWorld(this.tmp.set(x, y + 0.13, z));
      this.mugSteam!.emitParticleAt(p.x, p.y);
    }
  }

  /** The kettle tips once for each of them, and a full mug hops over into their hands. */
  private pour(round: Round, tableId: number) {
    const { scene, camp } = this;
    const { tables, fire } = plan();
    const def = tables[tableId];
    const spots = mugSpots(def.size);
    const dur = 0.3 + Math.hypot(def.x - fire!.x, def.y - fire!.y) / 1100;
    round.members.forEach((m, i) => {
      scene.time.delayedCall(i * NEXT_MUG, () => {
        if (this.rounds.get(tableId) !== round) return;
        const mug = camp.mugs!.add();
        const home = new THREE.Vector3((def.x + spots[i].x) / 100, HEIGHT.tableTop / 100, (def.y + spots[i].y) / 100);
        const cup: Cup = { mug, drinker: m, home, down: false };
        round.cups.push(cup);
        camp.kettle!.pour();
        sfx(scene, 'pour');
        camp.kettle!.spout(mug.position);
        // Its handle out to the side, where the camera sees it.
        mug.rotation.set(0, m.face - 0.5, 0, 'YXZ');
        const hands = m.char;
        scene.tweens.add({ targets: hands, reach: 0.9, duration: 220, ease: 'Sine.easeOut' });
        this.fly(mug, (out) => hands.handsPoint(out), dur, 0.55, () => {
          scene.tweens.add({ targets: hands, reach: 0, duration: 260, delay: 90 });
          this.fly(mug, (out) => out.copy(home), 0.26, 0.05, () => {
            cup.down = true;
            sfx(scene, 'serve', { rate: 1.6 + i * 0.08, volume: 0.3 });
          });
        });
        mug.scale.setScalar(0.3);
        scene.tweens.add({ targets: mug.scale, x: 1, y: 1, z: 1, duration: 160 });
      });
    });
  }

  /** Up in both hands, tipped for a moment, and back down. */
  private takeSip(cup: Cup) {
    const { scene } = this;
    const { mug, drinker, home } = cup;
    const hands = drinker.char;
    cup.down = false;
    const toHands = (out: THREE.Vector3) => hands.handsPoint(out);
    scene.tweens.add({ targets: hands, reach: 0.86, duration: 230, hold: 520, yoyo: true, ease: 'Sine.easeInOut' });
    this.fly(mug, toHands, 0.23, 0.02, () => {
      scene.tweens.add({ targets: mug.rotation, x: -0.5, duration: 180, hold: 130, yoyo: true, ease: 'Sine.easeInOut' });
      this.fly(mug, toHands, 0.5, 0, () => this.fly(mug, (out) => out.copy(home), 0.24, 0.02, () => (cup.down = true)));
    });
  }

  /** What's left of a round nobody will clear is gone in a puff. */
  private leaveMugs(tableId: number, round: Round) {
    this.rounds.delete(tableId);
    for (const { mug } of round.cups) {
      const p = this.world.iso.projectWorld(mug.position);
      this.fx.puff(p.x, p.y, 2);
      this.camp.mugs!.remove(mug);
    }
  }

  // ---------------------------------------------------------------------------
  // Campfire songs
  // ---------------------------------------------------------------------------

  /** Nobody sings round a fire that's out. While it burns, everyone it warms sways along. */
  private updateSong(dt: number) {
    const { singer, songFrom } = this.camp;
    if (!singer) return;
    const singing = this.sim.fuel > 0 && this.shown('songs');
    if (singing !== this.singing) {
      this.singing = singer.character.strumming = singing;
      music(this.scene)?.strum(singing);
      if (singing) this.tune!.start();
      else this.tune!.stop();
    }
    const p = this.world.iso.projectWorld(songFrom!);
    this.tune!.setPosition(p.x, p.y);
    const sway = singer.character.body.rotation.z * 1.4;
    for (const [tableId, members] of this.seats) {
      const to = singing && this.sim.isWarm(tableId) ? sway : 0;
      for (const { char } of members) char.lean += (to - char.lean) * Math.min(1, dt * 7);
    }
  }

  // ---------------------------------------------------------------------------
  // Warm sarongs
  // ---------------------------------------------------------------------------

  /** A sarong comes off the railing, over to the guest and round their shoulders. */
  private wrapUp(actor: Actor) {
    const { scene } = this;
    const rail = this.camp.sarongs!;
    const free = rail.filter((s) => !this.wraps.some((w) => w.sarong === s));
    // With every one of them out, somebody gets a twin.
    const sarong = free.length ? pick(free) : twin(pick(rail));
    const { hung, worn } = sarong;
    const wrap: Wrap = { actor, sarong, on: false, leaving: false, near: Infinity };
    this.wraps.push(wrap);
    const { body } = actor.char;
    sfx(scene, 'cloth', { rate: 1.2, volume: 0.8 });
    scene.tweens.add({ targets: hung.rotation, y: Math.PI * 2 + actor.face - Math.PI / 2, duration: 520, ease: 'Sine.easeOut' });
    this.fly(hung, (out) => shoulders(body, out), 0.52, 0.85, () => {
      hung.visible = false;
      wrap.on = true;
      body.add(worn);
      worn.visible = true;
      worn.scale.set(1.14, 0.12, 1.14);
      scene.tweens.add({ targets: worn.scale, x: 1, y: 1, z: 1, duration: 320, ease: 'Back.easeOut' });
      scene.tweens.add({ targets: actor.char, wrapped: 1, duration: 220, ease: 'Sine.easeOut' });
      sfx(scene, 'cloth');
    });
  }

  /** Off it comes, and back over the railing. */
  private giveBack(wrap: Wrap) {
    const { scene } = this;
    const { actor, sarong } = wrap;
    const { hung, worn, home } = sarong;
    if (wrap.on) {
      scene.tweens.add({ targets: actor.char, wrapped: 0, duration: 180 });
      shoulders(actor.char.body, hung.position);
    }
    scene.tweens.killTweensOf(worn.scale);
    worn.visible = false;
    this.camp.closet!.add(worn);
    hung.visible = true;
    scene.tweens.killTweensOf(hung.rotation);
    scene.tweens.add({ targets: hung.rotation, y: 0, duration: 480, ease: 'Sine.easeInOut' });
    this.fly(hung, (out) => out.copy(home), 0.5, 0.7, () => {
      this.wraps.splice(this.wraps.indexOf(wrap), 1);
      if (!this.camp.sarongs!.includes(sarong)) {
        hung.removeFromParent();
        worn.removeFromParent();
      }
      sfx(scene, 'cloth', { rate: 0.85, volume: 0.6 });
    });
    wrap.on = false;
  }
}

/** Another of the same sarong, from where it hangs. */
function twin({ hung, worn, home }: Sarong): Sarong {
  const copy = { hung: hung.clone(), worn: worn.clone(), home };
  copy.hung.position.copy(home);
  copy.hung.rotation.set(0, 0, 0);
  return copy;
}

/** Where a sarong sits round a guest's neck, in world metres. */
function shoulders(body: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  body.updateWorldMatrix(true, false);
  return body.localToWorld(out.set(0, NECK, 0));
}
