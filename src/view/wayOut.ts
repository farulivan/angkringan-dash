import type Phaser from 'phaser';
import * as THREE from 'three';
import type { EventId } from '../sim/content';
import type { PhotoPlace, Seat } from '../sim/layout';
import { PHOTO, onDeck } from '../sim/places/forestLayout';
import type { Group, Member } from '../sim/shift';
import { SELFIE_ARM, buildBesek, buildSelfieStick, type SnackStand } from '../view3d/env/stops';
import { markScale, plan } from '../view3d/plan';
import { headTexture } from '../view3d/portraits';
import type { Actor, World3D } from '../view3d/world';
import { PRINT } from './art';
import { sfx } from './audio';
import type { Fly } from './campfire';
import type { Fx } from './fx';
import type { Hud } from './hud';
import { t } from './i18n';
import { safe, visible } from './size';
import { DEPTH, FLOAT } from './theme';

/** What a group that has paid still does before it goes home: a photo, and how many coins it spends on snacks. */
interface Errand {
  photo: boolean;
  snacks: number;
}

/** A group getting together in front of the heart. */
interface Shot {
  places: PhotoPlace[];
  speed: number;
  /** Everyone on the deck, in the order they stepped onto it. Each takes the next place. */
  on: { m: Actor; member: Member; at: PhotoPlace; done: () => void }[];
  ready: number;
}

/** Milliseconds between two members of a group setting off. */
export const NEXT_OUT = 330;
/** Milliseconds from everyone being in place to the pose, then to the flash, and how long they hold it after that. */
const SETTLE = 220;
const SMILE = 560;
const HOLD = 620;
/** Arms in a pose: one thrown up, and one hanging. The other arm's turn about Z is the opposite. */
const UP: [x: number, z: number] = [0.35, 2.05];
const DOWN: [x: number, z: number] = [-0.05, 0.16];

/**
 * The way out of the Pine Forest. Most groups walk straight off. A happy one may stop at the photo
 * spot, and somebody in it may take a box of snacks home.
 */
