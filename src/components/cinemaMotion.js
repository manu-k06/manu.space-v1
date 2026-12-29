import { primedOpacity } from '../core/styles.mjs';
import { cinemaShot } from '../core/cinema.mjs';
import { blackout, flightEnd } from '../core/descent.mjs';

// Only the camera moves. Poster positions and rotations stay in CSS, and
// the interactive preview never inherits per-frame custom properties.
export function createCinemaMotion(screen, preload = false) {
  const layer = selector => screen.querySelector(selector).style;
  const light = layer('.cf-light');
  const dust = layer('.cf-beam');
  const space = layer('.cf-space');
  const camera = layer('.cf-camera');
  const title = layer('.cf-title');
  const caption = layer('.cf-title p');
  const meta = layer('.cf-meta');
  const foot = layer('.cf-foot');
  const preview = layer('.cf-preview');
  let lastFlight, lastTravel, lastReduced;

  return (flight, travel, reduced) => {
    if (flight === lastFlight && travel === lastTravel && reduced === lastReduced) return;
    lastFlight = flight;
    lastTravel = travel;
    lastReduced = reduced;

    const shot = cinemaShot(reduced ? flightEnd : flight, travel);
    screen.style.backgroundColor = reduced || flight >= blackout ? 'black' : 'transparent';
    const approaching = !reduced && flight < flightEnd;
    const warm = preload && approaching;
    light.opacity = primedOpacity(shot.light, warm);
    light.transform = `scale(${shot.width}, ${shot.height})`;
    dust.opacity = primedOpacity(shot.dust, warm);
    space.opacity = primedOpacity(shot.posters, warm || (approaching && flight >= blackout));
    camera.transform = `translateZ(${shot.depth}px)`;
    title.opacity = reduced ? 1 : primedOpacity(shot.title, warm || (approaching && shot.light > 0));
    title.transform = reduced ? 'none' : `scale(${shot.scale})`;
    caption.opacity = primedOpacity(shot.caption, warm);
    meta.opacity = foot.opacity = primedOpacity(shot.details, warm);
    preview.opacity = primedOpacity(shot.preview, warm || shot.details > 0);
    preview.transform = reduced ? 'none' : `scale(${.75 + .25 * shot.preview})`;
  };
}
