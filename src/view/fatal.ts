import { t } from './i18n';

/**
 * The screen for when the game can't carry on: no WebGL 2, an uncaught error, or graphics the
 * browser took away. It is plain DOM over everything, so it still shows when Phaser or three.js
 * is the part that broke. Its styles sit in index.html, next to the loading screen's.
 */

let shown = false;
const hooks: (() => void)[] = [];

/** Run `fn` when the screen comes up, to stop the game loop and the music behind it. */
export function onFatal(fn: () => void) {
  hooks.push(fn);
}

/** Show `message` over the game, with a Reload button unless reloading wouldn't help. Once only. */
export function showFatal(message: string, opts: { reload?: boolean } = {}) {
  if (shown) return;
  shown = true;
  for (const fn of hooks) {
    try {
      fn();
    } catch {
      // Something is already broken; the message matters more than a clean stop.
    }
  }
  document.getElementById('loading')?.remove();

  const screen = document.createElement('div');
  screen.id = 'fatal';
  screen.setAttribute('role', 'alert');
  const card = document.createElement('div');
  card.className = 'fatal-card';
  const text = document.createElement('p');
  text.textContent = message;
  card.append(text);
  if (opts.reload !== false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t().boot.reload;
    button.addEventListener('click', () => location.reload());
    card.append(button);
  }
  screen.append(card);
  document.body.append(screen);
}

/**
 * An uncaught error inside a frame stops Phaser's loop for good, which would leave the game frozen
 * without a word. Say what happened and offer a reload instead.
 */
export function catchCrashes() {
  window.addEventListener('error', (e) => {
    // No Error object means browser noise (ResizeObserver notices); another origin's script isn't ours.
    if (!e.error || (e.filename && !e.filename.startsWith(location.origin))) return;
    showFatal(t().boot.crashed);
  });
}

/** True if the browser can give three.js the WebGL 2 context it needs (r163 dropped WebGL 1). */
export function hasWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    // Hand the probe's context straight back: browsers cap how many can be alive at once.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
