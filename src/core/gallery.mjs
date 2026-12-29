import { ease, mix, progress } from './math.mjs';

// Leave the scene underneath the flying pixels exposed. The two images
// also form a continuous crossfade when the worker is unavailable.
export function galleryShot(t, orbit = 0) {
  const text = 1 - ease(orbit, 0, .079);
  return {
    ui: 1 - ease(t, 0, .105),
    forest: 1 - ease(t, .18, .36),
    mosaic: ease(t, .045, .135) * (1 - ease(t, .36, .47)),
    flight: progress(t, .085, .43),
    glow: ease(t, .095, .215) * (1 - ease(t, .215, .37)),
    castle: ease(t, .155, .335),
    backdrop: ease(t, .395, .59) * (1 - ease(orbit, 0, .21)),
    pull: ease(t, .435, .9),
    heading: ease(t, .745, .91) * text,
    details: ease(t, .835, .96) * text
  };
}

// Match the 2200 × 990 castle sampled by the worker. Keep the entire
// source available when a portrait screen opens into a landscape tile.
export function galleryLayout(w, h, aspect = 2200 / 990) {
  const imageWidth = Math.max(w, h * aspect);
  const imageHeight = imageWidth / aspect;
  const width = Math.min(.62 * w, Math.max(.265 * w, .365 * h));
  const height = Math.min(width * .5625, .266 * h);
  const step = height / 2 + Math.min(h * .14, Math.max(h * .09, w * .102));
  return {
    width, height, step, imageWidth, imageHeight,
    x: width / w, y: height / h,
    cropX: w / imageWidth, cropY: h / imageHeight
  };
}

// Counter-scale the image inside the moving crop to preserve its aspect ratio.
export function featureFrame(layout, pull) {
  const x = mix(1, layout.x, pull);
  const y = mix(1, layout.y, pull);
  const cover = Math.max(x * layout.cropX, y * layout.cropY);
  return { x, y, imageX: cover / x, imageY: cover / y, offset: -layout.step * pull };
}

// Top row neighbours come into focus first, followed by the lower rows.
export function rowFrame(t, row) {
  const distance = Math.abs(row - 1);
  const delay = distance * .028;
  const travel = 1 - ease(t, .44 + delay, .84 + delay);
  return {
    opacity: ease(t, .47 + delay, .68 + delay),
    scale: 1 + travel * (1.3 + .24 * distance),
    offset: (row - 2) * 8 * travel,
    roll: travel * (3 - row * 1.4)
  };
}

// Stagger layer preparation before each band's first visible frame.
// Revealing every composited image at once can stall the gallery on phones.
const rowOrder = [1, 0, 3, 2, 4];
export const prepareRow = (t, row) => t > .3 + rowOrder[row] * .042;

export function tilePath(index, column, line) {
  const depth = (index * 17 % 23) / 23;
  return {
    x: column * 9 + 12 * Math.sin(14.71 * index + 1),
    y: line * 22 + 16 * Math.cos(28.13 * index),
    delay: .034 * depth,
    duration: .23 + .046 * depth,
    angle: (index % 2 ? -1 : 1) * (5 + depth * 23),
    glintStart: .30 + depth * .03,
    brightness: .52 + .48 * depth
  };
}

export function tileFrame(path, progress, pull) {
  const phase = ease((progress - path.delay) / path.duration);
  const glint = ease((phase - .96) / .04)
    * (1 - ease(progress, path.glintStart, path.glintStart + .07));
  return {
    phase,
    angle: pull * path.angle,
    scale: 1 - .995 * phase,
    opacity: 1 - ease((phase - .955) / .045),
    glint: glint * path.brightness
  };
}
