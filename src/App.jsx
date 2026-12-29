import React, { useEffect } from 'react';
import { startScrolling } from './core/scroll';
import { layoutStyle } from './core/timeline.mjs';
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
      <Flight/>
      <div id="work"><Projects/></div>
      <About/>
      <Contact/>
    </main>
  );
}
