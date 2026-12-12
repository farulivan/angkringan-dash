import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works from any folder (itch.io, GitHub Pages, a zip).
  base: './',
  build: {
    target: 'es2022',
    // Hashed code goes in a folder of its own, apart from `public/assets` (art, sound, fonts,
    // which keep their names). A host can then cache `bundle/` forever and `assets/` briefly.
    assetsDir: 'bundle',
    // Phaser alone is ~1.2 MB minified; that's expected for this project.
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Phaser and the 3D libraries in files of their own: they load in parallel with the game
        // and stay cached when only the game's code changes.
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /[\\/]node_modules[\\/]phaser[\\/]/ },
            { name: 'three', test: /[\\/]node_modules[\\/](three|postprocessing|n8ao)[\\/]/ },
          ],
        },
      },
    },
  },
});
