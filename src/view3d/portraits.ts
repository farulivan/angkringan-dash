import type Phaser from 'phaser';
import * as THREE from 'three';
import { BODY, Character, OUTFITS } from './actors/character';
import { Stage } from './stage';

const SIZE = 128;

/**
 * A guest's face as a Phaser texture (`head:<species>`), for UI that has to say whose something
 * is, like the tag over a plate waiting on the pass. The 3D head is rendered once per session into
 * a small transparent image, so the tags always match the guests on the floor.
 */
export function headTexture(scene: Phaser.Scene, species: string): string {
  const key = `head:${species}`;
  if (scene.textures.exists(key)) return key;
  const renderer = Stage.get(scene.game).renderer;

  const stage = new THREE.Scene();
  const char = new Character({ species, outfit: OUTFITS.hoodie });
  char.update(0, 0);
  stage.add(char.root);
  stage.add(new THREE.HemisphereLight('#f6f2ff', '#b9a9c4', 2.3));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.position.set(0.8, 1.8, 2.4);
  stage.add(sun);
  // Framed on the head, seen a little from above, the way the game camera sees guests.
  const headY = BODY.neckY + BODY.headY;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  camera.position.set(0, headY + 0.42, 2.05);
  camera.lookAt(0, headY + 0.02, 0);

  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevAuto = renderer.info.autoReset;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(stage, camera);
  const px = new Uint8Array(SIZE * SIZE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  renderer.info.autoReset = prevAuto;

  // Flip rows (GL reads bottom-up) and undo the premultiplied edges the multisampling leaves.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const src = ((SIZE - 1 - y) * SIZE + x) * 4;
      const dst = (y * SIZE + x) * 4;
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
  char.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  return key;
}
