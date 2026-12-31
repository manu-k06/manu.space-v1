import { india, orbitStart, landing, exitLength, runnerStop, galleryStop, forestStart, runStart, galleryStart, galleryEnd } from './timeline.mjs';

export const projectLinks = [
  { id: 'work', title: 'Cineforge', distance: 0 },
  { id: 'bone-runner', title: 'Bone Runner', distance: runnerStop },
  { id: 'pixelforge', title: 'PixelForge', distance: galleryStop }
];

export function navigationScene({ reduced, flight, distance, camera }) {
  if (reduced || flight < .045) return 'home';
  if (distance >= -.01 && distance <= forestStart) return 'work';
  if (distance >= runStart - .04 && distance <= galleryStart) return 'bone-runner';
  if (distance >= galleryEnd - .08 && distance <= orbitStart + .01) return 'pixelforge';
  if (camera.exit >= .97) return 'contact';
  if (camera.descent >= .99 && camera.exit <= .025) return 'about';
  return null;
}

// Each link cuts directly into a short, existing camera move. Distances
// are measured backwards from the real anchor to preserve About's read space.
export function navigationShot(id, { unit }) {
  switch (id) {
    case 'work': return { cover: 440, arrival: 1160, distance: 0 };
    case 'bone-runner': return { cover: 330, arrival: 960, distance: .48 * unit };
    case 'pixelforge': return { cover: 330, arrival: 1100, distance: .83 * unit };
    case 'about': return { cover: 420, arrival: 1680,
      distance: (landing - india + .22 * (india - orbitStart)) * unit };
    case 'contact': return { cover: 390, arrival: 850, distance: .4 * exitLength * unit };
    case 'home': return { cover: 430, arrival: 970, distance: 0 };
  }
}

export function navigationEase(t) {
  const ramp = .23;
  const edge = Math.min(t, 1 - t);
  const u = edge / ramp;
  const distance = (edge < ramp ? ramp * u ** 3 * (1 - .5 * u) : edge - ramp / 2) / (1 - ramp);
  return t < .5 ? distance : 1 - distance;
}
