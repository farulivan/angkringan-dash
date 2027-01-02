# Credits

Every third-party asset in Angkringan Dash is free to use commercially. The license files for the Kenney packs and the Fredoka and Barlow fonts are in `public/assets/licenses/`, and the build copies them into `dist/`.

| What | Where it's used | Source | License |
|---|---|---|---|
| Interface Sounds | Clicks, pops, errors (`assets/sfx`) | [Kenney](https://kenney.nl/assets/interface-sounds) | CC0 |
| RPG Audio | Coins, paper, cloth (`assets/sfx`) | [Kenney](https://opengameart.org/content/50-rpg-sound-effects) | CC0 |
| Music Jingles | The sting for a missed night (`assets/sfx`) | [Kenney](https://opengameart.org/content/85-short-music-jingles) | CC0 |
| 100 CC0 SFX | Bell, dishes, splash (`assets/sfx`) | [rubberduck on OpenGameArt](https://opengameart.org/content/100-cc0-sfx) | CC0 |
| Fredoka | Titles, the logo, big numbers and buttons | [Google Fonts](https://fonts.google.com/specimen/Fredoka) | SIL OFL 1.1 |
| Barlow | All other text | [Google Fonts](https://fonts.google.com/specimen/Barlow) | SIL OFL 1.1 |

CC0 doesn't require credit, but Kenney and rubberduck have earned it. The OFL does require its license to travel with each font, which is why the license files ship with the game.

## Code libraries

| Library | What it does here | License |
|---|---|---|
| [Phaser](https://phaser.io) | Input, and the HUD, bubbles and menus drawn over the 3D stall | MIT |
| [three.js](https://threejs.org) | The 3D stall the nights are played in | MIT |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Bloom, the hover outline, tilt-shift and tone mapping | Zlib |
| [N8AO](https://github.com/N8python/n8ao) | Soft ambient occlusion on the High graphics setting | ISC |

## Original work

Made for Angkringan Dash. Copyright © 2026 Farul Ivan, all rights reserved (see [LICENSE](LICENSE)):

- All SVG art under `public/assets/art`: the dishes, icons, emotes and the kettle logo.
- The textures drawn in code by `src/view/art.ts` (particles, hearts, coins, speech bubbles).
- The 3D stall, furniture, dishes and characters, Rabbit, Panda and every guest, built in code under `src/view3d`.
- The background music, generated at runtime by `src/view/music`.
- The Pine Forest's own sounds, generated at runtime by `src/view/synth.ts`.
