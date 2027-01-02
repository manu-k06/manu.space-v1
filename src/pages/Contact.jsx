import { sceneVariables } from '../core/styles.mjs';
import React, {useEffect, useRef} from 'react';
import {onScene} from '../core/scroll';
import {ease} from '../core/math.mjs';
import '../styles/contact.css';

const socials = [
  ['GitHub','https://github.com/manu-k06'],
  ['LinkedIn','https://www.linkedin.com/in/manuk06/'],
  ['Instagram','https://instagram.com/manukraaj_']
];

export function Contact() {
  const ref=useRef(null);
  useEffect(()=>{
    const scene=ref.current;
    const set = sceneVariables(scene);
    let last;
    return onScene(({camera,reduced})=>{
      const exit=reduced?1:camera.exit;
      if(last===exit) return;
      last=exit;
      set('title',ease(exit,.695,.88));
      set('email',ease(exit,.79,.925));
      set('links',ease(exit,.84,.97));
      if (scene.inert !== (exit < .9)) scene.inert = exit < .9;
      if (scene.hidden !== (exit < .68)) scene.hidden = exit < .68;
    });
  },[]);
  return <footer id="contact" className="outro" aria-label="Contact">
    <div ref={ref} className="contact-frame">
      <h2>Let’s build <span>something.</span></h2>
      <a className="contact-email" href="mailto:manu.k.rajan06@gmail.com">manu.k.rajan06@gmail.com</a>
      <div className="contact-foot">
        <div>{socials.map(([label,url])=>
          <a key={label} href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}</div>
        <a href="#home">Back to top ↑</a>
      </div>
    </div>
  </footer>;
}
