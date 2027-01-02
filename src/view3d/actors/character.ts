import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Kit, finishMaterial, type Finish } from '../geom';
import { PAL, blobShadow } from '../materials';
import { BODY } from './body';
import { carryPack, tieNeckerchief, wearBeret, wearHeadlamp } from './gear';
import { buildHead } from './head';
import { dressTorso, sleeve, wearBeanie, wearHat, type Hat, type OutfitSpec } from './outfits';
import { tail } from './parts';
import { SPECIES, type Species } from './species';

/**
 * Chibi characters: a shared body, an animal's head (`head.ts`, `species.ts`) and an outfit
 * (`outfits.ts`). Parts are rounded primitives merged per finish, grouped under pivots so they can
 * be animated without a skeleton. Sizes in metres; the root stands on the floor and faces +Z.
 */

export type Pose = 'stand' | 'walk' | 'sit';

/** How far out to the side the shoulders are. */
const SHOULDER_X = 0.2;
/** The arm's length from the shoulder pivot to the centre of the hand. */
const ARM = 0.21;
/** Radius of the ball hands: a carried plate rests this far above a hand's centre. */
const HAND_R = 0.068;
/** A carried plate sits this far ahead of the hands, so the short arms hold it clear of the belly. */
const HOLD_AHEAD = 0.07;
const tmpHand = new THREE.Vector3();

export interface CharacterSpec {
  species: Species;
  outfit: OutfitSpec;
  hat?: Hat;
  /**
   * Bare feet in sandals instead of shoes: flip-flops with a sage sole, or the bouncy pair with a
   * thick butter sole.
   */
  feet?: 'sandals' | 'bouncy';
}

export class Character {
  readonly root = new THREE.Group();
  // The pivots are the bones of one skinned mesh per finish, so a character costs a handful of
  // draw calls however many parts it's made of, and still animates part by part.
  readonly body = new THREE.Bone();
  readonly head = new THREE.Bone();
  readonly armL = new THREE.Bone();
  readonly armR = new THREE.Bone();
  readonly legL = new THREE.Bone();
  readonly legR = new THREE.Bone();
  /** Only on an animal whose tail shows past its clothes. */
  private readonly tail?: THREE.Bone;
  readonly shadow: THREE.Mesh;
  /** Whether it wears a headlamp. */
  readonly lamp: boolean;
  pose: Pose = 'stand';
  /**
   * How far the arms are raised toward something in front, 0 to 1: taking a plate off the counter
   * or setting one down on a table.
   */
  reach = 0;
  /** How far the hands hold a wrap closed at the chest, 0 to 1. */
  wrapped = 0;
  /** A seated guest nodding over their food. */
  eating = false;
  /** Waving the tool in the right hand (see `grip`), the way a satay seller fans the charcoal. */
  fanning = false;
  /** How hard the fan goes: 1 over a busy grill, less to keep the coals alive between dishes. */
  fanRate = 1;
  /** Playing a guitar hung across the body, its neck out to the character's left (+X). */
  strumming = false;
  /** How fast the strokes go: 1 keeps time with Town Park's music. */
  strumRate = 1;
  /** A tilt to the side while sitting or standing, in radians, for swaying along to a song. */
  lean = 0;
  /** Striking a pose: how far each arm has gone to its turn about X and then Z in `arms`, 0 to 1. */
  posing = 0;
  arms: Record<'left' | 'right', [x: number, z: number]> = { left: [0, 0], right: [0, 0] };
  /** How fast the legs go round: 1 for a stroll, more for someone hurrying between tables. */
  cadence = 1;
  /** How high each step lifts the body: the bouncy sandals put a spring in it. */
  private readonly hop: number;
  /** Seconds offset so a crowd doesn't breathe in sync. */
  private readonly phase = Math.random() * 10;
  private walkT = 0;
  private fanT = 0;
  private held: THREE.Object3D[] = [];
  private tool?: THREE.Object3D;

