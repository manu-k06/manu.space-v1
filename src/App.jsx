import React, { useEffect } from 'react';
import { SoundToggle } from './components/SoundToggle';
import { startScrolling } from './core/scroll';
import { SceneNavigation } from './components/SceneNavigation';
import { projectLinks } from './core/navigation.mjs';
import { layoutStyle, landing } from './core/timeline.mjs';
import { Flight } from './components/Flight';
import { Projects } from './pages/Projects';
import { About } from './pages/About';
import { Contact } from './pages/Contact';

function initialSection() {
  const path = location.pathname.slice(1).replace(/\/$/, '');
  const section = location.hash.slice(1) || (path === 'projects' ? 'work' : path);
  return section === 'journey' ? 'about' : section;
}

export function App() {
  useEffect(() => {
    if (import.meta.env.MODE === 'profile') performance.mark('opening:react');
    const stop = startScrolling();
    // Measure the page before resolving a link into a pinned section.
    const target = document.getElementById(initialSection());
    target?.scrollIntoView({ behavior: 'instant' });
    return stop;
  }, []);

  return (
    <main style={layoutStyle}>
      <SceneNavigation/>
      <SoundToggle src="/audio/cornfield-chase.mp3"/>
      <Flight/>
      <div id="work">
        {projectLinks.slice(1).map(({ id, title, distance }) =>
          <div className="project-anchor" key={id} id={id} aria-label={title} role="region"
            style={{ top: (distance / landing * 100) + '%' }}/>)}
        <Projects/>
      </div>
      <About/>
      <Contact/>
    </main>
  );
}
