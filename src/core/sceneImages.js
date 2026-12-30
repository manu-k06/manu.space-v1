import packs from 'virtual:scene-packs';
import { deviceQuality } from './quality.mjs';

const compact = deviceQuality().compact;
const sources = new Map();
const requests = new Map();

// Object URLs are shared by the DOM, CSS and workers for repeat visits
// during this page's lifetime. Browsers release them on document unload.
export const imageUrl = path => sources.get(path) ?? path;

async function download({ url, entries }) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attempt ? 12000 : 24000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) continue;
      const blob = await response.blob();
      if (blob.size !== entries.at(-1)[1]) continue;
      let start = 0;
      for (const [path, end] of entries) {
        const type = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.png') ? 'image/png' : 'image/webp';
        sources.set(path, URL.createObjectURL(blob.slice(start, end, type)));
        start = end;
      }
      return true;
    } catch {
      // A dropped transfer can be retried. Original URLs remain usable.
    } finally {
      clearTimeout(timer);
    }
  }
  return false;
}

export function prepareImages(scene) {
  if (!compact || !packs[scene]) return Promise.resolve(false);
  if (!requests.has(scene)) requests.set(scene, download(packs[scene]));
  return requests.get(scene);
}

export const preloadScenes = compact && !navigator.connection?.saveData && Object.keys(packs).length > 0;

// Desktop uses the original image URLs. It can still prime the project
// layers during the opening without downloading the mobile packs.
export const warmProjects = preloadScenes || (!compact && !navigator.connection?.saveData
  && !matchMedia('(prefers-reduced-motion: reduce)').matches);

export function warmScenes(report) {
  if (!preloadScenes) return;
  // Let the first flight textures take priority, then fetch two scenes at a time.
  let finished = 0;
  async function prepare(scene) {
    await prepareImages(scene);
    report('artwork', ++finished / 4);
  }
  function start() {
    prepare('cineforge').then(() => prepare('pixelforge'));
    prepare('genesis').then(() => prepare('earth'));
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
