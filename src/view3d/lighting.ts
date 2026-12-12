import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Quality } from './stage';

export interface NightRig {
  hemi: THREE.HemisphereLight;
  moon: THREE.DirectionalLight;
  points: THREE.PointLight[];
}

/**
 * Pastel night lighting: a generous lavender sky fill so nothing sinks into black, a soft moon
 * that casts the shadows, and gentle peach point lights for the lamps. Contrast stays low on
 * purpose; the mood is a calm evening market, not a dark alley. The moon sits behind the stall so
 * shadows fall toward the viewer.
 */
export function nightRig(scene: THREE.Scene, renderer: THREE.WebGLRenderer, center: THREE.Vector3, quality: Quality): NightRig {
  const hemi = new THREE.HemisphereLight('#c4bdf0', '#8f7c88', 1.55);
  scene.add(hemi);

  const moon = new THREE.DirectionalLight('#e4e2ff', 0.95);
  moon.position.copy(center).add(new THREE.Vector3(-7, 13, -6));
  moon.target.position.copy(center);
  scene.add(moon, moon.target);
  if (quality === 'high') {
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const cam = moon.shadow.camera;
    cam.left = -8;
    cam.right = 8;
    cam.top = 8;
    cam.bottom = -8;
    cam.near = 2;
    cam.far = 40;
    moon.shadow.radius = 6;
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.025;
  }

  // A faint room reflection gives lacquer, glaze and metal something to catch.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.16;
  pmrem.dispose();

  scene.fog = new THREE.Fog('#4a4366', 34, 62);
  return { hemi, moon, points: [] };
}

/** A warm point light without shadows. `range` in metres. */
export function warmLight(rig: NightRig, scene: THREE.Scene, at: THREE.Vector3, color: THREE.ColorRepresentation, intensity: number, range: number) {
  const l = new THREE.PointLight(color, intensity, range, 2);
  l.position.copy(at);
  scene.add(l);
  rig.points.push(l);
  return l;
}
