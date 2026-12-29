// Screen layout controls scene packing and Earth detail independently of
// flight quality. A portrait screen can use the same lens as desktop.
export function renderQuality({ shortSide, coarse, memory, saveData }) {
  const compact = !!coarse || shortSide <= 600;
  if (compact && (saveData || memory <= 4)) {
    return { compact, flight: 300000, floor: 180000, earth: 600000, particles: 7600, texture: 1200 };
  }
  return {
    compact, flight: 750000, floor: compact ? 440000 : 320000,
    earth: compact ? 1120000 : 1920000, particles: 16000, texture: 4096
  };
}

// React to sustained misses, not one decode or a background-tab pause.
// Recover more slowly than we descend to avoid oscillating every few frames.
export function flightResolution({ flight, floor }) {
  let budget = flight;
  let misses = 0;
  let stable = 0;
  let cooldown = 12;
  return {
    get pixels() { return budget; },
    sample(dt, moving) {
      if (dt <= 0 || dt >= 150) {
        stable = misses = 0;
        return false;
      }
      if (cooldown > 0) {
        cooldown--;
        return false;
      }
      const late = dt > 24;
      misses = moving && late ? misses + Math.min(3, dt / 32) : Math.max(0, misses - .22);
      stable = late ? 0 : stable + 1;
      if (misses >= 6 && budget > floor) {
        budget = Math.max(floor, Math.round(budget * .8));
      } else if (stable >= 120 && budget < flight) {
        budget = Math.min(flight, Math.round(budget * 1.25));
      } else {
        return false;
      }
      stable = misses = 0;
      cooldown = 30;
      return true;
    }
  };
}

export function deviceQuality() {
  return renderQuality({
    shortSide: Math.min(innerWidth, innerHeight),
    coarse: matchMedia('(pointer: coarse)').matches,
    memory: navigator.deviceMemory,
    saveData: navigator.connection?.saveData
  });
}

// Choose asset URLs before fetching. Downsampling after a full-size download
// still costs the phone the entire transfer and initial image decode.
export function flightAssets(quality) {
  return quality.texture <= 1200
    ? { sky: '/sky-preview.jpg', plasma: '/plasma-mobile.jpg' }
    : { sky: '/deep-space.jpg', plasma: '/plasma.jpg' };
}

// Track missed refreshes during motion, excluding intentional idle throttling.
// Reduce only the drawing buffer. Never downsample the source textures.
export function earthResolution(quality) {
  let scale = 1;
  const compact = quality.compact;
  let misses = 0;
  return {
    ratio(aspect, height, dpr) {
      const initial = Math.min(dpr, compact ? 2 : 1.5, Math.sqrt(quality.earth / aspect) / height);
      return Math.min(initial, Math.max(1, initial * scale));
    },
    sample(elapsed, moving) {
      if (scale <= .8) return false;
      if (!moving || elapsed > 100) {
        misses = 0;
        return false;
      }
      misses = elapsed > 24 ? misses + 1 : Math.max(0, misses - .25);
      if (misses < 6) return false;
      scale = Math.max(.8, scale - .1);
      misses = 0;
      return true;
    }
  };
}
