import { sceneVariables } from '../core/styles.mjs';
import { ease, progress } from '../core/math.mjs';
import { onScene } from '../core/scroll';
import { blackout } from '../core/descent.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { Home } from '../pages/Home';
import { BlackHole } from './BlackHole';
import { ScrollFilm } from './ScrollFilm';
import '../styles/flight.css';

// Keep the live, lensed plasma and stellar background aligned with
// the Blender camera in scripts/render_flight.py, including mobile crop.
function cameraAt(flight,aspect) {
  const film = progress(flight,.49,.95);
  const approach = ease(film,0,.84);
  const bank = ease(film,.24,.76);
  const plunge = progress(film,.65,1);
  const arc = Math.sin(Math.PI*approach);
  const height = Math.max(aspect/1.6,Math.min(1,aspect*1.375));
  const width = height*1.6/aspect;
  // Keep the approach within the portrait safe area until the plunge.
  const framing = .55 + .45 * ease(aspect, .45, .85);
  // A distant mass bends starlight long before its disk resolves. Ease
  // onto the film's exact camera path before bringing in the video.
  const far = 1-ease(flight,.39,.562);
  const bearing = ease(flight,.075,.33)*(1-ease(flight,.33,.575));
  const distantRadius = .0012+.0298*progress(flight,.19,.55)**2.65;
  const orbitRadius = (.031+.207*approach)*Math.exp(2.85*plunge**2.4);
  return {
    film,
    flight,
    gravity:ease(flight,.185,.33),
    light:ease(flight,.333,.55)*(1-ease(flight,.853,.88)),
    filmLight:ease(flight,.575,.65)*(1-ease(flight,.853,.88)),
    visible:flight<blackout,
    plunge,
    radius:(distantRadius*far+orbitRadius*(1-far))*height,
    x:.5+framing*(.095*bearing+width*(.075*arc-.035*Math.sin(Math.PI*bank))),
    y:.5-.067*bearing+height*.112*arc,
    roll:-.14-.17*bearing-.22*arc+.27*bank+1.07*plunge**3,
    tilt:.026+.062*arc+.009*bank

  };
}

export function Flight() {
  const track = useRef(null);
  const camera = useRef(cameraAt(0,1));

  const scrub = useRef(null);
  const [software,setSoftware]=useState(false);

  useEffect(()=>{
    const container = track.current;
    const stage = container.firstElementChild;
    const set = sceneVariables(stage);
    const hero = stage.querySelector('.hero');
    const letters = hero.querySelectorAll('h1 span');

    let last, aspect, lastLive;
    return onScene(({flight:position,aspect:ratio})=>{
      const live = stage.classList.contains('live-sky');
      if (last===position && aspect===ratio && lastLive===live) return;
      lastLive=live;
      last=position;
      aspect=ratio;
      const view = cameraAt(position,aspect);
      camera.current = view;
      if (position>.55 && position<.88) scrub.current?.();
      set('dark',ease(position,.917,blackout));
      // The live canvas owns these effects. Updating inherited CSS values
      // for its hidden preview would restyle the stage on every frame.
      if (!live) {
        set('drift',Math.min(.85,position));
        set('sky',1-ease(position,.838,.88));
        set('clouds',ease(position,.02,.21)*(1-ease(position,.4,.64)));
        set('light',view.light);
        set('film-light',view.filmLight);
      }
      const departure = ease(position,.055,.19);
      if (departure<1 || hero.style.visibility!=='hidden') {
        hero.style.visibility = departure === 1 ? 'hidden' : 'visible';
        hero.style.setProperty('--depart',departure);
        letters.forEach((letter,i)=>{
          const drift = ease(position,.05+.012*i,.154+.012*i);
          const side = i-1.5;
          letter.style.opacity = 1-drift**2;
          letter.style.transform = 'translate3d('+side*drift*55+'%,'+
            (i%2 ? 55 : -55)*drift+'%,'+drift*650+'px) rotateZ('+side*drift*12+'deg)';
        });

      }
      stage.classList.toggle('past-flight', position >= blackout);
      hero.classList.toggle('in-view', departure < 1);
    });
  },[]);

  return <div id="home" className="flight" ref={track}>
    <div className="stage">
      {/* A rotated JPEG would otherwise reveal its scanlines sideways on slow links. */}
      <img className="sky-preview" src="/sky-preview.jpg" alt="" decoding="async"
        onLoad={event => event.currentTarget.classList.add('ready')}/>
      <BlackHole camera={camera} onSoftware={setSoftware}/>
      {software && <ScrollFilm camera={camera} scrub={scrub}/>}

      <Home/>
    </div>
  </div>;
}
