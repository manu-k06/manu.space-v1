import { imageUrl } from '../core/sceneImages';
import { decodeImages } from '../core/assets';
import React, { useEffect, useRef, useState } from 'react';
import '../styles/cineforge.css';

// Cinemeta posters, ordered from the back of the theatre to the camera.
// IMDb id, horizontal and vertical position, depth and angle.
const reels = [
  ['tt0111161',-7,-89,-1450,12], ['tt0482571',21,96,-1420,-8],
  ['tt0133093',-78,38,-1030,32], ['tt15398776',79,-36,-980,-31],
  ['tt0468569',-57,-60,-755,23], ['tt0470752',72,57,-720,-26],
  ['tt2543164',-24,41,-300,16], ['tt0062622',23,-37,-255,-17],
  ['tt1375666',-48,-11,25,29], ['tt1160419',47,14,95,-32],
  ['tt1856101',36,-9,740,-38],
];

const films = [
  ['tt0816692','Interstellar',2014,'2h 49m','8.7','A pilot leaves his children on a dying Earth to search for another home. Beyond a wormhole, every hour threatens to cost him years with his family.'],
  ['tt1160419','Dune',2021,'2h 35m','8.0','Paul Atreides arrives on the desert planet Arrakis as rival powers fight over the spice that makes interstellar travel possible.'],
  ['tt1375666','Inception',2010,'2h 28m','8.8','A thief who steals secrets from dreams gets a chance to go home if he can plant an idea deep inside someone else’s mind.'],
  ['tt1856101','Blade Runner 2049',2017,'2h 44m','8.0','A discovery beneath a dead tree sends Officer K across a fractured California in search of a missing blade runner.'],
  ['tt2543164','Arrival',2016,'1h 56m','7.9','Linguist Louise Banks races to understand the language of visitors from space before fear turns an encounter into a war.'],
  ['tt15398776','Oppenheimer',2023,'3h 01m','8.2','Physicist J. Robert Oppenheimer leads the wartime effort at Los Alamos and faces the consequences of building the atomic bomb.']
];

// Left spill, right spill and reflected light beneath the screen.
const lighting = {
  tt0816692: ['#557ea9', '#bbd6e8', '#7397bb'],
  tt1160419: ['#b68e59', '#e4b77e', '#ca9f68'],
  tt1375666: ['#547891', '#80a9c2', '#6e8799'],
  tt1856101: ['#ca2636', '#06afc4', '#458b9c'],
  tt2543164: ['#597c77', '#a5b8a0', '#86a09c'],
  tt15398776: ['#a6271d', '#e65326', '#cc4020']
};

// Paint only the low-frequency light spill at a small fixed size. The
// area covers twice the screen width and height, including the floor.
function paintLight(canvas, [left, right, floor]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  function glow(x, y, width, height, color) {
    ctx.setTransform(width * canvas.width, 0, 0, height * canvas.height,
      x * canvas.width, y * canvas.height);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, color);
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 2, 2);
  }
  glow(.67, .39, .25, .39, right);
  glow(.34, .43, .24, .38, left);
  glow(.50, .74, .30, .074, floor);
  ctx.resetTransform();
}

function TheatreLight({ selected }) {
  const room = useRef(null);
  useEffect(() => {
    const canvases = room.current.children;
    films.forEach(([key], i) => paintLight(canvases[i], lighting[key]));
  }, []);
  return <div ref={room} className="cf-room" aria-hidden="true">
    {films.map(([key]) => <canvas key={key} width="256" height="160"
      className={key === selected ? 'on' : ''}/>)}
  </div>;
}

function Theatre({ ready, active, release }) {
  const [index, select] = useState(0);
  return <div className="cf-theatre">
    {ready && <TheatreLight selected={films[index][0]}/>}
    <div className="cf-projector">
      {ready && <Preview active={active} release={release} index={index} select={select}/>}
    </div>
  </div>;
}

