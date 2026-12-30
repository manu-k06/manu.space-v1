import { sceneVariables } from '../core/styles.mjs';
import React,{useEffect,useRef} from 'react';
import {onScene} from '../core/scroll';
import {ease} from '../core/math.mjs';
import '../styles/about.css';

export function About() {
  const frame=useRef(null);
  useEffect(()=>{
    const scene=frame.current;
    const set = sceneVariables(scene);
    const locator = sceneVariables(scene.querySelector('.geo-point'));
    const copy = sceneVariables(scene.querySelector('.about-copy'));
    let lastCamera, lastPortrait, lastReduced;
    return onScene(({camera,portrait,reduced,read,viewport})=>{
      const {descent:p,x,y,pan,exit}=camera;
      const leave=ease(exit,.025,.155);
      copy('read',read+'px');
      set('cover',portrait?ease(read/viewport,.01,.08)*(1-leave):0);
      if (lastCamera?.descent === p && lastCamera.exit === exit &&
          lastPortrait === portrait && lastReduced === reduced) return;
      lastCamera = camera;
      lastPortrait = portrait;
      lastReduced = reduced;
      locator('x',x*100+'vw');
      locator('y',y*100+'lvh');
      set('leave',leave);
      locator('pin',ease(p,.50,.58)*(1-ease(exit,.18,.3)));
      locator('line',ease(p,.56,.625)*(1-ease(p,.765,.81)));
      locator('location',ease(p,.605,.665)*(1-ease(p,.735,.79)));
      locator('coords',ease(p,.63,.69)*(1-ease(p,.755,.81)));
      set('shade',(portrait?ease(p,.755,.905):pan)*(1-leave));
      copy('caption',portrait?ease(p,.925,.99):ease(p,.795,.905));
      // Give each paragraph room to enter during a short portrait swipe.
      const reveal = portrait ? ease(p,.745,.995) : p;
      copy('hello',portrait ? ease(reveal,0,.42) : ease(p,.795,.905));
      copy('bio',portrait ? ease(reveal,.14,.60) : ease(p,.84,.935));
      copy('curiosity',portrait ? ease(reveal,.30,.74) : ease(p,.865,.955));
      copy('projects',portrait ? ease(reveal,.48,.87) : ease(p,.885,.975));
      copy('closing',portrait ? ease(reveal,.65,1) : ease(p,.905,.995));
      // Lay out the locator before the pin fades in. Leave the pulse
      // stopped until the pin is visible so its timing stays unchanged.
      scene.classList.toggle('approaching',p>.12 && exit<.3 && !reduced);
      scene.classList.toggle('located',p>.5 && exit<.3 && !reduced);
    });
  },[]);
  return <section id="about" className="homecoming" aria-labelledby="intro-title">
    <div className="return-frame" ref={frame}>
      <div className="geo-point" aria-hidden="true">
        <i/>
        <div className="geo-label">
          <strong>Kerala, India</strong>
          <span>10.23° N &nbsp; 76.41° E</span>
        </div>
      </div>
      <div className="about-copy">
        <div className="intro-heading">
          <span>Kerala, India &nbsp; / &nbsp; 10.23° N &nbsp; 76.41° E</span>
          <h2 id="intro-title">A little closer <em>to home.</em></h2>
        </div>
        <div className="about-story">
          <p>Hey, I'm Manu, a <span>second-year</span> <span>Computer Science</span> student at FISAT, Kerala.</p>
          <p>I've always been curious about how things work, whether it's a few lines of code or the universe itself.</p>
          <p>That curiosity usually leads me down some interesting rabbit holes. Sometimes I end up building an app, sometimes a game, and sometimes I spend hours learning about something I didn't even know existed the day before.</p>
          <p>I'm still exploring, learning, and figuring things out as I go. And honestly, that's the part I enjoy the most.</p>
        </div>
      </div>
    </div>
  </section>;
}
