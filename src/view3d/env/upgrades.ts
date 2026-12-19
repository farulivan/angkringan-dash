import * as THREE from 'three';
import { G, Kit, paintGradient } from '../geom';
import { PAL } from '../materials';

/**
 * The things perks add to the stall. Each builder returns a group standing on its own origin, in
 * metres, facing +Z unless it says otherwise; the ones that move or react also return what drives
 * them. Where they stand is the world's business (`PERK_SPOTS` in the layout, or a spot on the
 * cart or a table).
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------

/**
 * A bamboo pole lashed out from the cart's front beam, a bare bulb hanging from its tip on a flex
 * and a rope bracing it back to the ridge: how a stall lights its first tables before it has
 * strings. Built in world metres between the points given. Returns where the bulb glows.
 */
export function buildBareBulb(from: THREE.Vector3, tip: THREE.Vector3, ridge: THREE.Vector3): { object: THREE.Group; bulb: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  k.add('toy', G.between(from, tip.clone().add(v3(0.04, 0, 0)), 0.028, 10), PAL.bamboo);
  const len = from.distanceTo(tip);
  for (let d = 0.4; d < len - 0.1; d += 0.45) {
    const p = from.clone().lerp(tip, d / len);
    k.add('toy', G.between(p.clone().add(v3(-0.012, 0, 0)), p.clone().add(v3(0.012, 0, 0)), 0.031, 10), PAL.bambooDark);
  }
  // Rope lashings at the beam, and the brace back up to the ridge.
  for (let i = 0; i < 3; i++) k.add('cloth', G.torus(0.035, 0.006, Math.PI * 2, 5, 14), '#dcc69a', { x: from.x + 0.04 + i * 0.02, y: from.y, z: from.z, ry: Math.PI / 2 });
  k.add('cloth', G.between(tip, ridge, 0.005, 4), '#dcc69a');
  // The cable drops the bulb to just above head height, so its light falls on the tables.
  const bulb = tip.clone().add(v3(0, -0.75, 0));
  k.add('satin', G.between(tip, bulb.clone().add(v3(0, 0.08, 0)), 0.006, 4), PAL.ink);
  k.add('satin', G.cyl(0.028, 0.03, 0.06, 10), PAL.ink, { x: bulb.x, y: bulb.y + 0.06, z: bulb.z });
  glow.add('glow', G.lathe([[0.001, -0.1], [0.03, -0.092], [0.046, -0.07], [0.042, -0.045], [0.022, -0.025], [0.018, -0.02]], 16), '#ffe6b8', { x: bulb.x, y: bulb.y + 0.045, z: bulb.z, s: 2 }, 2.6);
  const object = new THREE.Group();
  object.add(k.build(), glow.build());
  return { object, bulb: bulb.clone().add(v3(0, -0.12, 0)) };
}

/** Top of a rope post above the street (`buildQueueRunner`). */
const POST_TOP = 0.96;
const LAMP_SCALE = 1.35;

/**
 * A hurricane lamp (lampu badai) on a little shelf nailed to the top of a rope post, the way a
 * stall lights the people waiting to come in. Blue enamel tank and cap, a wire guard round a
 * glowing globe, a ring to carry it by. Built at the post's foot; returns where the flame glows.
 */
export function buildPostLamp(): { object: THREE.Group; flame: THREE.Vector3 } {
  const k = new Kit();
  const glow = new Kit();
  const y0 = POST_TOP + 0.022;
  // The shelf, pegged onto the post's cap.
  k.add('toy', G.box(0.15, 0.022, 0.15, 0.008), PAL.woodMid, { y: POST_TOP + 0.011 });
  // The tank: a squat drum with a rolled rim, and the wick's brass knob on one side.
  k.add('gloss', G.lathe([[0.001, 0], [0.068, 0], [0.074, 0.01], [0.074, 0.045], [0.066, 0.058], [0.03, 0.064], [0.001, 0.064]], 28), PAL.periwinkle, { y: y0 });
  k.add('metal', G.torus(0.071, 0.005, Math.PI * 2, 6, 28), PAL.steel, { y: y0 + 0.052, rx: Math.PI / 2 });
  k.add('metal', G.cyl(0.012, 0.012, 0.028, 10), PAL.honeyDeep, { x: 0.058, y: y0 + 0.074, rz: Math.PI / 2 });
  // The globe, brightest where the flame burns.
  const globe = G.lathe([[0.026, 0], [0.046, 0.022], [0.058, 0.07], [0.05, 0.112], [0.03, 0.132], [0.026, 0.14]], 28);
  paintGradient(globe, '#ffcf8e', '#fff1cf', 0.01, 0.07, 2.3);
  glow.addPainted('glow', globe, { y: y0 + 0.064 });
  // The wire guard: four bowed rods from the tank to the cap.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pts = [0, 0.05, 0.1, 0.15].map((h, j) => v3(Math.cos(a) * (j === 0 || j === 3 ? 0.05 : 0.068), y0 + 0.064 + h, Math.sin(a) * (j === 0 || j === 3 ? 0.05 : 0.068)));
    k.add('metal', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0035, 5), PAL.steel);
  }
  // The cap with its vents, and the carrying ring.
  const capY = y0 + 0.064 + 0.15;
  k.add('gloss', G.lathe([[0.062, 0], [0.058, 0.018], [0.036, 0.04], [0.018, 0.048], [0.001, 0.05]], 28), PAL.periwinkle, { y: capY });
  k.add('metal', G.torus(0.04, 0.004, Math.PI, 6, 16), PAL.steel, { y: capY + 0.05 });
  // A size up from life, so the lamps read at a glance from the camera. They sit on the shelf.
  const object = new THREE.Group();
  const lamp = new THREE.Group();
  lamp.add(k.build(), glow.build());
  lamp.scale.setScalar(LAMP_SCALE);
  lamp.position.y = POST_TOP * (1 - LAMP_SCALE);
  object.add(lamp);
  return { object, flame: v3(0, POST_TOP + (0.022 + 0.064 + 0.06) * LAMP_SCALE, 0) };
}