const poster = id => imageUrl('/cineforge/posters/'+id+'.webp');
const scene = id => imageUrl('/cineforge/scenes/'+id+'.webp');

function Preview({active,release,index,select}) {
  const [panel,open] = useState('');
  const display = useRef(null);
  const rail = useRef(null);
  const modal = useRef(null);
  const [id,title,year,runtime,rating,story] = films[index];
  useEffect(()=>{
    if (!active) open('');
  },[active]);
  useEffect(()=>{
    const dialog=modal.current;
    if (panel && !dialog.open) dialog.showModal();
    if (!panel && dialog.open) dialog.close();
  },[panel]);

  // The outer camera handles scroll. Keep pointer motion on the inner
  // screen so it cannot overwrite the entrance transform or move the links.
  useEffect(() => {
    if (!active || panel) return;
    const element = display.current;
    const allowed = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
    function reset() {
      element.style.removeProperty('transform');
    }
    function tilt(event) {
      if (!allowed.matches || event.pointerType !== 'mouse') return;
      const x = event.clientX / innerWidth - .5;
      const y = event.clientY / innerHeight - .5;
      element.style.transform = `perspective(1800px) rotateX(${-2 * y}deg) rotateY(${3 * x}deg)`;
    }
    const events = new AbortController();
    const options = { signal: events.signal };
    window.addEventListener('pointermove', tilt, options);
    window.addEventListener('blur', reset, options);
    document.documentElement.addEventListener('pointerleave', reset, options);
    allowed.addEventListener('change', reset, options);
    return () => {
      events.abort();
      reset();
    };
  }, [active, panel]);

  function choose(next,focus=false) {
    const selected=(next+films.length)%films.length;
    select(selected);
    open('');
    const row = rail.current;
    const item = row.children[selected];
    if (row.scrollWidth > row.clientWidth) {
      row.scrollLeft += item.getBoundingClientRect().left - row.getBoundingClientRect().left
        - (row.clientWidth - item.offsetWidth)/2;
    }
    if (focus) item.focus({preventScroll:true});
  }

  function navigate(event) {
    if (panel || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    choose(index+(event.key==='ArrowRight'?1:-1),true);
  }

  const play = <button className="cf-play" onClick={()=>open('play')}>
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5 4.6a1.8 1.8 0 0 1 2.73-1.54l12.3 7.4a1.8 1.8 0 0 1 0 3.08l-12.3 7.4A1.8 1.8 0 0 1 5 19.4Z"/>
    </svg>
    Play
  </button>;
  return <section ref={display} className="cf-window" aria-label="Interactive Cineforge preview" onKeyDown={navigate}>
    <div className="cf-feature">
      {films.map(([key],i)=><img key={key} src={i === index || active ? scene(key) : undefined}
        className={i===index?'on':''} decoding="async" fetchpriority={i===0?'auto':'low'} alt=""/>)}
      <div className="cf-bar" aria-hidden="true">
        <img src={imageUrl('/cineforge/icon.webp')} width="25" height="25" alt=""/>
        <strong>Cineforge</strong>
        <span className="cf-home">Home</span>
        <span>Explore</span>
        <span className="cf-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        </span>
        <span className="cf-user"><b>M</b> Manu</span>
      </div>
      <div className="cf-copy" aria-live="polite">
        <strong>Featured</strong>
        <h3 key={id}>{title}</h3>
        <div className="cf-info"><b>★ {rating}</b>　{year}　Movie</div>
        <p>{story}</p>
        <div className="cf-actions">
          {play}
          <button onClick={()=>open('details')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5"/>
              <path d="M12 11v5m0-9v.3"/>
            </svg>
            See more
          </button>
        </div>
      </div>
    </div>
    <div className="cf-heading"><strong>Popular Movies</strong><span aria-hidden="true">See all</span></div>
    <div className="cf-rail" ref={rail} role="group" aria-label="Select a featured film">
      {films.map(([key,name,date,,score],i)=><button key={key} aria-pressed={i===index}
        aria-label={name} onClick={()=>choose(i)}>
        <img src={poster(key)} alt=""/>
        <span>{name}<small><b>★ {score}</b>　{date}</small></span>
      </button>)}
    </div>
    <dialog ref={modal} className="cf-modal" aria-label="Cineforge preview"
      onCancel={()=>open('')} onClick={e=>{if(e.target===modal.current)open('')}}>
      <div>
        <button className="cf-close" aria-label="Close" onClick={()=>open('')}>
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18"/>
          </svg>
        </button>
        <div className="cf-banner" style={{backgroundImage:'linear-gradient(transparent 25%,#090909da 83%,#090909),url('+scene(id)+')'}}>
          <h3>{title}</h3>
          <div className="cf-info"><b>★ {rating}</b>　{year}　Movie　{runtime}</div>
        </div>
        <div className="cf-body">
          {panel==='play' ? <>
            <strong>Desktop playback</strong>
            <p>Playback requires Cineforge for Windows and a connected Telegram account.</p>
            <a href={release} target="_blank" rel="noreferrer">View Windows release</a>
          </> : <>
            <strong>Storyline</strong>
            <p>{story}</p>
            <div className="cf-actions">{play}</div>
          </>}
        </div>
      </div>
    </dialog>
  </section>;
}

export function Cineforge({ screen, project, active, ready, previewReady }) {
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const posters = [...screen.current.querySelectorAll('.cf-reel img')].reverse();
    decodeImages([screen.current.querySelector('.cf-title img'), ...posters], controller.signal);
    return () => controller.abort();
  }, [ready, screen]);

  useEffect(() => {
    if (!previewReady) return;
    const controller = new AbortController();
    const images = screen.current.querySelectorAll('.cf-feature img.on,.cf-rail img');
    decodeImages(images, controller.signal);
    return () => controller.abort();
  }, [previewReady, screen]);

  return <section ref={screen} className="cf-screen" aria-label="Cineforge">
    <div className="cf-space" aria-hidden="true">
      <div className="cf-camera">
        {ready && reels.map(([film,x,y,z,angle])=>
          <div className="cf-reel" key={film} style={{'--x':x,'--y':y,'--z':z,'--angle':angle}}>
            <img className="film-art" src={poster(film)} decoding="async" alt=""/>
          </div>)}
      </div>
    </div>
    <div className="cf-light" aria-hidden="true"/>
    <div className="cf-lead cf-reel" aria-hidden="true">
      {ready && <img className="film-art" src={poster('tt0816692')} decoding="async" alt=""/>}
    </div>
    <div className="cf-beam" aria-hidden="true"/>
    <div className="cf-title">
      <h2>{ready && <img src={imageUrl('/cineforge/cineforge-wordmark.png')} width="1348" height="408" alt="Cineforge"/>}</h2>
      <p>Discover films and stream them in a native Windows player.</p>
    </div>
    <div className="cf-preview" aria-hidden={!active} inert={active ? undefined : ''}>
      <Theatre ready={previewReady} active={active} release={project.link}/>
    </div>
    <div className="cf-meta mono"><span>01 / Selected work</span><span>{project.meta}</span></div>
    <div className="cf-foot">
      <span className="mono">React · Tauri · Rust · LibVLC</span>
      <div>
        <a href={'https://github.com/'+project.repo} target="_blank" rel="noreferrer">GitHub</a>
        <a className="cf-release" href={project.link} target="_blank" rel="noreferrer">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
            <path d="M0 0h6.5v6.5H0zM7.5 0H14v6.5H7.5zM0 7.5h6.5V14H0zM7.5 7.5H14V14H7.5z"/>
          </svg>
          Windows release
        </a>
      </div>
    </div>
  </section>;
}