export class WayOut {
  private readonly errands = new Map<number, Errand>();
  private readonly stand?: SnackStand;
  /** Every box handed over is a copy of this one. */
  private readonly box?: THREE.Group;
  private readonly stick?: THREE.Group;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World3D,
    private readonly fx: Fx,
    private readonly hud: Hud,
    private readonly fly: Fly,
    perks: Record<string, number>,
  ) {
    this.stand = world.camp!.snacks;
    if (this.stand) this.box = buildBesek();
    if (perks.photo) this.stick = buildSelfieStick();
  }

  /** A group has paid. What it spends on snacks stays off the HUD until they're handed over at the stand. */
  paid(groupId: number, errand: Errand) {
    if (!errand.photo && !errand.snacks) return;
    this.errands.set(groupId, errand);
    this.hud.hold(errand.snacks);
  }

  /** The night is over: coins still on their way to the stand land now. */
  close() {
    for (const { snacks } of this.errands.values()) if (snacks) this.land(snacks);
    this.errands.clear();
  }

  /** A group gets up from its table and goes, by way of its stops, in file with anyone else who's leaving. */
  leave(g: Group, members: Actor[], from: Seat[], speed: number, gone: () => void) {
    const errand = this.errands.get(g.id);
    const { exitBy, photo } = plan();
    const shot: Shot | null = errand?.photo ? { places: photo!.places(g.size), speed, on: [], ready: 0 } : null;
    // Whoever walks at the back: the last one up from the table, or the first one onto the deck.
    const buyer = shot ? 0 : members.length - 1;
    members.forEach((m, i) => {
      const buys = !!errand?.snacks && i === buyer;
      const legs = exitBy!(from[i], { photo: !!shot, snacks: buys });
      const stops = [
        ...(shot ? [(done: () => void) => this.join(shot, m, g.members[i], done)] : []),
        ...(buys ? [(done: () => void) => this.buy(m, g.id, done)] : []),
      ];
      const go = (k: number) =>
        m.walk(
          legs[k],
          speed,
          () => {
            if (stops[k]) return stops[k](() => go(k + 1));
            // They wait off screen for the rest of the group, in nobody's way.
            m.inFile = false;
            gone();
          },
          true,
        );
      this.scene.time.delayedCall(i * NEXT_OUT, () => go(0));
    });
  }

  // ---------------------------------------------------------------------------
  // The photo spot
  // ---------------------------------------------------------------------------

  /** Onto the deck, the back row up on the bench first. With everyone in place, they pose. */
  private join(shot: Shot, m: Actor, member: Member, done: () => void) {
    const { places, speed, on } = shot;
    const at = places[on.length];
    on.push({ m, member, at, done });
    // A face that hasn't been drawn yet takes a moment, so each is drawn on its own.
    headTexture(this.scene, member, this.world.event);
    m.rest = at.face;
    const ready = () => {
      if (++shot.ready === places.length) this.scene.time.delayedCall(SETTLE, () => this.pose(shot));
    };
    if (at.foot) m.walk([at.foot], speed, () => m.hopTo(at, { dur: 0.34, arc: 26, face: at.face }, ready));
    else m.walk([at], speed, ready);
  }

  /** The one at the front left holds up a phone on a stick, and the rest throw an arm up on their free side. */
  private pose(shot: Shot) {
    const { scene } = this;
    const { on } = shot;
    const holder = on[Math.max(0, on.length - 2)].m;
    const stick = this.stick!;
    holder.char.armL.add(stick);
    stick.position.set(0, -0.21, 0);
    stick.scale.setScalar(0.01);
    scene.tweens.add({ targets: stick.scale, x: 1, y: 1, z: 1, duration: 260, ease: 'Back.easeOut' });
    sfx(scene, 'pop', { rate: 1.3, volume: 0.5 });
    const middle = on.reduce((sum, { at }) => sum + (at.x - at.y) / on.length, 0);
    for (const { m, at } of on) {
      // -1 on the left of the group on screen, 1 on the right, 0 for one with nobody beside them.
      const side = Math.sign(Math.round(at.x - at.y - middle));
      const { arms } = m.char;
      const [left, right] = [side <= 0 ? UP : DOWN, side >= 0 ? UP : DOWN];
      arms.left = m === holder ? SELFIE_ARM : [left[0], -left[1]];
      arms.right = right;
      scene.tweens.add({ targets: m.char, posing: 1, lean: side * 0.07, duration: 260, ease: 'Back.easeOut' });
    }
    scene.time.delayedCall(SMILE, () => this.flash(shot, stick.localToWorld(new THREE.Vector3(0, -0.46, 0))));
    scene.time.delayedCall(SMILE + HOLD, () => this.disperse(shot));
  }

  private flash(shot: Shot, phone: THREE.Vector3) {
    const { fx, scene } = this;
    const p = this.world.iso.projectWorld(phone);
    const k = markScale();
    sfx(scene, 'click', { rate: 1.7 });
    fx.flash(p.x, p.y, 620);
    scene.time.delayedCall(140, () => {
      sfx(scene, 'pickup', { rate: 1.25, volume: 0.7 });
      this.sendPrint(shot.on.map((o) => o.member), { x: p.x, y: p.y });
      const heart = this.inHeart(0, 170);
      fx.emote(heart.x, heart.y + 20 * k, 'emote_hearts', 62);
    });
  }

  /** A point on screen in the frame behind them, `right` of its middle and `h` up. */
  private inHeart(right: number, h: number): { x: number; y: number } {
    const at = onDeck(right, PHOTO.frame.down);
    const { x, y } = this.world.project(at.x, at.y, h);
    return { x, y };
  }

  /** A print of it pops out of the phone, hangs over the valley to be looked at, then sails off to the trail and whoever comes next. */
  private sendPrint(members: Member[], from: { x: number; y: number }) {
    const { scene } = this;
    const k = markScale();
    const print = buildPrint(scene, members, this.world.event).setPosition(from.x, from.y).setScale(0).setDepth(DEPTH.fx + 2);
    const half = (PRINT.w / 2 + 10) * k;
    const edge = this.inHeart(-PHOTO.frame.half, 135);
    const at = { x: Math.max(safe().left + half, edge.x - half), y: edge.y };
    scene.tweens.add({ targets: print, scale: k, ...at, angle: -8, duration: 380, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: print, angle: -3, duration: 520, delay: 380, yoyo: true, ease: 'Sine.easeInOut' });
    const { line } = plan();
    const mouth = line.entry(line.spots[line.spots.length - 1])[0];
    const to = { x: this.world.project(mouth.x, mouth.y, 0).x, y: visible().bottom + 80 * k };
    const delay = 1250;
    const duration = 1050;
    scene.tweens.add({ targets: print, x: to.x, duration, delay, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: print, y: to.y, duration, delay, ease: 'Back.easeIn', easeParams: [1.1] });
    scene.tweens.add({ targets: print, scale: k * 0.62, angle: 26, duration, delay, ease: 'Sine.easeIn', onComplete: () => print.destroy() });
  }

  /** Arms down and off the deck, the front row first. */
  private disperse({ on, speed }: Shot) {
    const { scene } = this;
    const { way } = plan().photo!;
    const stick = this.stick!;
    scene.tweens.add({ targets: stick.scale, x: 0.01, y: 0.01, z: 0.01, duration: 160, onComplete: () => stick.removeFromParent() });
    [...on].reverse().forEach(({ m, at, done }, i) => {
      scene.tweens.add({ targets: m.char, posing: 0, lean: 0, duration: 200 });
      scene.time.delayedCall(140 + i * NEXT_OUT, () => {
        const off = () => m.walk([way], speed, done);
        if (at.foot) m.hopTo(at.foot, { dur: 0.28, arc: 14 }, off);
        else off();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // The snack stand
  // ---------------------------------------------------------------------------

  /** A box off the top of the pile into their hands, a coin into the rooster, and off they go with it. */
  private buy(m: Actor, groupId: number, done: () => void) {
    const { scene, fx } = this;
    const { char } = m;
    const { object, pile, slot } = this.stand!;
    m.rest = plan().snacks!.face;
    scene.tweens.add({ targets: char, reach: 0.9, duration: 200, ease: 'Sine.easeOut' });
    scene.time.delayedCall(200, () => {
      const box = this.box!.clone();
      // Right where the top one lies, which has another under it.
      object.localToWorld(box.position.copy(pile));
      this.world.scene.add(box);
      sfx(scene, 'pickup');
      this.fly(box, (out) => char.handsPoint(out), 0.34, 0.14, () => {
        char.hold([box]);
        scene.tweens.add({ targets: char, reach: 0, duration: 180 });
      });
      const from = this.world.project(m.x, m.y, 62);
      const to = this.world.iso.projectWorld(object.localToWorld(slot.clone()));
      fx.tossCoin(from, to, () => {
        const errand = this.errands.get(groupId);
        if (!errand) return;
        this.errands.delete(groupId);
        this.land(errand.snacks);
      });
    });
    scene.time.delayedCall(780, done);
  }

  /** The coin drops in: the rooster rocks, and what they paid flies up to the HUD. */
  private land(n: number) {
    const { scene, hud, fx } = this;
    const { bank, object, slot } = this.stand!;
    scene.tweens.killTweensOf(bank.rotation);
    const rock = { t: 0 };
    scene.tweens.add({ targets: rock, t: 1, duration: 420, onUpdate: () => (bank.rotation.z = Math.sin(rock.t * Math.PI * 3) * (1 - rock.t) * 0.3) });
    sfx(scene, 'ding', { rate: 2.2, volume: 0.4 });
    sfx(scene, 'coins', { rate: 1.15 });
    const p = this.world.iso.projectWorld(object.localToWorld(slot.clone()));
    let first = true;
    fx.flyCoins(p.x, p.y, Math.min(6, 2 + Math.floor(n / 2)), hud.coinAt(), () => {
      if (first) hud.release(n);
      first = false;
      hud.bump();
    });
    const k = markScale();
    const words = fx.floatText(p.x, p.y - 64 * k, t().float.tookHome(n), FLOAT.honey, 34);
    words.x = Math.max(words.x, safe().left + words.width / 2 + 12);
  }

  /** Guests about to be taken out of the world. Their box goes, but what it's a copy of stays. */
  gone(members: Actor[]) {
    for (const m of members) if (m.char.holding) m.char.hold([]);
  }
}

/** How large each face is in a print, and where: the back row first, so the front one overlaps it. */
const FACES: Record<number, [x: number, y: number, size: number][]> = {
  1: [[0, 8, 50]],
  2: [[-17, 9, 42], [17, 9, 42]],
  3: [[0, -7, 36], [-18, 15, 38], [18, 15, 38]],
  4: [[-17, -8, 35], [17, -8, 35], [-18, 16, 37], [18, 16, 37]],
};

/** The photo on paper: everyone's faces in front of the heart, in the places they stood in. */
function buildPrint(scene: Phaser.Scene, members: Member[], event?: EventId): Phaser.GameObjects.Container {
  const picture = (key: string) => scene.add.image(0, 0, key).setScale(1 / PRINT.res);
  const faces = FACES[members.length].map(([x, y, size], i) => scene.add.image(x, y + PRINT.view.y, headTexture(scene, members[i], event)).setDisplaySize(size, size));
  return scene.add.container(0, 0, [picture('printView'), ...faces, picture('print')]);
}
