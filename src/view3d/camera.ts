import * as THREE from 'three';
import { H, W } from '../view/size';

/**
 * Floor units are the sim's layout units: centimetres on the floor plan. Three.js works in metres,
 * so a floor point (x, y) at height h sits at world (x, h, y) * M.
 */
export const M = 0.01;

export interface IsoView {
  /** Turn of the camera around the room, in degrees. 45 looks from the front corner at the back corner. */
  yaw: number;
  /** How far the camera looks down, in degrees below the horizon. */
  pitch: number;
  /** Vertical field of view in degrees. Small values flatten the perspective. */
  fov: number;
  /** Floor point the camera looks at, in floor units. */
  target: { x: number; y: number; h?: number };
  /** Distance from the target in metres. */
  distance: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * The fixed three-quarter camera. It only needs three.js math, so the projection that UI anchors
 * and picking rely on can be tested without WebGL.
 */
export class IsoCamera {
  readonly camera = new THREE.PerspectiveCamera(24, W / H, 1, 200);
  view: IsoView;
  private readonly v = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(view: IsoView) {
    this.view = { ...view, target: { ...view.target } };
    this.apply();
  }

  set(view: Partial<IsoView>) {
    this.view = { ...this.view, ...view, target: { ...this.view.target, ...view.target } };
    this.apply();
  }

  apply() {
    const { yaw, pitch, fov, target, distance } = this.view;
    const c = this.camera;
    const y = THREE.MathUtils.degToRad(yaw);
    const p = THREE.MathUtils.degToRad(pitch);
    const tx = target.x * M;
    const ty = (target.h ?? 0) * M;
    const tz = target.y * M;
    c.fov = fov;
    c.aspect = W / H;
    c.position.set(
      tx + Math.sin(y) * Math.cos(p) * distance,
      ty + Math.sin(p) * distance,
      tz + Math.cos(y) * Math.cos(p) * distance,
    );
    c.up.set(0, 1, 0);
    c.lookAt(tx, ty, tz);
    c.near = Math.max(0.5, distance * 0.4);
    c.far = distance * 3;
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
  }

  /** Where a floor point at a height lands in the 1920x1080 game frame. All inputs in floor units. */
  project(x: number, y: number, h = 0, out: ScreenPoint = { x: 0, y: 0 }): ScreenPoint {
    this.v.set(x * M, h * M, y * M).project(this.camera);
    out.x = (this.v.x + 1) * 0.5 * W;
    out.y = (1 - this.v.y) * 0.5 * H;
    return out;
  }

  /** Same as `project`, for a point already in world metres. */
  projectWorld(p: THREE.Vector3, out: ScreenPoint = { x: 0, y: 0 }): ScreenPoint {
    this.v.copy(p).project(this.camera);
    out.x = (this.v.x + 1) * 0.5 * W;
    out.y = (1 - this.v.y) * 0.5 * H;
    return out;
  }

  /** The world-space ray through a game-frame pixel. */
  ray(sx: number, sy: number, out = new THREE.Ray()): THREE.Ray {
    this.v.set((sx / W) * 2 - 1, 1 - (sy / H) * 2, 0.5).unproject(this.camera);
    out.origin.copy(this.camera.position);
    out.direction.copy(this.v).sub(this.camera.position).normalize();
    return out;
  }

  /** The floor point under a game-frame pixel, on the level plane at height h (floor units). */
  unproject(sx: number, sy: number, h = 0): ScreenPoint | null {
    this.v.set((sx / W) * 2 - 1, 1 - (sy / H) * 2, 0.5).unproject(this.camera);
    this.dir.copy(this.v).sub(this.camera.position);
    const o = this.camera.position;
    const t = (h * M - o.y) / this.dir.y;
    if (!(t > 0)) return null;
    return { x: (o.x + this.dir.x * t) / M, y: (o.z + this.dir.z * t) / M };
  }

  /** Yaw in radians, for turning billboards and signs toward the camera. */
  get yawRad() {
    return THREE.MathUtils.degToRad(this.view.yaw);
  }
}
