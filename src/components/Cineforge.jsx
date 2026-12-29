import { imageUrl } from '../core/sceneImages';
import { decodeImages } from '../core/assets';
import React, { useEffect, useRef, useState } from 'react';
import '../styles/cineforge.css';

// Cinemeta posters, ordered from the back of the theatre to the camera.
// IMDb id, horizontal and vertical position, depth and angle.
const reels = [
  ['tt0111161',-20,-77,-1740,14], ['tt0482571',19,76,-1680,-14],
  ['tt0133093',-52,43,-1370,36], ['tt15398776',57,-40,-1330,-35],
  ['tt0468569',-49,-58,-1070,31], ['tt0470752',52,54,-1040,-30],
  ['tt2543164',-36,40,-570,24], ['tt0062622',36,-40,-560,-20],
  ['tt1375666',-37,-32,-365,30], ['tt1160419',37,32,-340,-29],
  ['tt0816692',-43,2,45,32], ['tt1856101',44,-4,64,-32],
];

const films = [
  ['tt0816692','Interstellar',2014,'2h 49m','8.7','A pilot leaves his children on a dying Earth to search for another home. Beyond a wormhole, every hour threatens to cost him years with his family.'],
  ['tt1160419','Dune',2021,'2h 35m','8.0','Paul Atreides arrives on the desert planet Arrakis as rival powers fight over the spice that makes interstellar travel possible.'],
  ['tt1375666','Inception',2010,'2h 28m','8.8','A thief who steals secrets from dreams gets a chance to go home if he can plant an idea deep inside someone else’s mind.'],
  ['tt1856101','Blade Runner 2049',2017,'2h 44m','8.0','A discovery beneath a dead tree sends Officer K across a fractured California in search of a missing blade runner.'],
  ['tt2543164','Arrival',2016,'1h 56m','7.9','Linguist Louise Banks races to understand the language of visitors from space before fear turns an encounter into a war.'],
  ['tt15398776','Oppenheimer',2023,'3h 01m','8.2','Physicist J. Robert Oppenheimer leads the wartime effort at Los Alamos and faces the consequences of building the atomic bomb.']
];

const poster = id => imageUrl('/cineforge/posters/'+id+'.webp');
const scene = id => imageUrl('/cineforge/scenes/'+id+'.webp');

function Preview({active,release}) {
  const [index,select] = useState(0);
  const [panel,open] = useState('');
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
  return <section className="cf-window" aria-label="Interactive Cineforge preview" onKeyDown={navigate}>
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
    <div className="cf-beam" aria-hidden="true"/>
    <div className="cf-title">
      <h2>{ready && <img src={imageUrl('/cineforge/cineforge-wordmark.png')} width="1348" height="408" alt="Cineforge"/>}</h2>
      <p>Discover films and stream them in a native Windows player.</p>
    </div>
    <div className="cf-preview" aria-hidden={!active} inert={active ? undefined : ''}>
      {previewReady && <Preview active={active} release={project.link}/>}
    </div>
    <div className="cf-meta mono"><span>01 / Selected work</span><span>{project.meta}</span></div>
    <div className="cf-foot">
      <span className="mono">React · Tauri · Rust · LibVLC</span>
      <div>
        <a href={project.link} target="_blank" rel="noreferrer">Windows release</a>
        <a href={'https://github.com/'+project.repo} target="_blank" rel="noreferrer">GitHub</a>
      </div>
    </div>
  </section>;
}
