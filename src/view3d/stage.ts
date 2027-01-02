import Phaser from 'phaser';
import type { Effect } from 'postprocessing';
import * as THREE from 'three';
import { Post } from './post';
import { showFatal } from '../view/fatal';
import { t } from '../view/i18n';

export type Quality = 'high' | 'low';

/** What the stage draws: a scene, the camera to draw it with, and a per-frame hook. */
export interface StageView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** How much of the picture's height stays sharp on High, 0 to 1. The rest is the tilt-shift's. */
  sharp: number;
  /** Mist over the whole scene, on the nights that have it. */
  air?: Effect;
  /** Called right before each 3D frame, after Phaser has updated its scenes for the same frame. */
  update?(dt: number, now: number): void;
}

function pickQuality(): Quality {
  const forced = new URLSearchParams(location.search).get('gfx');
  if (forced === 'high' || forced === 'low') return forced;
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}

/**
 * The 3D layer. Three.js draws the world on its own canvas, placed exactly under Phaser's
 * transparent canvas, so Phaser's HUD, bubbles and menus sit on top and Phaser keeps all input.
 * Both canvases draw in the same animation frame: the stage renders on Phaser's POST_RENDER.
 */
export class Stage {
  private static instance: Stage | null = null;

  static get(game: Phaser.Game): Stage {
    if (!Stage.instance) {
      Stage.instance = new Stage(game);
      if (import.meta.env.DEV) (window as unknown as { stage3d: Stage }).stage3d = Stage.instance;
    }
    return Stage.instance;
  }

  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly quality: Quality;
  /** Frames per second, averaged over the last half second. */
  fps = 0;

  private view: StageView | null = null;
  private post: Post | null = null;
  private styleKey = '';
  /**
   * Device pixels per CSS pixel the world renders at. High quality takes up to 2. Low (phones and
   * tablets) starts at up to 1.5, sharp enough for their dense screens, and steps down toward 1
   * if the device can't keep up (see `govern`).
   */
  private pixelRatio: number;
  private sampled = 0;
  private slow = 0;
  private last = performance.now();
  private frames = 0;
  private frameTime = 0;

  private constructor(private readonly game: Phaser.Game) {
    this.quality = pickQuality();
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.5);
    const host = game.canvas.parentElement ?? document.body;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0px', top: '0px', pointerEvents: 'none', zIndex: '0' });
    // The 3D canvas is placed against the host, so the host needs to be positioned.
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.insertBefore(this.canvas, game.canvas);
    // A positioned canvas paints above static siblings, so Phaser's canvas needs its own layer on top.
    game.canvas.style.position = 'relative';
    game.canvas.style.zIndex = '1';

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x3b3455, 1);
    // The composer renders several passes per frame; count them all.
    this.renderer.info.autoReset = false;

    game.events.on(Phaser.Core.Events.POST_RENDER, this.render, this);

    // A lost context (a GPU reset, or a phone reclaiming memory in the background) blanks the
    // world. Rebuilding every material, render target and portrait isn't worth it when the run is
    // saved at the start of each night, so ask for a reload.
    const lost = () => showFatal(t().boot.contextLost);
    this.canvas.addEventListener('webglcontextlost', lost);
    game.canvas.addEventListener('webglcontextlost', lost);
  }

  /** Make `view` the thing the stage draws. Replaces whatever was shown before. */
  show(view: StageView) {
    this.view = view;
    this.post?.dispose();
    this.post = new Post(this.renderer, view.scene, view.camera, this.quality, view.sharp, view.air);
    this.styleKey = '';
  }

  clear() {
    this.view = null;
    this.post?.dispose();
    this.post = null;
    this.renderer.clear();
  }

  /**
   * DEV: average milliseconds per frame over `frames` back-to-back renders, waiting for the GPU
   * to finish, so the number reflects the real cost rather than the display's refresh cap.
   */
  benchmark(frames = 60): number {
    if (!this.view) return 0;
    const gl = this.renderer.getContext();
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) {
      if (this.post) this.post.render(1 / 60);
      else this.renderer.render(this.view.scene, this.view.camera);
    }
    gl.finish();
    return (performance.now() - t0) / frames;
  }

  get postFx(): Post | null {
    return this.post;
  }

  /** Copy Phaser's canvas box. Phaser only touches these styles when the window or fullscreen changes. */
  private syncSize() {
    const s = this.game.canvas.style;
    const key = `${s.width}|${s.height}|${s.marginLeft}|${s.marginTop}`;
    if (key === this.styleKey) return;
    this.styleKey = key;
    const host = this.canvas.parentElement!;
    const box = this.game.canvas.getBoundingClientRect();
    const hostBox = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    Object.assign(this.canvas.style, {
      left: `${box.left - hostBox.left}px`,
      top: `${box.top - hostBox.top}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h);
  }

  /**
   * On low quality, render fewer pixels when frames run slow: after a couple of seconds where
   * most frames came in under 40 fps, a quarter step lower, down to 1. A single long frame (a
   * world being built) doesn't count; it never steps back up, so it can't flicker between sizes.
   */
  private govern(dt: number) {
    if (this.quality !== 'low' || this.pixelRatio <= 1) return;
    this.sampled++;
    if (dt > 1 / 40) this.slow++;
    if (this.sampled < 150) return;
    if (this.slow > this.sampled / 2) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      // Makes syncSize resize the buffers on this frame.
      this.styleKey = '';
    }
    this.sampled = 0;
    this.slow = 0;
  }

  private render() {
    if (!this.view) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.frames++;
    this.frameTime += dt;
    if (this.frameTime >= 0.5) {
      this.fps = this.frames / this.frameTime;
      this.frames = 0;
      this.frameTime = 0;
    }
    this.govern(dt);
    this.syncSize();
    this.view.update?.(dt, now);
    this.renderer.info.reset();
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.view.scene, this.view.camera);
  }
}
