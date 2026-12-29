import React, { useState, useEffect } from 'react';


const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit'
});

export function Home() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  return <section className="hero">

    <header>
      <a href="#home" className="brand">manudev.space</a>
      <nav>{['Work','About','Contact'].map(label =>
        <a key={label} href={'#'+label.toLowerCase()}>{label}</a>)}</nav>
    </header>
    <div className="intro">
      <div className="mono role">Developer & space enthusiast</div>
      <h1 aria-label="Manu">
        {Array.from('Manu', letter => <span key={letter} aria-hidden="true">{letter}</span>)}
      </h1>
      <p>Second-year computer science student at FISAT.<br/>I build games, web apps and AI tools.</p>
    </div>
    <div className="clock mono">Kerala, India &nbsp; / &nbsp; {localTime.format(time)} IST</div>
  </section>;
}
