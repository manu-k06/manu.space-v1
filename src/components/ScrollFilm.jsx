import React, { useEffect, useRef, useState } from 'react';


const frameRate = 30;

// The film never plays on a clock. Keep one seek in progress and coalesce
// subsequent scroll events so a slow decoder always gets the newest target.
export function ScrollFilm({ camera, scrub }) {
  const video = useRef(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const film = video.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let desired = 0;
    let lastFrame = -1;
    let timer, pending;
    let nextDecode=0;

    function seek() {
      if (motion.matches || !film.duration || !Number.isFinite(film.duration) || film.seeking || film.error) return;
      const frames = Math.round(film.duration * frameRate);
      const target = Math.round(desired * (frames - 1));
      if (target === lastFrame) return;
      // Scrubbing faster than the source frame rate just queues decoder work.
      // Keep the latest desired frame, including a final seek when input stops.
      const now=performance.now();
      if (now<nextDecode) {
        pending ??= setTimeout(()=>{pending=undefined;seek();},nextDecode-now);
        return;
      }
      nextDecode=now+1000/frameRate;
      lastFrame = target;
      film.currentTime = (target + .4) / frameRate;
    }

    function ready() {
      clearTimeout(timer);
      timer = undefined;
      setFallback(false);
      seek();
    }

    function unavailable() {
      clearTimeout(timer);
      timer = undefined;
      setFallback(true);
    }

    function sync() {
      if (motion.matches) {
        clearTimeout(timer);
        timer = undefined;
        setFallback(false);
        return;
      }
      desired = camera.current.film;
      if (film.error) {
        unavailable();
        return;
      }
      if (desired > 0 && desired < 1 && !timer && (film.seeking || film.readyState < 2)) {
        timer = setTimeout(unavailable, 1200);
      }
      seek();
    }

    function load() {
      if (!motion.matches && !film.src) film.src = '/flight.mp4';
      sync();
    }

    scrub.current = sync;
    film.addEventListener('loadedmetadata', seek);
    film.addEventListener('loadeddata', ready);
    film.addEventListener('seeked', ready);
    film.addEventListener('error', unavailable);
    motion.addEventListener('change', load);
    load();
    return () => {
      clearTimeout(timer);
      clearTimeout(pending);
      scrub.current = null;
      film.removeEventListener('loadedmetadata', seek);
      film.removeEventListener('loadeddata', ready);
      film.removeEventListener('seeked', ready);
      film.removeEventListener('error', unavailable);
      motion.removeEventListener('change', load);
    };
  }, [camera, scrub]);

  return <video ref={video} className="flight-film" muted playsInline preload="auto"
      aria-hidden="true" hidden={fallback}/>;
}