  constructor(spec: CharacterSpec) {
    /** Each part's kit, the bone it hangs from, and where it sits on that bone. */
    const parts: [Kit, THREE.Bone, THREE.Matrix4 | null][] = [];
    const head = SPECIES[spec.species];
    const o = spec.outfit;
    const furHand = head.fur;
    this.hop = spec.feet === 'bouncy' ? 0.075 : 0.045;

    // Legs and shoes, pivoting at the hip.
    for (const [leg, s] of [[this.legL, -1], [this.legR, 1]] as const) {
      const k = new Kit();
      k.add('fabric', G.capsule(0.072, 0.1, 12), o.legs ?? PAL.charcoal, { y: -0.11 });
      if (spec.feet) {
        // A foot in the fur's colour on a flat sole, a Y strap between the toes.
        const thick = spec.feet === 'bouncy' ? 0.04 : 0.022;
        const sole = spec.feet === 'bouncy' ? PAL.butter : PAL.sage;
        const strap = spec.feet === 'bouncy' ? PAL.coral : PAL.periwinkle;
        k.add('satin', G.box(0.15, thick, 0.22, thick / 2), sole, { y: -0.245 + thick / 2, z: 0.035 });
        k.add('fur', G.ball(1, 16, 12), furHand, { sx: 0.07, sy: 0.045, sz: 0.1, y: -0.215 + thick, z: 0.035 });
        for (const sx of [-1, 1]) k.add('satin', G.between(new THREE.Vector3(0, -0.2 + thick, 0.1), new THREE.Vector3(sx * 0.065, -0.235 + thick, 0.0), 0.009, 6), strap);
      } else {
        k.add('satin', G.ball(1, 16, 12), o.shoes ?? PAL.ink, { sx: 0.085, sy: 0.06, sz: 0.12, y: -0.2, z: 0.03 });
        if (o.socks) {
          k.add('fabric', G.torus(0.064, 0.024, Math.PI * 2, 8, 20), o.socks, { y: -0.142, rx: Math.PI / 2 });
          k.add('satin', G.cyl(1, 1, 0.032, 24), PAL.woodDeep, { sx: 0.088, sz: 0.124, y: -0.236, z: 0.03 });
        }
      }
      parts.push([k, leg, null]);
      leg.position.set(s * 0.1, BODY.hipY, 0);
    }

    // Torso and outfit details.
    const t = new Kit();
    dressTorso(t, o);
    if (o.pack && (!head.tail || head.tail.type === 'long')) carryPack(t, o.pack);
    if (o.neckerchief) tieNeckerchief(t);
    parts.push([t, this.body, null]);

    // Arms, pivoting at the shoulder; the hand is the animal's fur colour.
    for (const [arm, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      const k = new Kit();
      sleeve(k, o);
      k.add('fur', G.ball(0.068, 16, 12), furHand, { y: -0.21 });
      parts.push([k, arm, null]);
      arm.position.set(s * SHOULDER_X, BODY.shoulderY, 0);
      arm.rotation.z = s * 0.28;
    }
    this.body.add(this.armL, this.armR);

    if (head.tail) {
      const k = new Kit();
      tail(k, head.tail);
      this.tail = new THREE.Bone();
      this.tail.position.set(0, 0.26, -0.17);
      this.body.add(this.tail);
      parts.push([k, this.tail, null]);
    }

    // Head, pivoting at the neck.
    const h = new Kit();
    const surface = buildHead(h, head, BODY.headR);
    const beanie = !head.hatless && o.beanie;
    if (spec.hat) wearHat(h, spec.hat, head, surface);
    else if (beanie) wearBeanie(h, beanie, head);
    else if (o.beret && !head.hatless) wearBeret(h, o.beret, head);
    this.lamp = !!o.lamp;
    if (this.lamp) wearHeadlamp(h, head, !!beanie);
    parts.push([h, this.head, new THREE.Matrix4().makeTranslation(0, BODY.headY, 0)]);
    this.head.position.y = BODY.neckY;
    this.body.add(this.head);

    this.shadow = blobShadow(0.7, 0.6, 0.9);
    this.root.add(this.shadow, this.legL, this.legR, this.body);
    this.skin(parts);
  }

  /**
   * Bake every part into the rest pose and merge them by finish into skinned meshes, each vertex
   * tied to the bone of the part it came from.
   */
  private skin(parts: [Kit, THREE.Bone, THREE.Matrix4 | null][]) {
    this.root.updateMatrixWorld(true);
    const bones = [this.legL, this.legR, this.body, this.armL, this.armR, this.head];
    if (this.tail) bones.push(this.tail);
    const skeleton = new THREE.Skeleton(bones);
    const byFinish = new Map<Finish, THREE.BufferGeometry[]>();
    const m = new THREE.Matrix4();
    for (const [kit, bone, offset] of parts) {
      m.copy(bone.matrixWorld);
      if (offset) m.multiply(offset);
      const index = bones.indexOf(bone);
      for (const [finish, list] of kit.drain()) {
        for (const g of list) {
          g.applyMatrix4(m);
          const n = g.attributes.position.count;
          const idx = new Uint16Array(n * 4);
          const w = new Float32Array(n * 4);
          for (let i = 0; i < n; i++) {
            idx[i * 4] = index;
            w[i * 4] = 1;
          }
          g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
          g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
          const out = byFinish.get(finish) ?? [];
          out.push(g);
          byFinish.set(finish, out);
        }
      }
    }
    for (const [finish, list] of byFinish) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) continue;
      for (const g of list) if (g !== merged) g.dispose();
      const mesh = new THREE.SkinnedMesh(merged, finishMaterial(finish));
      mesh.name = finish;
      mesh.castShadow = finish !== 'glow';
      mesh.receiveShadow = finish !== 'glow';
      this.root.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    }
  }

  /**
   * Carry these in the hands: one item is held centred in both hands, two are held one per hand.
   * Held items become children of the body, so they bob and sway with it. An item let go of is
   * detached, and the caller places it.
   */
  hold(items: THREE.Object3D[]) {
    for (const o of this.held) if (!items.includes(o)) o.removeFromParent();
    this.held = items.slice(0, 2);
    for (const o of this.held) {
      this.body.add(o);
      o.rotation.set(0, 0, 0);
    }
    this.placeHeld();
  }

  get holding() {
    return this.held.length > 0;
  }

  /**
   * Where something held in both hands would sit right now, in world space, for handing a plate
   * over. It follows the arms, so call it after `update`.
   */
  handsPoint(out = new THREE.Vector3()) {
    this.restOn(this.armL, this.armR, out);
    this.root.updateWorldMatrix(true, true);
    return this.body.localToWorld(out);
  }

  /** On top of two hands (or one, given the same arm twice) and a little ahead, in body space. */
  private restOn(a: THREE.Object3D, b: THREE.Object3D, out: THREE.Vector3) {
    out.set(0, -ARM, 0).applyEuler(a.rotation).add(a.position);
    tmpHand.set(0, -ARM, 0).applyEuler(b.rotation).add(b.position);
    out.add(tmpHand).multiplyScalar(0.5);
    out.y += HAND_R;
    out.z += HOLD_AHEAD;
    return out;
  }

  /** Keep held items on the hands as the arms move: one item on both, two items one per hand. */
  private placeHeld() {
    if (this.held.length === 1) this.restOn(this.armL, this.armR, this.held[0].position);
    else this.held.forEach((o, i) => this.restOn(i ? this.armR : this.armL, i ? this.armR : this.armL, o.position));
  }

  /** Put a tool in the right hand, pointing out along the arm. */
  grip(tool: THREE.Object3D) {
    tool.position.set(0, -ARM, 0);
    this.armR.add(tool);
    this.tool = tool;
  }

  /** Procedural animation: breathing, waddling walk, seated pose, carrying in the hands. */
  update(dt: number, now: number) {
    const t = now / 1000 + this.phase;
    const sitting = this.pose === 'sit';
    const walking = this.pose === 'walk';
    const carrying = this.held.length > 0;
    if (walking) this.walkT += dt * 9.5 * this.cadence;
    const w = this.walkT;

    this.body.position.y = sitting ? 0.06 : walking ? Math.abs(Math.sin(w)) * this.hop : 0;
    this.body.rotation.z = walking ? Math.sin(w) * 0.07 : this.lean;
    this.body.scale.y = 1 + Math.sin(t * 2.4) * (walking ? 0 : 0.018);
    this.head.rotation.z = walking ? -Math.sin(w) * 0.05 : Math.sin(t * 1.3) * 0.03;
    this.head.rotation.x = (sitting ? 0.06 : 0) + (this.eating ? Math.max(0, Math.sin(t * 7)) * 0.16 : 0);

    const legSwing = walking ? Math.sin(w) * 0.55 : 0;
    this.legL.rotation.x = sitting ? -1.45 : legSwing;
    this.legR.rotation.x = sitting ? -1.45 : -legSwing;
    this.legL.position.y = this.legR.position.y = BODY.hipY + (sitting ? 0.04 : 0);

    // Arms: swinging at the sides, or held forward under what they carry, then raised by `reach`.
    // Under one plate the hands come in under its middle; under two, each stays under its own.
    // The shoulders come forward a little too, or the short arms would hold a plate in the belly.
    // (rz turns the left arm inward when positive and the right arm when negative.)
    const lerp = THREE.MathUtils.lerp;
    const r = THREE.MathUtils.clamp(this.reach, 0, 1);
    const swing = walking ? Math.sin(w) * 0.5 : Math.sin(t * 2.4) * 0.03;
    const forward = -1.4;
    const inward = carrying ? (this.held.length > 1 ? 0.1 : 0.5) : -0.28;
    this.armL.rotation.set(lerp(carrying ? forward : -swing, -1.95, r), 0, lerp(inward, 0.35, r));
    this.armR.rotation.set(lerp(carrying ? forward : swing, -1.95, r), 0, -lerp(inward, 0.35, r));
    this.armL.position.z = this.armR.position.z = (carrying ? 0.05 : 0) + r * 0.04;
    // Holding a wrap closed, the shoulders come in under it and the hands meet at the chest.
    // Reaching for something lets go of it.
    const held = this.wrapped * (1 - r);
    for (const [arm, s] of [[this.armL, 1], [this.armR, -1]] as const) {
      arm.position.x = -s * lerp(SHOULDER_X, 0.166, held);
      if (!held) continue;
      arm.rotation.x = lerp(arm.rotation.x, -1.19, held);
      arm.rotation.z = lerp(arm.rotation.z, s * 0.44, held);
      arm.position.z = lerp(arm.position.z, 0.05, held);
    }
    if (this.posing) {
      for (const [arm, [x, z]] of [[this.armL, this.arms.left], [this.armR, this.arms.right]] as const) {
        arm.rotation.x = lerp(arm.rotation.x, x, this.posing);
        arm.rotation.z = lerp(arm.rotation.z, z, this.posing);
      }
    }
    if (this.fanning) {
      // The right arm held out low over the coals and a little inward, the fan flapping about its
      // handle like a wrist would turn it; the left hand rests on the counter's edge. The arm
      // stays below the chin, or the big head would swallow the fan.
      this.fanT += dt * 15 * this.fanRate;
      const flap = Math.sin(this.fanT);
      this.armR.rotation.set(-1.9 + flap * 0.04, 0, -0.35);
      this.armL.rotation.set(-1.75, 0, 0.15);
      if (this.tool) this.tool.rotation.y = flap * 0.5;
    }
    if (this.strumming) {
      // The arm on +X holds the neck out to the side; the other brushes the strings over the
      // body in a lilt, and the player sways and nods along.
      const brush = Math.sin(t * 9 * this.strumRate) * (0.7 + 0.3 * Math.sin(t * 1.3));
      this.armR.rotation.set(-1.3, 0, -0.05);
      this.armL.rotation.set(-1.0 + brush * 0.12, 0, 0.55 + brush * 0.06);
      this.body.rotation.z = Math.sin(t * 2.1) * 0.05;
      this.head.rotation.z = Math.sin(t * 2.1 + 0.6) * 0.08;
      this.head.rotation.x = Math.max(0, Math.sin(t * 4.2)) * 0.06;
    }
    if (this.tail) this.tail.rotation.set(0, Math.sin(t * 1.6) * 0.1, walking ? Math.sin(w) * 0.08 : 0);
    this.placeHeld();
    this.shadow.visible = !sitting;
  }
}

/** Raise a seated character so its torso rests on a seat of the given height. */
export function seatOffset(seatTop: number) {
  return seatTop - BODY.torsoBase - 0.06;
}
