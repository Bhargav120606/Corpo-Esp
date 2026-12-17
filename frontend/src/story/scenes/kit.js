// Helpers shared by the Phaser scenes.
import { emote } from '../pixel/cast.js';
import { toCanvas } from '../pixel/grid.js';
import { P } from '../pixel/palette.js';

export const WIDTH = 320;
export const HEIGHT = 180;
export const hex = (colour) => Number.parseInt(colour.slice(1), 16);

export function addTexture(scene, key, grid) {
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, toCanvas(grid));
  return key;
}

const BIG = 8; // the pixel font is drawn 8 times too large, then read back one dot per cell
const FONT = `${8 * BIG}px "Press Start 2P"`;
export const loadFont = () => document.fonts.load(FONT).catch(() => {});

/** The text as a tiny canvas with only solid or empty pixels. */
function pixelText(text, colour) {
  const big = document.createElement('canvas');
  const pen = big.getContext('2d', { willReadFrequently: true });
  pen.font = FONT;
  const w = Math.round(pen.measureText(text).width / BIG);
  big.width = w * BIG;
  big.height = 10 * BIG;
  pen.font = FONT; // resizing a canvas resets it
  pen.textBaseline = 'alphabetic';
  pen.fillText(text, 0, 8 * BIG);
  const { data } = pen.getImageData(0, 0, big.width, big.height);
  const small = document.createElement('canvas');
  small.width = w;
  small.height = 10;
  const ctx = small.getContext('2d');
  ctx.fillStyle = colour;
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const middle = ((y + 0.5) * BIG * big.width + (x + 0.5) * BIG) * 4 + 3;
      if (data[middle] > 127) ctx.fillRect(x, y, 1, 1);
    }
  }
  return small;
}

let labelCount = 0;
/** Text in a solid box, always kept fully inside the picture. */
export function label(scene, centreX, y, text, { fill = P.ink, colour = P.cream, scale = 1 } = {}) {
  const letters = pixelText(text, colour);
  const box = document.createElement('canvas');
  box.width = letters.width + 7;
  box.height = 13;
  const ctx = box.getContext('2d');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, box.width, box.height);
  ctx.drawImage(letters, 4, 2);

  const key = `label-${labelCount += 1}`;
  scene.textures.addCanvas(key, box);
  const w = box.width * scale;
  const x = Math.round(Math.max(7, Math.min(scene.scale.width - 7 - w, centreX - w / 2)));
  const sprite = scene.add.image(x, y, key).setOrigin(0).setScale(scale).setDepth(60);
  sprite.once('destroy', () => scene.textures?.remove(key));
  return sprite;
}

/**
 * A speech bubble that types its text. The box has its full size from the start, so it does not jump.
 * Destroy the returned object to remove it.
 */
export function bubble(scene, centreX, y, text) {
  const draw = (n) => label(scene, centreX, y, text.slice(0, n).padEnd(text.length, '\u00a0'), { fill: P.cream, colour: P.ink }).setDepth(302);
  let current = draw(0);
  let shown = 0;
  const timer = scene.time.addEvent({
    delay: 45,
    repeat: text.length - 1,
    callback: () => {
      shown += 1;
      current.destroy();
      current = draw(shown);
    },
  });
  return { destroy: () => { timer.remove(); current.destroy(); } };
}

/** A sign that pops up next to a head: alert, confused, mail, warning or ok. */
export const addEmote = (scene, x, y, kind) => scene.add.image(x, y, addTexture(scene, `emote-${kind}`, emote(kind))).setDepth(61);
