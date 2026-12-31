import React, { useEffect, useRef, useState } from 'react';
import { onScene } from '../core/scroll';
import { navigationScene, projectLinks } from '../core/navigation.mjs';

function useSettledScene() {
  const [scene, setScene] = useState('home');
  useEffect(() => {
    let timer, previous;
    let shown = 'home';
    const show = next => {
      if (next === shown) return;
      shown = next;
      setScene(next);
    };
    const stop = onScene(state => {
      // Asset readiness also wakes the scene loop. Only camera movement
      // should dismiss the menu or restart the settling delay.
      const { distance, read, reduced } = state;
      if (previous && distance === previous.distance && read === previous.read &&
          reduced === previous.reduced) return;
      previous = state;
      clearTimeout(timer);
      const next = navigationScene(state);
      if (reduced || (next === 'home' && shown === 'home')) return show('home');
      show(null);
      if (next) timer = setTimeout(() => show(next), 150);
    });
    return () => { clearTimeout(timer); stop(); };
  }, []);
  return scene;
}

function ProjectSelector({ scene }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const group = useRef(null);

  useEffect(() => {
    if (!open) return;
    const events = new AbortController();
    const { signal } = events;
    document.addEventListener('pointerdown', event => {
      if (!group.current.contains(event.target)) setOpen(false);
    }, { signal });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current.focus({ preventScroll: true });
      }
    }, { signal });
    return () => events.abort();
  }, [open]);

  return <div className="project-select" ref={group} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} aria-expanded={open} aria-controls="project-links"
      aria-current="location" onClick={() => setOpen(!open)}>Work</button>
    <div id="project-links" hidden={!open}>
      {projectLinks.map(({ id, title }, i) =>
        <a key={id} href={'#' + id} aria-current={scene === id ? 'location' : undefined}
          onClick={() => setOpen(false)}><span>0{i + 1}</span>{title}</a>)}
    </div>
  </div>;
}

export function SceneNavigation() {
  const scene = useSettledScene();
  const project = projectLinks.some(({ id }) => id === scene);
  return <header className="scene-nav" data-scene={scene || 'moving'}>
    <a href="#home" className="brand">manudev.space</a>
    <nav aria-label="Main">
      {project ? <ProjectSelector scene={scene}/> : <a href="#work">Work</a>}
      <a href="#about" aria-current={scene === 'about' ? 'location' : undefined}>About</a>
      <a href="#contact" aria-current={scene === 'contact' ? 'location' : undefined}>Contact</a>
    </nav>
  </header>;
}
