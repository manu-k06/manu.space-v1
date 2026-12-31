import '../styles/navigation.css';

// Draw once per trip. Only opacity and transforms animate during the cut.
function starTrails(warp) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(devicePixelRatio, 1080 / Math.max(innerWidth, innerHeight));
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.translate(w / 2, h / 2);
  const radius = Math.min(w, h) * .55;
  const halo = ctx.createRadialGradient(0, 0, radius * .09, 0, 0, radius);
  halo.addColorStop(0, '#37629b25');
  halo.addColorStop(.24, warp ? '#94c9ff27' : '#537db418');
  halo.addColorStop(.34, '#3865a319');
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#d5eaff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 480; i++) {
    const x = (Math.random() - .5) * w;
    const y = (Math.random() - .5) * h;
    const depth = Math.random() ** 3;
    const trail = warp ? .004 + .082 * depth : .002;
    ctx.globalAlpha = .14 + .75 * depth;
    ctx.lineWidth = .45 + depth * .72;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const bend = warp ? trail * radius / (radius + Math.hypot(x, y)) : 0;
    ctx.lineTo(x * (1 + trail) - y * bend, y * (1 + trail) + x * bend);
    ctx.stroke();
  }
  return canvas;
}

// A single camera pull gives the nearer posters more travel without
// animating every image or disturbing the underlying scroll transforms.
function revealCinema(play, duration, finish) {
  const screen = document.querySelector('.cf-screen');
  play(screen.querySelector('.cf-camera'), {
    transform: ['translateZ(180px)', 'translateZ(0)']
  }, duration, 'cubic-bezier(.17,.54,.23,1)');
  play(screen.querySelector('.cf-title h2'), [
    { opacity: 0, transform: 'scale(.86)' },
    { opacity: 0, offset: .16 },
    { opacity: 1, transform: 'scale(1)' }
  ], duration, 'cubic-bezier(.28,.46,.22,1)').onfinish = finish;
  for (const label of screen.querySelectorAll('.cf-title p,.cf-meta,.cf-foot')) {
    play(label, [
      { opacity: 0, transform: 'translateY(12px)' },
      { opacity: 0, offset: .42 },
      { opacity: 1, transform: 'none' }
    ], duration, 'ease-out');
  }
}

export function coverScene(id, { cover, arrival }, onCovered, finish) {
  const warp = id === 'about';
  const veil = document.createElement('div');
  veil.className = 'nav-veil';
  veil.setAttribute('aria-hidden', 'true');
  const stars = id === 'work' ? null : starTrails(warp);
  const shade = document.createElement('div');
  veil.append(shade);
  if (stars) veil.append(stars);
  document.body.append(veil);

  const animations = [];
  function play(node, frames, duration, easing = 'linear') {
    const animation = node.animate(frames, { duration, easing, fill: 'both' });
    animations.push(animation);
    return animation;
  }

  const source = document.querySelector('.hero.in-view .intro, .contact-frame:not([hidden]) h2');
  const sourceAnimation = source && play(source, { transform: ['scale(1)', warp ? 'scale(1.22)' : 'scale(.84)'] },
    cover, 'cubic-bezier(.45,0,.78,.4)');
  if (stars) play(stars, [
    { opacity: 0, transform: 'scale(1)' },
    { opacity: .95, offset: .42 },
    { opacity: 0, transform: warp ? 'scale(2.8)' : 'translateY(-5%) scale(1.24)' }
  ], cover * 1.45, 'cubic-bezier(.42,0,.68,1)');
  const fade = play(shade, { opacity: [0, 1] }, cover, 'ease-in-out');
  fade.onfinish = () => {
    sourceAnimation?.cancel();
    onCovered();
    play(shade, [{ opacity: 1 }, { opacity: 1, offset: .16 }, { opacity: 0 }],
      Math.min(540, arrival * .53), 'ease-in-out');
    if (id === 'work') {
      revealCinema(play, arrival, finish);
    } else if (id === 'home') {
      play(document.querySelector('.hero .intro'), [
        { transform: 'translateY(18px) scale(.9)', opacity: 0 },
        { opacity: 1, offset: .78 },
        { transform: 'translateY(0) scale(1)', opacity: 1 }
      ], arrival, 'cubic-bezier(.22,.6,.25,1)').onfinish = finish;
    }
  };
  return () => {
    for (const animation of animations) {
      animation.onfinish = null;
      animation.cancel();
    }
    veil.remove();
  };
}
