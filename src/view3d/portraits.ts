import type Phaser from 'phaser';
import * as THREE from 'three';
import { BODY } from './actors/body';
import { Character } from './actors/character';
import { OUTFITS, guestOutfit } from './actors/outfits';
import { SPECIES } from './actors/species';
import { decorModel } from './env/decor';
import { disposeGeometry } from './geom';
import { Stage } from './stage';
import type { DecorId, EventId } from '../sim/content';
import type { Member } from '../sim/shift';

const SIZE = 128;

/**
 * A guest's face as a Phaser texture, for UI that has to say whose something is, like the tag over
 * a plate waiting on the pass. The 3D head is rendered into a small transparent image, once per
 * session for each animal and for each hat or uniform it turns up in, so the tags always match the
 * guests on the floor. `event` is the night's.
 */
export function headTexture(scene: Phaser.Scene, { animal, outfit }: Member, event?: EventId): string {
  const look = guestOutfit(animal, outfit, event);
  const beanie = SPECIES[animal].hatless ? undefined : look.beanie;
  const scout = look.extra === 'scout';
  const key = `head:${animal}${beanie ? `:${beanie.color}` : ''}${look.lamp ? ':lamp' : ''}${scout ? ':scout' : ''}`;
  if (scene.textures.exists(key)) return key;
  const char = new Character({ species: animal, outfit: scout ? look : { ...OUTFITS.hoodie, beanie, lamp: look.lamp } });
  char.update(0, 0);
  // Framed on the head, seen a little from above, the way the game camera sees guests, from
  // further back when antlers or a crest reach out of the frame.
  const half = 0.436;
  const low = BODY.neckY + BODY.headY + 0.02 - half;
  const { up, out } = headReach(char);
  const k = Math.max(1, (up + 0.02 - low) / (2 * half), (out + 0.02) / half);
  const mid = low + half * k;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  camera.position.set(0, mid + 0.4 * k, 2.05 * k);
  camera.lookAt(0, mid, 0);
  snapshot(scene, key, char.root, camera, SIZE);
  return key;
}

/** How high the head reaches, and how far out to the sides, with everything that grows on it. */
function headReach(char: Character) {
  let up = 0;
  let out = 0;
  char.root.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const bone = o.skeleton.bones.indexOf(char.head);
    const { position, skinIndex } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== bone) continue;
      up = Math.max(up, position.getY(i));
      out = Math.max(out, Math.abs(position.getX(i)));
    }
  });
  return { up, out };
}

/**
 * A piece of decor as a Phaser texture (`decor:<id>`), for the night report: its own model,
 * framed whole from a little above, so the picture is the thing the stars bring.
 */
export function decorTexture(scene: Phaser.Scene, id: DecorId): string {
  const key = `decor:${id}`;
  if (scene.textures.exists(key)) return key;
  const { object, yaw, pitch, frame } = decorModel(id);
  object.updateMatrixWorld(true);
  const sphere = frame ?? new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
  const fov = 22;
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 60);
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(fov / 2))) * 0.94;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(sphere.center);
  camera.lookAt(sphere.center);
  snapshot(scene, key, object, camera, 160);
  return key;
}

/**
 * Render `subject` once into a transparent square image and add it to Phaser's textures under
 * `key`, lit the way the stall lights its guests. Frees the subject's geometry afterwards.
 */
function snapshot(scene: Phaser.Scene, key: string, subject: THREE.Object3D, camera: THREE.Camera, size: number) {
  const renderer = Stage.get(scene.game).renderer;
  const stage = new THREE.Scene();
  stage.add(subject);
  stage.add(new THREE.HemisphereLight('#f6f2ff', '#b9a9c4', 2.3));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.position.set(0.8, 1.8, 2.4);
  stage.add(sun);

  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevAuto = renderer.info.autoReset;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(stage, camera);
  const px = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  renderer.info.autoReset = prevAuto;

  // Flip rows (GL reads bottom-up) and undo the premultiplied edges the multisampling leaves.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = ((size - 1 - y) * size + x) * 4;
      const dst = (y * size + x) * 4;
      const a = px[src + 3];
      const k = a > 0 ? 255 / a : 0;
      img.data[dst] = Math.min(255, px[src] * k);
      img.data[dst + 1] = Math.min(255, px[src + 1] * k);
      img.data[dst + 2] = Math.min(255, px[src + 2] * k);
      img.data[dst + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  scene.textures.addCanvas(key, canvas);

  target.dispose();
  disposeGeometry(subject);
}
