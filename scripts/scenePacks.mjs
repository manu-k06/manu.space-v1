import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep the original image bytes. The manifest lets the browser slice the
// response into typed Blobs without parsing base64 or copying pixel data.
export function packImages(directory, prefix) {
  const files = readdirSync(directory, { recursive: true })
    .filter(file => /\.(png|webp)$/.test(file)).sort();
  const entries = [];
  const buffers = [];
  let size = 0;
  function append(path, filename) {
    const bytes = readFileSync(filename);
    buffers.push(bytes);
    size += bytes.length;
    entries.push([path, size]);
  }
  for (const file of files) {
    if (prefix === 'earth' && file === 'stars.webp') continue;
    append('/' + prefix + '/' + file.replaceAll('\\', '/'), join(directory, file));
  }
  // Earth reuses the flight panorama through the HTTP cache.
  return { entries, source: Buffer.concat(buffers) };
}

export function scenePacks() {
  const id = 'virtual:scene-packs';
  let build;
  return {
    name: 'scene-packs',
    configResolved(config) { build = config.command === 'build'; },
    resolveId(name) { if (name === id) return '\0' + id; },
    load(name) {
      if (name !== '\0' + id) return;
      // Dev serves the individual files for hot reload.
      if (!build) return 'export default {}';
      const scenes = ['cineforge', 'genesis', 'pixelforge', 'earth'];
      const manifest = scenes.map(scene => {
        const root = scene === 'earth' ? 'src/assets/' : 'public/';
        const { entries, source } = packImages(root + scene, scene);
        const ref = this.emitFile({ type: 'asset', name: scene + '.bin', source });
        return scene + ':{url:import.meta.ROLLUP_FILE_URL_' + ref +
          ',entries:' + JSON.stringify(entries) + '}';
      });
      return 'export default {' + manifest.join(',') + '}';
    }
  };
}
