import Phaser from 'phaser';
import { BootScene } from './view/scenes/BootScene';
import { TitleScene } from './view/scenes/TitleScene';
import { ShiftScene } from './view/scenes/ShiftScene';
import { UpgradeScene } from './view/scenes/UpgradeScene';
import { RunEndScene } from './view/scenes/RunEndScene';
import { LanguageScene } from './view/scenes/LanguageScene';
import { H, W } from './view/theme';
import { t } from './view/i18n';
import { catchCrashes, hasWebGL2, onFatal, showFatal } from './view/fatal';

catchCrashes();

async function boot() {
  // Canvas text needs the fonts ready before the first frame: Barlow for text, Fredoka for titles.
  const faces = [
    new FontFace('Fredoka', 'url(assets/fonts/Fredoka.ttf)', { weight: '300 700' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-Medium.ttf)', { weight: '500' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-SemiBold.ttf)', { weight: '600' }),
    new FontFace('Barlow', 'url(assets/fonts/Barlow-Bold.ttf)', { weight: '700' }),
  ];
  await Promise.all(
    faces.map((f) =>
      f.load().then(
        (loaded) => document.fonts.add(loaded),
        // A missing font falls back to the system one.
        () => undefined,
      ),
    ),
  );

  // Without WebGL 2 the 3D stall can't be drawn, and reloading won't change that.
  if (!hasWebGL2()) {
    showFatal(t().boot.noWebgl, { reload: false });
    return;
  }

  const scenes: Phaser.Types.Scenes.SceneType[] = [BootScene, LanguageScene, TitleScene, ShiftScene, UpgradeScene, RunEndScene];
  // The UI kit's component sheet, for design reviews (`?uikit`). Loaded only by the dev server,
  // so it never ships in a build.
  if (import.meta.env.DEV) scenes.push((await import('./view/scenes/UiKitScene')).UiKitScene);

  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#140d24',
    // The 3D world draws on a canvas underneath, so Phaser's canvas must let it show through.
    // The 2D screens paint their own backdrop over it.
    transparent: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 2 },
    scene: scenes,
  });

  // Behind the fatal screen, stop the frames and the music (it runs on Phaser's AudioContext).
  onFatal(() => {
    game.loop.sleep();
    if ('context' in game.sound) void (game.sound as Phaser.Sound.WebAudioSoundManager).context.suspend();
  });

  document.getElementById('loading')?.remove();
  // Handy for poking at the game from the console while developing.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
}

boot().catch((err) => {
  console.error(err);
  showFatal(t().boot.error);
});
