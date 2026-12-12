import * as THREE from 'three';
import { G, Kit } from '../geom';
import { PAL, pavingTexture, planksTexture, poolTexture, tilesTexture } from '../materials';

/** The street sits a step below the deck, so the deck's edge reads as a raised platform. */
export const STREET_Y = -0.16;

/** Raised wooden deck covering [0, w] x [0, d] metres, top at y = 0, with a trim along its edges. */
export function buildDeck(w: number, d: number): THREE.Group {
  const group = new THREE.Group();
  const planks = planksTexture();
  planks.repeat.set(w / 4, d / 4);
  const top = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.78 });
  const side = new THREE.MeshStandardMaterial({ color: PAL.woodDeep, roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, -STREET_Y, d), [side, side, top, side, side, side]);
  deck.position.set(w / 2, STREET_Y / 2, d / 2);
  deck.receiveShadow = true;
  group.add(deck);

  // Lighter trim along the two front edges, the ones the camera sees.
  const k = new Kit();
  k.add('toy', G.box(w + 0.06, 0.05, 0.08, 0.02), PAL.wood, { x: w / 2, y: -0.01, z: d + 0.01 });
  k.add('toy', G.box(0.08, 0.05, d + 0.06, 0.02), PAL.wood, { x: w + 0.01, y: -0.01, z: d / 2 });
  // Posts along the front edges hold up the platform.
  for (let x = 0.4; x < w; x += 1.6) k.add('toy', G.box(0.1, 0.16, 0.06, 0.02), PAL.woodDark, { x, y: STREET_Y / 2 - 0.01, z: d + 0.04 });
  for (let z = 0.4; z < d; z += 1.6) k.add('toy', G.box(0.06, 0.16, 0.1, 0.02), PAL.woodDark, { x: w + 0.04, y: STREET_Y / 2 - 0.01, z });
  group.add(k.build());
  return group;
}

/**
 * Patterned tile floor (tegel) for the staff area: a slab 1.2 cm proud of the deck covering
 * [0, w] x [0, d] metres of its own space, with a wooden edge strip. The change of floor marks the
 * back of house the way it does in a real restaurant, without a wall that would hide anything.
 */
export function buildTileFloor(w: number, d: number): THREE.Group {
  const group = new THREE.Group();
  const tiles = tilesTexture();
  tiles.repeat.set(w / 2.4, d / 2.4);
  const top = new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.55 });
  const side = new THREE.MeshStandardMaterial({ color: PAL.woodDark, roughness: 0.8 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), [side, side, top, side, side, side]);
  slab.position.set(w / 2, 0.006, d / 2);
  slab.receiveShadow = true;
  group.add(slab);
  const k = new Kit();
  k.add('toy', G.box(0.05, 0.02, d, 0.008), PAL.woodMid, { x: w, y: 0.01, z: d / 2 });
  k.add('toy', G.box(w, 0.02, 0.05, 0.008), PAL.woodMid, { x: w / 2, y: 0.01, z: d });
  group.add(k.build());
  return group;
}

/** The street around the deck, paved with the hexagonal blocks of an Indonesian sidewalk. */
export function buildStreet(size = 70): THREE.Mesh {
  const tex = pavingTexture();
  tex.repeat.set(size / 3, size / 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = STREET_Y;
  m.receiveShadow = true;
  return m;
}

let pool: THREE.Texture | null = null;

/** A soft additive pool of light on the floor, sized in metres. Cheap stand-in for a point light. */
export function lightPool(color: THREE.ColorRepresentation, radius: number, strength = 0.5): THREE.Mesh {
  pool ??= poolTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: pool,
    color: new THREE.Color(color).multiplyScalar(strength),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
    // Lies on the floor: pull it toward the camera in depth so it never z-fights with the deck.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 2;
  return m;
}
