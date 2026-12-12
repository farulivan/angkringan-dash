import Phaser from 'phaser';
import { DISHES, MODIFIERS, TRAITS, UPGRADES } from '../sim/content';
import { SFX_KEYS } from './audio';

/**
 * Every file the game loads: the icons and UI art, as SVG under `public/assets/art`, rasterized
 * at load so a designer can edit any piece in Figma or Inkscape and drop it back in, and the
 * sound effects. The world is built in 3D from code and loads nothing here.
 * Texture keys match the file names (without `.svg`).
 */
interface SvgAsset {
  key: string;
  path: string;
  /** Rasterize larger than the file's own size, for art shown big (cards, results). */
  scale?: number;
}

const FOOD = [...Object.values(DISHES).map((d) => d.icon), 'dirty', 'ticket'];
const EMOTES = [
  'emote_heart', 'emote_hearts', 'emote_anger', 'emote_happy', 'emote_angry', 'emote_dots', 'emote_music',
  'emote_sparkle', 'emote_broken', 'emote_sweat', 'emote_zzz', 'emote_exclaim', 'mood_sunny', 'mood_grumpy',
];
const UI = [
  'ui_sound', 'ui_mute', 'ui_music', 'ui_music_off', 'ui_pause', 'ui_play', 'ui_settings', 'ui_fullscreen',
  'ui_close', 'ui_home', 'ui_retry', 'ui_guests', 'ui_check', 'ui_lock', 'ui_table', 'ui_next', 'star', 'star_empty', 'flame', 'arrow',
  'logo',
];

export const SVG_ASSETS: SvgAsset[] = [
  ...FOOD.map((k) => ({ key: k, path: `art/food/${k}.svg` })),
  ...EMOTES.map((k) => ({ key: k, path: `art/fx/${k}.svg` })),
  ...Object.values(TRAITS).filter((t) => t.icon).map((t) => ({ key: t.icon, path: `art/fx/${t.icon}.svg` })),
  ...UI.map((k) => ({ key: k, path: `art/ui/${k}.svg`, scale: k === 'star' || k === 'logo' ? 1.5 : 1 })),
  ...UPGRADES.map((u) => ({ key: u.icon, path: `art/perk/${u.icon}.svg`, scale: 1.5 })),
  ...MODIFIERS.map((m) => ({ key: m.icon, path: `art/event/${m.icon}.svg`, scale: 1.5 })),
];

/** Queue every asset on the scene's loader. */
export function queueAssets(scene: Phaser.Scene) {
  scene.load.setPath('assets/');
  for (const a of SVG_ASSETS) {
    scene.load.svg(a.key, a.path, a.scale ? { scale: a.scale } : undefined);
  }
  for (const k of SFX_KEYS) scene.load.audio(k, `sfx/${k}.mp3`);
}

const SCALE = new Map(SVG_ASSETS.map((a) => [a.key, a.scale ?? 1]));

/** Scale that shows a texture at its design size, even if it was rasterized larger. */
export function designScale(key: string): number {
  return 1 / (SCALE.get(key) ?? 1);
}

/** Add an image sized relative to its design size (1 = as drawn in the SVG). */
export function art(scene: Phaser.Scene, x: number, y: number, key: string, size = 1): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setScale(designScale(key) * size);
}
