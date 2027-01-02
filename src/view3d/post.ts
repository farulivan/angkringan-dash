import * as THREE from 'three';
import {
  BloomEffect,
  type Effect,
  EffectComposer,
  EffectPass,
  KernelSize,
  OutlineEffect,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  TiltShiftEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { Quality } from './stage';

/**
 * Post-processing chain. High: ambient occlusion, tilt-shift, bloom, vignette, tone mapping
 * and SMAA. Low drops the AO and the tilt-shift blur and runs bloom at a lower resolution.
 */
export class Post {
  readonly composer: EffectComposer;
  readonly bloom: BloomEffect;
  readonly ao: N8AOPostPass | null = null;
  readonly tilt: TiltShiftEffect | null = null;
  /** Hover and selection outline. Put objects in `outline.selection`. */
  readonly outline: OutlineEffect;

  /** `sharp` is how much of the picture's height the tilt-shift leaves sharp, and `air` what hangs in front of the scene. */
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality, sharp: number, air?: Effect) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));

    if (quality === 'high') {
      const ao = new N8AOPostPass(scene, camera, 1, 1);
      ao.setQualityMode('Medium');
      ao.configuration.aoRadius = 0.7;
      ao.configuration.distanceFalloff = 1;
      ao.configuration.intensity = 1.9;
      // Lavender occlusion reads as soft night shade rather than dirt.
      ao.configuration.color = new THREE.Color('#3f3459');
      ao.configuration.halfRes = true;
      this.composer.addPass(ao);
      this.ao = ao;
    }

    // In a pass of its own, so the blur and the glow below take it for part of the scene.
    if (air) {
      air.mainCamera = camera;
      this.composer.addPass(new EffectPass(camera, air));
    }

    // Only the lamps and bulbs cross the threshold; pastel whites and plates stay crisp.
    this.bloom = new BloomEffect({
      mipmapBlur: true,
      intensity: 0.85,
      luminanceThreshold: 0.96,
      luminanceSmoothing: 0.2,
      radius: 0.7,
      resolutionScale: quality === 'high' ? 0.5 : 0.35,
    });
    const effects: ConstructorParameters<typeof EffectPass>[1][] = [];
    if (quality === 'high') {
      // Blur only the outer edges of the frame, never the play area: fully sharp over the middle,
      // easing to blurred over the next 6% of the height at the top and bottom.
      this.tilt = new TiltShiftEffect({ focusArea: sharp + 0.12, feather: 0.12, offset: 0.0, kernelSize: KernelSize.SMALL });
      effects.push(this.tilt);
    }
    // Honey, the colour of everything clickable in the UI, strong enough to read on the pale floor.
    this.outline = new OutlineEffect(scene, camera, {
      edgeStrength: 9,
      visibleEdgeColor: 0xffc65c,
      hiddenEdgeColor: 0xe0a650,
      blur: true,
      kernelSize: KernelSize.VERY_SMALL,
      // No see-through edges: drawn across a guest in front, they read as clutter.
      xRay: false,
      resolutionScale: 0.75,
    });
    effects.push(this.bloom, this.outline, new VignetteEffect({ offset: 0.42, darkness: 0.3 }), new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }));
    this.composer.addPass(new EffectPass(camera, ...effects));
    this.composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: quality === 'high' ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  render(dt: number) {
    this.composer.render(dt);
  }

  dispose() {
    this.composer.dispose();
    // The composer frees a pass's own render targets, and n8ao keeps this one a level deeper.
    this.ao?.depthMipAtlas.dispose();
  }
}
