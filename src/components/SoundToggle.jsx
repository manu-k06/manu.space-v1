import React, { useEffect, useRef, useState } from 'react';
import { blackout, firstLight } from '../core/descent.mjs';
import { ease } from '../core/math.mjs';
import { onScene } from '../core/scroll';
import '../styles/sound.css';

const baseLevel = .16;

function sceneLevel({ flight, camera, reduced }) {
  if (reduced) return baseLevel;
  if (flight < blackout) return (baseLevel + .06 * ease(flight, .2, .8)) * (1 - ease(flight, .85, blackout));
  const sunrise = ease(camera.t, .38, .84) * (1 - ease(camera.t, 1.4, 2));
  return ease(flight, firstLight, 1.03) * (.14 + .08 * sunrise);
}

// Keep playback continuous when scrolling backwards. Only the mix follows the camera.
function createPlayer(url) {
  const audio = new Audio();
  audio.preload = 'none';
  audio.loop = true;
  audio.src = url;
  const context = new AudioContext();
  // Scrolling changes the mix independently of the unmute envelope.
  const mix = context.createGain();
  const envelope = context.createGain();
  mix.gain.value = baseLevel;
  envelope.gain.value = 0;
  context.createMediaElementSource(audio).connect(mix).connect(envelope).connect(context.destination);
  let timer;
  let generation = 0;
  let level = baseLevel;

  function ramp(target, seconds) {
    const now = context.currentTime;
    const gain = envelope.gain;
    const current = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(current, now);
    gain.linearRampToValueAtTime(target, now + seconds);
  }

  return {
    update(scene) {
      const next = sceneLevel(scene);
      if (next === level) return;
      level = next;
      mix.gain.setTargetAtTime(level, context.currentTime, .055);
    },
    async play() {
      clearTimeout(timer);
      const id = ++generation;
      await Promise.all([context.resume(), audio.play()]);
      if (id === generation) ramp(1, 1.5);
    },
    mute() {
      generation++;
      ramp(0, .14);
      timer = setTimeout(() => audio.pause(), 160);
    },
    dispose() {
      generation++;
      clearTimeout(timer);
      audio.pause();
      context.close();
    }
  };
}

export function SoundToggle({ src }) {
  const player = useRef(null);
  const button = useRef(null);
  const scene = useRef(null);
  const request = useRef(0);
  const [status, setStatus] = useState('off');
  const enabled = status === 'playing' || status === 'loading';

  useEffect(() => {
    const stop = onScene(state => {
      scene.current = state;
      player.current?.update(state);
      const aboveLinks = state.distance > -1 && state.camera.t < .35;
      button.current.classList.toggle('above-links', aboveLinks);
    });
    return () => {
      stop();
      request.current++;
      player.current?.dispose();
      player.current = null;
    };
  }, []);

  async function toggle() {
    const id = ++request.current;
    if (enabled) {
      player.current.mute();
      setStatus('off');
      return;
    }
    try {
      player.current ??= createPlayer(src);
      if (scene.current) player.current.update(scene.current);
      setStatus('loading');
      await player.current.play();
      if (id === request.current) setStatus('playing');
    } catch {
      if (id !== request.current) return;
      player.current?.dispose();
      player.current = null;
      setStatus('error');
    }
  }

  return <button ref={button} className="sound-toggle" type="button" onClick={toggle}
    aria-label="Background music" aria-pressed={enabled} aria-busy={status === 'loading'}
    title={enabled ? 'Mute music' : 'Play music'}>
    <svg width="26" height="22" viewBox="0 0 26 22" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 8h4l6-5v16l-6-5H2Z"/>
      {enabled ? [6,14,9].map((height,i) =>
        <path key={i} d={`M${16+i*4} ${11-height/2}v${height}`}/>) :
        <path d="m17 8 6 6m0-6-6 6"/>}
    </svg>
    {status === 'error' && <span role="alert">Audio unavailable. Tap to retry.</span>}
  </button>;
}
