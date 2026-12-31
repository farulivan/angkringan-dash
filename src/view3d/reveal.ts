import * as THREE from 'three';
import type { DecorId, PerkId } from '../sim/content';
import type { BulbString } from './env/props';

/** Something in the stall for the first time tonight: a perk picked, or decor the stars brought. */
export type NewThing = PerkId | DecorId;

/** One piece of a new perk or decor coming in, for the scene to answer with a sparkle and a sound. */
export interface RevealBeat {
  /** Over the piece, in world metres. */
  at: THREE.Vector3;
  /** The space the piece takes; a bulb has none. */
  box?: THREE.Box3;
  /** Seconds after the reveal starts. */
  delay: number;
}

/** A thing a perk or the stars put in the stall, popped in on its first night. */
interface Piece {
  object: THREE.Object3D;
  /** Its scale standing in full. */
  scale: number;
  /**
   * For a piece built where it stands rather than round its own origin, the point it grows from,
   * in its parent's space.
   */
  from?: THREE.Vector3;
  /** What hangs off it and simply appears as it pops, like a tray's string. */
  with?: THREE.Object3D[];
  /** What it takes the place of, gone as it pops, like a shop's shutters as its window lights. */
  replaces?: THREE.Object3D[];
  /** The space it takes standing in full, in world metres. */
  box: THREE.Box3;
}

/** How long a piece takes to grow in, past full size and back, in seconds. */
export const POP_S = 0.45;
/** Seconds between the bulbs of a new string coming on. */
const BULB_STEP = 0.11;

/** A back ease that goes about an eighth past full size before it settles. */
function popEase(k: number): number {
  const c = 1.9;
  const u = k - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

/**
 * Tonight's new perk and decor. A place's builder hands over what each of them put in the stall;
 * it stays out of sight behind the night's card until the scene reveals it, then grows in piece
 * by piece.
 */
export class Reveals {
  /** The new things not revealed yet. */
  private readonly waiting: Set<NewThing>;
  private readonly pieces = new Map<NewThing, Piece[]>();
  /** Pieces growing in, each with the time since it started (negative while it waits its turn). */
  private readonly pops: { piece: Piece; t: number }[] = [];
  /** A new string of lights, dark until the reveal lights it bulb by bulb. */
  private string: { bulbs: BulbString; t: number | null } | null = null;
  /** What new lights add to the night, turned up from none to all as their bulbs come on. */
  private readonly warmUp: ((k: number) => void)[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    ids: readonly NewThing[],
  ) {
    this.waiting = new Set(ids);
  }

  isNew(id: NewThing): boolean {
    return this.waiting.has(id);
  }

  /**
   * Add a perk's or the decor's thing that never moves. It's batched with the rest of `batch`,
   * except on its first night, when it stands on its own so it can pop in.
   */
  keep(id: NewThing, o: THREE.Object3D, batch: THREE.Object3D) {
    if (!this.isNew(id)) {
      batch.add(o);
      return;
    }
    this.scene.add(o);
    this.piece(id, o);
  }

  /** Note a thing tonight's new perk or decor put in the stall, to pop it in. */
  piece(id: NewThing, object: THREE.Object3D, opts: Pick<Piece, 'from' | 'with' | 'replaces'> = {}) {
    if (!this.isNew(id)) return;
    // A skinned character measures its box through its bind inverse, which only updateMatrixWorld
    // refreshes. Left as it was built at the origin, the box would land twice as far out.
    object.updateWorldMatrix(true, false);
    object.updateMatrixWorld(true);
    const list = this.pieces.get(id) ?? [];
    list.push({ ...opts, object, scale: object.scale.x, box: new THREE.Box3().setFromObject(object) });
    this.pieces.set(id, list);
  }

  /** Note something new lights add to the night: `set` turns it from none (0) to all of it (1). */
  warm(set: (k: number) => void) {
    if (this.isNew('lights')) this.warmUp.push(set);
  }

  /** Note tonight's new string of lights: its wire goes up once the new poles stand, and the bulbs come on after. */
  bulbs(bulbs: BulbString) {
    if (!this.isNew('lights')) return;
    bulbs.light(0);
    bulbs.group.visible = false;
    this.string = { bulbs, t: null };
  }

  /** Put everything new out of sight. The place is built by now. */
  hide() {
    for (const p of [...this.pieces.values()].flat()) {
      p.object.visible = false;
      for (const o of p.with ?? []) o.visible = false;
    }
    for (const set of this.warmUp) set(0);
  }

  /**
   * Bring in what a new perk or piece of decor put in the stall: each piece grows in after the one
   * before, and a new string of lights comes on bulb by bulb. Returns a beat for each, for the
   * scene's sparkles and sounds.
   */
  start(id: NewThing): RevealBeat[] {
    if (!this.waiting.delete(id)) return [];
    // A perk with pieces all over the stall sweeps in across the screen, left to right; the parts
    // of one thing, like the fan and its stand, come in the order they were built.
    const across = (b: THREE.Box3) => Math.round((b.min.x + b.max.x - b.min.z - b.max.z) / 0.6);
    const pieces = [...(this.pieces.get(id) ?? [])].sort((a, b) => across(a.box) - across(b.box));
    const gap = pieces.length > 8 ? 0.06 : pieces.length > 1 ? 0.14 : 0;
    const beats: RevealBeat[] = pieces.map((piece, i) => {
      this.pops.push({ piece, t: -i * gap });
      const { box } = piece;
      return { at: box.getCenter(new THREE.Vector3()).setY(box.max.y), box: box.clone(), delay: i * gap };
    });
    const lit = id === 'lights' ? this.string : null;
    if (lit) {
      const after = pieces.length * gap;
      lit.t = -after;
      for (let i = 0; i < lit.bulbs.length; i++) beats.push({ at: lit.bulbs.bulbAt(i), delay: after + (i + 1) * BULB_STEP });
    }
    return beats;
  }

  /** Grow in the pieces of what's being revealed, and light a new string. */
  update(dt: number) {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      pop.t += dt;
      if (pop.t < 0) continue;
      const { object, scale, from } = pop.piece;
      if (!object.visible) {
        object.visible = true;
        for (const o of pop.piece.with ?? []) o.visible = true;
        for (const o of pop.piece.replaces ?? []) o.visible = false;
      }
      const k = Math.min(1, pop.t / POP_S);
      const s = Math.max(0.001, popEase(k));
      object.scale.setScalar(scale * s);
      // A piece built where it stands grows from its own base, not its parent's origin.
      if (from) object.position.copy(from).multiplyScalar(1 - s);
      if (k >= 1) this.pops.splice(i, 1);
    }
    const lit = this.string;
    if (lit && lit.t !== null) {
      lit.t += dt;
      if (lit.t < 0) return;
      lit.bulbs.group.visible = true;
      lit.bulbs.light(lit.t / BULB_STEP);
      const k = THREE.MathUtils.clamp(lit.t / (BULB_STEP * lit.bulbs.length), 0, 1);
      for (const set of this.warmUp) set(THREE.MathUtils.smoothstep(k, 0, 1));
      if (k >= 1) {
        this.string = null;
        this.warmUp.length = 0;
      }
    }
  }
}
