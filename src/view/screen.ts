import Phaser from 'phaser';
import { screen, setScreen, textScale, visible, type Edges } from './size';
import { TEXT_SIZES, onSettingsChange, settings } from './settings';

/**
 * Phaser's side of `screen` (size.ts): it reads the game size Phaser's EXPAND mode chose, and
 * points each scene's camera so the 1920x1080 design frame sits in the middle of it.
 */

/** The notch and rounded-corner insets, in CSS pixels, from the custom properties in index.html. */
function cssInsets(): Edges {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  return { left: read('--safe-left'), right: read('--safe-right'), top: read('--safe-top'), bottom: read('--safe-bottom') };
}

export function readScreen(game: Phaser.Game) {
  const { gameSize, displaySize } = game.scale;
  const css = displaySize.height > 0 ? displaySize.height / gameSize.height : 1;
  const i = cssInsets();
  const px = (v: number) => Math.round(v / css);
  const text = TEXT_SIZES[settings().textSize] ?? 1;
  setScreen(gameSize.width, gameSize.height, css, { left: px(i.left), right: px(i.right), top: px(i.top), bottom: px(i.bottom) }, text);
}

/**
 * Run `fn` whenever the screen changes size or the Text size setting changes, until the scene
 * shuts down or `owner` is destroyed. Use it for anything pinned to a screen edge or sized to it.
 */
export function onResize(scene: Phaser.Scene, fn: () => void, owner?: Phaser.GameObjects.GameObject) {
  const run = () => {
    readScreen(scene.game);
    fn();
  };
  let textSize = settings().textSize;
  const offSettings = onSettingsChange((s) => {
    if (s.textSize === textSize) return;
    textSize = s.textSize;
    run();
  });
  const off = () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, run);
    offSettings();
  };
  scene.scale.on(Phaser.Scale.Events.RESIZE, run);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  owner?.once(Phaser.GameObjects.Events.DESTROY, off);
}

/** Centre the design frame on screen for this scene, now and after every resize. */
export function fitScene(scene: Phaser.Scene) {
  const apply = () => scene.cameras.main.setScroll(-screen.ox, -screen.oy);
  readScreen(scene.game);
  apply();
  onResize(scene, apply);
}

/** The kit's ribbon rises this far over a frame's top edge, and its main button hangs this far under the bottom. */
const OVERHANG = { top: 44, bottom: 52, side: 20 };

/**
 * Draw a panel as large as text needs: `c` holds a panel laid out at design size, and it grows by
 * up to `textScale` round its own middle, as far as it still fits the screen with a margin, then
 * moves back on screen if growing pushed an edge off. `box` is the panel's frame (or any box round
 * its content), in design coordinates.
 */
export function fitPanel(scene: Phaser.Scene, c: Phaser.GameObjects.Container, box: { top: number; bottom: number; left: number; right: number }) {
  const margin = 16;
  const top = box.top - OVERHANG.top;
  const bottom = box.bottom + OVERHANG.bottom;
  const left = box.left - OVERHANG.side;
  const right = box.right + OVERHANG.side;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  // How far a span grown by k round its middle has to move to sit inside [lo, hi].
  const nudge = (a: number, b: number, mid: number, k: number, lo: number, hi: number) => {
    const a2 = mid + (a - mid) * k;
    const b2 = mid + (b - mid) * k;
    return a2 < lo ? lo - a2 : b2 > hi ? hi - b2 : 0;
  };
  const place = () => {
    const v = visible();
    const k = Math.max(1, Math.min(textScale(), (v.bottom - v.top - margin * 2) / (bottom - top), (v.right - v.left - margin * 2) / (right - left)));
    if (k === 1) {
      c.setScale(1).setPosition(0, 0);
      return;
    }
    const dx = nudge(left, right, cx, k, v.left + margin, v.right - margin);
    const dy = nudge(top, bottom, cy, k, v.top + margin, v.bottom - margin);
    c.setScale(k).setPosition(cx * (1 - k) + dx, cy * (1 - k) + dy);
  };
  place();
  onResize(scene, place, c);
}
