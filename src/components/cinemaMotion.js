import { primedOpacity } from '../core/styles.mjs';
import { ease } from '../core/math.mjs';
import { cinemaShot } from '../core/cinema.mjs';
import { blackout, flightEnd } from '../core/descent.mjs';

// The lead poster passes the camera independently. All other posters
// share a single transform, keeping their artwork out of the paint loop.
export function createCinemaMotion(screen, preload = false) {
  const layer = selector => screen.querySelector(selector).style;
  const light = layer('.cf-light');
  const dust = layer('.cf-beam');
  const lead = layer('.cf-lead');
  const space = layer('.cf-space');
  const camera = layer('.cf-camera');
  const title = layer('.cf-title');
  const caption = layer('.cf-title p');
  const meta = layer('.cf-meta');
  const foot = layer('.cf-foot');
  const preview = layer('.cf-preview');
  const projector = layer('.cf-projector');
  let lastFlight, lastTravel, lastReduced, lastForest;

  return (flight, travel, reduced, forest = 0) => {
    const exit = reduced ? 0 : ease(forest, 0, .09);
    if (exit === lastForest && flight === lastFlight && travel === lastTravel && reduced === lastReduced) return;
    lastForest = exit;
    lastFlight = flight;
    lastTravel = travel;
    lastReduced = reduced;

    const shot = cinemaShot(reduced ? flightEnd : flight, travel);
    screen.style.backgroundColor = reduced || flight >= blackout ? 'black' : 'transparent';
    const approaching = !reduced && flight < flightEnd;
    const warm = preload && approaching;
    light.opacity = primedOpacity(shot.light, warm);
    light.transform = `scale(${shot.spread})`;
    lead.opacity = primedOpacity(shot.lead, warm);
    lead.transform = `perspective(1000px) translate3d(${shot.leadX}vw, ${shot.leadY}svh, ${shot.leadZ}px) `
      + `rotateY(${shot.leadAngle}deg) scale(${shot.leadScale})`;
    dust.transform = `scale(${shot.dustScale})`;
    dust.opacity = primedOpacity(shot.dust, warm);
    space.opacity = primedOpacity(shot.posters, warm || (approaching && flight >= blackout));
    camera.transform = `translate3d(${shot.drift}vw, 0, ${shot.depth}px)`;
    title.opacity = reduced ? 1 : primedOpacity(shot.title, warm || (approaching && shot.light > 0));
    title.transform = reduced ? 'none' : `scale(${shot.scale})`;
    caption.opacity = primedOpacity(shot.caption, warm);
    meta.opacity = foot.opacity = primedOpacity(shot.details * (1 - exit), warm);
    preview.opacity = primedOpacity(shot.preview, warm || shot.details > 0);
    projector.transform = reduced ? 'none'
      : `perspective(1600px) rotateX(${6 * (1 - shot.preview)}deg) scale(${.81 + .19 * shot.preview})`;
  };
}
