// Each animation owns its variables. Skip unchanged values without a
// computed-style read, particularly during long holds between keyframes.
export function sceneVariables(element) {
  const previous = new Map();
  return (name, value) => {
    if (previous.get(name) === value) return;
    element.style.setProperty('--' + name, value);
    previous.set(name, value);
  };
}

// At zero opacity Chromium can defer rasterization until the first visible
// frame. Prepare each layer separately below half an 8-bit brightness step.
export function primedOpacity(value, warm) {
  return warm ? Math.max(.001, value) : value;
}
