import type { Animal } from '../../sim/content';
import type { HeadSpec } from './head';

/** Everyone at the stall: the guests, Rabbit and Panda. */
export type Species = Animal | 'rabbit' | 'panda';

/** What makes each animal itself: its colours and the parts on its head. */
export const SPECIES: Record<Species, HeadSpec> = {
  rabbit: {
    fur: '#fdfaf5',
    shape: [1, 0.93, 0.95],
    ears: { type: 'long', inner: '#f6c3cf' },
    muzzle: { color: '#ffffff', size: [0.12, 0.085, 0.09], el: -0.32 },
    nose: '#ef9aae',
  },
  bear: {
    fur: '#cfa07a',
    ears: { type: 'round', inner: '#ecccab' },
    muzzle: { color: '#f4e2cb', el: -0.3 },
    nose: '#6b4f4f',
  },
  penguin: {
    fur: '#6f81a8',
    shape: [1, 0.95, 0.95],
    mask: '#fdf9f2',
    beak: '#f7b26f',
  },
  duck: {
    fur: '#fbe39a',
    hatless: true,
    shape: [1, 0.94, 0.95],
    bill: '#f6ad6a',
    tuft: '#fbe39a',
  },
  panda: {
    fur: '#fdfaf5',
    ears: { type: 'round', color: '#5f566e', inner: '#5f566e' },
    muzzle: { color: '#ffffff', size: [0.13, 0.09, 0.1], el: -0.32 },
    nose: '#5f566e',
    eyePatch: '#5f566e',
  },
  // A grey kampung cat, a kancil (the mouse-deer of Javanese folk tales) and a sheep.
  cat: {
    fur: '#cdc8da',
    shape: [1.03, 0.92, 0.95],
    ears: { type: 'pointy', color: '#bdb8cd', size: 0.85 },
    muzzle: { color: '#fdfbf7', size: [0.12, 0.075, 0.09], el: -0.3 },
    nose: '#ef9aae',
    whiskers: '#8a8299',
  },
  kancil: {
    fur: '#dcab80',
    shape: [0.98, 0.94, 0.98],
    ears: { type: 'pointy', color: '#cc966c', size: 1.15 },
    muzzle: { color: '#f6e3cc', size: [0.11, 0.08, 0.13], el: -0.3 },
    nose: '#5f4a55',
  },
  sheep: {
    fur: '#f7f0e6',
    hatless: true,
    shape: [1.04, 0.92, 0.96],
    ears: { type: 'floppy', color: '#e6d6c6', size: 0.7 },
    muzzle: { color: '#ecd6cf', size: [0.12, 0.085, 0.1], el: -0.3 },
    nose: '#b88f96',
    wool: '#fffaf3',
  },
  // The rest of the guests, from the same kit. Horns, trunks, tusks and coat patterns come later;
  // until then each one is told apart by its colour, ears and snout.
  buffalo: {
    fur: '#a3949c',
    ears: { type: 'floppy', color: '#8f8088', size: 0.8 },
    muzzle: { color: '#d2c3c8', size: [0.16, 0.1, 0.11], el: -0.3 },
    nose: '#5f4a55',
  },
  chick: { fur: '#fbe7a1', shape: [1, 0.95, 0.96], beak: '#f6ad6a', tuft: '#fbe7a1' },
  chicken: { fur: '#fdf9f2', beak: '#f6ad6a', tuft: '#ef9a9a', cheeks: '#f597ad' },
  cow: {
    fur: '#fbf6ee',
    ears: { type: 'floppy', color: '#e9d9cf', size: 0.8 },
    muzzle: { color: '#f6c3cf', size: [0.15, 0.1, 0.11], el: -0.3 },
    nose: '#c98f9a',
  },
  crocodile: {
    fur: '#a3d1a6',
    shape: [1.02, 0.9, 0.96],
    muzzle: { color: '#c0e2bd', size: [0.16, 0.08, 0.15], el: -0.24 },
    nose: '#6ca47f',
    cheeks: null,
  },
  elephant: {
    fur: '#bcb6d2',
    ears: { type: 'round', color: '#aaa3c6', inner: '#e8ccd8', size: 1.6 },
    muzzle: { color: '#c8c3dc', size: [0.09, 0.12, 0.14], el: -0.24 },
  },
  frog: { fur: '#abd99f', shape: [1.08, 0.86, 0.95], cheeks: '#f597ad', hatless: true },
  giraffe: {
    fur: '#f6d79a',
    ears: { type: 'pointy', color: '#ecc883', size: 0.8 },
    muzzle: { color: '#fbe9c4', el: -0.3 },
    nose: '#9a7663',
    tuft: '#c9a06a',
  },
  goat: {
    fur: '#f3ebe0',
    hatless: true,
    ears: { type: 'floppy', color: '#e4d6c6', size: 0.75 },
    muzzle: { color: '#fffaf3', size: [0.12, 0.09, 0.1], el: -0.32 },
    nose: '#c9a184',
    forelock: '#e4d6c6',
    horns: '#cbb092',
    beard: '#e4d6c6',
  },
  gorilla: {
    fur: '#7a7090',
    ears: { type: 'round', color: '#6a6080', inner: '#a59ab8', size: 0.7 },
    muzzle: { color: '#aea4c0', size: [0.15, 0.1, 0.1], el: -0.3 },
    nose: '#4a3b5c',
  },
  hippo: {
    fur: '#c9bbe9',
    shape: [1.06, 0.9, 0.95],
    ears: { type: 'round', color: '#b8a9dc', inner: '#f3b4c1', size: 0.55 },
    muzzle: { color: '#dcd2f2', size: [0.17, 0.1, 0.12], el: -0.3 },
    nose: '#9d8bc0',
  },
  horse: {
    fur: '#dcb893',
    ears: { type: 'pointy', color: '#c9a07a', size: 0.85 },
    muzzle: { color: '#eed4b8', size: [0.13, 0.1, 0.14], el: -0.3 },
    nose: '#7a6058',
    tuft: '#9a7663',
  },
  monkey: {
    fur: '#c9a181',
    ears: { type: 'round', color: '#c9a181', inner: '#f2d4bc', size: 0.85 },
    muzzle: { color: '#f2d4bc', size: [0.15, 0.1, 0.1], el: -0.2 },
    nose: '#9a7663',
  },
  moose: {
    fur: '#ad8b78',
    ears: { type: 'floppy', color: '#997765', size: 0.8 },
    muzzle: { color: '#cfab8f', size: [0.14, 0.1, 0.14], el: -0.3 },
    nose: '#6b4f4f',
  },
  narwhal: { fur: '#a9b9e4', shape: [1.02, 0.9, 1], cheeks: '#f6b6ab' },
  owl: {
    fur: '#cfa98b',
    hatless: true,
    ears: { type: 'pointy', color: '#b08d76', size: 0.7 },
    eyePatch: '#f6ead6',
    beak: '#f2c46d',
  },
  parrot: { fur: '#a3d394', beak: '#f2c46d', tuft: '#ec8c80', cheeks: '#f6b6ab' },
  rhino: {
    fur: '#b8b4c8',
    ears: { type: 'pointy', color: '#a6a2b8', size: 0.6 },
    muzzle: { color: '#cac6d8', size: [0.14, 0.1, 0.14], el: -0.3 },
    nose: '#8d88a3',
  },
  sloth: {
    fur: '#d6c3aa',
    eyePatch: '#a3826b',
    muzzle: { color: '#f3e6d2', size: [0.12, 0.08, 0.08], el: -0.25 },
    nose: '#6b4f4f',
  },
  snake: { fur: '#bce0a8', shape: [0.96, 0.92, 1], cheeks: '#f597ad' },
  walrus: {
    fur: '#cda48e',
    muzzle: { color: '#ebd1bd', size: [0.17, 0.1, 0.1], el: -0.28 },
    nose: '#7a6058',
  },
  whale: { fur: '#9aacdc', shape: [1.08, 0.9, 1], mask: '#e8eefb', cheeks: '#f6b6ab' },
  zebra: {
    fur: '#fbf8f2',
    ears: { type: 'pointy', color: '#6a6080', inner: '#fbf8f2', size: 0.85 },
    muzzle: { color: '#6a6080', size: [0.13, 0.1, 0.14], el: -0.3 },
    tuft: '#6a6080',
  },
  // The Pine Forest's own, all of them animals of Java's mountains.
  // Luwak, the palm civet: a dark band across the eyes under pale brows.
  luwak: {
    fur: '#b8aaa6',
    shape: [1, 0.9, 0.97],
    ears: { type: 'cup', color: '#8d7e84', inner: '#c9b1b2', size: 0.74, az: 0.82, el: 0.64 },
    muzzle: { color: '#efe3da', size: [0.115, 0.08, 0.13], el: -0.3 },
    nose: '#6b5463',
    whiskers: '#6b5b6b',
    patches: [
      { color: '#7d6d7c', az: 0.42, el: 0.05, w: 0.38, h: 0.21, spin: -0.2, pair: true },
      { color: '#f8efe6', az: 0.4, el: 0.48, w: 0.2, h: 0.13, spin: -0.2, pair: true },
    ],
    tail: { type: 'long', color: '#a4969a', tip: '#6f6072' },
  },
  porcupine: {
    fur: '#c9ab9d',
    hatless: true,
    shape: [1.02, 0.9, 0.95],
    ears: { type: 'cup', color: '#b0918a', inner: '#d9b8ae', size: 0.56, az: 1.02, el: 0.36 },
    muzzle: { color: '#ecd8ca', size: [0.15, 0.1, 0.11], el: -0.3 },
    nose: '#5f4a55',
    teeth: true,
    patches: [{ color: '#7b6a78', az: Math.PI, el: 1.16, w: 1.15, h: 0.98 }],
    quills: { shaft: '#fdf1de', band: '#77667a' },
  },
  // Rusa, the Javan deer.
  deer: {
    fur: '#edc89d',
    hatless: true,
    shape: [0.97, 0.93, 0.99],
    ears: { type: 'leaf', color: '#d6aa82', inner: '#f8dcd2' },
    muzzle: { color: '#fdf1e2', size: [0.115, 0.085, 0.135], el: -0.3 },
    nose: '#5f4a55',
    patches: [{ color: '#fbeedd', az: 0.36, el: 0.44, w: 0.13, h: 0.065, spin: 0.25, pair: true }],
    antlers: { color: '#a98a75', tip: '#efdfc8' },
  },
  // Trenggiling, the pangolin, covered in scales down to its bare face.
  pangolin: {
    fur: '#f0d8c6',
    hatless: true,
    shape: [1, 0.9, 1],
    ears: { type: 'cup', color: '#e2bfae', inner: '#f3cfc6', size: 0.42, az: 1.2, el: 0.06 },
    muzzle: { color: '#f7e6d8', size: [0.088, 0.074, 0.17], el: -0.27 },
    nose: '#7a6058',
    scales: { root: '#9a7b6f', edge: '#dfc0a2' },
  },
  // Macan tutul, the Javan leopard.
  leopard: {
    fur: '#f4d69c',
    shape: [1.04, 0.9, 0.95],
    ears: { type: 'cup', color: '#9a7a70', inner: '#e8cb96', size: 0.7, az: 0.76, el: 0.72 },
    muzzle: { color: '#fffaf1', size: [0.135, 0.088, 0.1], el: -0.3 },
    nose: '#c9858f',
    whiskers: '#a98d79',
    spots: '#8d6f68',
    tail: { type: 'long', color: '#f0cf93', tip: '#8d6f68', rings: '#8d6f68' },
  },
  // Elang jawa, the Javan hawk-eagle, whose crest and stern brow are on Indonesia's Garuda.
  eagle: {
    fur: '#cd9f80',
    hatless: true,
    shape: [1, 0.93, 0.96],
    brows: '#6c5a68',
    cheeks: '#eeb09c',
    patches: [
      { color: '#75626e', az: 0, el: 1.28, w: 0.42, h: 0.62 },
      { color: '#75626e', az: Math.PI, el: 1.0, w: 0.52, h: 1.0 },
      { color: '#fbf0dd', az: 0, el: -0.72, w: 0.95, h: 0.5 },
    ],
    hookedBeak: { cere: '#f2c46d', beak: '#6a5d70' },
    crest: { type: 'eagle', color: '#6a5866', tip: '#fffaf1' },
  },
  // Lutung, the Javan langur.
  langur: {
    fur: '#857c9c',
    hatless: true,
    muzzle: { color: '#ebe1e6', size: [0.12, 0.085, 0.08], el: -0.26 },
    nose: '#5a4d68',
    patches: [{ color: '#cabfd1', az: 0, el: -0.06, w: 0.78, h: 0.5 }],
    crest: { type: 'hair', color: '#857c9c', tip: '#c3bad2' },
    tail: { type: 'long', color: '#857c9c', tip: '#c3bad2' },
  },
  // Kukang, the slow loris: big night eyes in dark rings that fork up over the crown.
  loris: {
    fur: '#efdfc6',
    shape: [1.04, 0.94, 0.95],
    ears: { type: 'cup', color: '#cfae90', inner: '#e9c9b4', size: 0.52, az: 0.94, el: 0.54 },
    muzzle: { color: '#fffaf3', size: [0.088, 0.064, 0.075], el: -0.22 },
    nose: '#8a6058',
    eyeScale: 1.16,
    patches: [
      { color: '#a67e68', az: 0.4, el: 0.07, w: 0.25, h: 0.28, spin: -0.2, pair: true },
      { color: '#a67e68', az: 0.25, el: 0.56, w: 0.1, h: 0.4, spin: 0.35, pair: true },
      { color: '#a67e68', az: Math.PI, el: 1.1, w: 0.15, h: 1.16 },
    ],
  },
  // Merak hijau, the green peafowl, with its upright crest.
  peafowl: {
    fur: '#8bc4cb',
    hatless: true,
    shape: [0.96, 0.95, 0.96],
    hookedBeak: { cere: '#f6e3b8', beak: '#e3c48d', size: 0.74 },
    cheeks: '#f6d78f',
    patches: [
      { color: '#5b8fb5', az: 0.5, el: 0.1, w: 0.42, h: 0.16, spin: -0.25, pair: true },
      { color: '#5b8fb5', az: 0, el: 1.05, w: 0.2, h: 0.5 },
    ],
    crest: { type: 'peafowl', color: '#4f86a6', tip: '#9fe0cd' },
    tail: { type: 'train', color: '#4f9fa6', tip: '#8fcfa6' },
  },
  // Celeng, the wild boar.
  boar: {
    fur: '#ab9ca6',
    hatless: true,
    shape: [1.04, 0.9, 0.97],
    ears: { type: 'tall', color: '#95858f', inner: '#dcbcc2', size: 0.78, az: 0.74, el: 0.66 },
    snout: { color: '#bdaeb6', disc: '#eac3c6', nostril: '#8d6a78', tusks: '#fff6e6' },
    bristles: { color: '#6f6173', tip: '#a3949f' },
  },
  squirrel: {
    fur: '#e6ad78',
    shape: [1.02, 0.9, 0.95],
    ears: { type: 'tall', color: '#d4955f', inner: '#fbe3cf', size: 0.82, az: 0.56, tuft: '#b87d52' },
    muzzle: { color: '#fff6e8', size: [0.105, 0.078, 0.085], el: -0.3 },
    nose: '#8a5a58',
    teeth: true,
    patches: [{ color: '#fdf0dd', az: 0, el: -0.6, w: 0.86, h: 0.46 }],
    tail: { type: 'plume', color: '#dc9f69', tip: '#fbe9d0' },
  },
  // Kalong, the flying fox: a fox's face under a golden mantle.
  flyingFox: {
    fur: '#a48d9a',
    hatless: true,
    shape: [0.99, 0.91, 0.97],
    ears: { type: 'tall', color: '#6f5f72', inner: '#c6a6b2', size: 1 },
    muzzle: { color: '#d2bcc2', size: [0.1, 0.075, 0.14], el: -0.28 },
    nose: '#4a3b5c',
    eyeScale: 1.08,
    patches: [
      { color: '#e8b680', az: Math.PI, el: 1.1, w: 1.2, h: 0.95 },
      { color: '#e8b680', az: 0, el: 0.95, w: 0.26, h: 0.42 },
    ],
    tail: { type: 'wings', color: '#a08a9c', tip: '#6c5c72' },
  },
};
